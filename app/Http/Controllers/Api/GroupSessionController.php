<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\GroupSession;
use App\Models\GroupSessionAttendee;
use App\Models\Lecture;
use App\Models\User;
use App\Services\Access;
use App\Services\Curriculum;
use App\Services\Mailer;
use App\Services\Notify;
use App\Services\Video\Playback;
use App\Services\Video\Hls;
use App\Services\Zoom;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * الجلسات المباشرة الجماعية: جلسة Zoom واحدة لكل مشتركي دورة (أو مشتركي Live فقط)،
 * تُفتح داخل المنصة، مع حضور محسوب لكل طالب، وتسجيل يُضاف كمحاضرة في الدورة.
 */
class GroupSessionController extends Controller
{
    /** رابط الدورة للطالب: أول محاضرة (مشغّل الدورة حيث تظهر الجلسات)، وإلا صفحة الدورة */
    public static function courseLink(GroupSession $g): string
    {
        $first = Lecture::where('course_id', $g->course_id)->whereNotNull('section_id')->orderBy('position')->value('id');

        return $first ? "/learn/$first" : "/courses/{$g->course_id}";
    }

    public static function payload(GroupSession $g, ?User $viewer = null, bool $admin = false): array
    {
        $now = now();

        return [
            ...$g->only(['id', 'course_id', 'audience', 'title', 'description', 'duration_minutes', 'status', 'summary', 'homework']),
            'starts_at' => $g->starts_at->toIso8601String(),
            'ends_at' => $g->endsAt()->toIso8601String(),
            'joinable' => $g->joinable(),
            'past' => $now->gt($g->endsAt()) || $g->status === 'done',
            'zoom' => (bool) $g->zoom_meeting_id,
            'reported_at' => $g->reported_at?->toIso8601String(),
            'recording_lecture_id' => $g->recording_lecture_id,
            ...($admin ? ['zoom_meeting_id' => $g->zoom_meeting_id, 'reminded_at' => $g->reminded_at, 'finalized_at' => $g->finalized_at] : []),
        ];
    }

    // ---------- الطالب ----------

    /** جلسات الدورة الجماعية للطالب المستهدف: القادمة والسابقة القريبة (مع تسجيلها) */
    public function forCourse(Request $request, Course $course)
    {
        $user = $request->user();
        $manager = Access::manages($user, $course);
        $sessions = GroupSession::where('course_id', $course->id)->where('status', '!=', 'cancelled')
            ->where('starts_at', '>', now()->subDays(30))->orderBy('starts_at')->get()
            ->filter(fn (GroupSession $g) => $manager || $g->isEligible($user));

        return ['sessions' => $sessions->values()->map(fn ($g) => self::payload($g, $user))];
    }

    /** الدخول للغرفة: الطالب المستهدف وقت الجلسة (مشارك + علامة مائية)، والمدير في أي وقت (مضيف) */
    public function join(Request $request, GroupSession $session)
    {
        $user = $request->user();
        $session->load('course');
        $admin = Access::manages($user, $session->course);
        abort_unless($session->zoom_meeting_id && Zoom::configured(), 404, __('لا يوجد اجتماع Zoom لهذه الجلسة'));
        if (! $admin) {
            abort_unless($session->isEligible($user), 403, __('هذه الجلسة لمشتركي الدورة فقط'));
            abort_unless($session->joinable(), 403, __('تُفتح الجلسة قبل موعدها بـ 15 دقيقة'));
            GroupSessionAttendee::firstOrCreate(['group_session_id' => $session->id, 'user_id' => $user->id], ['joined_at' => now()]);
        }
        try {
            $zak = $admin ? Zoom::zak() : null;
        } catch (\Throwable $e) {
            $zak = null;
        }

        return [
            'sdkKey' => config('services.zoom.sdk_key'),
            'signature' => Zoom::signature($session->zoom_meeting_id, $zak ? 1 : 0),
            'meetingNumber' => $session->zoom_meeting_id,
            'password' => $session->zoom_password,
            'userName' => $user->name,
            'userEmail' => $user->email,
            'zak' => $zak,
            'title' => $session->title,
            'leaveUrl' => $admin ? "/admin/group-sessions/{$session->id}" : self::courseLink($session),
            // علامة مائية متحركة فوق الغرفة للطلاب: تردع تسجيل الجلسة ونشرها
            'watermark' => $admin ? null : "{$user->name} · {$user->email} · ".Playback::code($user),
        ];
    }

    /** نبض الحضور كل دقيقة أثناء وجود الطالب في الغرفة */
    public function presence(Request $request, GroupSession $session)
    {
        $row = GroupSessionAttendee::where('group_session_id', $session->id)->where('user_id', $request->user()->id)->first();
        abort_unless($row, 403);
        $now = now();
        if ($now->lte($session->endsAt()->copy()->addMinutes(30))) {
            $gap = $row->last_ping_at ? min(90, $row->last_ping_at->diffInSeconds($now)) : 0;
            $row->forceFill(['present_seconds' => $row->present_seconds + (int) $gap, 'last_ping_at' => $now, 'joined_at' => $row->joined_at ?? $now])->save();
        }

        return ['ok' => true];
    }

    // ---------- الإدارة ----------

    private function data(Request $request): array
    {
        return $request->validate([
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'audience' => ['required', 'in:all,live'],
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:3000'],
            'starts_at' => ['required', 'date'],
            'duration_minutes' => ['required', 'integer', 'between:5,600'],
            'status' => ['sometimes', 'in:scheduled,done,cancelled'],
            'notify' => ['boolean'],
        ]);
    }

    private function syncZoom(GroupSession $g): void
    {
        if (! Zoom::configured()) {
            return;
        }
        try {
            if ($g->status === 'cancelled') {
                if ($g->zoom_meeting_id) {
                    Zoom::delete($g->zoom_meeting_id);
                    $g->forceFill(['zoom_meeting_id' => null, 'zoom_password' => null])->saveQuietly();
                }

                return;
            }
            if ($g->status === 'scheduled') {
                Zoom::sync($g);
            }
        } catch (\Throwable $e) {
            Log::error("Zoom sync for group session #{$g->id}: ".$e->getMessage());
        }
    }

    /** إشعار وبريد لكل الطلاب المستهدفين (جديدة / تعديل موعد / إلغاء / تذكير) */
    public static function notifyAll(GroupSession $g, string $kind): int
    {
        $g->loadMissing('course');
        $users = User::whereIn('id', $g->eligibleUserIds())->where('is_active', true)->get();
        $path = self::courseLink($g);
        $link = rtrim(config('app.url'), '/').$path;
        foreach ($users as $user) {
            Notify::send($user, 'group_session', ['title' => $g->title, 'course' => $g->course->title, 'starts_at' => $g->starts_at->toIso8601String(), 'kind' => $kind], $path);
            Mailer::send($user, 'live-session', match ($kind) {
                'cancelled' => 'أُلغيت جلسة: :title', 'updated' => 'تعديل موعد جلسة: :title', 'reminder' => 'تذكير: جلستك المباشرة :title', default => 'جلسة مباشرة جديدة: :title',
            }, ['title' => $g->title], ['session' => $g, 'course' => $g->course->title, 'kind' => $kind === 'reminder' ? 'reminder' : $kind, 'link' => $link]);
        }

        return $users->count();
    }

    public function index(Request $request)
    {
        $sessions = GroupSession::with('course:id,title')->withCount(['attendees as joined_count' => fn ($q) => $q->whereNotNull('joined_at')])
            ->when($request->integer('course'), fn ($q, $c) => $q->where('course_id', $c))
            ->orderByDesc('starts_at')->limit(200)->get();

        return [
            'sessions' => $sessions->map(fn ($g) => [...self::payload($g, null, true), 'course' => $g->course, 'joined_count' => $g->joined_count, 'eligible_count' => $g->eligibleUserIds()->count()]),
            'courses' => Course::orderBy('title')->get(['id', 'title']),
            'zoom' => Zoom::configured(),
        ];
    }

    public function store(Request $request)
    {
        $data = $this->data($request);
        $g = GroupSession::create(collect($data)->except('notify')->all());
        $this->syncZoom($g);
        $sent = $request->boolean('notify', true) ? self::notifyAll($g, 'new') : 0;

        return ['session' => self::payload($g->fresh(), null, true), 'notified' => $sent];
    }

    public function update(Request $request, GroupSession $session)
    {
        $data = $this->data($request);
        $timeChanged = $session->starts_at->ne(\Illuminate\Support\Carbon::parse($data['starts_at']));
        $session->fill(collect($data)->except('notify')->all());
        if ($timeChanged) {
            $session->reminded_at = null;
        }
        $cancelled = $session->isDirty('status') && $session->status === 'cancelled';
        $session->save();
        $this->syncZoom($session);
        if ($request->boolean('notify') && ($timeChanged || $cancelled)) {
            self::notifyAll($session, $cancelled ? 'cancelled' : 'updated');
        }

        return ['session' => self::payload($session->fresh(), null, true)];
    }

    /** إنهاء الجلسة: يُغلق اجتماع Zoom (يخرج الجميع)، وتختفي من الجلسات القادمة، ويُحسم الحضور فوراً */
    public function end(GroupSession $session)
    {
        try {
            Zoom::end($session->zoom_meeting_id);
        } catch (\Throwable $e) {
            Log::warning("Zoom end for group session #{$session->id}: ".$e->getMessage());
        }
        $session->update(['status' => 'done']);
        $session->finalizeAttendance();

        return ['session' => self::payload($session->fresh(), null, true)];
    }

    public function destroy(GroupSession $session)
    {
        Zoom::delete($session->zoom_meeting_id);
        $session->delete();

        return ['ok' => true];
    }

    /** صفحة الجلسة: كل الطلاب المستهدفين وحضور كل واحد، التسجيل وحالة تجهيزه، والتقرير */
    public function show(GroupSession $session)
    {
        $session->load('course:id,title', 'recording');
        $rows = $session->attendees()->get()->keyBy('user_id');
        $ids = $session->eligibleUserIds()->merge($rows->keys())->unique();
        $users = User::whereIn('id', $ids)->orderBy('name')->get(['id', 'name', 'email', 'phone', 'avatar_path']);
        $ended = now()->gt($session->endsAt());

        $students = $users->map(function (User $u) use ($rows, $ended) {
            $r = $rows->get($u->id);
            $attendance = $r?->attendance ?? ($ended ? ($r && $r->present_seconds >= 60 ? null : 'absent') : null);

            return [
                'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'phone' => $u->phone, 'avatar_url' => $u->avatar_url,
                'joined_at' => $r?->joined_at?->toIso8601String(),
                'present_minutes' => intdiv((int) $r?->present_seconds, 60),
                'in_room' => $r && $r->last_ping_at && $r->last_ping_at->gt(now()->subSeconds(90)),
                'attendance' => $attendance,
                'attended_minutes' => $r?->attended_minutes,
            ];
        })->values();

        $rec = $session->recording;

        return [
            'session' => self::payload($session, null, true),
            'course' => $session->course,
            'students' => $students,
            'stats' => [
                'eligible' => $students->count(),
                'joined' => $students->whereNotNull('joined_at')->count(),
                'in_room' => $students->where('in_room', true)->count(),
                'present' => $students->where('attendance', 'present')->count(),
                'late' => $students->where('attendance', 'late')->count(),
                'absent' => $students->where('attendance', 'absent')->count(),
            ],
            'recording' => $rec ? [
                ...LiveController::recordingPayload($rec),
                ...$rec->only(['kinescope_status', 'video_original_size', 'video_size', 'section_id']),
                'compressed' => (bool) $rec->video_compressed_at,
            ] : null,
            'sections' => $session->course->sections()->orderBy('position')->get(['id', 'title']),
        ];
    }

    /** تعديل حضور طالب يدوياً */
    public function attendance(Request $request, GroupSession $session, User $user)
    {
        $data = $request->validate(['attendance' => ['required', 'in:present,late,absent'], 'attended_minutes' => ['nullable', 'integer', 'between:0,600']]);
        GroupSessionAttendee::updateOrCreate(['group_session_id' => $session->id, 'user_id' => $user->id], [
            'attendance' => $data['attendance'],
            'attended_minutes' => $data['attendance'] === 'absent' ? 0 : ($data['attended_minutes'] ?? $session->duration_minutes),
        ]);

        return ['ok' => true];
    }

    /** ملخص الجلسة والواجب: يصل لكل الطلاب المستهدفين */
    public function report(Request $request, GroupSession $session)
    {
        $data = $request->validate(['summary' => ['nullable', 'string', 'max:10000'], 'homework' => ['nullable', 'string', 'max:10000'], 'notify' => ['boolean']]);
        $session->fill(['summary' => $data['summary'] ?? null, 'homework' => $data['homework'] ?? null, 'reported_at' => now(), 'status' => 'done'])->save();
        if ($request->boolean('notify', true) && (filled($session->summary) || filled($session->homework))) {
            $session->load('course');
            $path = self::courseLink($session);
            foreach (User::whereIn('id', $session->eligibleUserIds())->where('is_active', true)->get() as $user) {
                Notify::send($user, 'live_report', ['title' => $session->title, 'homework' => filled($session->homework)], $path);
                Mailer::send($user, 'live-report', 'ملخص جلستك: :title', ['title' => $session->title],
                    ['session' => $session, 'course' => $session->course->title, 'link' => rtrim(config('app.url'), '/').$path]);
            }
        }

        return ['session' => self::payload($session, null, true)];
    }

    /** تسجيل الجلسة: يُضاف كمحاضرة فيديو في قسم من الدورة (يراه كل المشتركين)، ويُضغط ويُرفع إلى Kinescope */
    public function recording(Request $request, GroupSession $session)
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'section_id' => ['nullable', 'integer'],
            'video' => ['required', 'file', 'mimetypes:video/mp4,video/webm,video/quicktime,video/ogg,video/x-matroska', 'max:15728640'],
        ]);
        $session->load('course');
        // بلا قسم مختار (أو دورة بلا أقسام): قسم «Live Session Recordings» يُنشأ مرة واحدة ويُعاد استخدامه
        $section = ! empty($data['section_id'])
            ? $session->course->sections()->findOrFail($data['section_id'])
            : $session->course->sections()->firstOrCreate(['title' => 'Live Session Recordings'], ['position' => (int) $session->course->sections()->max('position') + 1]);
        $file = $request->file('video');
        $lecture = Lecture::create([
            'course_id' => $session->course_id, 'section_id' => $section->id, 'type' => 'video', 'title' => $data['title'],
            'description' => $session->description, 'position' => 1000000, 'duration_minutes' => 0,
            'video_path' => $file->store("courses/{$session->course_id}/videos", 'local'), 'video_mime' => $file->getMimeType(), 'hls_status' => 'pending',
        ]);
        Curriculum::resequence($session->course);
        $session->forceFill(['recording_lecture_id' => $lecture->id])->save();
        Hls::start($lecture);

        return ['ok' => true];
    }
}
