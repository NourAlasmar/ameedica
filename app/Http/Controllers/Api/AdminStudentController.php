<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\DeviceRequest;
use App\Models\Discussion;
use App\Models\Enrollment;
use App\Models\LectureProgress;
use App\Models\Note;
use App\Models\Plan;
use App\Models\Review;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Achievements;
use App\Services\DeviceGuard;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** صفحة الطالب في لوحة الإدارة: كل ما يخصه مع أدوات التحكم فيه */
class AdminStudentController extends Controller
{
    public function show(User $user, ProfileController $profile)
    {
        $data = $profile->build($user);

        return [
            ...$data,
            'user' => [
                ...$user->only(['id', 'name', 'email', 'role', 'is_active', 'created_at']),
                'avatar_url' => $user->avatar_url,
            ],
            'active_subscriptions' => $user->activeSubscriptions(),
            'subscriptions' => $user->subscriptions()->with('plan:id,name,months,days', 'course:id,title')->latest()->get(),
            'payments' => $user->payments()->with('plan:id,name,months,days,course_id', 'plan.course:id,title', 'coupon:id,code')->latest()->get(),
            'plans' => Plan::with('course:id,title')->orderBy('course_id')->orderBy('type')->orderBy('price')->get(['id', 'course_id', 'type', 'name', 'months', 'days', 'price']),
            'devices' => $user->devices()->oldest()->get(['id', 'type', 'name', 'ip', 'last_seen_at', 'verified_until', 'created_at']),
            'device_limit' => DeviceGuard::limit($user),
            'device_requests' => DeviceRequest::where('user_id', $user->id)->latest()->limit(20)->get(),
            'attempts' => Attempt::where('user_id', $user->id)->with('quiz:id,title,kind,course_id', 'quiz.course:id,title')->latest()->limit(200)->get()
                ->map(fn ($a) => [
                    'id' => $a->id, 'quiz' => $a->quiz?->title, 'course' => $a->quiz?->course?->title, 'kind' => $a->quiz?->kind,
                    'score' => $a->score, 'total' => $a->total, 'percent' => $a->percent, 'passed' => $a->passed, 'status' => $a->status, 'date' => $a->created_at,
                ]),
            'certificates' => Certificate::where('user_id', $user->id)->with('course:id,title')->latest()->get()
                ->map(fn ($c) => ['id' => $c->id, 'code' => $c->code, 'course_id' => $c->course_id, 'course' => $c->course->title, 'date' => $c->created_at]),
            'available_courses' => Course::whereNotIn('id', Enrollment::where('user_id', $user->id)->select('course_id'))->orderBy('title')->get(['id', 'title']),
            'discussions' => Discussion::where('user_id', $user->id)->with('lecture:id,title')->latest()->limit(50)->get()
                ->map(fn ($d) => ['id' => $d->id, 'body' => $d->body, 'lecture_id' => $d->lecture_id, 'lecture' => $d->lecture?->title, 'reply' => (bool) $d->parent_id, 'date' => $d->created_at]),
            'reviews' => Review::where('user_id', $user->id)->with('course:id,title')->latest()->get()
                ->map(fn ($r) => ['id' => $r->id, 'course' => $r->course->title, 'rating' => $r->rating, 'comment' => $r->comment, 'date' => $r->created_at]),
            'notes_count' => Note::where('user_id', $user->id)->count(),
        ];
    }

    // ---------- الاشتراك ----------
    /**
     * منح اشتراك يدوي (بلا دفع) في دورة الخطة المختارة، يحل محل اشتراكه الحالي فيها.
     * بلا أيام = مدة الخطة نفسها (أو مدى الحياة).
     */
    public function grantSubscription(Request $request, User $user)
    {
        $data = $request->validate(['plan_id' => ['required', 'exists:plans,id'], 'days' => ['nullable', 'integer', 'between:1,3650']]);
        $plan = Plan::with('course:id,title')->findOrFail($data['plan_id']);
        $user->subscriptions()->where('status', 'active')->where('course_id', $plan->course_id)->where('type', $plan->type)->update(['status' => 'replaced']);
        $ends = ! empty($data['days']) ? now()->addDays($data['days']) : $plan->endsFrom(now());
        $sub = Subscription::create(['user_id' => $user->id, 'plan_id' => $plan->id, 'course_id' => $plan->course_id, 'type' => $plan->type, 'starts_at' => now(), 'ends_at' => $ends]);
        \App\Services\Billing::notifyActivated($sub);
        Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $plan->course_id]);
        Notify::send($user, 'subscription_granted', ['days' => ! $plan->lifetime || ! empty($data['days']) ? (int) now()->diffInDays($ends, true) : null, 'course' => $plan->course->title], "/courses/{$plan->course_id}");

        return ['ok' => true];
    }

    public function extendSubscription(Request $request, User $user)
    {
        $data = $request->validate(['subscription_id' => ['required', 'integer'], 'days' => ['required', 'integer', 'between:-3650,3650', 'not_in:0']]);
        $current = $user->subscriptions()->active()->findOrFail($data['subscription_id']);
        abort_if($current->lifetime, 422, __('هذا الاشتراك مدى الحياة'));
        $current->update(['ends_at' => $current->ends_at->copy()->addDays($data['days'])]);

        return ['ok' => true];
    }

    // ---------- الأجهزة ----------
    /** ينهي جلسات كل أجهزة الطالب فوراً؛ سيُطلب منه رمز التحقق عند الدخول التالي */
    public function endSessions(User $user)
    {
        $user->devices()->update(['verified_until' => now()->subMinute()]);
        DB::table('sessions')->where('user_id', $user->id)->delete();

        return ['ok' => true];
    }

    // ---------- الدورات والتقدّم ----------
    public function enroll(Request $request, User $user)
    {
        $data = $request->validate(['course_id' => ['required', 'exists:courses,id']]);
        Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $data['course_id']]);

        return ['ok' => true];
    }

    public function unenroll(User $user, Course $course)
    {
        Enrollment::where('user_id', $user->id)->where('course_id', $course->id)->delete();

        return ['ok' => true];
    }

    /** يصفّر تقدّم الطالب في محاضرات الدورة (لا يمسّ نتائج اختباراته ولا شهادته) */
    public function resetProgress(User $user, Course $course)
    {
        LectureProgress::where('user_id', $user->id)->whereIn('lecture_id', $course->lectures()->pluck('id'))->delete();

        return ['ok' => true];
    }

    /** يكمل كل محاضرات الدورة للطالب */
    public function completeCourse(User $user, Course $course)
    {
        Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $course->id]);
        foreach ($course->lectures()->pluck('id') as $lectureId) {
            $row = LectureProgress::firstOrNew(['user_id' => $user->id, 'lecture_id' => $lectureId]);
            $row->completed_at ??= now();
            $row->save();
        }

        return ['ok' => true];
    }

    /** إصدار شهادة يدوياً دون اشتراط إكمال الدورة */
    public function issueCertificate(User $user, Course $course)
    {
        Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $course->id]);
        $cert = Certificate::firstOrCreate(['user_id' => $user->id, 'course_id' => $course->id], ['code' => 'CERT-'.Str::upper(Str::random(10))]);
        if ($cert->wasRecentlyCreated) {
            Notify::send($user, 'certificate_issued', ['course' => $course->title], "/certificate/{$cert->code}");
        }

        return ['code' => $cert->code];
    }

    public function revokeCertificate(Certificate $certificate)
    {
        $certificate->delete();

        return ['ok' => true];
    }

    public function destroyAttempt(Attempt $attempt)
    {
        $attempt->delete();

        return ['ok' => true];
    }

    public function destroyReview(Review $review)
    {
        $review->delete();

        return ['ok' => true];
    }

    public function destroyDiscussion(Discussion $discussion)
    {
        $discussion->delete();

        return ['ok' => true];
    }

    // ---------- الإنجازات ----------
    public function grantAchievement(Request $request, User $user)
    {
        $key = $request->validate(['key' => ['required', 'string']])['key'];
        abort_unless(isset(Achievements::DEFINITIONS[$key]), 422);
        DB::table('achievements')->insertOrIgnore([
            'user_id' => $user->id, 'key' => $key, 'points' => Achievements::DEFINITIONS[$key][2], 'unlocked_at' => now(),
        ]);

        return ['ok' => true];
    }

    /** سحب وسام؛ إن كان الطالب ما زال يستوفي شرطه فسيُمنح له تلقائياً من جديد */
    public function revokeAchievement(User $user, string $key)
    {
        DB::table('achievements')->where('user_id', $user->id)->where('key', $key)->delete();

        return ['ok' => true];
    }
}
