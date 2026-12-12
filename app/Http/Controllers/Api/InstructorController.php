<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Attempt;
use App\Models\Course;
use App\Services\Video\Hls;
use App\Models\CourseResource;
use App\Models\Lecture;
use App\Models\LectureProgress;
use App\Models\Question;
use App\Models\Quiz;
use App\Models\Section;
use App\Models\User;
use App\Services\Access;
use App\Services\Curriculum;
use App\Services\Grader;
use App\Services\Html;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class InstructorController extends Controller
{
    private function own(Course $course): Course
    {
        abort_unless(Access::manages(request()->user(), $course), 403, __('هذه الدورة ليست ضمن دوراتك'));

        return $course;
    }

    // ---------- الدورات ----------
    public function courses(Request $request)
    {
        $user = $request->user();
        $courses = Course::when(! $user->managesAllCourses(), fn ($q) => $q->where('instructor_id', $user->id))
            ->with('instructor:id,name')->withCount(['lectures', 'students', 'quizzes', 'questions'])->withAvg('reviews', 'rating')->latest()->get();

        $quizIds = Quiz::whereIn('course_id', $courses->pluck('id'))->pluck('id');

        return [
            'courses' => $courses,
            'summary' => [
                'courses' => $courses->count(),
                'students' => $courses->sum('students_count'),
                'lectures' => $courses->sum('lectures_count'),
                'avg_score' => (int) round(Attempt::whereIn('quiz_id', $quizIds)->avg('percent') ?? 0),
            ],
        ];
    }

    private function courseData(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:5000'],
            'summary' => ['nullable', 'string', 'max:500'],
            'tagline' => ['nullable', 'string', 'max:190'],
            'badge' => ['nullable', 'string', 'max:60'],
            'category' => ['required', 'string', 'max:60'],
            'level' => ['required', 'string', 'max:40'],
            'color' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'is_published' => ['boolean'],
            'modules' => ['sometimes', 'array', 'min:1'],
            'modules.*' => ['in:'.implode(',', [...Course::MODULES, ...Course::EXTRAS])],
        ]);
    }

    public function storeCourse(Request $request)
    {
        // الدورة تُنسب لمحاضر حقيقي: فريق العمل ينشئها باسم الأدمن (المحاضر الظاهر للطلاب)
        $user = $request->user();
        $owner = $user->isStaff() ? (User::where('role', 'admin')->oldest('id')->value('id') ?? $user->id) : $user->id;

        return ['course' => Course::create([...$this->courseData($request), 'instructor_id' => $owner])];
    }

    public function showCourse(Course $course)
    {
        $this->own($course);

        return [
            'course' => $course,
            'sections' => Curriculum::sections($course)->map(fn ($row) => [
                'id' => $row['section']->id, 'title' => $row['section']->title,
                'items' => $row['items']->map(fn ($item) => $item instanceof Lecture
                    ? ['kind' => 'lecture', ...$item->makeVisible('content')->toArray()]
                    : ['kind' => 'quiz', ...$item->only(['id', 'title', 'is_published', 'pass_mark', 'time_limit', 'questions_count']), 'quiz_kind' => $item->kind]),
            ]),
            'questions' => $course->questions()->latest()->get(),
            'pending_submissions' => Attempt::whereIn('quiz_id', Quiz::withoutGlobalScope('public')->where('course_id', $course->id)->pluck('id'))->where('status', 'pending')->count(),
            'quizzes' => $course->quizzes()->with('questions:id')->withCount('attempts')->withAvg('attempts', 'percent')->get(),
            'resources' => $course->resources()->get(),
        ];
    }

    public function updateCourse(Request $request, Course $course)
    {
        $this->own($course)->update($this->courseData($request));

        return ['course' => $course];
    }

    public function destroyCourse(Course $course)
    {
        $this->own($course);
        Storage::disk('local')->deleteDirectory("courses/{$course->id}");
        $course->delete();

        return ['ok' => true];
    }

    // ---------- الأقسام وترتيب المنهج ----------
    public function storeSection(Request $request, Course $course)
    {
        $this->own($course);
        $data = $request->validate(['title' => ['required', 'string', 'max:160']]);

        return ['section' => $course->sections()->create([...$data, 'position' => ($course->sections()->max('position') ?? 0) + 1])];
    }

    public function updateSection(Request $request, Section $section)
    {
        $this->own($section->course);
        $section->update($request->validate(['title' => ['required', 'string', 'max:160']]));

        return ['section' => $section];
    }

    public function destroySection(Section $section)
    {
        $course = $this->own($section->course);
        abort_if($section->lectures()->exists(), 422, __('انقل محاضرات القسم أو احذفها أولاً'));
        $section->delete(); // الاختبارات التي كانت فيه تصبح عامة للدورة
        Curriculum::resequence($course);

        return ['ok' => true];
    }

    /** يحفظ ترتيب الأقسام والعناصر كاملاً كما رتّبه المحاضر */
    public function reorder(Request $request, Course $course)
    {
        $this->own($course);
        $data = $request->validate([
            'sections' => ['required', 'array'],
            'sections.*.id' => ['required', 'integer'],
            'sections.*.items' => ['array'],
            'sections.*.items.*.kind' => ['required', 'in:lecture,quiz'],
            'sections.*.items.*.id' => ['required', 'integer'],
        ]);
        Curriculum::reorder($course, $data['sections']);

        return ['ok' => true];
    }

    // ---------- المحاضرات والملفات ----------
    private function lectureData(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'section_id' => ['required', 'integer'],
            'type' => ['required', 'in:video,article'],
            'content' => ['nullable', 'string', 'max:200000'],
            'description' => ['nullable', 'string', 'max:5000'],
            'duration_minutes' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'is_free' => ['nullable', 'boolean'],
            'in_trial' => ['nullable', 'boolean'],
            'video' => ['nullable', 'file', 'mimetypes:video/mp4,video/webm,video/quicktime,video/ogg,video/x-matroska', 'max:15728640'],
        ]);
    }

    private function saveLecture(Request $request, Lecture $lecture): Lecture
    {
        $data = $this->lectureData($request);
        $lecture->fill([
            'title' => $data['title'],
            'section_id' => Section::where('course_id', $lecture->course_id)->findOrFail($data['section_id'])->id,
            'type' => $data['type'],
            'content' => $data['type'] === 'article' ? Html::clean($data['content'] ?? '') : null,
            'description' => $data['description'] ?? null,
            'duration_minutes' => $data['duration_minutes'] ?? 0,
            'is_free' => (bool) ($data['is_free'] ?? false),
            'in_trial' => (bool) ($data['in_trial'] ?? false),
        ]);
        if ($file = $request->file('video')) {
            if ($lecture->video_path) {
                Storage::disk('local')->delete($lecture->video_path);
            }
            // اسم عشوائي وخارج المجلد العام
            $lecture->video_path = $file->store("courses/{$lecture->course_id}/videos", 'local');
            $lecture->video_mime = $file->getMimeType();
            $lecture->hls_status = 'pending';
            // الفيديو البديل يُضغط من جديد
            $lecture->video_compressed_at = null;
            $lecture->video_original_size = null;
            $lecture->video_size = null;
            $newVideo = true;
        }
        if (! $lecture->exists) {
            $lecture->position = 1000000; // في آخر قسمه، ثم يُعاد الترقيم
        }
        $lecture->save();
        Curriculum::resequence($lecture->course);
        // تشفير الفيديو الجديد في الخلفية
        if (! empty($newVideo)) {
            if ($lecture->getOriginal('kinescope_id')) {
                \App\Services\Video\Kinescope::delete($lecture->getOriginal('kinescope_id'));
                $lecture->update(['kinescope_id' => null, 'kinescope_status' => null, 'kinescope_play' => null]);
            }
            Hls::start($lecture);
        }

        return $lecture->load('attachments');
    }

    public function storeLecture(Request $request, Course $course)
    {
        $this->own($course);
        $lecture = new Lecture(['course_id' => $course->id]);

        return ['lecture' => $this->saveLecture($request, $lecture)];
    }

    public function updateLecture(Request $request, Lecture $lecture)
    {
        $this->own($lecture->course);

        return ['lecture' => $this->saveLecture($request, $lecture)];
    }

    public function destroyLecture(Lecture $lecture)
    {
        $this->own($lecture->course);
        Storage::disk('local')->delete(array_filter([$lecture->video_path, ...$lecture->attachments->pluck('path')]));
        Hls::purge($lecture);
        $lecture->delete();

        return ['ok' => true];
    }

    public function storeAttachment(Request $request, Lecture $lecture)
    {
        $this->own($lecture->course);
        $data = $request->validate([
            // الكتب قد تكون كبيرة: حتى 200MB
            'file' => ['required', 'file', 'max:204800', 'mimes:pdf,epub,doc,docx,ppt,pptx,xls,xlsx,zip,txt,png,jpg,jpeg,webp'],
            'kind' => ['nullable', 'in:book,material'],
            'title' => ['nullable', 'string', 'max:200'],
        ]);
        $file = $request->file('file');

        return ['attachment' => $lecture->attachments()->create([
            'kind' => $data['kind'] ?? 'material',
            'title' => $data['title'] ?? null,
            'name' => $file->getClientOriginalName(),
            'path' => $file->store("courses/{$lecture->course_id}/files", 'local'),
            'size' => $file->getSize(),
        ])];
    }

    /** إعادة تجهيز النسخة المحمية للفيديو (مثلاً بعد فشل التحويل) */
    public function reprocessVideo(Lecture $lecture)
    {
        $this->own($lecture->course);
        abort_unless($lecture->video_path, 404);
        abort_unless(Hls::available(), 422, __('برنامج FFmpeg غير مثبّت على الخادم'));
        Hls::start($lecture);

        return ['lecture' => $lecture->fresh()];
    }

    // ---------- مكتبة الدورة: الكتب والمواد ----------
    public function storeResource(Request $request, Course $course)
    {
        $this->own($course);
        $data = $request->validate([
            'kind' => ['required', 'in:book,material'],
            'title' => ['nullable', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:1000'],
            'allow_download' => ['boolean'],
            'file' => ['required', 'file', 'max:512000', 'mimes:pdf,epub,doc,docx,ppt,pptx,xls,xlsx,zip,txt,png,jpg,jpeg,mp3,m4a'],
        ]);
        $file = $request->file('file');

        return ['resource' => $course->resources()->create([
            'kind' => $data['kind'],
            'title' => ($data['title'] ?? null) ?: pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
            'description' => $data['description'] ?? null,
            'name' => $file->getClientOriginalName(),
            'path' => $file->store("courses/{$course->id}/library", 'local'),
            'size' => $file->getSize(),
            'allow_download' => $request->boolean('allow_download'),
            'position' => (int) $course->resources()->max('position') + 1,
        ])];
    }

    public function updateResource(Request $request, CourseResource $resource)
    {
        $this->own($resource->course);
        $resource->update($request->validate([
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:1000'],
            'kind' => ['required', 'in:book,material'],
            'allow_download' => ['boolean'],
        ]));

        return ['resource' => $resource];
    }

    public function destroyResource(CourseResource $resource)
    {
        $this->own($resource->course);
        Storage::disk('local')->delete($resource->path);
        $resource->delete();

        return ['ok' => true];
    }

    /** تعديل عنوان الملف أو نقله بين «الكتب» و«المواد» */
    public function updateAttachment(Request $request, Attachment $attachment)
    {
        $this->own($attachment->lecture->course);
        $attachment->update($request->validate(['kind' => ['sometimes', 'in:book,material'], 'title' => ['nullable', 'string', 'max:200']]));

        return ['attachment' => $attachment];
    }

    public function destroyAttachment(Attachment $attachment)
    {
        $this->own($attachment->lecture->course);
        Storage::disk('local')->delete($attachment->path);
        $attachment->delete();

        return ['ok' => true];
    }

    // ---------- بنك الأسئلة ----------
    private function questionData(Request $request): array
    {
        $data = $request->validate([
            'type' => ['required', 'in:mcq,tf,multi,match,essay'],
            'text' => ['required', 'string', 'max:5000'],
            'options' => ['required_if:type,mcq,multi', 'array', 'max:8'],
            'options.*' => ['required', 'string', 'max:500'],
            'answer' => ['required_if:type,mcq,tf', 'nullable', 'integer', 'min:0'],
            'answers' => ['required_if:type,multi', 'array'],
            'answers.*' => ['integer', 'min:0'],
            'pairs' => ['required_if:type,match', 'array', 'min:2', 'max:8'],
            'pairs.*.left' => ['required', 'string', 'max:300'],
            'pairs.*.right' => ['required', 'string', 'max:300'],
            'points' => ['required', 'integer', 'between:1,100'],
            'explanation' => ['nullable', 'string', 'max:5000'],
        ]);

        $row = ['type' => $data['type'], 'text' => $data['text'], 'points' => $data['points'], 'explanation' => $data['explanation'] ?? null, 'answer' => 0, 'answer_data' => null, 'options' => []];
        switch ($data['type']) {
            case 'tf':
                $row['options'] = ['True', 'False'];
                // no break
            case 'mcq':
                $row['options'] = $row['options'] ?: $data['options'];
                abort_if(count($row['options']) < 2 || $data['answer'] >= count($row['options']), 422, __('الإجابة الصحيحة خارج نطاق الخيارات'));
                $row['answer'] = $data['answer'];
                break;
            case 'multi':
                $answers = collect($data['answers'])->unique()->filter(fn ($i) => $i < count($data['options']))->sort()->values()->all();
                abort_if(count($data['options']) < 2 || ! $answers, 422, __('حدّد إجابة صحيحة واحدة على الأقل'));
                $row['options'] = $data['options'];
                $row['answer_data'] = $answers;
                break;
            case 'match':
                $rights = array_column($data['pairs'], 'right');
                abort_if(count(array_unique($rights)) < count($rights), 422, __('عناصر العمود المقابل يجب ألا تتكرر'));
                $row['options'] = array_column($data['pairs'], 'left');
                $row['answer_data'] = $rights;
                break;
        }

        return $row;
    }

    /** رفع صورة للسؤال أو لشرح الإجابة (ECG، أشعة، شريحة مجهرية…) */
    public function storeQuestionImage(Request $request, Question $question)
    {
        $this->own($question->course);
        $data = $request->validate([
            'kind' => ['required', 'in:question,explanation'],
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:8192'],
        ]);
        $column = $data['kind'] === 'question' ? 'image_path' : 'explanation_image_path';
        if ($question->$column) {
            Storage::disk('local')->delete($question->$column);
        }
        $question->update([$column => $request->file('image')->store("courses/{$question->course_id}/questions", 'local')]);

        return ['question' => $question];
    }

    public function destroyQuestionImage(Request $request, Question $question)
    {
        $this->own($question->course);
        $column = $request->validate(['kind' => ['required', 'in:question,explanation']])['kind'] === 'question' ? 'image_path' : 'explanation_image_path';
        if ($question->$column) {
            Storage::disk('local')->delete($question->$column);
            $question->update([$column => null]);
        }

        return ['question' => $question];
    }

    /** الصورة المميزة للدورة */
    public function storeCover(Request $request, Course $course)
    {
        $this->own($course);
        $request->validate(['cover' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120']]);
        if ($course->cover_path) {
            Storage::disk('local')->delete($course->cover_path);
        }
        $course->update(['cover_path' => $request->file('cover')->store("courses/{$course->id}/cover", 'local')]);

        return ['course' => $course];
    }

    public function destroyCover(Course $course)
    {
        $this->own($course);
        if ($course->cover_path) {
            Storage::disk('local')->delete($course->cover_path);
            $course->update(['cover_path' => null]);
        }

        return ['course' => $course];
    }

    /** رفع صورة لاستخدامها داخل نص محاضرة مكتوبة */
    public function storeImage(Request $request, Course $course)
    {
        $this->own($course);
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:8192']]);
        $path = $request->file('image')->store("courses/{$course->id}/images", 'local');

        return ['url' => "/api/media/courses/{$course->id}/images/".basename($path)];
    }

    // ---------- تصحيح الأسئلة المقالية ----------
    public function submissions(Course $course)
    {
        $this->own($course);
        $attempts = Attempt::whereIn('quiz_id', Quiz::withoutGlobalScope('public')->where('course_id', $course->id)->pluck('id'))->where('status', 'pending')
            ->with('user:id,name,email', 'quiz.questions')->oldest()->limit(100)->get();

        return ['submissions' => $attempts->map(fn (Attempt $a) => [
            'id' => $a->id, 'student' => $a->user->name, 'email' => $a->user->email, 'quiz' => $a->quiz->title, 'date' => $a->created_at,
            'auto_score' => $a->score, 'total' => $a->total,
            'essays' => $a->quiz->questions->where('type', 'essay')->map(fn ($q) => [
                'id' => $q->id, 'text' => $q->text, 'points' => $q->points, 'model_answer' => $q->explanation,
                'image_url' => $q->image_url, 'answer' => $a->answers[$q->id] ?? '',
            ])->values(),
        ])];
    }

    public function gradeAttempt(Request $request, Attempt $attempt)
    {
        $quiz = $attempt->quiz;
        $this->own($quiz->course);
        $data = $request->validate([
            'grades' => ['required', 'array'],
            'grades.*.points' => ['required', 'integer', 'min:0'],
            'grades.*.feedback' => ['nullable', 'string', 'max:2000'],
        ]);
        $essays = $quiz->questions->where('type', 'essay');
        abort_if($essays->pluck('id')->diff(array_keys($data['grades']))->isNotEmpty(), 422, __('أدخل درجة لكل سؤال مقالي'));

        $result = Grader::attempt($quiz->questions, $attempt->answers ?? [], $data['grades']);
        $percent = (int) round($result['score'] / max($result['total'], 1) * 100);
        $attempt->update([
            'score' => $result['score'], 'total' => $result['total'], 'percent' => $percent,
            'passed' => $percent >= $quiz->pass_mark, 'status' => 'graded', 'grades' => $data['grades'],
        ]);
        Notify::send($attempt->user_id, 'graded', ['quiz' => $quiz->title, 'percent' => $percent, 'passed' => $percent >= $quiz->pass_mark], "/profile?tab=grades");

        return ['ok' => true];
    }

    public function storeQuestion(Request $request, Course $course)
    {
        $this->own($course);

        return ['question' => $course->questions()->create($this->questionData($request))];
    }

    public function updateQuestion(Request $request, Question $question)
    {
        $this->own($question->course);
        $question->update($this->questionData($request));

        return ['question' => $question];
    }

    public function destroyQuestion(Question $question)
    {
        $this->own($question->course);
        Storage::disk('local')->delete(array_filter([$question->image_path, $question->explanation_image_path]));
        $question->delete();

        return ['ok' => true];
    }

    // ---------- الاختبارات والواجبات ----------
    private function saveQuiz(Request $request, Quiz $quiz): Quiz
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:190'],
            'kind' => ['required', 'in:quiz,assignment,practice,assessment'],
            'pass_mark' => ['required', 'integer', 'between:1,100'],
            'time_limit' => ['nullable', 'integer', 'between:1,600'],
            'is_published' => ['boolean'],
            'section_id' => ['nullable', 'integer'],
            'question_ids' => ['required', 'array', 'min:1'],
            'question_ids.*' => ['integer'],
        ]);
        // الأسئلة يجب أن تكون من بنك أسئلة نفس الدورة
        $ids = Question::where('course_id', $quiz->course_id)->whereIn('id', $data['question_ids'])->pluck('id')->all();
        $ordered = array_values(array_filter($data['question_ids'], fn ($id) => in_array($id, $ids)));
        abort_if(! $ordered, 422, __('اختر سؤالاً واحداً على الأقل من بنك الأسئلة'));

        // بنك الأسئلة والتقييمات الذاتية أقسام مستقلة في الدورة، لا عناصر في المنهج
        if (in_array($data['kind'], ['practice', 'assessment'])) {
            $data['section_id'] = null;
        }
        $data['section_id'] = isset($data['section_id']) ? Section::where('course_id', $quiz->course_id)->findOrFail($data['section_id'])->id : null;
        if (! $quiz->exists || $quiz->section_id !== $data['section_id']) {
            $quiz->position = 1000000;
        }
        $quiz->fill(collect($data)->except('question_ids')->all())->save();
        Curriculum::resequence($quiz->course);
        $quiz->questions()->sync(collect($ordered)->mapWithKeys(fn ($id, $i) => [$id => ['position' => $i]]));

        return $quiz->load('questions:id');
    }

    public function storeQuiz(Request $request, Course $course)
    {
        $this->own($course);

        return ['quiz' => $this->saveQuiz($request, new Quiz(['course_id' => $course->id]))];
    }

    public function updateQuiz(Request $request, Quiz $quiz)
    {
        $this->own($quiz->course);

        return ['quiz' => $this->saveQuiz($request, $quiz)];
    }

    /**
     * إضافة أسئلة محددة إلى مجموعة (بنك أسئلة، تقييم ذاتي، اختبار) أو إزالتها منها، دفعة واحدة.
     * يمكن إنشاء مجموعة جديدة مباشرة بالأسئلة المحددة.
     */
    public function assignQuestions(Request $request, Course $course)
    {
        $this->own($course);
        $data = $request->validate([
            'question_ids' => ['required', 'array', 'min:1', 'max:5000'],
            'question_ids.*' => ['integer'],
            'action' => ['required', 'in:add,remove'],
            'quiz_id' => ['nullable', 'integer', 'required_without:new_kind'],
            'new_kind' => ['nullable', 'in:practice,assessment', 'required_without:quiz_id'],
            'new_title' => ['nullable', 'string', 'max:190'],
        ]);
        $ids = Question::where('course_id', $course->id)->whereIn('id', $data['question_ids'])->pluck('id');
        abort_if($ids->isEmpty(), 422, __('اختر سؤالاً واحداً على الأقل'));

        if (empty($data['quiz_id'])) {
            abort_if($data['action'] === 'remove', 422, __('اختر المجموعة التي تريد الإزالة منها'));
            $quiz = Quiz::create([
                'course_id' => $course->id, 'kind' => $data['new_kind'], 'pass_mark' => 60, 'is_published' => true, 'position' => 1000000,
                'title' => trim($data['new_title'] ?? '') ?: ($data['new_kind'] === 'practice' ? 'بنك الأسئلة' : 'تقييم ذاتي'),
            ]);
            Curriculum::resequence($course);
        } else {
            $quiz = Quiz::where('course_id', $course->id)->findOrFail($data['quiz_id']);
        }

        $current = $quiz->questions()->orderBy('question_quiz.position')->pluck('questions.id');
        if ($data['action'] === 'add') {
            $next = $current->concat($ids->diff($current))->values();
        } else {
            $next = $current->diff($ids)->values();
            abort_if($next->isEmpty(), 422, __('لا يمكن أن تبقى «:title» بلا أسئلة. احذفها من «الاختبارات والتقييمات» بدلاً من ذلك.', ['title' => $quiz->title]));
        }
        $quiz->questions()->sync($next->mapWithKeys(fn ($id, $i) => [$id => ['position' => $i]])->all());

        return ['quiz' => $quiz->load('questions:id'), 'changed' => $data['action'] === 'add' ? $next->count() - $current->count() : $current->count() - $next->count()];
    }

    /** إعادة تسمية مجموعة (بنك أسئلة، تقييم، اختبار) دون فتح نموذج التعديل الكامل */
    public function renameQuiz(Request $request, Quiz $quiz)
    {
        $this->own($quiz->course);
        $quiz->update($request->validate(['title' => ['required', 'string', 'max:190']]));

        return ['quiz' => $quiz->only(['id', 'title'])];
    }

    public function destroyQuiz(Quiz $quiz)
    {
        $this->own($quiz->course);
        $quiz->delete();

        return ['ok' => true];
    }

    // ---------- متابعة أداء الطلاب ----------
    public function students(Course $course)
    {
        $this->own($course);
        $lectureIds = $course->lectures()->pluck('id');
        $quizIds = $course->quizzes()->pluck('id');
        $total = max($lectureIds->count(), 1);

        $students = $course->students()->get(['users.id', 'name', 'email']);
        $done = LectureProgress::whereIn('lecture_id', $lectureIds)->whereNotNull('completed_at')
            ->selectRaw('user_id, count(*) as c, max(completed_at) as last')->groupBy('user_id')->get()->keyBy('user_id');
        $scores = Attempt::whereIn('quiz_id', $quizIds)
            ->selectRaw('user_id, avg(percent) as avg, count(*) as tries, count(distinct case when passed = 1 then quiz_id end) as passed')
            ->groupBy('user_id')->get()->keyBy('user_id');

        $points = DB::table('achievements')->whereIn('user_id', $students->pluck('id'))->selectRaw('user_id, sum(points) as p')->groupBy('user_id')->pluck('p', 'user_id');

        return [
            'quizzes_count' => $quizIds->count(),
            'students' => $students->map(fn ($s) => [
                'id' => $s->id, 'name' => $s->name, 'email' => $s->email,
                'enrolled_at' => $s->pivot->created_at,
                'progress' => (int) round(($done->get($s->id)->c ?? 0) / $total * 100),
                'last_activity' => $done->get($s->id)->last ?? null,
                'avg_score' => isset($scores[$s->id]) ? (int) round($scores[$s->id]->avg) : null,
                'attempts' => $scores->get($s->id)->tries ?? 0,
                'quizzes_passed' => $scores->get($s->id)->passed ?? 0,
                'points' => (int) ($points[$s->id] ?? 0),
            ])->sortByDesc('progress')->values(),
        ];
    }
}
