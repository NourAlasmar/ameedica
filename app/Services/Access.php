<?php

namespace App\Services;

use App\Models\Course;
use App\Models\Lecture;
use App\Models\User;

class Access
{
    public static function manages(?User $user, Course $course): bool
    {
        return $user && ($user->managesAllCourses() || $course->instructor_id === $user->id);
    }

    /** الوصول لكامل محتوى الدورة: المالك/الإدارة أو مشترك فعّال في هذه الدورة */
    public static function course(?User $user, Course $course): bool
    {
        if (! $user) {
            return false;
        }
        if (self::manages($user, $course)) {
            return true;
        }

        return $course->is_published && $user->hasActiveSubscription($course->id);
    }

    /** محتوى Live خاص (اختبار/ملف/تسجيل): لصاحبه ما دام اشتراك Live فعّالاً، وللمحاضر/الإدارة */
    public static function privateItem(?User $user, $item): bool
    {
        if (! $user) {
            return false;
        }

        return self::manages($user, $item->course)
            || ($item->private_user_id === $user->id && $item->liveSubscription?->status === 'active' && $item->liveSubscription->ends_at->isFuture());
    }

    public static function quiz(?User $user, \App\Models\Quiz $quiz): bool
    {
        if ($quiz->isPrivate()) {
            return self::privateItem($user, $quiz);
        }

        return self::course($user, $quiz->course) || self::trial($user, $quiz);
    }

    /** محاضرة أو اختبار يختاره الأدمن للفترة التجريبية، أثناء تجربة فعّالة */
    public static function trial(?User $user, $item): bool
    {
        return $user && $item->in_trial && $item->course->is_published && ($item->is_published ?? true) && TrialService::active($user);
    }

    public static function lecture(?User $user, Lecture $lecture): bool
    {
        if (! $user) {
            return false;
        }

        // تسجيل Live خاص: لصاحبه فقط ما دام اشتراك Live فعّالاً، وللمحاضر/الإدارة
        if ($lecture->isPrivate()) {
            return self::privateItem($user, $lecture);
        }

        // محاضرة مشمولة بالتجربة المجانية أثناء تجربة فعّالة
        if (self::trial($user, $lecture)) {
            return true;
        }

        return ($lecture->is_free && $lecture->course->is_published) || self::course($user, $lecture->course);
    }
}
