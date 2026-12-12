<?php

namespace App\Services\Video;

use App\Models\Lecture;
use App\Models\PlaybackSession;
use App\Models\User;
use App\Services\Access;
use App\Services\DeviceGuard;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * جلسات المشاهدة المحمية:
 * - تشغيل واحد فقط لكل حساب في نفس الوقت (الجلسة الجديدة تُنهي السابقة).
 * - رصد التنزيل الجماعي: طلب الأجزاء أسرع بكثير من التشغيل الطبيعي يُنهي الجلسة ويُبلغ الإدارة.
 * - تنبيه عند المشاهدة من عناوين IP كثيرة خلال ساعة.
 * - رمز علامة مائية فريد لكل طالب لكشف مصدر أي تسريب.
 */
class Playback
{
    /** رمز قصير يظهر في العلامة المائية: رقم الطالب بأساس 36 + بصمة من مفتاح التطبيق */
    public static function code(User $user): string
    {
        $id = strtoupper(base_convert((string) $user->id, 10, 36));

        return 'AM-'.$id.'-'.self::checksum($id);
    }

    private static function checksum(string $id): string
    {
        return strtoupper(substr(hash_hmac('sha256', $id, (string) config('app.key')), 0, 4));
    }

    /** يعيد الطالب صاحب رمز العلامة المائية (أو null إن كان الرمز مزوراً) */
    public static function decode(string $code): ?User
    {
        if (! preg_match('/^AM-([0-9A-Z]+)-([0-9A-F]{4})$/', strtoupper(trim($code)), $m) || ! hash_equals(self::checksum($m[1]), $m[2])) {
            return null;
        }

        return User::find((int) base_convert($m[1], 36, 10));
    }

    public static function start(Request $request, User $user, Lecture $lecture): PlaybackSession
    {
        // تشغيل واحد لكل حساب: أي جلسة أخرى سارية تنتهي فوراً
        PlaybackSession::where('user_id', $user->id)->whereNull('ended_at')
            ->update(['ended_at' => now(), 'end_reason' => 'other_device']);

        $session = PlaybackSession::create([
            'token' => Str::random(48),
            'user_id' => $user->id,
            'lecture_id' => $lecture->id,
            'device_id' => DeviceGuard::applies($user) ? $user->devices()->where('token_hash', hash('sha256', (string) $request->cookie(DeviceGuard::COOKIE)))->value('id') : null,
            'ip' => $request->ip(),
            'country' => self::country($request),
            'user_agent' => Str::limit((string) $request->userAgent(), 250, ''),
            'last_seen_at' => now(),
        ]);
        self::checkIps($user);

        return $session;
    }

    /** دولة الزائر من ترويسة Cloudflare إن كان الموقع خلفها */
    private static function country(Request $request): ?string
    {
        $c = strtoupper((string) $request->header('CF-IPCountry'));

        return preg_match('/^[A-Z]{2}$/', $c) && $c !== 'XX' ? $c : null;
    }

    /** الجلسة السارية لصاحبها فقط؛ غير ذلك 403 */
    public static function resolve(Request $request, string $token): PlaybackSession
    {
        $session = PlaybackSession::where('token', $token)->with('lecture')->first();
        abort_unless($session && $session->user_id === $request->user()?->id, 403);
        abort_unless($session->isLive(), 409, $session->end_reason === 'other_device' ? __('تم تشغيل الفيديو على جهاز آخر') : __('انتهت جلسة المشاهدة'));
        abort_unless(Access::lecture($request->user(), $session->lecture), 402);

        return $session;
    }

    /**
     * رصد التنزيل الجماعي: المشغّل الطبيعي يطلب الأجزاء بسرعة قريبة من التشغيل (مع مخزون محدود مسبقاً)،
     * أما برامج التنزيل فتسحب الفيديو كله خلال ثوانٍ.
     */
    public static function allowed(PlaybackSession $session, float $segmentSeconds): int
    {
        $cfg = config('platform.video');
        $elapsed = max(0, $session->created_at->diffInSeconds(now(), true));

        return (int) $cfg['slack_segments'] + (int) ceil(($elapsed + $cfg['lookahead_seconds']) * $cfg['max_speed'] / max(1, $segmentSeconds));
    }

    public static function countSegment(PlaybackSession $session, float $segmentSeconds): void
    {
        $session->increment('segments_served');
        if ($session->segments_served > self::allowed($session, $segmentSeconds)) {
            self::flag($session, 'bulk_download');
        }
    }

    public static function countKey(PlaybackSession $session, array $meta): void
    {
        $session->increment('keys_served');
        $perKey = max(1, $meta['per_key'] ?? 5);
        if ($session->keys_served > (int) ceil(self::allowed($session, $meta['target'] ?? 6) / $perKey) + 3) {
            self::flag($session, 'bulk_download');
        }
    }

    public static function flag(PlaybackSession $session, string $reason): never
    {
        $session->update(['ended_at' => now(), 'end_reason' => $reason, 'flagged_at' => now()]);
        $user = $session->user;
        Notify::send(Notify::admins(), 'video_flag', [
            'name' => $user->name, 'lecture' => $session->lecture->title, 'reason' => $reason, 'ip' => $session->ip,
        ], "/admin?tab=playback&user={$user->id}");

        $limit = (int) config('platform.video.suspend_after_flags');
        if ($limit > 0 && ! $user->isAdmin() && PlaybackSession::where('user_id', $user->id)->where('flagged_at', '>', now()->subDay())->count() >= $limit && $user->is_active) {
            $user->update(['is_active' => false]);
            Notify::send(Notify::admins(), 'user_suspended', ['name' => $user->name, 'count' => $limit], "/admin/users/{$user->id}");
        }

        abort(403, __('تم إيقاف المشاهدة: رُصد تنزيل غير مسموح للفيديو'));
    }

    /** تنبيه الإدارة مرة في الساعة إن شوهد الحساب من عناوين IP كثيرة */
    private static function checkIps(User $user): void
    {
        $threshold = (int) config('platform.video.ip_alert_threshold', 3);
        $ips = PlaybackSession::where('user_id', $user->id)->where('created_at', '>', now()->subHour())->distinct()->count('ip');
        if ($ips >= $threshold && Cache::add("video-ip-alert:{$user->id}", 1, now()->addHour())) {
            Notify::send(Notify::admins(), 'video_ip', ['name' => $user->name, 'count' => $ips], "/admin?tab=playback&user={$user->id}");
        }
    }
}
