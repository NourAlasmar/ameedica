<?php

namespace App\Services;

use App\Models\Course;
use App\Models\User;
use App\Models\UserNotification;

/** إرسال إشعارات الجرس. الأنواع ونصوصها معرّفة في الواجهة (resources/js/lib/notifications.jsx). */
class Notify
{
    /** @param  User|int|iterable<int>  $to  مستخدم أو رقمه أو قائمة أرقام */
    public static function send(mixed $to, string $type, array $data = [], ?string $link = null, ?int $except = null): void
    {
        $ids = $to instanceof User ? [$to->id] : (is_iterable($to) ? collect($to)->all() : [$to]);
        foreach (array_unique(array_filter($ids)) as $id) {
            if ($id !== $except) {
                UserNotification::create(['user_id' => $id, 'type' => $type, 'data' => $data, 'link' => $link]);
            }
        }
    }

    /** من يدير الدورة: محاضرها وكل حسابات الإدارة */
    public static function managers(Course $course): array
    {
        return User::where('role', 'admin')->pluck('id')->push($course->instructor_id)->unique()->all();
    }

    public static function admins(): array
    {
        return User::where('role', 'admin')->pluck('id')->all();
    }
}
