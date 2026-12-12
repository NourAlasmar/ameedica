<?php

namespace App\Services;

use App\Models\Device;
use App\Models\DeviceRequest;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * سياسة أجهزة الطلاب: جهاز واحد فقط لكل طالب افتراضياً (أول جهاز يدخل منه)، وتغييره بطلب للإدارة،
 * وللإدارة رفع العدد لطالب معيّن. كل جهاز يحتاج تحققاً برمز OTP عبر البريد عند تسجيله ثم كل 48 ساعة.
 *
 * التعرّف على الجهاز: كوكي الجهاز (ونسخة منه في ذاكرة المتصفح تعيده إن مُسح)، فإن ضاع
 * نتعرّف عليه ببصمة العتاد (DevicePrint). عنوان IP لا يدخل في التعرّف، فتغيير الشبكة لا يغيّر الجهاز.
 */
class DeviceGuard
{
    public const COOKIE = 'ameedica_device';

    public const TYPES = ['computer', 'phone', 'tablet'];

    public static function applies(?User $user): bool
    {
        return $user && $user->role === 'student';
    }

    /** عدد الأجهزة المسموح: جهاز واحد افتراضياً ما لم تخصّصه الإدارة لهذا الطالب */
    public static function limit(User $user): int
    {
        return (int) ($user->device_limits['total'] ?? config('platform.device_limit', 1));
    }

    public static function sessionHours(): int
    {
        return (int) config('platform.device_session_hours');
    }

    public static function detectType(Request $request): string
    {
        $ua = (string) $request->userAgent();
        // iPadOS يعرّف نفسه كـ Mac؛ الواجهة ترسل تلميحاً عند وجود شاشة لمس
        if (preg_match('/iPad|Tablet|PlayBook|Silk|Kindle/i', $ua) || (stripos($ua, 'Android') !== false && stripos($ua, 'Mobile') === false)
            || (stripos($ua, 'Macintosh') !== false && ($request->input('device_hint') === 'tablet' || (int) (DevicePrint::raw($request)['p'] ?? 0) > 1))) {
            return 'tablet';
        }

        return preg_match('/Mobi|iPhone|iPod|Windows Phone/i', $ua) ? 'phone' : 'computer';
    }

    public static function describe(Request $request, string $type): string
    {
        $ua = (string) $request->userAgent();
        $os = match (true) {
            $type === 'tablet' && stripos($ua, 'Macintosh') !== false, stripos($ua, 'iPad') !== false => 'iPad',
            stripos($ua, 'iPhone') !== false => 'iPhone',
            stripos($ua, 'Android') !== false => 'Android',
            stripos($ua, 'Windows') !== false => 'Windows',
            stripos($ua, 'Macintosh') !== false => 'Mac',
            stripos($ua, 'Linux') !== false => 'Linux',
            default => 'Device',
        };
        $browser = match (true) {
            stripos($ua, 'Edg/') !== false => 'Edge',
            stripos($ua, 'OPR/') !== false => 'Opera',
            stripos($ua, 'Firefox') !== false => 'Firefox',
            stripos($ua, 'Chrome') !== false || stripos($ua, 'CriOS') !== false => 'Chrome',
            stripos($ua, 'Safari') !== false => 'Safari',
            default => 'Browser',
        };

        return "$os · $browser";
    }

    public static function token(Request $request): ?string
    {
        $token = $request->cookie(self::COOKIE);

        return is_string($token) && strlen($token) === 64 && ctype_alnum($token) ? $token : null;
    }

    /** الجهاز الحالي لهذا المستخدم حسب كوكي الجهاز */
    public static function current(Request $request, User $user): ?Device
    {
        $token = self::token($request);

        return $token ? Device::where('user_id', $user->id)->where('token_hash', hash('sha256', $token))->first() : null;
    }

    /** يحفظ بصمة جديدة للجهاز (حتى 5 بصمات: متصفحات مختلفة أو تغيّر الشاشة الخارجية…) */
    public static function remember(Device $device, array $print): void
    {
        if (! DevicePrint::useful($print)) {
            return;
        }
        $prints = $device->prints ?? [];
        if (in_array($print, $prints)) {
            return;
        }
        // الأحدث يحل محل نسخته شبه المطابقة (المتصفح نفسه)، وتبقى بصمات المتصفحات الأخرى على الجهاز
        $prints = array_values(array_filter($prints, fn ($p) => DevicePrint::score($p, $print) < 0.95));
        $device->update(['prints' => array_slice([$print, ...$prints], 0, 5)]);
    }

    /** يبحث بين أجهزة الطالب عن جهاز تطابق بصمتُه بصمةَ هذا الطلب */
    private static function matchByPrint(User $user, array $print): ?Device
    {
        if (! DevicePrint::useful($print)) {
            return null;
        }
        $best = null;
        $bestScore = 0;
        foreach (Device::where('user_id', $user->id)->whereNotNull('prints')->get() as $device) {
            foreach ($device->prints as $known) {
                $score = DevicePrint::score($known, $print);
                if (DevicePrint::matches($known, $print) && $score > $bestScore) {
                    [$best, $bestScore] = [$device, $score];
                }
            }
        }

        return $best;
    }

    public static function isVerified(Request $request, User $user): bool
    {
        return (bool) self::current($request, $user)?->isVerified();
    }

    /**
     * يعيد جهاز المستخدم الحالي أو يسجّله إن كان لديه مكان لجهاز.
     *  1) بكوكي الجهاز، ما لم تكشف البصمة أن الكوكي منسوخ إلى جهاز آخر (نظام أو نوع مختلف).
     *  2) ببصمة العتاد إن ضاع الكوكي: يبقى الجهاز نفسه برمز جديد (والرمز القديم يتوقف)، ويُطلب رمز البريد مرة.
     *  3) وإلا فهو جهاز جديد: يُسجَّل إن لم يبلغ الطالب حده، وإلا يُرفض مع إمكانية طلب الاستبدال.
     * @return array{0: Device, 1: string} الجهاز ورمز الكوكي
     */
    public static function resolveOrRegister(Request $request, User $user): array
    {
        $type = self::detectType($request);
        $print = DevicePrint::from($request, $type);
        $token = self::token($request);
        $device = $token ? Device::where('user_id', $user->id)->where('token_hash', hash('sha256', $token))->first() : null;
        if ($device && $device->prints && DevicePrint::useful($print) && DevicePrint::conflicts($device->prints[0], $print)) {
            $device = null; // كوكي جهاز آخر
        }
        if ($device) {
            self::remember($device, $print);

            return [$device, $token];
        }

        $token = Str::random(64);
        if ($device = self::matchByPrint($user, $print)) {
            // الجهاز نفسه بعد مسح بيانات المتصفح أو من متصفح آخر عليه: نفس الخانة، ورمز تحقق للتأكيد
            $device->update(['token_hash' => hash('sha256', $token), 'verified_until' => null, 'ip' => $request->ip()]);
            self::remember($device, $print);

            return [$device, $token];
        }

        // محاولات لم تكتمل برمز التحقق لا تحجز مكان الجهاز
        Device::where('user_id', $user->id)->whereNull('verified_until')->whereNull('last_seen_at')->delete();
        if (Device::where('user_id', $user->id)->count() >= self::limit($user)) {
            if ($request->hasSession()) {
                // يسمح للطالب بطلب استبدال جهازه من شاشة الدخول نفسها
                $request->session()->put('device_block', ['user' => $user->id, 'type' => $type]);
            }
            throw new HttpResponseException(response()->json([
                'message' => __('حسابك مربوط بجهاز آخر، والدخول مسموح من جهازك المسجَّل فقط. لتغيير الجهاز اطلب ذلك من الإدارة.'),
                'code' => 'device_limit',
            ], 403));
        }
        $device = Device::create([
            'user_id' => $user->id, 'token_hash' => hash('sha256', $token), 'type' => $type,
            'name' => self::describe($request, $type), 'ip' => $request->ip(),
            'prints' => DevicePrint::useful($print) ? [$print] : null,
        ]);

        return [$device, $token];
    }

    /** ينشئ طلب استبدال لجهاز (طلب واحد معلّق لكل جهاز) */
    public static function requestReplacement(Device $device, ?string $reason): DeviceRequest
    {
        $request = DeviceRequest::firstOrCreate(
            ['user_id' => $device->user_id, 'device_id' => $device->id, 'status' => 'pending'],
            ['type' => $device->type, 'device_name' => $device->name, 'reason' => $reason]
        );
        if ($request->wasRecentlyCreated) {
            Notify::send(Notify::admins(), 'device_request', ['by' => $device->user->name, 'device' => $device->name, 'device_type' => $device->type], '/admin?tab=deviceRequests');
        }

        return $request;
    }

    public static function cookie(string $token): Cookie
    {
        // غير محمي من JavaScript عمداً: الواجهة تحفظ نسخة منه وتعيده إن مُسحت الكوكيز
        return cookie(self::COOKIE, $token, 60 * 24 * 365 * 2, '/', null, null, false, false, 'lax');
    }

    /** يرسل رمز التحقق إلى بريد المستخدم ويعيده (للعرض في البيئة المحلية فقط) */
    public static function sendOtp(Device $device, User $user): string
    {
        $code = (string) random_int(100000, 999999);
        $device->update([
            'otp_hash' => Hash::make($code), 'otp_expires_at' => now()->addMinutes(2),
            'otp_sent_at' => now(), 'otp_attempts' => 0,
        ]);

        Mailer::send($user, 'otp', 'رمز التحقق :code', ['code' => $code], ['code' => $code], critical: true);

        return $code;
    }

    public static function verifyOtp(Device $device, string $code): bool
    {
        if (! $device->otp_hash || ! $device->otp_expires_at?->isFuture() || $device->otp_attempts >= 5) {
            return false;
        }
        if (! Hash::check($code, $device->otp_hash)) {
            $device->increment('otp_attempts');

            return false;
        }
        $device->update([
            'otp_hash' => null, 'otp_expires_at' => null, 'otp_attempts' => 0,
            'verified_until' => now()->addHours(self::sessionHours()), 'last_seen_at' => now(),
        ]);

        return true;
    }
}
