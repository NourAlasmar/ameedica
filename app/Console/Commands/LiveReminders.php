<?php

namespace App\Console\Commands;

use App\Models\LiveSession;
use App\Services\Mailer;
use App\Services\Notify;
use Illuminate\Console\Command;

/** تذكير الطالب قبل جلسته المباشرة بساعة (بريد + إشعار)، مرة واحدة لكل موعد */
class LiveReminders extends Command
{
    protected $signature = 'app:live-reminders';

    protected $description = 'Remind students one hour before their live session';

    public function handle(): int
    {
        $sessions = LiveSession::where('status', 'scheduled')->whereNull('reminded_at')
            ->whereBetween('starts_at', [now(), now()->addMinutes(65)])
            ->with('subscription.user', 'subscription.course')->get();
        foreach ($sessions as $s) {
            $sub = $s->subscription;
            if ($sub->status !== 'active' || ! $sub->user?->is_active) {
                continue;
            }
            Mailer::send($sub->user, 'live-session', 'تذكير: جلستك المباشرة :title', ['title' => $s->title],
                ['session' => $s, 'course' => $sub->course->title, 'kind' => 'reminder', 'link' => rtrim(config('app.url'), '/').'/live']);
            Notify::send($sub->user, 'live_session', ['title' => $s->title, 'starts_at' => $s->starts_at->toIso8601String(), 'kind' => 'reminder'], '/live');
            $s->update(['reminded_at' => now()]);
        }
        $this->info("Reminded {$sessions->count()} session(s).");

        // حضور جلسات Zoom تلقائياً بعد انتهائها (من وقت وجود الطالب في الغرفة داخل المنصة)،
        // إن لم يسجّله المدير يدوياً. المدير يستطيع تعديله لاحقاً من «تقرير الجلسة».
        $ended = LiveSession::where('status', 'scheduled')->whereNotNull('zoom_meeting_id')->whereNull('attendance')
            ->where('starts_at', '<', now()->subMinutes(15))->get()
            ->filter(fn (LiveSession $s) => $s->endsAt()->lt(now()->subMinutes(10)));
        $ended->each->finalizeAttendance();

        // الجلسات الجماعية: تذكير كل المستهدفين قبل ساعة، وحسم الحضور بعد انتهائها بـ 10 دقائق
        $groups = \App\Models\GroupSession::where('status', 'scheduled')->whereNull('reminded_at')
            ->whereBetween('starts_at', [now(), now()->addMinutes(65)])->get();
        foreach ($groups as $g) {
            $g->update(['reminded_at' => now()]);
            \App\Http\Controllers\Api\GroupSessionController::notifyAll($g, 'reminder');
        }
        $finished = \App\Models\GroupSession::whereNull('finalized_at')->where('status', '!=', 'cancelled')
            ->where('starts_at', '<', now()->subMinutes(15))->get()
            ->filter(fn ($g) => $g->endsAt()->lt(now()->subMinutes(10)));
        $finished->each->finalizeAttendance();

        return self::SUCCESS;
    }
}
