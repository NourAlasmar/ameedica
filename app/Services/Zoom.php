<?php

namespace App\Services;

use App\Models\LiveSession;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Zoom: جلسات Live Course داخل المنصة.
 * - Server-to-Server OAuth: إنشاء الاجتماع وتعديله وحذفه تلقائياً، ورمز المضيف (ZAK).
 * - الحضور يُحسب داخل المنصة (وقت الدخول والدقائق) لأن تقارير Zoom للحسابات المدفوعة فقط.
 * - Meeting SDK: توقيع قصير العمر يسمح للمشغّل داخل الموقع بالدخول للاجتماع (لا رابط يُشارك).
 */
class Zoom
{
    private const API = 'https://api.zoom.us/v2';

    public static function configured(): bool
    {
        $c = config('services.zoom');

        return filled($c['account_id'] ?? null) && filled($c['client_id'] ?? null) && filled($c['client_secret'] ?? null)
            && filled($c['sdk_key'] ?? null) && filled($c['sdk_secret'] ?? null);
    }

    /** رمز الوصول (صالح ساعة؛ نحتفظ به 50 دقيقة) */
    private static function token(): string
    {
        return Cache::remember('zoom:s2s-token', now()->addMinutes(50), function () {
            $c = config('services.zoom');
            $res = Http::asForm()->withBasicAuth($c['client_id'], $c['client_secret'])->timeout(20)
                ->post('https://zoom.us/oauth/token', ['grant_type' => 'account_credentials', 'account_id' => $c['account_id']]);
            throw_unless($res->successful() && $res->json('access_token'), RuntimeException::class, 'Zoom OAuth failed: '.$res->status().' '.Str::limit($res->body(), 200));

            return $res->json('access_token');
        });
    }

    private static function http()
    {
        return Http::withToken(self::token())->acceptJson()->timeout(20)
            ->retry(2, 500, fn ($e) => $e instanceof \Illuminate\Http\Client\ConnectionException, throw: false);
    }

    /** @param LiveSession|\App\Models\GroupSession $s */
    private static function body($s): array
    {
        return [
            'topic' => Str::limit($s->title, 190, ''),
            'type' => 2, // اجتماع مجدول
            'start_time' => $s->starts_at->copy()->utc()->format('Y-m-d\TH:i:s\Z'),
            'duration' => $s->duration_minutes,
            'timezone' => config('platform.timezone', 'UTC'),
            'agenda' => Str::limit((string) $s->description, 1900, ''),
            'settings' => [
                'join_before_host' => false,
                'waiting_room' => false,
                'mute_upon_entry' => true,
                'host_video' => true,
                'participant_video' => true,
                'approval_type' => 2, // بلا تسجيل مسبق
                'auto_recording' => 'none',
            ],
        ];
    }

    /** ينشئ اجتماع Zoom للجلسة أو يحدّث موعده */
    /** @param LiveSession|\App\Models\GroupSession $s */
    public static function sync($s): void
    {
        if ($s->zoom_meeting_id) {
            $res = self::http()->asJson()->patch(self::API."/meetings/{$s->zoom_meeting_id}", self::body($s));
            if ($res->status() !== 404) {
                throw_unless($res->successful(), RuntimeException::class, 'Zoom update failed: '.$res->status().' '.Str::limit($res->body(), 200));

                return;
            }
        }
        $res = self::http()->asJson()->post(self::API.'/users/me/meetings', self::body($s));
        throw_unless($res->successful() && $res->json('id'), RuntimeException::class, 'Zoom create failed: '.$res->status().' '.Str::limit($res->body(), 200));
        $s->forceFill(['zoom_meeting_id' => (string) $res->json('id'), 'zoom_password' => $res->json('password')])->saveQuietly();
    }

    /** يُنهي الاجتماع الجاري فوراً (يخرج كل المشاركين) */
    public static function end(?string $meetingId): void
    {
        if ($meetingId && self::configured()) {
            self::http()->asJson()->put(self::API."/meetings/$meetingId/status", ['action' => 'end']);
        }
    }

    public static function delete(?string $meetingId): void
    {
        if ($meetingId && self::configured()) {
            self::http()->delete(self::API."/meetings/$meetingId");
        }
    }

    /** رمز المضيف: يبدأ المدير الاجتماع من داخل المنصة كمضيف */
    public static function zak(): string
    {
        $res = self::http()->get(self::API.'/users/me/token', ['type' => 'zak']);
        throw_unless($res->successful() && $res->json('token'), RuntimeException::class, 'Zoom ZAK failed: '.$res->status());

        return $res->json('token');
    }

    /** توقيع Meeting SDK (JWT HS256) صالح ساعتين: role 0 = مشارك، 1 = مضيف */
    public static function signature(string $meetingNumber, int $role): string
    {
        $key = config('services.zoom.sdk_key');
        $iat = time() - 30;
        $exp = $iat + 2 * 3600;
        $b64 = fn ($v) => rtrim(strtr(base64_encode(is_string($v) ? $v : json_encode($v)), '+/', '-_'), '=');
        $head = $b64(['alg' => 'HS256', 'typ' => 'JWT']);
        $payload = $b64(['appKey' => $key, 'sdkKey' => $key, 'mn' => $meetingNumber, 'role' => $role, 'iat' => $iat, 'exp' => $exp, 'tokenExp' => $exp]);

        return "$head.$payload.".$b64(hash_hmac('sha256', "$head.$payload", config('services.zoom.sdk_secret'), true));
    }
}
