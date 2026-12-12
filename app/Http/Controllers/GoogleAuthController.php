<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\DeviceGuard;
use App\Services\Mailer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;

/**
 * الدخول والتسجيل بحساب Google: نفس قواعد الدخول العادي
 * (حساب موقوف، حد الأجهزة، رمز التحقق للجهاز الجديد) بعد أن يؤكد Google البريد.
 */
class GoogleAuthController extends Controller
{
    public static function configured(): bool
    {
        return filled(config('services.google.client_id')) && filled(config('services.google.client_secret'));
    }

    public function redirect(Request $request)
    {
        abort_unless(self::configured(), 404);
        // أين يعود بعد الدخول، ولغة الواجهة (لرسائل البريد)
        $from = (string) $request->query('from', '');
        $request->session()->put('google_from', str_starts_with($from, '/') && ! str_starts_with($from, '//') ? $from : null);
        $request->session()->put('google_lang', $request->query('lang') === 'ar' ? 'ar' : 'en');

        return Socialite::driver('google')->scopes(['openid', 'email', 'profile'])->with(['prompt' => 'select_account'])->redirect();
    }

    public function callback(Request $request)
    {
        abort_unless(self::configured(), 404);
        $fail = fn (string $reason) => redirect('/login?google='.$reason);
        if ($request->query('error')) {
            return $fail('cancelled');
        }
        try {
            $g = Socialite::driver('google')->user();
        } catch (\Throwable $e) {
            Log::warning('Google login failed: '.$e->getMessage());

            return $fail('failed');
        }
        $email = mb_strtolower(trim((string) $g->getEmail()));
        if (! $email || ! ($g->user['email_verified'] ?? $g->user['verified_email'] ?? false)) {
            return $fail('unverified');
        }

        $locale = $request->session()->pull('google_lang', 'en');
        app()->setLocale($locale);
        $user = User::where('google_id', $g->getId())->first() ?? User::where('email', $email)->first();
        if (! $user) {
            // حساب جديد: البريد مؤكَّد من Google، والموافقة على الشروط تمت بالضغط على «المتابعة باستخدام Google»
            $user = User::create([
                'name' => Str::limit($g->getName() ?: Str::before($email, '@'), 120, ''),
                'email' => $email,
                'password' => Str::password(32),
                'role' => 'student',
                'is_active' => true,
                'locale' => $locale,
                'terms_accepted_at' => now(),
            ]);
            $user->forceFill(['google_id' => $g->getId(), 'email_verified_at' => now()])->save();
            Mailer::send($user, 'welcome', 'أهلاً بك في :name', ['name' => config('platform.name')]);
        } elseif (! $user->google_id) {
            $user->forceFill(['google_id' => $g->getId(), 'email_verified_at' => $user->email_verified_at ?? now()])->save();
        }
        if (! $user->is_active) {
            return $fail('inactive');
        }
        if ($user->locale !== $locale) {
            $user->forceFill(['locale' => $locale])->save();
        }

        $to = $request->session()->pull('google_from') ?: \App\Http\Controllers\Api\AuthController::homePath($user);
        if (! DeviceGuard::applies($user)) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return redirect($to);
        }
        [$device, $token] = DeviceGuard::resolveOrRegister($request, $user);
        $cookie = DeviceGuard::cookie($token);
        if ($device->isVerified()) {
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return redirect($to)->withCookie($cookie);
        }
        // جهاز جديد: رمز تحقق بالبريد كالدخول العادي، وتكمله صفحة الدخول
        DeviceGuard::sendOtp($device, $user);
        $request->session()->put('otp_pending', ['user' => $user->id, 'device' => $device->id, 'first' => \App\Http\Controllers\Api\AuthController::firstDevice($device)]);
        $request->session()->put('google_after_otp', $to);

        return redirect('/login?google=otp')->withCookie($cookie);
    }
}
