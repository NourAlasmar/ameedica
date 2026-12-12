<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** تسجيل بصمة ثم الدخول بها، بمصادِق برمجي (مفتاح EC P-256) بدل جهاز حقيقي */
class PasskeyTest extends TestCase
{
    use RefreshDatabase;

    private const ORIGIN = 'http://localhost:8000';

    private static function b64(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }

    private static function unb64(string $v): string
    {
        return base64_decode(strtr($v, '-_', '+/'));
    }

    private static function bytes(string $b): string
    {
        $n = strlen($b);

        return ($n < 24 ? chr(0x40 + $n) : ($n < 256 ? "\x58".chr($n) : "\x59".pack('n', $n))).$b;
    }

    private static function text(string $s): string
    {
        return chr(0x60 + strlen($s)).$s;
    }

    private function headers(): array
    {
        return ['Origin' => self::ORIGIN, 'Referer' => self::ORIGIN.'/'];
    }

    public function test_register_then_login_with_passkey(): void
    {
        config(['app.url' => self::ORIGIN]);
        $user = User::factory()->create(['is_active' => true]);
        $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC, 'private_key_bits' => 384]);
        $ec = openssl_pkey_get_details($key)['ec'];
        $credId = random_bytes(16);
        $rpHash = hash('sha256', 'localhost', true);

        // ---- التسجيل
        $opts = $this->actingAs($user)->withHeaders($this->headers())->postJson('/api/profile/passkeys/options')->assertOk()->json();
        $this->assertSame('localhost', $opts['rp']['id']);
        $cose = "\xA5\x01\x02\x03\x26\x20\x01\x21".self::bytes(str_pad($ec['x'], 32, "\0", STR_PAD_LEFT))."\x22".self::bytes(str_pad($ec['y'], 32, "\0", STR_PAD_LEFT));
        $authData = $rpHash."\x4D".pack('N', 0).str_repeat("\0", 16).pack('n', 16).$credId.$cose;
        $att = "\xA3".self::text('fmt').self::text('none').self::text('attStmt')."\xA0".self::text('authData').self::bytes($authData);
        $client = json_encode(['type' => 'webauthn.create', 'challenge' => $opts['challenge'], 'origin' => self::ORIGIN]);
        $this->postJson('/api/profile/passkeys', ['id' => self::b64($credId), 'response' => ['clientDataJSON' => self::b64($client), 'attestationObject' => self::b64($att)]])
            ->assertOk()->assertJsonPath('passkey.synced', true);
        $this->getJson('/api/profile/passkeys')->assertJsonCount(1, 'passkeys');
        $this->getJson('/api/me')->assertJsonPath('user.has_passkey', true);

        // ---- الدخول كزائر
        $this->app['auth']->forgetGuards();
        auth()->guard('web')->logout();
        $opts = $this->withHeaders($this->headers())->postJson('/api/auth/passkeys/login/options')->assertOk()->json();
        $client = json_encode(['type' => 'webauthn.get', 'challenge' => $opts['challenge'], 'origin' => self::ORIGIN]);
        $authData = $rpHash."\x05".pack('N', 1);
        openssl_sign($authData.hash('sha256', $client, true), $sig, $key, OPENSSL_ALGO_SHA256);
        $body = ['id' => self::b64($credId), 'response' => ['clientDataJSON' => self::b64($client), 'authenticatorData' => self::b64($authData), 'signature' => self::b64($sig)]];
        $this->postJson('/api/auth/passkeys/login', $body)->assertOk()->assertJsonPath('user.email', $user->email);
        $this->assertSame(1, $user->passkeys()->first()->sign_count);

        // إعادة استخدام نفس الرد مرفوضة (التحدي يُستهلك مرة واحدة)
        $this->postJson('/api/auth/passkeys/login', $body)->assertStatus(422);

        // توقيع مزوّر مرفوض
        $opts = $this->postJson('/api/auth/passkeys/login/options')->json();
        $client = json_encode(['type' => 'webauthn.get', 'challenge' => $opts['challenge'], 'origin' => self::ORIGIN]);
        $body['response']['clientDataJSON'] = self::b64($client);
        $body['response']['authenticatorData'] = self::b64($rpHash."\x05".pack('N', 2));
        $this->postJson('/api/auth/passkeys/login', $body)->assertStatus(422);
    }
}
