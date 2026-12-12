<?php

namespace App\Console\Commands;

use App\Models\Subscription;
use App\Services\Mailer;
use Illuminate\Console\Command;

/** تذكير بالبريد قبل انتهاء الاشتراك بـ 7 أيام وبيوم واحد (يعمل يومياً عبر المجدول) */
class SubscriptionReminders extends Command
{
    protected $signature = 'app:subscription-reminders';

    protected $description = 'Email students whose course subscription ends in 7 days or 1 day';

    public function handle(): int
    {
        $sent = 0;
        foreach ([7, 1] as $days) {
            $day = now()->addDays($days);
            $subs = Subscription::active()->with('user', 'course')
                ->whereBetween('ends_at', [$day->copy()->startOfDay(), $day->copy()->endOfDay()])->get();
            foreach ($subs as $sub) {
                // لا تذكير إن جدّد الطالب مسبقاً (لديه اشتراك آخر أبعد في الدورة نفسها)
                if ($sub->lifetime || ! $sub->user?->is_active || $sub->user->activeSubscription($sub->course_id)?->id !== $sub->id) {
                    continue;
                }
                $sent += (int) Mailer::send($sub->user, 'expiring', 'اشتراكك في :course ينتهي قريباً', ['course' => $sub->course->title], [
                    'course' => $sub->course->title, 'days' => $days, 'ends' => $sub->ends_at,
                    'link' => rtrim(config('app.url'), '/')."/courses/{$sub->course_id}#pricing",
                ]);
            }
        }
        $this->info("Sent $sent reminder(s).");

        return self::SUCCESS;
    }
}
