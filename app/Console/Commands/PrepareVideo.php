<?php

namespace App\Console\Commands;

use App\Models\Lecture;
use App\Services\Video\Hls;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

/** يضغط فيديو المحاضرة ثم يحوّله إلى HLS مشفّر (ويرفعه إلى Kinescope إن كان مفعّلاً). --pending (الافتراضي) يعالج الدور فيديو بعد فيديو بعامل واحد */
class PrepareVideo extends Command
{
    protected $signature = 'app:prepare-video {lecture? : رقم المحاضرة} {--pending : معالجة كل الفيديوهات المنتظرة} {--all : إعادة تجهيز كل الفيديوهات}';

    protected $description = 'Encrypt lecture videos into protected HLS segments with rotating keys';

    public function handle(): int
    {
        $query = Lecture::withoutGlobalScope('public')->whereNotNull('video_path');
        if ($this->argument('lecture') || $this->option('all')) {
            $lectures = $this->argument('lecture') ? $query->whereKey($this->argument('lecture'))->get() : $query->get();
            foreach ($lectures as $lecture) {
                $this->prepare($lecture);
            }

            return self::SUCCESS;
        }

        // الدور: عامل واحد فقط يجهّز الفيديوهات واحداً بعد الآخر (الأقدم أولاً)، فلا يثقل السيرفر على الطلاب.
        // كل رفع جديد يحاول تشغيل العامل؛ إن كان يعمل أصلاً يخرج فوراً، والعامل الحالي سيلتقط الفيديو الجديد.
        $lock = Cache::lock('video-worker', 6 * 3600);
        if (! $lock->get()) {
            $this->line('Another video worker is running; the new video waits its turn.');

            return self::SUCCESS;
        }
        try {
            $done = [];
            while ($lecture = $this->next($done)) {
                $done[] = $lecture->id;
                $this->prepare($lecture);
            }
        } finally {
            $lock->release();
        }

        return self::SUCCESS;
    }

    /** الفيديو التالي في الدور؛ والعالق في «processing/compressing» أكثر من 3 ساعات يُعاد */
    private function next(array $skip): ?Lecture
    {
        return Lecture::withoutGlobalScope('public')->whereNotNull('video_path')->whereNotIn('id', $skip ?: [0])
            ->where(fn ($q) => $q->where('hls_status', 'pending')->orWhereNull('hls_status')
                ->orWhere(fn ($w) => $w->whereIn('hls_status', ['processing', 'compressing'])->where('updated_at', '<', now()->subHours(3))))
            ->orderBy('updated_at')->orderBy('id')->first();
    }

    private function prepare(Lecture $lecture): void
    {
        $this->info("Preparing lecture #{$lecture->id}: {$lecture->title}");
        try {
            Hls::process($lecture);
            $this->info('  ready');
        } catch (\Throwable $e) {
            $this->error('  failed: '.$e->getMessage());
        }
    }
}
