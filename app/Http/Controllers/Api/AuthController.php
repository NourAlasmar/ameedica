<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\DeviceRequest;
use App\Models\User;
use App\Services\Achievements;
use App\Services\DeviceGuard;
use App\Services\Mailer;
use Illuminate\Support\Facades\Password as PasswordBroker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public static function payload(?User $user): ?array
    {
        if (! $user) {
            return null;
        }

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'role_name' => $user->isStaff() ? $user->staffRole?->name : null,
            'permissions' => $user->permissions(),
            'headline' => $user->headline,
            'avatar_url' => $user->avatar_url,
            'member_since' => $user->created_at,
            'achievements' => Achievements::applies($user) ? Achievements::summary($user) : null,
            'live' => $user->hasLive(),
            'has_passkey' => $user->passkeys()->exists(),
            'trial' => \App\Services\TrialService::payload($user),
            'subscriptions' => $user->activeSubscriptions()->map(fn ($s) => [
                'id' => $s->id, 'type' => $s->type, 'course_id' => $s->course_id, 'course' => $s->course?->title, 'plan' => $s->plan?->name,
                'ends_at' => $s->ends_at->toIso8601String(), 'lifetime' => $s->lifetime,
            ]),
        ];
    }

    public function me(Request $request)
    {
        $user = auth('sanctum')->user();
        // الطالب على جهاز غير موثّق أو انتهت مدة جلسته يُعامل كزائر
        if (DeviceGuard::applies($user) && ! DeviceGuard::isVerified($request, $user)) {
            Auth::guard('web')->logout();
            $user = null;
        }

        return ['user' => self::payload($user)];
    }

    /**
     * يبدأ التحقق بالجهاز للطالب: يسجّل الجهاز إن كانت خانة نوعه شاغرة، ثم يدخله مباشرة
     * إن كانت جلسة الجهاز سارية، أو يرسل رمز OTP إلى بريده.
     */
    private function enter(Request $request, User $user)
    {
        // لغة الواجهة الحالية تصبح لغة رسائل البريد لهذا المستخدم
        if ($user->locale !== app()->getLocale()) {
            $user->forceFill(['locale' => app()->getLocale()])->save();
        }
        if (! DeviceGuard::applies($user)) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return response()->json(['user' => self::payload($user)]);
        }

        [$device, $token] = DeviceGuard::resolveOrRegister($request, $user);
        $cookie = DeviceGuard::cookie($token);

        if ($device->isVerified()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return response()->json(['user' => self::payload($user)])->cookie($cookie);
        }

        $code = DeviceGuard::sendOtp($device, $user);
        $request->session()->put('otp_pending', ['user' => $user->id, 'device' => $device->id, 'first' => self::firstDevice($device)]);

        return response()->json($this->otpPayload($user, $code, self::firstDevice($device)))->cookie($cookie);
    }

    /** أول تسجيل لهذا الجهاز ولم يُعتمد بعد: نُعلم الطالب أنه سيصبح جهازه المسموح */
    public static function firstDevice(Device $device): bool
    {
        return $device->last_seen_at === null && $device->verified_until === null;
    }

    private function otpPayload(User $user, string $code, bool $first = false): array
    {
        [$local, $domain] = explode('@', $user->email, 2);

        return [
            'otp_required' => true,
            'first_device' => $first,
            'device_limit' => DeviceGuard::limit($user),
            'email' => mb_substr($local, 0, 2).str_repeat('•', max(mb_strlen($local) - 2, 2)).'@'.$domain,
            // للتجربة المحلية فقط عندما لا يوجد خادم بريد حقيقي: يُعرض الرمز في الواجهة
            'debug_code' => app()->isLocal() && in_array(config('mail.default'), ['log', 'array']) ? $code : null,
        ];
    }

    private function pending(Request $request): array
    {
        $pending = $request->session()->get('otp_pending');
        $user = $pending ? User::find($pending['user']) : null;
        $device = $user ? $user->devices()->find($pending['device']) : null;
        abort_unless($user && $device && $user->is_active, 422, __('انتهت مهلة التحقق. سجّل الدخول من جديد.'));

        return [$user, $device];
    }

    /** الصفحة الأولى بعد الدخول حسب الدور (مثل homeFor في الواجهة) */
    public static function homePath(User $user): string
    {
        if ($user->isStaff()) {
            return array_diff($user->permissions(), ['content']) ? '/admin' : '/instructor';
        }

        return ['admin' => '/admin', 'instructor' => '/instructor'][$user->role] ?? '/dashboard';
    }

    /** حالة رمز التحقق المعلّق (بعد الدخول بـ Google من جهاز جديد): تعرضها صفحة الدخول لإكمال التحقق */
    public function otpState(Request $request)
    {
        $pending = $request->session()->get('otp_pending');
        $user = $pending ? User::find($pending['user']) : null;
        abort_unless($user, 404);

        return [...$this->otpPayload($user, '', (bool) ($pending['first'] ?? false)), 'debug_code' => null, 'after' => $request->session()->get('google_after_otp')];
    }

    public function verifyOtp(Request $request)
    {
        $code = $request->validate(['code' => ['required', 'digits:6']])['code'];
        [$user, $device] = $this->pending($request);

        abort_unless(DeviceGuard::verifyOtp($device, $code), 422, __('رمز التحقق غير صحيح أو منتهي الصلاحية'));

        $request->session()->forget('otp_pending');
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return ['user' => self::payload($user)];
    }

    public function resendOtp(Request $request)
    {
        [$user, $device] = $this->pending($request);
        abort_if($device->otp_sent_at?->gt(now()->subSeconds(60)), 422, __('انتظر دقيقة قبل طلب رمز جديد.'));

        return $this->otpPayload($user, DeviceGuard::sendOtp($device, $user), self::firstDevice($device));
    }

    /** نسيت كلمة المرور: يرسل رابط التعيين إن كان البريد مسجلاً (نفس الرد دائماً حتى لا يُكشف وجود الحساب) */
    public function forgotPassword(Request $request)
    {
        $email = mb_strtolower($request->validate(['email' => ['required', 'email', 'max:190']])['email']);
        $user = User::where('email', $email)->where('is_active', true)->first();
        if ($user) {
            $token = PasswordBroker::broker()->createToken($user);
            $url = rtrim(config('app.url'), '/').'/reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]);
            Mailer::send($user, 'reset', 'إعادة تعيين كلمة المرور', [], ['url' => $url], critical: true);
        }

        return ['message' => __('إن كان البريد مسجلاً لدينا فستصلك رسالة فيها رابط تعيين كلمة مرور جديدة خلال دقائق.')];
    }

    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);
        $status = PasswordBroker::broker()->reset(
            ['email' => mb_strtolower($data['email']), 'token' => $data['token'], 'password' => $data['password'], 'password_confirmation' => $request->password_confirmation],
            fn (User $user, string $password) => $user->forceFill(['password' => $password])->save(),
        );
        abort_unless($status === PasswordBroker::PASSWORD_RESET, 422, __('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.'));

        return ['message' => __('تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.')];
    }

    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]+$/'],
            'password' => ['required', 'confirmed', Password::min(8)],
            'terms' => ['accepted'],
            'role' => ['nullable', 'in:student,instructor'],
        ]);

        $isInstructor = ($data['role'] ?? 'student') === 'instructor';
        $user = User::create([
            'name' => $data['name'],
            'email' => mb_strtolower($data['email']),
            'phone' => filled($data['phone'] ?? null) ? trim($data['phone']) : null,
            'terms_accepted_at' => now(),
            'password' => $data['password'],
            'role' => $isInstructor ? 'instructor' : 'student',
            'is_active' => ! $isInstructor, // حسابات المحاضرين تحتاج موافقة الإدارة
            'locale' => app()->getLocale(),
        ]);
        Mailer::send($user, 'welcome', 'أهلاً بك في :name', ['name' => config('platform.name')]);

        if ($isInstructor) {
            return ['pending' => true, 'message' => __('تم استلام طلبك. سيُفعَّل حساب المحاضر بعد مراجعة الإدارة.')];
        }

        return $this->enter($request, $user);
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);
        $key = 'login:'.mb_strtolower($data['email']).'|'.$request->ip();

        abort_if(RateLimiter::tooManyAttempts($key, 8), 429, __('محاولات كثيرة. حاول بعد قليل.'));

        $user = User::where('email', mb_strtolower($data['email']))->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            RateLimiter::hit($key, 600);
            abort(422, __('البريد الإلكتروني أو كلمة المرور غير صحيحة'));
        }
        abort_unless($user->is_active, 403, __('الحساب غير مفعّل. تواصل مع الإدارة.'));
        RateLimiter::clear($key);

        return $this->enter($request, $user);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return ['ok' => true];
    }

    /** طلب استبدال جهاز من داخل الحساب */
    public function requestReplacement(Request $request, Device $device)
    {
        abort_unless($device->user_id === $request->user()->id, 404);
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:500']])['reason'] ?? null;
        DeviceGuard::requestReplacement($device, $reason);

        return ['ok' => true];
    }

    /** طلب استبدال من شاشة الدخول بعد رفض جهاز جديد (كلمة المرور تم التحقق منها في محاولة الدخول) */
    public function requestFromLogin(Request $request)
    {
        $block = $request->session()->get('device_block');
        abort_unless($block, 422, __('سجّل الدخول أولاً ثم أعد المحاولة.'));
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:500']])['reason'] ?? null;

        // يُستبدل الجهاز الأقدم استخداماً
        $device = Device::where('user_id', $block['user'])->orderBy('last_seen_at')->firstOrFail();
        DeviceGuard::requestReplacement($device, $reason);
        $request->session()->forget('device_block');

        return ['message' => __('تم إرسال طلبك للإدارة. ستتمكن من الدخول بهذا الجهاز فور الموافقة.')];
    }

    public function devices(Request $request)
    {
        $current = DeviceGuard::current($request, $request->user());

        return [
            'session_hours' => DeviceGuard::sessionHours(),
            'limit' => DeviceGuard::limit($request->user()),
            'devices' => $request->user()->devices()->oldest()->get()
                ->map(fn ($d) => [
                    ...$d->only(['id', 'type', 'name', 'last_seen_at', 'verified_until', 'created_at']), 'current' => $d->id === $current?->id,
                    'replacement_pending' => DeviceRequest::where('device_id', $d->id)->where('status', 'pending')->exists(),
                ]),
        ];
    }
}
