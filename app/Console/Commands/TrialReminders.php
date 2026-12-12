<?php

namespace App\Console\Commands;

use App\Models\Trial;
use App\Services\Mailer;
use App\Services\Notify;
use Illuminate\Console\Command;

/** تذكير قبل انتهاء التجربة بـ 24 ساعة، وإشعار عند انتهائها (مرة واحدة لكل منهما) */
class TrialReminders extends Command
{
    protected $signature = 'app:trial-reminders';

    protected $description = 'Remind trial users before and after their free trial ends';

    public function handle(): int
    {
        $link = rtrim(config('app.url'), '/').'/plans';
        // التذكير قبل الانتهاء بالمدة التي يحددها الأدمن (0 = بلا تذكير)
        $before = (int) \App\Services\TrialService::settings()['reminder_hours'];
        $ending = $before > 0 ? Trial::with('user')->whereNull('cancelled_at')->whereNull('reminded_at')->whereNull('converted_at')
            ->whereBetween('ends_at', [now(), now()->addHours($before)])->get() : collect();
        foreach ($ending as $t) {
            Mailer::send($t->user, 'trial', 'تجربتك المجانية تنتهي قريباً', [], ['kind' => 'ending', 'trial' => $t, 'link' => $link]);
            Notify::send($t->user, 'trial_ending', ['ends_at' => $t->ends_at->toIso8601String()], '/plans');
            $t->update(['reminded_at' => now()]);
        }
        $ended = Trial::with('user')->whereNull('cancelled_at')->whereNull('ended_notified_at')->where('ends_at', '<=', now())->get();
        foreach ($ended as $t) {
            if (! $t->converted_at) {
                Mailer::send($t->user, 'trial', 'انتهت تجربتك المجانية', [], ['kind' => 'ended', 'trial' => $t, 'link' => $link]);
                Notify::send($t->user, 'trial_ended', [], '/plans');
            }
            $t->update(['ended_notified_at' => now()]);
        }
        $this->info("Reminded {$ending->count()}, ended {$ended->count()}.");

        return self::SUCCESS;
    }
}
