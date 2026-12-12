<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\CourseResource;
use App\Models\Attempt;
use App\Models\Course;
use App\Models\Question;
use App\Models\Lecture;
use App\Models\User;
use App\Services\Access;
use App\Services\DeviceGuard;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class MediaController extends Controller
{
    /**
     * بث الفيديو: الملفات خارج المجلد العام، والوصول عبر رابط موقّع مؤقت مرتبط بالمستخدم،
     * مع إعادة التحقق من الاشتراك عند كل طلب. يدعم Range للتقديم والتأخير.
     */
    public function video(Request $request, Lecture $lecture)
    {
        $user = User::find($request->integer('u'));
        // الملف الأصلي للمعاينة من المحاضر/الإدارة فقط؛ الطلاب يشاهدون النسخة المشفّرة
        abort_unless($user && $user->is_active && Access::manages($user, $lecture->course), 403);
        // رابط البث يعمل فقط من جهاز الطالب المسجَّل وجلسته سارية
        abort_if(DeviceGuard::applies($user) && ! DeviceGuard::isVerified($request, $user), 403);
        abort_unless($lecture->video_path && Storage::disk('local')->exists($lecture->video_path), 404);

        return response()->file(Storage::disk('local')->path($lecture->video_path), [
            'Content-Type' => $lecture->video_mime ?: 'video/mp4',
            'Content-Disposition' => 'inline',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** صورة السؤال لمن يملك الوصول للدورة؛ صورة الشرح فقط بعد أن يسلّم الطالب محاولة تتضمن السؤال */
    public function questionImage(Request $request, Question $question, string $kind)
    {
        $user = $request->user();
        $quizIds = DB::table('question_quiz')->where('question_id', $question->id)->pluck('quiz_id');
        abort_unless(Access::course($user, $question->course)
            || \App\Models\Quiz::whereIn('id', $quizIds)->get()->contains(fn ($quiz) => Access::trial($user, $quiz) && \App\Services\TrialService::questions($user, $quiz)->contains('id', $question->id)), 403);
        if ($kind === 'explanation' && ! Access::manages($user, $question->course)) {
            abort_unless(Attempt::where('user_id', $user->id)->whereIn('quiz_id', $quizIds)->exists(), 403);
        }
        $path = $kind === 'question' ? $question->image_path : $question->explanation_image_path;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return response()->file(Storage::disk('local')->path($path), ['Cache-Control' => 'private, max-age=3600']);
    }

    /** الصورة المميزة للدورة — عامة لأنها تظهر في كتالوج الدورات للزوار */
    public function courseCover(Course $course)
    {
        abort_unless($course->cover_path && Storage::disk('local')->exists($course->cover_path), 404);

        return response()->file(Storage::disk('local')->path($course->cover_path), ['Cache-Control' => 'public, max-age=86400']);
    }

    /** الصور المدرجة داخل نصوص المحاضرات المكتوبة */
    public function courseImage(Course $course, string $name)
    {
        $path = "courses/{$course->id}/images/{$name}";
        abort_unless(Storage::disk('local')->exists($path), 404);

        return response()->file(Storage::disk('local')->path($path), ['Cache-Control' => 'private, max-age=3600']);
    }

    /** كتب ومواد الدورة: فتح في المتصفح (?view=1) أو تنزيل — للمشتركين في الدورة فقط */
    public function resource(Request $request, CourseResource $resource)
    {
        $allowed = $resource->isPrivate() ? Access::privateItem($request->user(), $resource) : Access::course($request->user(), $resource->course);
        abort_unless($allowed, 402, __('الكتب والمواد متاحة للمشتركين في الدورة فقط'));
        abort_unless(Storage::disk('local')->exists($resource->path), 404);

        return $request->boolean('view')
            ? Storage::disk('local')->response($resource->path, $resource->name, ['Content-Disposition' => 'inline; filename="'.addslashes($resource->name).'"', 'Cache-Control' => 'private, no-store'])
            : Storage::disk('local')->download($resource->path, $resource->name);
    }

    /** الملف الأصلي للفيديو — لمنصة البث (Kinescope) فقط عبر رابط موقّع مؤقت */
    public function source(Lecture $lecture)
    {
        abort_unless($lecture->video_path && Storage::disk('local')->exists($lecture->video_path), 404);

        return response()->file(Storage::disk('local')->path($lecture->video_path), ['Content-Type' => $lecture->video_mime ?: 'video/mp4', 'Cache-Control' => 'private, no-store']);
    }

    public function attachment(Request $request, Attachment $attachment)
    {
        $user = $request->user();
        abort_unless(Access::lecture($user, $attachment->lecture), 402, __('الكتب والمواد متاحة للمشتركين في الدورة فقط'));
        // كتب ومواد محاضرات التجربة: حسب إعداد الأدمن
        $viaTrial = ! Access::course($user, $attachment->lecture->course) && ! $attachment->lecture->is_free && ! Access::manages($user, $attachment->lecture->course);
        abort_if($viaTrial && ! \App\Services\TrialService::settings()['files'], 402, __('الكتب والمواد متاحة للمشتركين في الدورة فقط'));
        abort_unless(Storage::disk('local')->exists($attachment->path), 404);

        // ?view=1: فتح PDF في المتصفح بدل التنزيل
        return $request->boolean('view')
            ? Storage::disk('local')->response($attachment->path, $attachment->name, ['Content-Disposition' => 'inline; filename="'.addslashes($attachment->name).'"', 'Cache-Control' => 'private, no-store'])
            : Storage::disk('local')->download($attachment->path, $attachment->name);
    }
}
