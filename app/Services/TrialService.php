<?php

namespace App\Services;

use App\Models\Lecture;
use App\Models\Quiz;
use App\Models\Setting;
use App\Models\Subscription;
use App\Models\Trial;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * الفترة التجريبية: محاضرات واختبارات يختارها الأدمن (in_trial) لمدة يحددها،
 * دون بيانات دفع، ولا تتحول إلى اشتراك مدفوع. كل إعداداتها من لوحة الإدارة (Setting «trial»).
 */
class TrialService
{
    /** @var array<int, ?Trial> */
    private static array $cache = [];

    public const DEFAULTS = [
        'enabled' => true,
        'length' => 72,          // مدة التجربة
        'unit' => 'hours',       // hours | days
        'per_device' => true,    // تجربة واحدة لكل جهاز (لا تتكرر بحساب جديد على الجهاز نفسه)
        'new_only' => false,     // فقط لمن لم يشترك من قبل أبداً
        'quiz_attempts' => 0,    // أقصى عدد محاولات تسليم لكل اختبار أثناء التجربة (0 = بلا حد)
        'quiz_questions' => 0,   // أقصى عدد أسئلة يظهر من كل اختبار/بنك أسئلة (0 = كل الأسئلة)
        'files' => true,         // كتب ومواد المحاضرات المشمولة
        'reminder_hours' => 24,  // تذكير قبل انتهاء التجربة بكم ساعة (0 = بلا تذكير)
    ];

    public static function settings(): array
    {
        return [...self::DEFAULTS, ...array_intersect_key((array) Setting::get('trial', []), self::DEFAULTS)];
    }

    public static function hours(): int
    {
        $s = self::settings();

        return (int) $s['length'] * ($s['unit'] === 'days' ? 24 : 1);
    }

    /** ما يحتاجه الموقع العام لعرض التجربة (للزائر أيضاً) */
    public static function publicInfo(): array
    {
        $s = self::settings();

        return ['enabled' => (bool) $s['enabled'] && self::hasContent(), 'length' => (int) $s['length'], 'unit' => $s['unit'], 'hours' => self::hours()];
    }

    public static function hasContent(): bool
    {
        $published = fn ($q) => $q->where('is_published', true);

        return Lecture::where('in_trial', true)->whereHas('course', $published)->exists()
            || Quiz::where('in_trial', true)->where('is_published', true)->whereHas('course', $published)->exists();
    }

    public static function for(?User $user): ?Trial
    {
        if (! $user) {
            return null;
        }

        return self::$cache[$user->id] ??= Trial::where('user_id', $user->id)->first();
    }

    public static function active(?User $user): bool
    {
        return (bool) self::for($user)?->isActive();
    }

    /** available | active | used | ineligible */
    public static function status(?User $user): string
    {
        if (! $user || $user->role !== 'student') {
            return 'ineligible';
        }
        $trial = self::for($user);
        if ($trial) {
            return $trial->isActive() ? 'active' : 'used';
        }
        $s = self::settings();
        // من اشترك فعلاً لا يحتاج تجربة؛ ولا تجربة وهي موقوفة أو بلا محتوى مختار
        if (! $s['enabled'] || $user->hasActiveSubscription() || ! self::hasContent()) {
            return 'ineligible';
        }
        if ($s['new_only'] && Subscription::where('user_id', $user->id)->exists()) {
            return 'ineligible';
        }

        return 'available';
    }

    public static function payload(?User $user): array
    {
        $trial = self::for($user);

        return ['status' => self::status($user), 'ends_at' => $trial?->ends_at?->toIso8601String(), 'hours' => self::hours()];
    }

    public static function start(Request $request, User $user): Trial
    {
        abort_unless(self::status($user) === 'available', 422, __('الفترة التجريبية غير متاحة لهذا الحساب.'));
        $cookie = (string) $request->cookie(DeviceGuard::COOKIE);
        $deviceHash = $cookie !== '' ? hash('sha256', $cookie) : null;
        // تجربة واحدة لكل جهاز: حساب جديد على نفس الجهاز لا يحصل على تجربة ثانية
        abort_if(self::settings()['per_device'] && $deviceHash && Trial::where('device_hash', $deviceHash)->exists(), 422, __('استُخدمت الفترة التجريبية من هذا الجهاز مسبقاً.'));

        return self::open($user, $deviceHash, $request->ip());
    }

    /** يبدأ التجربة فعلياً (من الطالب، أو يمنحها الأدمن) ويرسل الإشعار والبريد */
    public static function open(User $user, ?string $deviceHash = null, ?string $ip = null, ?int $hours = null): Trial
    {
        Trial::where('user_id', $user->id)->delete();
        $trial = Trial::create([
            'user_id' => $user->id, 'device_hash' => $deviceHash, 'ip' => $ip,
            'started_at' => now(), 'ends_at' => now()->addHours($hours ?? self::hours()),
        ]);
        self::$cache[$user->id] = $trial;
        Notify::send($user, 'trial_started', ['ends_at' => $trial->ends_at->toIso8601String()], '/courses');
        Mailer::send($user, 'trial', 'بدأت تجربتك المجانية', [], ['kind' => 'started', 'trial' => $trial, 'link' => rtrim(config('app.url'), '/').'/courses']);

        return $trial;
    }

    /** هل وصول هذا الطالب لعنصر الاختبار قادم من التجربة فقط (لا اشتراك)؟ تُطبَّق عندها حدود التجربة */
    public static function limitsQuiz(?User $user, Quiz $quiz): bool
    {
        return $quiz->in_trial && ! Access::course($user, $quiz->course) && ! $quiz->isPrivate();
    }

    /** أسئلة الاختبار كما يراها الطالب: كلها، أو أول N سؤال أثناء التجربة */
    public static function questions(?User $user, Quiz $quiz)
    {
        $max = (int) self::settings()['quiz_questions'];

        return $max > 0 && self::limitsQuiz($user, $quiz) ? $quiz->questions->take($max)->values() : $quiz->questions;
    }
}
