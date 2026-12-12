<?php

namespace App\Services;

use App\Models\Attempt;
use App\Models\Certificate;
use App\Models\Discussion;
use App\Models\Enrollment;
use App\Models\Lecture;
use App\Models\LectureProgress;
use App\Models\Note;
use App\Models\Review;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * نظام الإنجازات: تعريفات الأوسمة (الفئة، الدرجة، النقاط، المقياس والهدف)،
 * وحساب مقاييس الطالب، وفتح الأوسمة الجديدة وتسجيلها مع نقاطها ومستواه.
 */
class Achievements
{
    /** key => [category, tier, points, metric, target] */
    public const DEFINITIONS = [
        'first_lecture' => ['learning', 'bronze', 10, 'lectures', 1],
        'lectures_10' => ['learning', 'silver', 30, 'lectures', 10],
        'lectures_50' => ['learning', 'gold', 100, 'lectures', 50],
        'hours_10' => ['learning', 'silver', 40, 'hours', 10],
        'course_complete' => ['learning', 'gold', 80, 'courses_completed', 1],
        'certificate_1' => ['learning', 'gold', 100, 'certificates', 1],
        'certificate_3' => ['learning', 'platinum', 200, 'certificates', 3],
        'first_quiz' => ['exams', 'bronze', 10, 'attempts', 1],
        'quizzes_5' => ['exams', 'silver', 40, 'quizzes_passed', 5],
        'quizzes_15' => ['exams', 'gold', 100, 'quizzes_passed', 15],
        'perfect_score' => ['exams', 'gold', 50, 'perfect', 1],
        'high_average' => ['exams', 'gold', 60, 'high_average', 1],
        'streak_3' => ['consistency', 'bronze', 20, 'longest_streak', 3],
        'streak_7' => ['consistency', 'silver', 50, 'longest_streak', 7],
        'streak_30' => ['consistency', 'platinum', 150, 'longest_streak', 30],
        'subscriber' => ['community', 'bronze', 10, 'subscribed', 1],
        'profile_complete' => ['community', 'bronze', 15, 'profile_complete', 1],
        'note_taker' => ['community', 'bronze', 15, 'notes', 5],
        'curious' => ['community', 'bronze', 10, 'questions', 1],
        'reviewer' => ['community', 'bronze', 10, 'reviews', 1],
    ];

    /** حدود النقاط لكل مستوى (المستوى 1 يبدأ من صفر) */
    public const LEVELS = [0, 50, 150, 300, 500, 800];

    public static function applies(?User $user): bool
    {
        return $user && $user->role === 'student';
    }

    /** أيام نشاط الطالب (إكمال محاضرة أو تسليم اختبار) => عدد الأحداث */
    public static function activeDays(User $user): array
    {
        return LectureProgress::where('user_id', $user->id)->whereNotNull('completed_at')->pluck('completed_at')
            ->concat(Attempt::where('user_id', $user->id)->pluck('created_at'))
            ->map(fn ($d) => Carbon::parse($d)->toDateString())->countBy()->all();
    }

    /** @return array{0: int, 1: int} السلسلة الحالية وأطول سلسلة أيام متتالية */
    public static function streaks(array $dates): array
    {
        $set = array_flip($dates);
        $current = 0;
        // السلسلة الحالية تبقى قائمة إن كان آخر نشاط اليوم أو أمس
        $day = isset($set[now()->toDateString()]) ? now() : now()->subDay();
        while (isset($set[$day->toDateString()])) {
            $current++;
            $day = $day->copy()->subDay();
        }

        sort($dates);
        $longest = $run = 0;
        $prev = null;
        foreach ($dates as $date) {
            $run = $prev && Carbon::parse($prev)->addDay()->toDateString() === $date ? $run + 1 : 1;
            $longest = max($longest, $run);
            $prev = $date;
        }

        return [$current, $longest];
    }

    /** القيم الحالية لكل مقياس تعتمد عليه الأوسمة */
    public static function metrics(User $user): array
    {
        $done = LectureProgress::where('user_id', $user->id)->whereNotNull('completed_at')->pluck('lecture_id');
        $graded = Attempt::where('user_id', $user->id)->where('status', 'graded');
        $attempts = Attempt::where('user_id', $user->id)->count();

        // الدورات المكتملة: كل محاضراتها مكتملة
        $totals = Lecture::whereIn('course_id', Enrollment::where('user_id', $user->id)->pluck('course_id'))
            ->select('course_id', DB::raw('count(*) as total'))->groupBy('course_id')->pluck('total', 'course_id');
        $mine = Lecture::whereIn('id', $done)->select('course_id', DB::raw('count(*) as total'))->groupBy('course_id')->pluck('total', 'course_id');
        $completedCourses = $totals->filter(fn ($total, $course) => $total > 0 && ($mine[$course] ?? 0) >= $total)->count();

        return [
            'lectures' => $done->count(),
            'hours' => intdiv((int) Lecture::whereIn('id', $done)->sum('duration_minutes'), 60),
            'courses_completed' => $completedCourses,
            'certificates' => Certificate::where('user_id', $user->id)->count(),
            'attempts' => $attempts,
            'quizzes_passed' => (clone $graded)->where('passed', true)->distinct()->count('quiz_id'),
            'perfect' => (int) ((clone $graded)->max('percent') >= 100),
            'high_average' => (int) ($attempts >= 3 && (clone $graded)->avg('percent') >= 85),
            'longest_streak' => self::streaks(array_keys(self::activeDays($user)))[1],
            'subscribed' => (int) $user->subscriptions()->exists(),
            'profile_complete' => (int) ($user->avatar_path && $user->specialty && $user->institution),
            'notes' => Note::where('user_id', $user->id)->count(),
            'questions' => Discussion::where('user_id', $user->id)->whereNull('parent_id')->count(),
            'reviews' => Review::where('user_id', $user->id)->count(),
        ];
    }

    /** يفتح الأوسمة التي بلغ الطالب هدفها ولم تُسجَّل بعد، ويعيد مفاتيحها */
    public static function sync(User $user): array
    {
        if (! self::applies($user)) {
            return [];
        }
        $metrics = self::metrics($user);
        $have = DB::table('achievements')->where('user_id', $user->id)->pluck('key')->all();
        $new = [];
        foreach (self::DEFINITIONS as $key => [, , $points, $metric, $target]) {
            if (! in_array($key, $have) && $metrics[$metric] >= $target) {
                DB::table('achievements')->insertOrIgnore(['user_id' => $user->id, 'key' => $key, 'points' => $points, 'unlocked_at' => now()]);
                $new[] = $key;
            }
        }

        return $new;
    }

    /** كل الأوسمة مع حالة الطالب فيها وتقدّمه نحو المقفل منها */
    public static function list(User $user): array
    {
        $metrics = self::metrics($user);
        $unlocked = DB::table('achievements')->where('user_id', $user->id)->pluck('unlocked_at', 'key');

        return collect(self::DEFINITIONS)->map(fn ($d, $key) => [
            'key' => $key, 'category' => $d[0], 'tier' => $d[1], 'points' => $d[2],
            'value' => min($metrics[$d[3]], $d[4]), 'target' => $d[4],
            'unlocked' => isset($unlocked[$key]), 'unlocked_at' => $unlocked[$key] ?? null,
        ])->values()->all();
    }

    /** النقاط والمستوى والتقدّم نحو المستوى التالي */
    public static function summary(User $user): array
    {
        $points = (int) DB::table('achievements')->where('user_id', $user->id)->sum('points');
        $level = 1;
        foreach (self::LEVELS as $i => $threshold) {
            if ($points >= $threshold) {
                $level = $i + 1;
            }
        }
        $floor = self::LEVELS[$level - 1];
        $next = self::LEVELS[$level] ?? null;

        return [
            'points' => $points, 'level' => $level, 'levels' => count(self::LEVELS),
            'unlocked' => DB::table('achievements')->where('user_id', $user->id)->count(),
            'total' => count(self::DEFINITIONS),
            'next_level_at' => $next,
            'level_progress' => $next ? (int) round(($points - $floor) / ($next - $floor) * 100) : 100,
        ];
    }

    /** الأوسمة التي لم تُعرض تهنئتها بعد؛ تُعلَّم كمعروضة */
    public static function unseen(User $user): array
    {
        $rows = DB::table('achievements')->where('user_id', $user->id)->whereNull('seen_at')->orderBy('unlocked_at')->get();
        DB::table('achievements')->whereIn('id', $rows->pluck('id'))->update(['seen_at' => now()]);

        return $rows->map(fn ($r) => ['key' => $r->key, 'points' => $r->points, 'tier' => self::DEFINITIONS[$r->key][1] ?? 'bronze'])->all();
    }
}
