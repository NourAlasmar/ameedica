<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lecture;
use App\Models\PlaybackSession;
use App\Services\Access;
use App\Services\Video\Hls;
use App\Services\Video\Kinescope;
use App\Services\Video\Playback;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/** بث الفيديو المحمي: بدء الجلسة، قائمة التشغيل، الأجزاء المشفّرة، المفاتيح، ونبض المشغّل */
class PlaybackController extends Controller
{
    private const NO_CACHE = ['Cache-Control' => 'no-store, private', 'X-Content-Type-Options' => 'nosniff'];

    public function play(Request $request, Lecture $lecture)
    {
        $user = $request->user();
        abort_unless(Access::lecture($user, $lecture), 402, __('هذه المحاضرة متاحة للمشتركين فقط'));
        abort_unless($lecture->video_path, 404);
        $manager = Access::manages($user, $lecture->course);

        // المزوّد الافتراضي من الإعدادات؛ المحاضر/المدير يستطيع المقارنة بينها عبر ?player= في رابط المحاضرة
        $provider = config('platform.video.provider');
        if ($manager && in_array($request->input('provider'), ['kinescope', 'hls'], true)) {
            $provider = $request->input('provider');
        }
        $extra = fn () => [
            'heartbeat' => (int) config('platform.video.heartbeat_seconds', 20),
            'watermark' => ['name' => $user->name, 'email' => $user->email, 'code' => Playback::code($user)],
            'guard' => ! $manager,
        ];

        // Kinescope (DRM): المشغّل يستلم رابط الفيديو + رمز تفويض باسم الطالب + نص العلامة المائية
        $kinescope = $provider === 'kinescope' && Kinescope::configured();
        if ($kinescope && $lecture->kinescope_id && $lecture->kinescope_status !== 'ready') {
            Kinescope::refresh($lecture);
        }
        if ($kinescope && $lecture->kinescope_status === 'ready' && $lecture->kinescope_play) {
            $session = Playback::start($request, $user, $lecture);

            return ['mode' => 'kinescope', 'play' => $lecture->kinescope_play, 'auth' => Kinescope::token($user, 'l'.$lecture->id), 'token' => $session->token, ...$extra()];
        }

        if ($lecture->hls_status !== 'ready') {
            // المحاضر يعاين النسخة الأصلية ريثما يكتمل التشفير؛ الطالب ينتظر النسخة المحمية فقط
            return $manager
                ? ['mode' => 'preview', 'status' => $lecture->hls_status, 'url' => URL::temporarySignedRoute('media.video', now()->addMinutes(30), ['lecture' => $lecture->id, 'u' => $user->id])]
                : ['mode' => 'processing'];
        }

        $session = Playback::start($request, $user, $lecture);

        return [
            'mode' => 'hls',
            'token' => $session->token,
            'playlist' => "/api/hls/{$session->token}/index.m3u8",
            'heartbeat' => (int) config('platform.video.heartbeat_seconds', 20),
            'watermark' => ['name' => $user->name, 'email' => $user->email, 'code' => Playback::code($user)],
            // أدوات المطوّر تُراقب للطلاب فقط
            'guard' => ! $manager,
        ];
    }

    public function playlist(Request $request, string $token)
    {
        $session = Playback::resolve($request, $token);
        $meta = Hls::meta($session->lecture);
        abort_unless($meta, 404);

        $target = (int) ceil(max(array_column($meta['segments'], 'd')));
        $lines = ['#EXTM3U', '#EXT-X-VERSION:3', "#EXT-X-TARGETDURATION:$target", '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD'];
        foreach ($meta['segments'] as $i => $s) {
            $lines[] = "#EXT-X-KEY:METHOD=AES-128,URI=\"/api/hls/$token/k/{$s['k']}\",IV=0x{$s['iv']}";
            $lines[] = sprintf('#EXTINF:%.3f,', $s['d']);
            $lines[] = "/api/hls/$token/s/$i";
        }
        $lines[] = '#EXT-X-ENDLIST';

        return response(implode("\n", $lines)."\n", 200, ['Content-Type' => 'application/vnd.apple.mpegurl', ...self::NO_CACHE]);
    }

    public function segment(Request $request, string $token, int $n)
    {
        $session = Playback::resolve($request, $token);
        $meta = Hls::meta($session->lecture);
        abort_unless($meta && isset($meta['segments'][$n]), 404);
        Playback::countSegment($session, (float) $meta['target']);

        $path = sprintf('%s/%05d.bin', $session->lecture->hls_path, $n);
        abort_unless(Storage::disk('local')->exists($path), 404);

        return response()->file(Storage::disk('local')->path($path), ['Content-Type' => 'video/mp2t', ...self::NO_CACHE]);
    }

    public function key(Request $request, string $token, int $idx)
    {
        $session = Playback::resolve($request, $token);
        $meta = Hls::meta($session->lecture);
        abort_unless($meta, 404);
        Playback::countKey($session, $meta);
        $key = Hls::key($session->lecture, $meta['version'], $idx);
        abort_unless($key, 404);

        return response($key, 200, ['Content-Type' => 'application/octet-stream', ...self::NO_CACHE]);
    }

    /** نبض المشغّل: يُبقي الجلسة سارية ويحفظ الموضع؛ يُنهيها إن فُتحت أدوات المطوّر */
    public function ping(Request $request, string $token)
    {
        $session = Playback::resolve($request, $token);
        $data = $request->validate(['position' => ['nullable', 'integer', 'min:0'], 'devtools' => ['boolean']]);
        if ($request->boolean('devtools')) {
            $session->update(['ended_at' => now(), 'end_reason' => 'devtools']);
            abort(409, __('أُوقف الفيديو لأن أدوات المطوّر مفتوحة'));
        }
        $session->update(['last_seen_at' => now(), 'position_seconds' => $data['position'] ?? $session->position_seconds]);

        return ['active' => true];
    }

    /** محاولة تصوير شاشة (اختصار تصوير معروف): تُسجَّل وتُبلغ الإدارة مرة كل 10 دقائق للجلسة */
    public function capture(Request $request, string $token)
    {
        $session = PlaybackSession::where('token', $token)->where('user_id', $request->user()->id)->with('lecture')->firstOrFail();
        $data = $request->validate(['shortcut' => ['nullable', 'string', 'max:40']]);
        if (Access::manages($request->user(), $session->lecture->course)) {
            return ['logged' => false];
        }
        $session->increment('capture_attempts');
        if (\Illuminate\Support\Facades\Cache::add("video-capture:{$session->id}", 1, now()->addMinutes(10))) {
            \App\Services\Notify::send(\App\Services\Notify::admins(), 'video_capture', [
                'name' => $request->user()->name, 'lecture' => $session->lecture->title, 'shortcut' => $data['shortcut'] ?? null,
            ], "/admin?tab=playback&user={$session->user_id}");
        }

        return ['logged' => true];
    }

    public function stop(Request $request, string $token)
    {
        PlaybackSession::where('token', $token)->where('user_id', $request->user()->id)->whereNull('ended_at')->update(['ended_at' => now(), 'end_reason' => 'closed']);

        return ['ok' => true];
    }

    // ---------- الإدارة ----------
    public function index(Request $request)
    {
        $sessions = PlaybackSession::with('user:id,name,email', 'lecture:id,title,course_id', 'lecture.course:id,title', 'device:id,type,name')
            ->when($request->boolean('flagged'), fn ($q) => $q->where(fn ($w) => $w->whereNotNull('flagged_at')->orWhere('capture_attempts', '>', 0)))
            ->when($request->integer('user'), fn ($q, $u) => $q->where('user_id', $u))
            ->latest()->limit(300)->get();

        return [
            'sessions' => $sessions->map(fn ($s) => [
                ...$s->only(['id', 'ip', 'country', 'user_agent', 'segments_served', 'keys_served', 'capture_attempts', 'position_seconds', 'end_reason', 'created_at', 'last_seen_at', 'ended_at', 'flagged_at']),
                'live' => $s->isLive(), 'user' => $s->user, 'lecture' => $s->lecture?->title, 'course' => $s->lecture?->course?->title, 'device' => $s->device,
            ]),
            'stats' => [
                'live' => PlaybackSession::live()->count(),
                'today' => PlaybackSession::where('created_at', '>', now()->startOfDay())->count(),
                'flagged_week' => PlaybackSession::where('flagged_at', '>', now()->subWeek())->count(),
                'captures_week' => (int) PlaybackSession::where('created_at', '>', now()->subWeek())->sum('capture_attempts'),
                'viewers_week' => PlaybackSession::where('created_at', '>', now()->subWeek())->distinct()->count('user_id'),
            ],
            'pipeline' => [
                'ffmpeg' => Hls::available(),
                'ready' => Lecture::withoutGlobalScope('public')->where('hls_status', 'ready')->count(),
                'waiting' => Lecture::withoutGlobalScope('public')->whereNotNull('video_path')->where(fn ($q) => $q->whereNull('hls_status')->orWhereIn('hls_status', ['pending', 'processing']))->count(),
                'failed' => Lecture::withoutGlobalScope('public')->where('hls_status', 'failed')->count(),
                'provider' => config('platform.video.provider'),
                'kinescope' => Kinescope::configured() ? [
                    'ready' => Lecture::withoutGlobalScope('public')->where('kinescope_status', 'ready')->count(),
                    'waiting' => Lecture::withoutGlobalScope('public')->where('kinescope_status', 'processing')->count(),
                    'failed' => Lecture::withoutGlobalScope('public')->where('kinescope_status', 'failed')->count(),
                    'missing' => Lecture::withoutGlobalScope('public')->whereNotNull('video_path')->whereNull('kinescope_id')->count(),
                    'webhook_url' => Kinescope::webhookUrl(),
                ] : null,
            ],
        ];
    }

    /** كشف المسرّب: رمز العلامة المائية الظاهر في فيديو مسرّب → صاحب الحساب */
    public function lookup(Request $request)
    {
        $user = Playback::decode((string) $request->validate(['code' => ['required', 'string', 'max:40']])['code']);
        abort_unless($user, 404, __('الرمز غير صحيح أو لا يخص أي طالب'));

        return [
            'user' => [...$user->only(['id', 'name', 'email', 'is_active', 'created_at']), 'avatar_url' => $user->avatar_url],
            'sessions' => PlaybackSession::where('user_id', $user->id)->count(),
            'flags' => PlaybackSession::where('user_id', $user->id)->whereNotNull('flagged_at')->count(),
        ];
    }

    /** رفع كل الفيديوهات الحالية التي لم تُرفع بعد إلى Kinescope (في الخلفية) */
    public function kinescopeImport()
    {
        abort_unless(Kinescope::configured(), 422, __('Kinescope غير مفعّل على السيرفر.'));
        Hls::artisan('app:kinescope-sync --import');

        return ['output' => __('بدأ الرفع في الخلفية. حدّث الصفحة بعد دقائق لمتابعة الحالة.')];
    }

    /** يربط مشروع Kinescope بخادم التفويض عندنا (لا يُفك تشفير فيديو إلا لمن له حق المشاهدة) */
    public function kinescopeConnect()
    {
        abort_unless(Kinescope::configured(), 422, __('Kinescope غير مفعّل على السيرفر.'));
        try {
            return Kinescope::connectAuthBackend();
        } catch (\Throwable $e) {
            abort(502, $e->getMessage());
        }
    }

    public function endSession(PlaybackSession $session)
    {
        $session->update(['ended_at' => now(), 'end_reason' => 'admin']);

        return ['ok' => true];
    }
}
