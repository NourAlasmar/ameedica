<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lecture;
use App\Models\LiveSession;
use App\Models\Subscription;
use Illuminate\Http\Request;

/** صفحة Live Course للطالب: اشتراكاته الخاصة، جلساته المباشرة، وتسجيلاته (له وحده) */
class LiveController extends Controller
{
    /** الدخول (Zoom داخل المنصة أو رابط Meet) يُتاح قبل الجلسة بـ 15 دقيقة وحتى نهايتها */
    public const JOIN_BEFORE_MINUTES = 15;

    public static function sessionPayload(LiveSession $s, bool $admin = false): array
    {
        $now = now();
        $joinable = $s->status === 'scheduled' && $now->gte($s->starts_at->copy()->subMinutes(self::JOIN_BEFORE_MINUTES)) && $now->lte($s->endsAt());

        return [
            ...$s->only(['id', 'title', 'description', 'duration_minutes', 'status']),
            'starts_at' => $s->starts_at->toIso8601String(),
            'ends_at' => $s->endsAt()->toIso8601String(),
            'joinable' => $joinable,
            'past' => $now->gt($s->endsAt()) || $s->status === 'done',
            // الطالب لا يرى الرابط إلا وقت الدخول؛ الإدارة تراه دائماً
            'meet_url' => $admin || $joinable ? $s->meet_url : null,
            // اجتماع Zoom يُفتح داخل المنصة (بلا رابط خارجي)
            'zoom' => (bool) $s->zoom_meeting_id && ! $s->meet_url,
            'joined_at' => $s->joined_at?->toIso8601String(),
            'present_minutes' => intdiv((int) $s->present_seconds, 60),
            // تقرير ما بعد الجلسة وسجل الحضور (يراه الطالب)
            ...$s->only(['summary', 'homework', 'attendance', 'attended_minutes']),
            'reported_at' => $s->reported_at?->toIso8601String(),
            ...($admin ? ['admin_notes' => $s->admin_notes, 'reminded_at' => $s->reminded_at] : []),
        ];
    }

    public static function recordingPayload(Lecture $l): array
    {
        return [
            ...$l->only(['id', 'title', 'description', 'duration_minutes', 'hls_status', 'live_session_id']),
            'created_at' => $l->created_at->toIso8601String(),
        ];
    }

    public static function quizPayload(\App\Models\Quiz $z, ?int $userId = null): array
    {
        $best = $userId ? \App\Models\Attempt::where('quiz_id', $z->id)->where('user_id', $userId)->selectRaw('max(percent) as percent, max(passed) as passed, count(*) as tries')->first() : null;

        return [
            ...$z->only(['id', 'title', 'kind', 'pass_mark', 'time_limit', 'is_published']),
            'questions_count' => $z->questions_count ?? $z->questions()->count(),
            'created_at' => $z->created_at->toIso8601String(),
            'best' => $best && $best->tries ? ['percent' => (int) $best->percent, 'passed' => (bool) $best->passed, 'tries' => (int) $best->tries] : null,
            'question_ids' => $userId ? null : $z->questions()->pluck('questions.id'),
        ];
    }

    public static function filePayload(\App\Models\CourseResource $r): array
    {
        return [...$r->only(['id', 'title', 'description', 'name', 'size', 'readable']), 'created_at' => $r->created_at->toIso8601String()];
    }

    /**
     * الدخول لاجتماع Zoom داخل المنصة: توقيع SDK قصير العمر.
     * الطالب صاحب الجلسة وقت الجلسة فقط (مشارك)؛ المدير في أي وقت (مضيف عبر ZAK).
     */
    public function zoomJoin(Request $request, LiveSession $session)
    {
        $user = $request->user();
        $session->load('subscription.course');
        $owner = $session->subscription->user_id === $user->id;
        $admin = \App\Services\Access::manages($user, $session->subscription->course);
        abort_unless($owner || $admin, 403);
        abort_unless($session->zoom_meeting_id && \App\Services\Zoom::configured(), 404, __('لا يوجد اجتماع Zoom لهذه الجلسة'));
        $joinable = $session->status === 'scheduled' && now()->gte($session->starts_at->copy()->subMinutes(self::JOIN_BEFORE_MINUTES)) && now()->lte($session->endsAt());
        abort_unless($admin || ($owner && $joinable), 403, __('تُفتح الجلسة قبل موعدها بـ 15 دقيقة'));
        if (! $admin && $session->subscription->status !== 'active') {
            abort(402, __('اشتراكك في Live Course غير فعّال'));
        }

        $host = $admin && ! $owner;
        try {
            $zak = $host ? \App\Services\Zoom::zak() : null;
        } catch (\Throwable $e) {
            $zak = null; // بلا ZAK يدخل المدير كمشارك (يحتاج صلاحية user:read:token:admin)
        }
        if ($owner && ! $session->joined_at) {
            $session->forceFill(['joined_at' => now()])->saveQuietly();
        }

        return [
            'sdkKey' => config('services.zoom.sdk_key'),
            'signature' => \App\Services\Zoom::signature($session->zoom_meeting_id, $zak ? 1 : 0),
            'meetingNumber' => $session->zoom_meeting_id,
            'password' => $session->zoom_password,
            'userName' => $user->name,
            'userEmail' => $user->email,
            'zak' => $zak,
            'title' => $session->title,
            'endsAt' => $session->endsAt()->toIso8601String(),
            // بعد الخروج: المدير إلى صفحة الجلسة (الحضور، رفع التسجيل، التقرير)، والطالب إلى Live Course
            'leaveUrl' => $owner ? '/live' : "/admin/live-sessions/{$session->id}",
            // علامة مائية متحركة باسم الطالب فوق غرفة Zoom (تردع التسجيل والنشر)
            'watermark' => $owner ? "{$user->name} · {$user->email} · ".\App\Services\Video\Playback::code($user) : null,
        ];
    }

    /** نبض الحضور: كل دقيقة أثناء وجود الطالب في الغرفة (الحضور يُحسب من المنصة) */
    public function zoomPresence(Request $request, LiveSession $session)
    {
        $session->load('subscription');
        abort_unless($session->subscription->user_id === $request->user()->id, 403);
        $now = now();
        // لا نحسب أكثر من 90 ثانية بين نبضتين، ولا بعد انتهاء الجلسة بنصف ساعة
        if ($now->lte($session->endsAt()->copy()->addMinutes(30))) {
            $gap = $session->last_ping_at ? min(90, $session->last_ping_at->diffInSeconds($now)) : 0;
            $session->forceFill(['present_seconds' => (int) $session->present_seconds + (int) $gap, 'last_ping_at' => $now, 'joined_at' => $session->joined_at ?? $now])->saveQuietly();
        }

        return ['ok' => true];
    }

    public function index(Request $request)
    {
        $subs = Subscription::where('user_id', $request->user()->id)->where('type', 'live')->whereIn('status', ['active'])
            ->with(['course:id,title,color,cover_path', 'plan:id,name,months,days', 'liveSessions', 'recordings', 'liveQuizzes' => fn ($q) => $q->where('is_published', true)->withCount('questions'), 'liveFiles'])
            ->orderByDesc('ends_at')->get();

        return ['subscriptions' => $subs->map(fn (Subscription $s) => [
            'id' => $s->id, 'course' => $s->course, 'plan' => $s->plan?->name, 'ends_at' => $s->ends_at->toIso8601String(), 'lifetime' => $s->lifetime,
            'active' => $s->ends_at->isFuture(),
            'entry_lecture_id' => $s->recordings->firstWhere('hls_status', 'ready')?->id ?? \App\Models\Lecture::where('course_id', $s->course_id)->orderBy('position')->value('id'),
            'sessions' => $s->liveSessions->where('status', '!=', 'cancelled')->values()->map(fn ($x) => self::sessionPayload($x)),
            'attendance' => LiveSession::attendanceStats($s->liveSessions),
            'recordings' => $s->recordings->map(fn ($l) => self::recordingPayload($l)),
            'quizzes' => $s->liveQuizzes->map(fn ($z) => self::quizPayload($z, $request->user()->id)),
            'files' => $s->liveFiles->map(fn ($r) => self::filePayload($r)),
        ])];
    }
}
