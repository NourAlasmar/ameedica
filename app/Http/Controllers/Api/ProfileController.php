<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\Certificate;
use App\Models\Discussion;
use App\Models\LectureProgress;
use App\Models\Note;
use App\Models\Review;
use App\Models\User;
use App\Services\Achievements;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rules\Password;

class ProfileController extends Controller
{
    /** ملف الطالب الكامل: معلوماته، إحصاءاته، إنجازاته، نشاطه وأداؤه في كل دورة */
    public function show(Request $request)
    {
        return $this->build($request->user());
    }

    /** يبني ملف أي طالب — يستخدمه الطالب نفسه ولوحة الإدارة */
    public function build(User $user): array
    {
        Achievements::sync($user);

        $completed = LectureProgress::where('user_id', $user->id)->whereNotNull('completed_at')->with('lecture:id,title,course_id,duration_minutes,type')->latest('completed_at')->get();
        $attempts = Attempt::where('user_id', $user->id)->with('quiz:id,title,course_id,kind')->latest()->get();
        $graded = $attempts->where('status', 'graded');
        $certificates = Certificate::where('user_id', $user->id)->with('course:id,title')->latest()->get();
        $courses = $user->enrolledCourses()->withCount('lectures')->with('quizzes:id,course_id,is_published')->get();

        // أداء الطالب في كل دورة
        $doneByCourse = $completed->groupBy(fn ($p) => $p->lecture?->course_id);
        $performance = $courses->map(function ($c) use ($doneByCourse, $graded, $certificates) {
            $quizIds = $c->quizzes->where('is_published', true)->pluck('id');
            $mine = $graded->whereIn('quiz_id', $quizIds);

            return [
                'id' => $c->id, 'title' => $c->title, 'category' => $c->category, 'color' => $c->color,
                'progress' => $c->lectures_count ? (int) round(($doneByCourse->get($c->id)?->count() ?? 0) / $c->lectures_count * 100) : 0,
                'avg_score' => $mine->count() ? (int) round($mine->avg('percent')) : null,
                'quizzes_passed' => $mine->where('passed', true)->unique('quiz_id')->count(),
                'quizzes_total' => $quizIds->count(),
                'certificate' => $certificates->firstWhere('course_id', $c->id)?->code,
            ];
        })->values();

        // أيام النشاط (إكمال محاضرة أو تسليم اختبار) لحساب السلسلة وخريطة النشاط
        $days = $completed->map(fn ($p) => $p->completed_at->toDateString())
            ->concat($attempts->map(fn ($a) => $a->created_at->toDateString()))->countBy();
        [$current, $longest] = Achievements::streaks($days->keys()->all());
        $heatmap = collect(range(83, 0))->map(fn ($i) => ['date' => $d = now()->subDays($i)->toDateString(), 'count' => $days[$d] ?? 0]);

        $stats = [
            'courses' => $courses->count(),
            'courses_completed' => $performance->where('progress', 100)->count(),
            'lectures_completed' => $completed->count(),
            'minutes_learned' => (int) $completed->sum(fn ($p) => $p->lecture?->duration_minutes ?? 0),
            'attempts' => $attempts->count(),
            'avg_score' => $graded->count() ? (int) round($graded->avg('percent')) : null,
            'best_score' => $graded->max('percent'),
            'pass_rate' => $graded->count() ? (int) round($graded->where('passed', true)->count() / $graded->count() * 100) : null,
            'quizzes_passed' => $graded->where('passed', true)->unique('quiz_id')->count(),
            'certificates' => $certificates->count(),
            'notes' => Note::where('user_id', $user->id)->count(),
            'questions_asked' => Discussion::where('user_id', $user->id)->whereNull('parent_id')->count(),
            'reviews' => Review::where('user_id', $user->id)->count(),
            'active_days' => $days->count(),
            'streak' => $current,
            'longest_streak' => $longest,
        ];

        $activity = $completed->take(15)->map(fn ($p) => ['type' => 'lecture', 'title' => $p->lecture?->title, 'date' => $p->completed_at, 'link' => "/learn/{$p->lecture_id}"])
            ->concat($attempts->take(15)->map(fn ($a) => ['type' => 'quiz', 'title' => $a->quiz?->title, 'date' => $a->created_at, 'percent' => $a->percent, 'passed' => $a->passed, 'status' => $a->status, 'link' => "/learn/quiz/{$a->quiz_id}"]))
            ->concat($certificates->map(fn ($c) => ['type' => 'certificate', 'title' => $c->course->title, 'date' => $c->created_at, 'link' => "/certificate/{$c->code}"]))
            ->sortByDesc('date')->take(12)->values();

        return [
            'profile' => $this->info($user),
            'stats' => $stats,
            'achievements' => Achievements::list($user),
            'summary' => Achievements::summary($user),
            'performance' => $performance,
            'heatmap' => $heatmap,
            'activity' => $activity,
        ];
    }

    public function info(User $user): array
    {
        return [
            ...$user->only(['id', 'name', 'email', 'headline', 'phone', 'country', 'specialty', 'institution', 'training_level', 'bio']),
            'exam_date' => $user->exam_date?->toDateString(),
            'avatar_url' => $user->avatar_url,
            'member_since' => $user->created_at,
        ];
    }

    /** يفتح الأوسمة الجديدة ويعيد ما لم تُعرض تهنئته بعد — تستدعيه الواجهة بعد أي إجراء */
    public function syncAchievements(Request $request)
    {
        $user = $request->user();
        Achievements::sync($user);

        return ['new' => Achievements::applies($user) ? Achievements::unseen($user) : [], 'summary' => Achievements::summary($user)];
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'headline' => ['nullable', 'string', 'max:190'],
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]+$/'],
            'country' => ['nullable', 'string', 'max:80'],
            'specialty' => ['nullable', 'string', 'max:120'],
            'institution' => ['nullable', 'string', 'max:160'],
            'training_level' => ['nullable', 'string', 'max:80'],
            'exam_date' => ['nullable', 'date'],
            'bio' => ['nullable', 'string', 'max:1500'],
        ]);
        $request->user()->update($data);

        return ['user' => AuthController::payload($request->user()), 'profile' => $this->info($request->user())];
    }

    public function password(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password:web'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);
        $request->user()->update(['password' => $data['password']]);

        return ['ok' => true];
    }

    public function avatar(Request $request)
    {
        $request->validate(['avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096']]);
        $user = $request->user();
        if ($user->avatar_path) {
            Storage::disk('local')->delete($user->avatar_path);
        }
        $user->update(['avatar_path' => $request->file('avatar')->store('avatars', 'local')]);

        return ['user' => AuthController::payload($user)];
    }

    public function destroyAvatar(Request $request)
    {
        $user = $request->user();
        if ($user->avatar_path) {
            Storage::disk('local')->delete($user->avatar_path);
            $user->update(['avatar_path' => null]);
        }

        return ['user' => AuthController::payload($user)];
    }

    /** صور المحاضرين والإدارة عامة (تظهر في صفحات الدورات)، وصور الطلاب للمسجّلين فقط */
    public function showAvatar(User $user)
    {
        abort_unless($user->role !== 'student' || auth('sanctum')->check(), 403);
        abort_unless($user->avatar_path && Storage::disk('local')->exists($user->avatar_path), 404);

        return response()->file(Storage::disk('local')->path($user->avatar_path), ['Cache-Control' => 'private, max-age=3600']);
    }
}
