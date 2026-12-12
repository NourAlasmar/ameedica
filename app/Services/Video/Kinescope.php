<?php

namespace App\Services\Video;

use App\Models\Lecture;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Kinescope: استضافة وبث مع DRM (Widevine L1 + FairPlay) يمنع التنزيل وتصوير الشاشة على الآيفون وأندرويد.
 * - الرفع: Kinescope يسحب الملف (بعد الضغط) من سيرفرنا عبر رابط موقّع مؤقت.
 * - التشغيل: مشغّل Kinescope مع علامة مائية باسم الطالب ورمز تفويض موقّع (drmauthtoken).
 * - التفويض: قبل إصدار مفتاح فك التشفير يسأل Kinescope سيرفرنا (authorize) إن كان لهذا الطالب حق المشاهدة.
 */
class Kinescope
{
    private const API = 'https://api.kinescope.io';

    private const UPLOADER = 'https://uploader.kinescope.io';

    public static function configured(): bool
    {
        return filled(config('services.kinescope.api_token')) && filled(config('services.kinescope.project_id'));
    }

    public static function enabled(): bool
    {
        return config('platform.video.provider') === 'kinescope' && self::configured();
    }

    private static function http()
    {
        return Http::withToken((string) config('services.kinescope.api_token'))->acceptJson()->timeout(30)
            ->retry(2, 500, fn ($e) => $e instanceof \Illuminate\Http\Client\ConnectionException, throw: false);
    }

    // ---------- الفيديوهات ----------

    public static function import(Lecture $lecture): void
    {
        $source = URL::temporarySignedRoute('media.source', now()->addHours(12), ['lecture' => $lecture->id]);
        $title = Str::limit(($lecture->course?->title ? $lecture->course->title.' — ' : '').$lecture->title, 180, '');
        $res = self::http()->withHeaders([
            'X-Parent-ID' => config('services.kinescope.project_id'),
            // الترويسات لا تقبل إلا ASCII: نرمّز العنوان العربي
            'X-Video-Title' => rawurlencode($title),
            'X-Video-URL' => $source,
        ])->post(self::UPLOADER.'/v2/video');
        $id = $res->json('data.id');
        if (! $res->successful() || ! $id) {
            $lecture->update(['kinescope_status' => 'failed', 'kinescope_error' => Str::limit('upload '.$res->status().': '.$res->body(), 900)]);
            throw new RuntimeException('Kinescope import failed: '.$res->status());
        }
        $lecture->update(['kinescope_id' => $id, 'kinescope_status' => 'processing', 'kinescope_error' => null]);
        // العنوان الحقيقي بالعربية بعد الإنشاء
        self::http()->asJson()->patch(self::API."/v1/videos/$id", ['title' => $title]);
    }

    public static function refresh(Lecture $lecture): string
    {
        if (! $lecture->kinescope_id) {
            return 'none';
        }
        $res = self::http()->get(self::API.'/v1/videos/'.$lecture->kinescope_id);
        if (! $res->successful()) {
            return $lecture->kinescope_status ?? 'processing';
        }
        $raw = (string) $res->json('data.status');
        $status = match ($raw) {
            'done' => 'ready',
            'error', 'aborted' => 'failed',
            default => 'processing',
        };
        $update = ['kinescope_status' => $status, 'kinescope_play' => $res->json('data.play_link') ?: $lecture->kinescope_play];
        $length = (float) $res->json('data.duration');
        if ($status === 'ready' && $length > 0 && ! $lecture->duration_minutes) {
            $update['duration_minutes'] = max(1, (int) round($length / 60));
        }
        if ($status === 'failed') {
            $update['kinescope_error'] = 'Kinescope status: '.$raw;
        }
        $lecture->update($update);

        return $status;
    }

    public static function delete(?string $id): void
    {
        if ($id && self::configured()) {
            self::http()->delete(self::API."/v1/videos/$id");
        }
    }

    // ---------- رمز التفويض ----------

    /** رمز موقّع يُمرَّر للمشغّل (drmauthtoken) ويعود إلينا كما هو في طلب التفويض: المستخدم + نطاق المشاهدة + الانتهاء */
    public static function token(User $user, string $scope): string
    {
        $payload = $user->id.'.'.$scope.'.'.now()->addHours(12)->timestamp;

        return $payload.'.'.self::sign($payload);
    }

    /** @return array{user: User, scope: string}|null */
    public static function verify(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 4) {
            return null;
        }
        [$uid, $scope, $exp, $sig] = $parts;
        if (! hash_equals(self::sign("$uid.$scope.$exp"), $sig) || (int) $exp < time()) {
            return null;
        }
        $user = User::find((int) $uid);

        return $user && $user->is_active !== false ? ['user' => $user, 'scope' => $scope] : null;
    }

    private static function sign(string $payload): string
    {
        return substr(hash_hmac('sha256', $payload, 'kinescope|'.config('app.key')), 0, 32);
    }

    /** بيانات Basic Auth التي يرسلها Kinescope مع طلب التفويض (مشتقة من مفتاح التطبيق، لا تحتاج إعداداً) */
    public static function authCredentials(): array
    {
        return ['username' => 'ameedica', 'password' => substr(hash_hmac('sha256', 'kinescope-drm-auth', config('app.key')), 0, 40)];
    }

    public static function webhookUrl(): string
    {
        return url('/api/webhooks/kinescope/'.self::webhookToken());
    }

    public static function webhookToken(): string
    {
        return substr(hash_hmac('sha256', 'kinescope-webhook', config('app.key')), 0, 32);
    }

    /** يربط مشروع Kinescope بخادم التفويض عندنا (strict: لا تشغيل إلا بموافقتنا) */
    public static function connectAuthBackend(): array
    {
        $res = self::http()->asJson()->put(self::API.'/v1/drm/auth/'.config('services.kinescope.project_id'), [
            'url' => url('/api/kinescope/authorize'),
            ...self::authCredentials(),
            'strict' => true,
        ]);
        throw_unless($res->successful(), RuntimeException::class, 'Kinescope DRM auth setup failed: '.$res->status().' '.Str::limit($res->body(), 300));

        return ['authorize_url' => url('/api/kinescope/authorize'), 'webhook_url' => self::webhookUrl()];
    }
}
