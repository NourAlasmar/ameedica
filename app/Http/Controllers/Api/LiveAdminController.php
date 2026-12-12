<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lecture;
use App\Models\LiveSession;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Billing;
use App\Services\Mailer;
use App\Services\Notify;
use App\Services\Video\Hls;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** إدارة Live Course: الاشتراكات الخاصة، الجلسات (Google Meet)، والتسجيلات لكل طالب */
class LiveAdminController extends Controller
{
    private function live(Subscription $subscription): Subscription
    {
        abort_unless($subscription->type === 'live', 404);

        return $subscription;
    }

    public function index(Request $request)
    {
        $subs = Subscription::where('type', 'live')->with('user:id,name,email,phone,avatar_path', 'course:id,title', 'plan:id,name,months,days')
            ->withCount(['liveSessions', 'recordings'])
            ->when($request->query('status') === 'active', fn ($q) => $q->active())
            ->when($request->query('status') === 'ended', fn ($q) => $q->where(fn ($w) => $w->where('status', '!=', 'active')->orWhere('ends_at', '<=', now())))
            ->latest()->get();
        $next = LiveSession::whereIn('subscription_id', $subs->pluck('id'))->where('status', 'scheduled')->where('starts_at', '>', now()->subHours(2))
            ->orderBy('starts_at')->get()->groupBy('subscription_id');

        return [
            'subscriptions' => $subs->map(fn ($s) => [
                ...$s->only(['id', 'status', 'live_sessions_count', 'recordings_count']),
                'user' => [...$s->user->only(['id', 'name', 'email', 'phone']), 'avatar_url' => $s->user->avatar_url],
                'course' => $s->course, 'plan' => $s->plan,
                'starts_at' => $s->starts_at, 'ends_at' => $s->ends_at, 'lifetime' => $s->lifetime,
                'active' => $s->status === 'active' && $s->ends_at->isFuture(),
                'next_session' => ($n = $next->get($s->id)?->first()) ? LiveController::sessionPayload($n, true) : null,
            ]),
            'plans' => Plan::live()->with('course:id,title')->orderBy('course_id')->orderBy('price')->get(),
            'stats' => [
                'active' => Subscription::where('type', 'live')->active()->count(),
                'upcoming_week' => LiveSession::where('status', 'scheduled')->whereBetween('starts_at', [now(), now()->addWeek()])->count(),
                'today' => LiveSession::where('status', 'scheduled')->whereBetween('starts_at', [now()->startOfDay(), now()->endOfDay()])->count(),
                'recordings' => Lecture::withoutGlobalScope('public')->whereNotNull('live_subscription_id')->count(),
            ],
        ];
    }

    public function show(Subscription $subscription)
    {
        $s = $this->live($subscription)->load('user:id,name,email,phone,avatar_path', 'course:id,title', 'plan:id,name,months,days', 'liveSessions', 'recordings', 'liveFiles', 'liveQuizzes');

        return [
            'subscription' => [
                ...$s->only(['id', 'status']), 'starts_at' => $s->starts_at, 'ends_at' => $s->ends_at, 'lifetime' => $s->lifetime,
                'active' => $s->status === 'active' && $s->ends_at->isFuture(),
                'user' => [...$s->user->only(['id', 'name', 'email', 'phone']), 'avatar_url' => $s->user->avatar_url],
                'course' => $s->course, 'plan' => $s->plan,
            ],
            'sessions' => $s->liveSessions->map(fn ($x) => LiveController::sessionPayload($x, true)),
            'attendance' => LiveSession::attendanceStats($s->liveSessions),
            'recordings' => $s->recordings->map(fn ($l) => LiveController::recordingPayload($l)),
            'quizzes' => $s->liveQuizzes->map(fn ($z) => LiveController::quizPayload($z) + ['attempts' => \App\Models\Attempt::where('quiz_id', $z->id)->latest()->limit(20)->get(['id', 'percent', 'passed', 'status', 'created_at'])]),
            'files' => $s->liveFiles->map(fn ($r) => LiveController::filePayload($r)),
            // أسئلة بنك الدورة لاختيارها في اختبار خاص
            'questions' => \App\Models\Question::where('course_id', $s->course_id)->latest()->get(['id', 'type', 'text', 'points']),
        ];
    }

    // ---------- اختبارات خاصة ----------
    private function saveQuiz(Request $request, Subscription $subscription, ?\App\Models\Quiz $quiz = null): \App\Models\Quiz
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'kind' => ['required', 'in:practice,assessment'],
            'pass_mark' => ['required', 'integer', 'between:1,100'],
            'time_limit' => ['nullable', 'integer', 'between:1,600'],
            'is_published' => ['boolean'],
            'question_ids' => ['required', 'array', 'min:1'],
            'question_ids.*' => ['integer'],
        ]);
        $ids = \App\Models\Question::where('course_id', $subscription->course_id)->whereIn('id', $data['question_ids'])->pluck('id')->all();
        $ordered = array_values(array_filter($data['question_ids'], fn ($id) => in_array($id, $ids)));
        abort_if(! $ordered, 422, __('اختر سؤالاً واحداً على الأقل من بنك الأسئلة'));

        $quiz ??= new \App\Models\Quiz(['course_id' => $subscription->course_id, 'private_user_id' => $subscription->user_id, 'live_subscription_id' => $subscription->id, 'section_id' => null, 'position' => 0]);
        $quiz->fill(collect($data)->except('question_ids')->all() + ['is_published' => $request->boolean('is_published', true)])->save();
        $quiz->questions()->sync(collect($ordered)->mapWithKeys(fn ($id, $i) => [$id => ['position' => $i]]));

        return $quiz;
    }

    public function storeQuiz(Request $request, Subscription $subscription)
    {
        $quiz = $this->saveQuiz($request, $this->live($subscription));
        if ($quiz->is_published) {
            Notify::send($subscription->user, 'live_quiz', ['title' => $quiz->title], "/learn/quiz/{$quiz->id}");
        }

        return ['quiz' => LiveController::quizPayload($quiz)];
    }

    public function updateQuiz(Request $request, \App\Models\Quiz $quiz)
    {
        abort_unless($quiz->live_subscription_id, 404);

        return ['quiz' => LiveController::quizPayload($this->saveQuiz($request, $quiz->liveSubscription, $quiz))];
    }

    public function destroyQuiz(\App\Models\Quiz $quiz)
    {
        abort_unless($quiz->live_subscription_id, 404);
        $quiz->delete();

        return ['ok' => true];
    }

    // ---------- ملفات خاصة ----------
    public function storeFile(Request $request, Subscription $subscription)
    {
        $this->live($subscription);
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:1000'],
            'file' => ['required', 'file', 'max:512000', 'mimes:pdf,epub,doc,docx,ppt,pptx,xls,xlsx,zip,txt,png,jpg,jpeg,mp3,m4a'],
        ]);
        $file = $request->file('file');
        $resource = \App\Models\CourseResource::create([
            'course_id' => $subscription->course_id, 'private_user_id' => $subscription->user_id, 'live_subscription_id' => $subscription->id,
            'kind' => 'material', 'title' => ($data['title'] ?? null) ?: pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
            'description' => $data['description'] ?? null, 'name' => $file->getClientOriginalName(),
            'path' => $file->store("live/{$subscription->id}/files", 'local'), 'size' => $file->getSize(), 'position' => 0,
        ]);
        Notify::send($subscription->user, 'live_file', ['title' => $resource->title], '/live');

        return ['file' => LiveController::filePayload($resource)];
    }

    public function destroyFile(\App\Models\CourseResource $resource)
    {
        abort_unless($resource->live_subscription_id, 404);
        Storage::disk('local')->delete($resource->path);
        $resource->delete();

        return ['ok' => true];
    }

    /** منح اشتراك Live لطالب (بالبريد) */
    public function grant(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'plan_id' => ['required', 'integer'], 'days' => ['nullable', 'integer', 'between:1,3650']]);
        $user = User::where('email', mb_strtolower(trim($data['email'])))->first();
        abort_unless($user, 422, __('لا يوجد مستخدم بهذا البريد. يجب أن يسجّل الطالب في الموقع أولاً.'));
        $plan = Plan::live()->with('course:id,title')->findOrFail($data['plan_id']);

        $user->subscriptions()->where('status', 'active')->where('course_id', $plan->course_id)->where('type', 'live')->update(['status' => 'replaced']);
        $ends = ! empty($data['days']) ? now()->addDays($data['days']) : $plan->endsFrom(now());
        $sub = Subscription::create(['user_id' => $user->id, 'plan_id' => $plan->id, 'course_id' => $plan->course_id, 'type' => 'live', 'starts_at' => now(), 'ends_at' => $ends]);
        \App\Models\Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $plan->course_id]);
        Billing::notifyActivated($sub);
        Notify::send($user, 'live_granted', ['course' => $plan->course->title], '/live');

        return ['subscription_id' => $sub->id];
    }

    /** تمديد أو إيقاف أو إعادة تفعيل اشتراك Live */
    public function update(Request $request, Subscription $subscription)
    {
        $this->live($subscription);
        $data = $request->validate(['extend_days' => ['nullable', 'integer', 'between:-3650,3650'], 'status' => ['nullable', 'in:active,cancelled']]);
        if (! empty($data['extend_days']) && ! $subscription->lifetime) {
            $subscription->ends_at = $subscription->ends_at->copy()->addDays($data['extend_days']);
        }
        if (! empty($data['status'])) {
            $subscription->status = $data['status'];
        }
        $subscription->save();

        return ['ok' => true];
    }

    // ---------- الجلسات ----------
    private function sessionData(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:3000'],
            'starts_at' => ['required', 'date'],
            'duration_minutes' => ['required', 'integer', 'between:5,600'],
            'meet_url' => ['nullable', 'url', 'max:500', 'regex:#^https://(meet\.google\.com|[a-z0-9.-]*zoom\.us|teams\.microsoft\.com)/#i'],
            'status' => ['sometimes', 'in:scheduled,done,cancelled'],
            'admin_notes' => ['nullable', 'string', 'max:3000'],
            'notify' => ['boolean'],
        ]);
    }

    /**
     * بلا رابط Meet: تُعقد الجلسة على Zoom داخل المنصة (يُنشأ الاجتماع أو يُحدَّث موعده تلقائياً).
     * عند الإلغاء أو وضع رابط Meet يُحذف اجتماع Zoom.
     */
    private function syncZoom(LiveSession $session): void
    {
        if (! \App\Services\Zoom::configured()) {
            return;
        }
        try {
            if ($session->meet_url || $session->status === 'cancelled') {
                if ($session->zoom_meeting_id) {
                    \App\Services\Zoom::delete($session->zoom_meeting_id);
                    $session->forceFill(['zoom_meeting_id' => null, 'zoom_password' => null])->saveQuietly();
                }

                return;
            }
            if ($session->status === 'scheduled') {
                \App\Services\Zoom::sync($session);
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error("Zoom sync for live session #{$session->id}: ".$e->getMessage());
        }
    }

    private function notifySession(LiveSession $session, string $kind): void
    {
        $sub = $session->subscription()->with('user', 'course')->first();
        Notify::send($sub->user, 'live_session', ['title' => $session->title, 'starts_at' => $session->starts_at->toIso8601String(), 'kind' => $kind], '/live');
        Mailer::send($sub->user, 'live-session', $kind === 'cancelled' ? 'أُلغيت جلسة: :title' : ($kind === 'updated' ? 'تعديل موعد جلسة: :title' : 'جلسة مباشرة جديدة: :title'),
            ['title' => $session->title], ['session' => $session, 'course' => $sub->course->title, 'kind' => $kind, 'link' => rtrim(config('app.url'), '/').'/live']);
    }

    public function storeSession(Request $request, Subscription $subscription)
    {
        $data = $this->sessionData($request);
        $session = $this->live($subscription)->liveSessions()->create(collect($data)->except('notify')->all());
        $this->syncZoom($session);
        if ($request->boolean('notify', true)) {
            $this->notifySession($session, 'new');
        }

        return ['session' => LiveController::sessionPayload($session, true)];
    }

    public function updateSession(Request $request, LiveSession $session)
    {
        $data = $this->sessionData($request);
        $timeChanged = $session->starts_at->ne(\Illuminate\Support\Carbon::parse($data['starts_at']));
        $session->fill(collect($data)->except('notify')->all());
        if ($timeChanged) {
            $session->reminded_at = null; // تذكير جديد للموعد الجديد
        }
        $wasCancelled = $session->isDirty('status') && $session->status === 'cancelled';
        $session->save();
        $this->syncZoom($session);
        if ($request->boolean('notify') && ($timeChanged || $wasCancelled)) {
            $this->notifySession($session, $wasCancelled ? 'cancelled' : 'updated');
        }

        return ['session' => LiveController::sessionPayload($session, true)];
    }

    /** تقرير ما بعد الجلسة: الحضور + الملخص + الواجب، مع إبلاغ الطالب اختيارياً */
    public function reportSession(Request $request, LiveSession $session)
    {
        $data = $request->validate([
            'attendance' => ['required', 'in:present,late,absent'],
            'attended_minutes' => ['nullable', 'integer', 'between:0,600'],
            'summary' => ['nullable', 'string', 'max:10000'],
            'homework' => ['nullable', 'string', 'max:10000'],
            'notify' => ['boolean'],
        ]);
        $session->fill([
            'attendance' => $data['attendance'],
            'attended_minutes' => $data['attendance'] === 'absent' ? 0 : ($data['attended_minutes'] ?? $session->duration_minutes),
            'summary' => $data['summary'] ?? null,
            'homework' => $data['homework'] ?? null,
            'status' => 'done',
            'reported_at' => now(),
        ])->save();

        if ($request->boolean('notify', true) && (filled($session->summary) || filled($session->homework))) {
            $sub = $session->subscription()->with('user', 'course')->first();
            Notify::send($sub->user, 'live_report', ['title' => $session->title, 'homework' => filled($session->homework)], '/live');
            Mailer::send($sub->user, 'live-report', 'ملخص جلستك: :title', ['title' => $session->title],
                ['session' => $session, 'course' => $sub->course->title, 'link' => rtrim(config('app.url'), '/').'/live']);
        }

        return ['session' => LiveController::sessionPayload($session, true)];
    }

    /** صفحة الجلسة بعد انتهائها (أو أثناءها): المعلومات، الحضور المحسوب من الغرفة، التسجيل وحالة تجهيزه، والتقرير */
    public function sessionShow(LiveSession $session)
    {
        $session->load('subscription.user:id,name,email,phone,avatar_path', 'subscription.course:id,title');
        $sub = $session->subscription;
        $recordings = Lecture::withoutGlobalScope('public')->where('live_session_id', $session->id)->latest()->get();

        return [
            'session' => [
                ...LiveController::sessionPayload($session, true),
                'zoom_meeting_id' => $session->zoom_meeting_id,
                'last_ping_at' => $session->last_ping_at?->toIso8601String(),
                // في الغرفة الآن: آخر نبضة خلال 90 ثانية
                'in_room' => $session->last_ping_at && $session->last_ping_at->gt(now()->subSeconds(90)),
            ],
            'student' => $sub->user?->only(['id', 'name', 'email', 'phone']) + ['avatar_url' => $sub->user?->avatar_url],
            'course' => $sub->course,
            'subscription_id' => $sub->id,
            'recordings' => $recordings->map(fn (Lecture $l) => [
                ...LiveController::recordingPayload($l),
                ...$l->only(['kinescope_status', 'video_original_size', 'video_size']),
                'compressed' => (bool) $l->video_compressed_at,
            ]),
        ];
    }

    /** إنهاء الجلسة الفردية: يُغلق اجتماع Zoom، وتختفي من «الجلسة القادمة» عند الطالب، ويُحسم الحضور */
    public function endSession(LiveSession $session)
    {
        try {
            \App\Services\Zoom::end($session->zoom_meeting_id);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning("Zoom end for live session #{$session->id}: ".$e->getMessage());
        }
        $session->update(['status' => 'done']);
        $session->finalizeAttendance();

        return ['session' => LiveController::sessionPayload($session->fresh(), true)];
    }

    public function destroySession(LiveSession $session)
    {
        \App\Services\Zoom::delete($session->zoom_meeting_id);
        $session->delete();

        return ['ok' => true];
    }

    // ---------- التسجيلات (خاصة بالطالب) ----------
    public function storeRecording(Request $request, Subscription $subscription)
    {
        $this->live($subscription);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:3000'],
            'live_session_id' => ['nullable', 'integer'],
            'video' => ['required', 'file', 'mimetypes:video/mp4,video/webm,video/quicktime,video/ogg,video/x-matroska', 'max:15728640'],
        ]);
        $sessionId = ! empty($data['live_session_id']) ? $subscription->liveSessions()->whereKey($data['live_session_id'])->value('id') : null;
        $file = $request->file('video');

        $lecture = Lecture::create([
            'course_id' => $subscription->course_id, 'section_id' => null, 'type' => 'video',
            'private_user_id' => $subscription->user_id, 'live_subscription_id' => $subscription->id, 'live_session_id' => $sessionId,
            'title' => $data['title'], 'description' => $data['description'] ?? null, 'position' => 0, 'duration_minutes' => 0,
            'video_path' => $file->store("live/{$subscription->id}", 'local'), 'video_mime' => $file->getMimeType(), 'hls_status' => 'pending',
        ]);
        Hls::start($lecture);
        Notify::send($subscription->user, 'live_recording', ['title' => $lecture->title], '/live');

        return ['recording' => LiveController::recordingPayload($lecture)];
    }

    public function updateRecording(Request $request, Lecture $lecture)
    {
        abort_unless($lecture->live_subscription_id, 404);
        $lecture->update($request->validate(['title' => ['required', 'string', 'max:190'], 'description' => ['nullable', 'string', 'max:3000']]));

        return ['recording' => LiveController::recordingPayload($lecture)];
    }

    public function destroyRecording(Lecture $lecture)
    {
        abort_unless($lecture->live_subscription_id, 404);
        Storage::disk('local')->delete($lecture->video_path);
        Hls::purge($lecture);
        $lecture->delete();

        return ['ok' => true];
    }
}
