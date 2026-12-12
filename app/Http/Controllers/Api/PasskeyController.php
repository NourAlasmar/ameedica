<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Passkey;
use App\Models\User;
use App\Services\DeviceGuard;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use lbuchs\WebAuthn\WebAuthn;

/**
 * الدخول بالبصمة/الوجه (WebAuthn / Passkeys).
 * يتحقق الجهاز من البصمة محلياً ويوقّع تحدياً عشوائياً من السيرفر؛ نحتفظ بالمفتاح العام فقط.
 */
class PasskeyController extends Controller
{
    private static function webauthn(): WebAuthn
    {
        // معرّف الموقع = الدومين (ameedica.com)؛ البصمة لا تعمل إلا عليه
        return new WebAuthn(config('platform.name', 'AMEEDICA'), parse_url(config('app.url'), PHP_URL_HOST), ['none'], true);
    }

    private static function b64(string $v): string
    {
        return base64_decode(strtr($v, '-_', '+/').str_repeat('=', (4 - strlen($v) % 4) % 4));
    }

    private static function enc(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }

    /** اسم مفهوم للجهاز من User-Agent: «iPhone · Safari» */
    private static function label(Request $request): string
    {
        $ua = (string) $request->userAgent();
        $device = match (true) {
            str_contains($ua, 'iPhone') => 'iPhone', str_contains($ua, 'iPad') => 'iPad', str_contains($ua, 'Android') => 'Android',
            str_contains($ua, 'Macintosh') => 'Mac', str_contains($ua, 'Windows') => 'Windows', default => __('جهاز'),
        };
        $browser = match (true) {
            str_contains($ua, 'Edg/') => 'Edge', str_contains($ua, 'SamsungBrowser') => 'Samsung Internet', str_contains($ua, 'Firefox') => 'Firefox',
            str_contains($ua, 'CriOS') || str_contains($ua, 'Chrome') => 'Chrome', str_contains($ua, 'Safari') => 'Safari', default => '',
        };

        return trim("$device · $browser", ' ·');
    }

    // ---------- التسجيل (للمستخدم المسجّل) ----------

    public function registerOptions(Request $request)
    {
        $user = $request->user();
        if (! $user->passkey_handle) {
            $user->forceFill(['passkey_handle' => Str::random(32)])->save();
        }
        $exclude = $user->passkeys()->pluck('credential_id')->map(fn ($id) => self::b64($id))->all();
        $w = self::webauthn();
        $args = $w->getCreateArgs($user->passkey_handle, $user->email, $user->name, 120, 'required', 'required', null, $exclude);
        $request->session()->put('passkey_challenge', self::enc($w->getChallenge()->getBinaryString()));

        return response()->json($args->publicKey);
    }

    public function register(Request $request)
    {
        $data = $request->validate(['id' => ['required', 'string'], 'response.clientDataJSON' => ['required', 'string'], 'response.attestationObject' => ['required', 'string']]);
        $challenge = $request->session()->pull('passkey_challenge');
        abort_unless($challenge, 422, __('انتهت صلاحية الطلب. حاول مرة أخرى.'));
        try {
            $r = self::webauthn()->processCreate(self::b64($data['response']['clientDataJSON']), self::b64($data['response']['attestationObject']), self::b64($challenge), true, true, false);
        } catch (\Throwable $e) {
            Log::warning('Passkey register failed: '.$e->getMessage());
            abort(422, __('تعذّر تفعيل البصمة على هذا الجهاز.'));
        }
        $key = $request->user()->passkeys()->create([
            'credential_id' => self::enc($r->credentialId),
            'public_key' => $r->credentialPublicKey,
            'sign_count' => (int) $r->signatureCounter,
            'name' => self::label($request),
            'synced' => (bool) $r->isBackupEligible,
        ]);

        return ['passkey' => $key];
    }

    public function index(Request $request)
    {
        return ['passkeys' => $request->user()->passkeys()->latest()->get(['id', 'name', 'synced', 'last_used_at', 'created_at'])];
    }

    public function destroy(Request $request, Passkey $passkey)
    {
        abort_unless($passkey->user_id === $request->user()->id, 404);
        $passkey->delete();

        return ['ok' => true];
    }

    // ---------- الدخول (للزائر) ----------

    public function loginOptions(Request $request)
    {
        $w = self::webauthn();
        // بلا قائمة مفاتيح: يختار الطالب حسابه من البصمات المحفوظة على جهازه (لا يكتب بريده)
        $args = $w->getGetArgs([], 120, true, true, true, true, true, 'required');
        $request->session()->put('passkey_login_challenge', self::enc($w->getChallenge()->getBinaryString()));

        return response()->json($args->publicKey);
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'id' => ['required', 'string'],
            'response.clientDataJSON' => ['required', 'string'],
            'response.authenticatorData' => ['required', 'string'],
            'response.signature' => ['required', 'string'],
        ]);
        $challenge = $request->session()->pull('passkey_login_challenge');
        abort_unless($challenge, 422, __('انتهت صلاحية الطلب. حاول مرة أخرى.'));
        $key = Passkey::with('user')->where('credential_id', $data['id'])->first();
        abort_unless($key && $key->user, 422, __('هذه البصمة غير مسجّلة. ادخل بكلمة المرور ثم فعّل البصمة من جديد.'));
        $w = self::webauthn();
        try {
            $w->processGet(self::b64($data['response']['clientDataJSON']), self::b64($data['response']['authenticatorData']), self::b64($data['response']['signature']),
                $key->public_key, self::b64($challenge), $key->sign_count ?: null, true);
        } catch (\Throwable $e) {
            Log::warning('Passkey login failed: '.$e->getMessage());
            abort(422, __('تعذّر التحقق من البصمة. حاول مرة أخرى.'));
        }
        $user = $key->user;
        abort_unless($user->is_active, 403, __('الحساب غير مفعّل. تواصل مع الإدارة.'));
        $key->update(['last_used_at' => now(), 'sign_count' => (int) $w->getSignatureCounter()]);
        if ($user->locale !== app()->getLocale()) {
            $user->forceFill(['locale' => app()->getLocale()])->save();
        }

        // حد الأجهزة يبقى كما هو؛ والبصمة تثبت الهوية فلا يُطلب رمز البريد
        $cookie = null;
        if (DeviceGuard::applies($user)) {
            [$device, $token] = DeviceGuard::resolveOrRegister($request, $user);
            $device->update(['verified_until' => now()->addHours(DeviceGuard::sessionHours()), 'last_seen_at' => now()]);
            $cookie = DeviceGuard::cookie($token);
        }
        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $res = response()->json(['user' => AuthController::payload($user)]);

        return $cookie ? $res->cookie($cookie) : $res;
    }
}
