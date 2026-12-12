<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Discussion;
use App\Models\Enrollment;
use App\Models\Lecture;
use App\Models\LectureProgress;
use App\Models\Note;
use App\Models\Quiz;
use App\Models\Review;
use App\Models\User;
use App\Services\Access;
use App\Services\TrialService;
use App\Services\Grader;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class LearningController extends Controller
{
    public function enroll(Request $request, Course $course)
    {
        abort_unless(Access::course($request->user(), $course), 402, __('يلزم اشتراك فعّال للالتحاق بالدورة'));
        Enrollment::firstOrCreate(['user_id' => $request->user()->id, 'course_id' => $course->id]);

        return ['ok' => true];
    }

    /** دورات الطالب مع نقطة الاستكمال: آخر محاضرة كان يشاهدها وموضعه فيها */
    public function myCourses(Request $request)
    {
        $user = $request->user();
        $courses = $user->enrolledCourses()->with('instructor:id,name')->get();

        return ['courses' => $courses->map(function (Course $c) use ($user) {
            $lectures = $c->lectures()->get(['id', 'title', 'type', 'duration_minutes']);
            $progress = LectureProgress::where('user_id', $user->id)->whereIn('lecture_id', $lectures->pluck('id'))->get()->keyBy('lecture_id');
            $done = $progress->filter(fn ($p) => $p->completed_at);

            // نستكمل من آخر محاضرة فُتحت ولم تكتمل، وإلا فأول محاضرة غير مكتملة
            $last = $progress->sortByDesc('updated_at')->first();
            $resume = $last && ! $last->completed_at ? $lectures->firstWhere('id', $last->lecture_id) : null;
            $resume ??= $lectures->first(fn ($l) => ! $done->has($l->id)) ?? $lectures->first();

            return [
                'id' => $c->id, 'title' => $c->title, 'category' => $c->category, 'level' => $c->level, 'color' => $c->color, 'cover_url' => $c->cover_url,
                'instructor' => $c->instructor->name, 'lectures_count' => $lectures->count(), 'completed_count' => $done->count(),
                'progress' => $lectures->count() ? (int) round($done->count() / $lectures->count() * 100) : 0,
                'minutes_left' => (int) $lectures->reject(fn ($l) => $done->has($l->id))->sum('duration_minutes'),
                'last_activity' => $last?->updated_at,
                'next_lecture_id' => $resume?->id,
                'resume' => $resume ? [
                    'lecture_id' => $resume->id, 'title' => $resume->title, 'type' => $resume->type,
                    'number' => $lectures->search(fn ($l) => $l->id === $resume->id) + 1,
                    'position_seconds' => $progress->get($resume->id)?->position_seconds ?? 0,
                ] : null,
            ];
        })->sortByDesc(fn ($c) => $c['last_activity'] ?? '')->values()];
    }

    /**
     * بيانات مشغّل الدورة المشتركة بين صفحة المحاضرة وصفحة الاختبار:
     * معلومات الدورة، الأقسام بعناصرها المرتّبة، واختبارات الدورة العامة.
     */
    private function player(User $user, Course $course): array
    {
        $lectures = $course->lectures()->get(['id', 'title', 'duration_minutes', 'is_free', 'in_trial', 'position', 'section_id', 'type', 'video_path']);
        $course->load('instructor:id,name,headline,bio,avatar_path')->loadCount(['students', 'reviews'])->loadAvg('reviews', 'rating');
        $progress = LectureProgress::where('user_id', $user->id)->whereIn('lecture_id', $lectures->pluck('id'))->get()->keyBy('lecture_id');
        $full = Access::course($user, $course);
        $trial = ! $full && \App\Services\TrialService::active($user);
        $trialQuestions = (int) \App\Services\TrialService::settings()['quiz_questions'];
        $quizzes = $course->quizzes()->where('is_published', true)->withCount('questions')->get(['id', 'title', 'kind', 'pass_mark', 'section_id', 'position', 'in_trial']);
        $best = Attempt::where('user_id', $user->id)->whereIn('quiz_id', $quizzes->pluck('id'))
            ->selectRaw('quiz_id, max(percent) as percent, max(passed) as passed')->groupBy('quiz_id')->get()->keyBy('quiz_id');

        $lectureItem = fn ($l) => [
            'kind' => 'lecture', 'id' => $l->id, 'title' => $l->title, 'type' => $l->type, 'position' => $l->position,
            'duration_minutes' => $l->duration_minutes, 'locked' => ! $full && ! $l->is_free && ! ($trial && $l->in_trial),
            'in_trial' => (bool) $l->in_trial,
            'completed' => (bool) $progress->get($l->id)?->completed_at,
        ];
        $quizItem = fn ($z) => [
            'kind' => 'quiz', 'id' => $z->id, 'title' => $z->title, 'quiz_kind' => $z->kind, 'position' => $z->position,
            'questions_count' => $trial && $z->in_trial && $trialQuestions ? min($trialQuestions, $z->questions_count) : $z->questions_count,
            'locked' => ! $full && ! ($trial && $z->in_trial), 'in_trial' => (bool) $z->in_trial,
            'percent' => $best->get($z->id)?->percent, 'passed' => (bool) $best->get($z->id)?->passed,
        ];
        $sections = $course->sections()->get()->map(fn ($s) => [
            'id' => $s->id, 'title' => $s->title,
            'items' => $lectures->where('section_id', $s->id)->map($lectureItem)
                ->concat($quizzes->where('section_id', $s->id)->map($quizItem))->sortBy('position')->values(),
        ]);
        // بنك الأسئلة والتقييمات الذاتية أقسام مستقلة خارج تسلسل المنهج
        $standalone = fn ($kind) => $quizzes->where('kind', $kind)->map($quizItem)->values();
        $general = $quizzes->whereNull('section_id')->whereNotIn('kind', ['practice', 'assessment'])->map($quizItem)->values();

        return [
            'lectures' => $lectures,
            'progress' => $progress,
            // تسلسل كل العناصر كما تظهر في المشغّل، لأزرار «السابق» و«التالي»
            'sequence' => $sections->flatMap(fn ($s) => $s['items'])->concat($general)->values(),
            'payload' => [
                'course' => [
                    'id' => $course->id, 'title' => $course->title, 'description' => $course->description,
                    'category' => $course->category, 'level' => $course->level,
                    'instructor' => [...$course->instructor->only(['name', 'headline', 'bio']), 'avatar_url' => $course->instructor->avatar_url],
                    'students_count' => $course->students_count, 'reviews_count' => $course->reviews_count,
                    'rating' => $course->reviews_avg_rating ? round($course->reviews_avg_rating, 1) : null,
                    'total_minutes' => $lectures->sum('duration_minutes'),
                    'progress' => $course->progressFor($user),
                    'can_access' => $full,
                    'enrolled' => $course->students()->where('users.id', $user->id)->exists(),
                    'certificate' => Certificate::where('user_id', $user->id)->where('course_id', $course->id)->value('code'),
                    'modules' => $course->modules,
                ],
                'sections' => $sections,
                'quizzes' => $general,
                'qbank' => $standalone('practice'),
                'assessments' => $standalone('assessment'),
                'resources' => $course->resources()->get(['id', 'kind', 'title', 'description', 'name', 'size', 'allow_download']),
            ],
        ];
    }

    /** العنصر السابق والتالي (محاضرة أو اختبار) حول العنصر الحالي */
    private function neighbours($sequence, string $kind, int $id): array
    {
        $index = $sequence->search(fn ($item) => $item['kind'] === $kind && $item['id'] === $id);
        $pick = fn ($item) => $item ? ['kind' => $item['kind'], 'id' => $item['id'], 'title' => $item['title'], 'locked' => $item['locked']] : null;

        return [
            'prev' => $index !== false && $index > 0 ? $pick($sequence[$index - 1]) : null,
            'next' => $index !== false && $index < $sequence->count() - 1 ? $pick($sequence[$index + 1]) : null,
        ];
    }

    public function lecture(Request $request, Lecture $lecture)
    {
        $user = $request->user();
        abort_unless(Access::lecture($user, $lecture), 402, __('هذه المحاضرة متاحة للمشتركين فقط'));

        $player = $this->player($user, $lecture->course);
        $mine = $player['progress']->get($lecture->id);

        return [
            'lecture' => $lecture->load('attachments')->makeVisible('content'),
            // لا رابط مباشر للفيديو: المشغّل المحمي يبدأ جلسة بث مشفّرة عبر /lectures/{id}/play
            'video_url' => null,
            ...$player['payload'],
            ...$this->neighbours($player['sequence'], 'lecture', $lecture->id),
            'position_seconds' => $mine?->position_seconds ?? 0,
            'completed' => (bool) $mine?->completed_at,
        ];
    }

    public function progress(Request $request, Lecture $lecture)
    {
        $user = $request->user();
        abort_unless(Access::lecture($user, $lecture), 402);
        $data = $request->validate(['position_seconds' => ['nullable', 'integer', 'min:0'], 'completed' => ['nullable', 'boolean']]);

        $row = LectureProgress::firstOrNew(['user_id' => $user->id, 'lecture_id' => $lecture->id]);
        if (isset($data['position_seconds'])) {
            $row->position_seconds = $data['position_seconds'];
        }
        if (array_key_exists('completed', $data) && $data['completed'] !== null) {
            $row->completed_at = $data['completed'] ? ($row->completed_at ?? now()) : null;
        }
        $row->save();

        if (Access::course($user, $lecture->course) && ! Access::manages($user, $lecture->course)) {
            Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $lecture->course_id]);
        }

        return ['completed' => (bool) $row->completed_at, 'progress' => $lecture->course->progressFor($user)];
    }

    // ---------- ملاحظات الطالب الخاصة ----------
    public function notes(Request $request, Lecture $lecture)
    {
        return ['notes' => Note::where('user_id', $request->user()->id)->where('lecture_id', $lecture->id)->orderBy('seconds')->get(['id', 'seconds', 'body', 'created_at'])];
    }

    public function storeNote(Request $request, Lecture $lecture)
    {
        abort_unless(Access::lecture($request->user(), $lecture), 402);
        $data = $request->validate(['body' => ['required', 'string', 'max:2000'], 'seconds' => ['nullable', 'integer', 'min:0']]);

        return ['note' => Note::create(['user_id' => $request->user()->id, 'lecture_id' => $lecture->id, 'body' => $data['body'], 'seconds' => $data['seconds'] ?? 0])];
    }

    public function destroyNote(Request $request, Note $note)
    {
        abort_unless($note->user_id === $request->user()->id, 404);
        $note->delete();

        return ['ok' => true];
    }

    // ---------- الأسئلة والأجوبة تحت المحاضرة ----------
    private function discussionPayload(Discussion $d, $user, $course): array
    {
        return [
            'id' => $d->id, 'body' => $d->body, 'created_at' => $d->created_at,
            'author' => $d->user->name,
            'staff' => in_array($d->user->role, ['admin', 'staff'], true) || $d->user_id === $course->instructor_id,
            'can_delete' => $d->user_id === $user->id || Access::manages($user, $course),
            'replies' => $d->relationLoaded('replies') ? $d->replies->map(fn ($r) => $this->discussionPayload($r, $user, $course)) : [],
        ];
    }

    public function discussions(Request $request, Lecture $lecture)
    {
        abort_unless(Access::lecture($request->user(), $lecture), 402);
        $threads = Discussion::where('lecture_id', $lecture->id)->whereNull('parent_id')->with(['user:id,name,role', 'replies.user:id,name,role'])->latest()->limit(100)->get();

        return ['discussions' => $threads->map(fn ($d) => $this->discussionPayload($d, $request->user(), $lecture->course))];
    }

    public function storeDiscussion(Request $request, Lecture $lecture)
    {
        abort_unless(Access::lecture($request->user(), $lecture), 402);
        $data = $request->validate(['body' => ['required', 'string', 'max:3000'], 'parent_id' => ['nullable', 'integer']]);
        $parent = isset($data['parent_id']) ? Discussion::where('lecture_id', $lecture->id)->whereNull('parent_id')->findOrFail($data['parent_id']) : null;
        Discussion::create(['lecture_id' => $lecture->id, 'user_id' => $request->user()->id, 'parent_id' => $parent?->id, 'body' => $data['body']]);

        $user = $request->user();
        $course = $lecture->course;
        $info = ['by' => $user->name, 'lecture' => $lecture->title, 'course' => $course->title, 'excerpt' => Str::limit($data['body'], 90)];
        $link = "/learn/{$lecture->id}?tab=qa";
        if ($parent) {
            // رد على سؤال: ننبّه صاحب السؤال، ونميّز رد المحاضر
            Notify::send($parent->user_id, Access::manages($user, $course) ? 'instructor_reply' : 'reply', $info, $link, $user->id);
        } elseif (! Access::manages($user, $course)) {
            // سؤال جديد من طالب: ننبّه المحاضر والإدارة
            Notify::send(Notify::managers($course), 'new_question', $info, $link, $user->id);
        }

        return ['ok' => true];
    }

    public function destroyDiscussion(Request $request, Discussion $discussion)
    {
        $course = Lecture::findOrFail($discussion->lecture_id)->course;
        abort_unless($discussion->user_id === $request->user()->id || Access::manages($request->user(), $course), 403);
        $discussion->delete();

        return ['ok' => true];
    }

    public function quiz(Request $request, Quiz $quiz)
    {
        $user = $request->user();
        abort_unless(Access::quiz($user, $quiz), 402, __('الاختبارات متاحة للمشتركين فقط'));
        abort_unless($quiz->is_published || Access::manages($user, $quiz->course), 404);

        return [
            'quiz' => $quiz->only(['id', 'title', 'kind', 'pass_mark', 'time_limit', 'course_id']),
            // بنك الأسئلة (تدريب): تُكشف الإجابة والشرح بعد كل سؤال، بلا وقت
            'practice' => $quiz->kind === 'practice',
            ...($player = $this->player($user, $quiz->course))['payload'],
            ...$this->neighbours($player['sequence'], 'quiz', $quiz->id),
            // لا نرسل الإجابات الصحيحة قبل التسليم؛ عناصر المطابقة تُرسل بترتيب عشوائي
            'questions' => TrialService::questions($user, $quiz)->map(fn ($q) => [
                ...$q->only(['id', 'type', 'text', 'options', 'points', 'image_url']),
                'matches' => $q->type === 'match' ? collect($q->answer_data)->shuffle()->values() : null,
            ]),
            'best' => Attempt::where('quiz_id', $quiz->id)->where('user_id', $user->id)->max('percent'),
            // حدود الفترة التجريبية على هذا الاختبار (للعرض)
            'trial_limit' => TrialService::limitsQuiz($user, $quiz) ? [
                'attempts' => (int) TrialService::settings()['quiz_attempts'],
                'used' => Attempt::where('quiz_id', $quiz->id)->where('user_id', $user->id)->count(),
                'questions' => TrialService::questions($user, $quiz)->count(), 'total' => $quiz->questions->count(),
            ] : null,
            'pending' => Attempt::where('quiz_id', $quiz->id)->where('user_id', $user->id)->where('status', 'pending')->exists(),
        ];
    }

    /** وضع التدريب: يصحح سؤالاً واحداً ويعيد الإجابة الصحيحة والشرح فوراً */
    public function check(Request $request, Quiz $quiz)
    {
        abort_unless(Access::quiz($request->user(), $quiz), 402);
        // الامتحان الكامل لا يكشف الإجابات قبل التسليم؛ غيره يُصحَّح سؤالاً بسؤال عند «تأكيد»
        abort_if($quiz->kind === 'assessment', 404);
        $data = $request->validate(['question_id' => ['required', 'integer'], 'answer' => ['nullable']]);
        $question = TrialService::questions($request->user(), $quiz)->firstWhere('id', (int) $data['question_id']) ?? abort(404);

        return Grader::attempt(collect([$question]), [$question->id => $data['answer'] ?? null])['review'][0];
    }

    public function submit(Request $request, Quiz $quiz)
    {
        $user = $request->user();
        abort_unless(Access::quiz($user, $quiz), 402);
        $answers = $request->validate(['answers' => ['present', 'array']])['answers'];
        // حد محاولات التسليم أثناء الفترة التجريبية
        $max = (int) TrialService::settings()['quiz_attempts'];
        abort_if($max > 0 && TrialService::limitsQuiz($user, $quiz) && Attempt::where('quiz_id', $quiz->id)->where('user_id', $user->id)->count() >= $max,
            402, __('استنفدت محاولات هذا الاختبار في الفترة التجريبية. اشترك لمحاولات غير محدودة.'));

        $result = Grader::attempt(TrialService::questions($user, $quiz), $answers);
        abort_if($result['total'] === 0, 422, __('الاختبار لا يحتوي أسئلة'));

        $percent = (int) round($result['score'] / $result['total'] * 100);
        $attempt = Attempt::create([
            'quiz_id' => $quiz->id, 'user_id' => $user->id, 'score' => $result['score'], 'total' => $result['total'],
            'percent' => $percent, 'answers' => $result['answers'],
            // الأسئلة المقالية تنتظر تصحيح المحاضر، فلا تُحسم النتيجة قبله
            'status' => $result['pending'] ? 'pending' : 'graded',
            'passed' => ! $result['pending'] && $percent >= $quiz->pass_mark,
        ]);
        if (! Access::manages($user, $quiz->course) && Access::course($user, $quiz->course)) {
            Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $quiz->course_id]);
        }
        if ($result['pending']) {
            Notify::send(Notify::managers($quiz->course), 'essay_pending', ['by' => $user->name, 'quiz' => $quiz->title, 'course' => $quiz->course->title], "/instructor/courses/{$quiz->course_id}?tab=grading", $user->id);
        }

        return [
            'attempt' => $attempt->only(['id', 'score', 'total', 'percent', 'passed', 'status']),
            'pass_mark' => $quiz->pass_mark, 'review' => $result['review'],
        ];
    }

    public function grades(Request $request)
    {
        return ['attempts' => $request->user()->attempts()->with('quiz:id,title,kind,course_id', 'quiz.course:id,title')->latest()->limit(200)->get()
            ->map(fn ($a) => [
                'id' => $a->id, 'quiz' => $a->quiz->title, 'kind' => $a->quiz->kind, 'course' => $a->quiz->course->title,
                'score' => $a->score, 'total' => $a->total, 'percent' => $a->percent, 'passed' => $a->passed, 'status' => $a->status, 'date' => $a->created_at,
            ])];
    }

    public function issueCertificate(Request $request, Course $course)
    {
        $user = $request->user();
        abort_unless($course->students()->where('users.id', $user->id)->exists(), 403, __('لست ملتحقاً بهذه الدورة'));
        abort_if($course->progressFor($user) < 100, 422, __('أكمل جميع المحاضرات أولاً'));

        $quizIds = $course->quizzes()->where('is_published', true)->pluck('id');
        $passed = Attempt::where('user_id', $user->id)->whereIn('quiz_id', $quizIds)->where('passed', true)->distinct()->count('quiz_id');
        abort_if($passed < $quizIds->count(), 422, __('يجب اجتياز جميع اختبارات وواجبات الدورة أولاً'));

        $cert = Certificate::firstOrCreate(
            ['user_id' => $user->id, 'course_id' => $course->id],
            ['code' => 'CERT-'.Str::upper(Str::random(10))]
        );

        return ['code' => $cert->code];
    }

    public function certificates(Request $request)
    {
        return ['certificates' => $request->user()->certificates()->with('course:id,title')->latest()->get()
            ->map(fn ($c) => ['code' => $c->code, 'course' => $c->course->title, 'date' => $c->created_at])];
    }

    public function review(Request $request, Course $course)
    {
        $user = $request->user();
        abort_unless($course->students()->where('users.id', $user->id)->exists(), 403, __('التقييم متاح للملتحقين بالدورة'));
        $data = $request->validate(['rating' => ['required', 'integer', 'between:1,5'], 'comment' => ['nullable', 'string', 'max:1000']]);
        Review::updateOrCreate(['user_id' => $user->id, 'course_id' => $course->id], $data);

        return ['ok' => true];
    }
}
