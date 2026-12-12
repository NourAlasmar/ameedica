<?php

namespace App\Console\Commands;

use App\Models\Lecture;
use App\Services\Video\Kinescope;
use Illuminate\Console\Command;

/** مزامنة Kinescope: تحديث حالة الفيديوهات قيد المعالجة، و --import لرفع الفيديوهات الحالية التي لم تُرفع بعد. */
class KinescopeSync extends Command
{
    protected $signature = 'app:kinescope-sync {--import : رفع الفيديوهات الموجودة التي لم تُرفع إلى Kinescope} {--lecture= : محاضرة واحدة}';

    protected $description = 'Upload lecture videos to Kinescope and refresh their status';

    public function handle(): int
    {
        if (! Kinescope::configured()) {
            $this->warn('Kinescope is not configured (KINESCOPE_API_TOKEN and KINESCOPE_PROJECT_ID are required).');

            return self::SUCCESS;
        }
        $base = Lecture::withoutGlobalScope('public')->whereNotNull('video_path')->when($this->option('lecture'), fn ($q, $id) => $q->whereKey($id));

        if ($this->option('import')) {
            // ما زال قيد الضغط يُرفع تلقائياً بعد انتهائه
            $pending = (clone $base)->where(fn ($q) => $q->whereNull('kinescope_id')->orWhere('kinescope_status', 'failed'))
                ->where(fn ($q) => $q->whereNull('hls_status')->orWhereNotIn('hls_status', ['pending', 'compressing']))->get();
            foreach ($pending as $lecture) {
                try {
                    Kinescope::delete($lecture->kinescope_id);
                    Kinescope::import($lecture);
                    $this->info("Uploaded #{$lecture->id} {$lecture->title} → {$lecture->fresh()->kinescope_id}");
                } catch (\Throwable $e) {
                    $this->error("#{$lecture->id}: ".$e->getMessage());
                }
            }
        }

        foreach ((clone $base)->whereNotNull('kinescope_id')->where('kinescope_status', 'processing')->get() as $lecture) {
            $this->line("#{$lecture->id} {$lecture->title}: ".Kinescope::refresh($lecture));
        }

        return self::SUCCESS;
    }
}
