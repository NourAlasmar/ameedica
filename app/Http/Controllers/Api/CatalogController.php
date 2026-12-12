<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Attempt;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lecture;
use App\Models\LectureProgress;
use App\Models\Plan;
use App\Models\Question;
use App\Models\Review;
use App\Models\User;
use App\Services\Access;
use Illuminate\Http\Request;

class CatalogController extends Controller
{
    public function index(Request $request)
    {
        $courses = Course::where('is_published', true)
            ->when($request->q, fn ($q, $term) => $q->where(fn ($w) => $w->where('title', 'like', "%$term%")->orWhere('description', 'like', "%$term%")))
            ->when($request->category, fn ($q, $c) => $q->where('category', $c))
            ->with('instructor:id,name,avatar_path')
            ->withCount(['lectures', 'students'])
            ->withSum('lectures', 'duration_minutes')
            ->withAvg('reviews', 'rating')
            ->when($request->level, fn ($q, $l) => $q->where('level', $l))
            ->withCount(['quizzes' => fn ($q) => $q->where('is_published', true)])
            ->with(['plans' => fn ($q) => $q->where('is_active', true)->standard()])
            ->when($request->sort === 'rating', fn ($q) => $q->orderByDesc('reviews_avg_rating'))
            ->when($request->sort === 'newest', fn ($q) => $q->orderByDesc('created_at'))
            ->orderByDesc('students_count')->orderByDesc('id')
            ->get();

        $courses->each(fn ($c) => $c->instructor?->append('avatar_url'));

        return [
            'courses' => $courses,
            'categories' => Course::where('is_published', true)->selectRaw('category, count(*) as total')->groupBy('category')->orderBy('category')->pluck('total', 'category'),
            'levels' => Course::where('is_published', true)->distinct()->orderBy('level')->pluck('level'),
            'totals' => [
                'courses' => Course::where('is_published', true)->count(),
                'lectures' => Lecture::whereIn('course_id', Course::where('is_published', true)->select('id'))->count(),
                'minutes' => (int) Lecture::whereIn('course_id', Course::where('is_published', true)->select('id'))->sum('duration_minutes'),
            ],
        ];
    }

    public function show(Course $course)
    {
        $user = auth('sanctum')->user();
        abort_unless($course->is_published || Access::manages($user, $course), 404);

        $course->load(['instructor:id,name,headline,bio,specialty,institution,avatar_path', 'lectures:id,course_id,section_id,type,title,description,position,duration_minutes,is_free,in_trial,video_path'])
            ->loadCount('students')->loadAvg('reviews', 'rating')->loadCount('reviews');

        $course->instructor->append('avatar_url');
        $course->instructor->setAttribute('courses_count', Course::where('instructor_id', $course->instructor_id)->where('is_published', true)->count());
        $course->instructor->setAttribute('students_count', Enrollment::whereIn('course_id', Course::where('instructor_id', $course->instructor_id)->select('id'))->distinct()->count('user_id'));
        $quizzes = $course->quizzes()->where('is_published', true)->withCount('questions')->get();
        $reviews = $course->reviews()->with('user:id,name')->latest()->limit(12)->get();

        $practice = $quizzes->where('kind', 'practice')->values();
        $assessments = $quizzes->where('kind', 'assessment')->values();
        $quizzes = $quizzes->whereNotIn('kind', ['practice', 'assessment'])->values();
        $resources = $course->resources()->get(['id', 'kind', 'title', 'description', 'name', 'size', 'allow_download']);

        $mine = null;
        if ($user) {
            $lectureIds = $course->lectures->pluck('id');
            $best = Attempt::where('user_id', $user->id)->whereIn('quiz_id', $quizzes->concat($practice)->concat($assessments)->pluck('id'))
                ->selectRaw('quiz_id, max(percent) as percent, max(passed) as passed, count(*) as tries')
                ->groupBy('quiz_id')->get()->keyBy('quiz_id');

            $mine = [
                'can_access' => Access::course($user, $course),
                'subscription' => ($sub = $user->activeSubscription($course->id)) ? $sub->only(['id', 'ends_at', 'lifetime']) + ['plan' => $sub->plan?->name] : null,
                'live_subscription' => ($live = $user->activeSubscription($course->id, 'live')) ? $live->only(['id', 'ends_at', 'lifetime']) + ['plan' => $live->plan?->name] : null,
                'enrolled' => $course->students()->where('users.id', $user->id)->exists(),
                'completed' => LectureProgress::where('user_id', $user->id)->whereIn('lecture_id', $lectureIds)->whereNotNull('completed_at')->pluck('lecture_id'),
                'progress' => $course->progressFor($user),
                'attempts' => $best,
                'certificate' => Certificate::where('user_id', $user->id)->where('course_id', $course->id)->value('code'),
                'review' => $course->reviews()->where('user_id', $user->id)->first(['rating', 'comment']),
            ];
        }

        $sections = $course->sections()->get()->map(fn ($s) => [
            'id' => $s->id, 'title' => $s->title,
            'items' => $course->lectures->where('section_id', $s->id)->map(fn ($l) => ['kind' => 'lecture', ...$l->only(['id', 'title', 'type', 'duration_minutes', 'is_free', 'in_trial', 'position'])])
                ->concat($quizzes->where('section_id', $s->id)->map(fn ($z) => ['kind' => 'quiz', ...$z->only(['id', 'title', 'questions_count', 'position', 'in_trial']), 'quiz_kind' => $z->kind]))
                ->sortBy('position')->values(),
        ]);

        $lectureIds = $course->lectures->pluck('id');
        $includes = [
            'videos' => $course->lectures->where('type', 'video')->count(),
            'articles' => $course->lectures->where('type', 'article')->count(),
            'minutes' => (int) $course->lectures->sum('duration_minutes'),
            'quizzes' => $quizzes->count(),
            'questions' => (int) $quizzes->sum('questions_count'),
            'attachments' => Attachment::whereIn('lecture_id', $lectureIds)->count(),
            'free_lectures' => $course->lectures->where('is_free', true)->count(),
            'trial_lectures' => $course->lectures->where('in_trial', true)->count() + $quizzes->where('in_trial', true)->count() + $practice->where('in_trial', true)->count() + $assessments->where('in_trial', true)->count(),
            'qbank' => $practice->count(),
            'qbank_questions' => (int) $practice->sum('questions_count'),
            'assessments' => $assessments->count(),
            'books' => $resources->where('kind', 'book')->count(),
            'material' => $resources->where('kind', 'material')->count(),
        ];
        // توزيع التقييمات من 5 إلى 1
        $counts = $course->reviews()->selectRaw('rating, count(*) as total')->groupBy('rating')->pluck('total', 'rating');
        $breakdown = collect([5, 4, 3, 2, 1])->mapWithKeys(fn ($r) => [$r => (int) ($counts[$r] ?? 0)]);

        if ($user && $mine) {
            // نقطة الاستكمال: آخر محاضرة فُتحت ولم تكتمل، وإلا أول محاضرة غير مكتملة
            $last = LectureProgress::where('user_id', $user->id)->whereIn('lecture_id', $lectureIds)->latest('updated_at')->first();
            $done = collect($mine['completed']);
            $resume = $last && ! $last->completed_at ? $course->lectures->firstWhere('id', $last->lecture_id) : null;
            $resume ??= $course->lectures->first(fn ($l) => ! $done->contains($l->id)) ?? $course->lectures->first();
            $mine['resume'] = $resume ? ['lecture_id' => $resume->id, 'title' => $resume->title, 'position_seconds' => $last && $last->lecture_id === $resume->id ? $last->position_seconds : 0] : null;
        }

        return ['course' => $course, 'sections' => $sections, 'quizzes' => $quizzes, 'reviews' => $reviews,
            'plans' => $course->plans()->where('is_active', true)->standard()->get(),
            'live_plans' => $course->plans()->where('is_active', true)->live()->get(), 'qbank' => $practice, 'assessments' => $assessments, 'resources' => $resources, 'mine' => $mine, 'includes' => $includes, 'rating_breakdown' => $breakdown];
    }

    /** بيانات الصفحة الرئيسية: أرقام المنصة، أبرز الدورات، المحاضر، وآراء الطلاب */
    public function home()
    {
        $published = Course::where('is_published', true);
        $ids = (clone $published)->pluck('id');
        $count = ['courses' => fn ($q) => $q->where('is_published', true)];
        $instructor = User::whereIn('id', (clone $published)->select('instructor_id'))->withCount($count)->orderByDesc('courses_count')->first()
            // لا توجد دورة منشورة (كلها مسودات مثلاً): تبقى صورة المحاضر في الواجهة
            ?? User::whereIn('role', ['admin', 'instructor'])->whereNotNull('avatar_path')->withCount($count)->orderBy('id')->first();

        return [
            'totals' => [
                'courses' => $ids->count(),
                'lectures' => Lecture::whereIn('course_id', $ids)->count(),
                'hours' => (int) round(Lecture::whereIn('course_id', $ids)->sum('duration_minutes') / 60),
                'questions' => Question::whereIn('course_id', $ids)->count(),
                'learners' => User::where('role', 'student')->count(),
            ],
            'courses' => (clone $published)->with('instructor:id,name,avatar_path')->withCount(['lectures', 'students', 'quizzes' => fn ($q) => $q->where('is_published', true)])
                ->with(['plans' => fn ($q) => $q->where('is_active', true)->standard()])->withSum('lectures', 'duration_minutes')->withAvg('reviews', 'rating')->orderBy('id')->limit(8)->get()
                ->each(fn ($c) => $c->instructor?->append('avatar_url')),
            'instructor' => $instructor ? [
                ...$instructor->only(['name', 'headline', 'bio', 'specialty']), 'avatar_url' => $instructor->avatar_url, 'courses_count' => $instructor->courses_count,
                'students_count' => Enrollment::whereIn('course_id', $ids)->distinct()->count('user_id'),
            ] : null,
            'reviews' => Review::whereIn('course_id', $ids)->whereNotNull('comment')->where('rating', '>=', 4)->with('user:id,name', 'course:id,title')->latest()->limit(6)->get()
                ->map(fn ($r) => ['id' => $r->id, 'name' => $r->user->name, 'course' => $r->course->title, 'rating' => $r->rating, 'comment' => $r->comment]),
            'rating' => round((float) Review::whereIn('course_id', $ids)->avg('rating'), 1),
        ];
    }

    public function plans()
    {
        return [
            'courses' => Course::where('is_published', true)->whereHas('plans', fn ($q) => $q->where('is_active', true))
                ->with(['plans' => fn ($q) => $q->where('is_active', true)->standard(), 'livePlans' => fn ($q) => $q->where('is_active', true)])
                ->orderBy('id')->get(['id', 'title', 'description', 'category', 'level', 'color', 'cover_path', 'modules']),
            'currency' => config('platform.currency'),
        ];
    }

    public function certificate(string $code)
    {
        $cert = Certificate::where('code', $code)->with(['user:id,name', 'course:id,title,instructor_id', 'course.instructor:id,name'])->firstOrFail();

        return [
            'code' => $cert->code,
            'student' => $cert->user->name,
            'course' => $cert->course->title,
            'instructor' => $cert->course->instructor->name,
            'issued_at' => $cert->created_at->toIso8601String(),
            'platform' => config('platform.name'),
        ];
    }
}
