<?php

namespace App\Services\Video;

use App\Models\Lecture;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;

/**
 * تجهيز الفيديو المحمي:
 * 1) FFmpeg يحوّل الفيديو إلى أجزاء HLS قصيرة (H.264 + AAC).
 * 2) كل جزء يُشفّر AES-128-CBC بمتجه IV خاص به، وكل مجموعة أجزاء لها مفتاح مختلف (تدوير المفاتيح).
 * 3) المفاتيح تُخزّن في قاعدة البيانات مشفّرة بمفتاح التطبيق، ولا تُعطى إلا لجلسة مشاهدة سارية.
 * قائمة التشغيل لا تُحفظ كملف؛ تُبنى لكل جلسة بروابط مؤقتة (انظر Playback).
 */
class Hls
{
    public static function binary(string $name): string
    {
        $configured = config("platform.video.$name");
        if ($configured && is_executable($configured)) {
            return $configured;
        }
        $found = (new ExecutableFinder)->find($name, null, ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']);
        if (! $found) {
            throw new RuntimeException("$name غير مثبّت على الخادم");
        }

        return $found;
    }

    /** تصغير يحدّ الضلع الأقصر فقط (يحافظ على وضوح الفيديو العمودي والمربّع)، ولا يكبّر أبداً */
    public static function scaleFilter(int $max): string
    {
        return "scale='if(gt(iw,ih),-2,min($max,iw))':'if(gt(iw,ih),min($max,ih),-2)'";
    }

    /** يشغّل ffmpeg بأولوية منخفضة (nice) حتى لا يبطئ الموقع على الطلاب أثناء التجهيز */
    private static function lowPriority(): array
    {
        $nice = (new ExecutableFinder)->find('nice', null, ['/usr/bin', '/bin']);

        return $nice ? [$nice, '-n', '15'] : [];
    }

    public static function available(): bool
    {
        try {
            self::binary('ffmpeg');
            self::binary('ffprobe');

            return true;
        } catch (RuntimeException) {
            return false;
        }
    }

    /** يضع الفيديو في دور التجهيز ويشغّل العامل في الخلفية حتى لا ينتظر المحاضر انتهاء التحويل */
    public static function queue(Lecture $lecture): void
    {
        $lecture->update(['hls_status' => 'pending', 'hls_error' => null]);
        // يدخل الدور؛ عامل واحد يجهّز الفيديوهات بالترتيب (انظر app:prepare-video)
        self::artisan('app:prepare-video --pending');
    }

    /** تشغيل أمر artisan في عملية مستقلة بالخلفية */
    public static function artisan(string $command): void
    {
        // تحت PHP-FPM يكون PHP_BINARY هو php-fpm، فنستخدم php العادي من نفس مجلد التثبيت
        $php = escapeshellarg(in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? PHP_BINARY : (config('platform.video.php') ?: PHP_BINDIR.'/php'));
        // الخادم المحلي يعمل بلا php.ini (-n)، فنمرر نفس الخيار للعملية الفرعية
        $flags = php_ini_loaded_file() === false ? '-n -d memory_limit=512M' : '';
        $artisan = escapeshellarg(base_path('artisan'));
        $log = escapeshellarg(storage_path('logs/video.log'));
        exec("nohup $php $flags $artisan $command >> $log 2>&1 &");
    }

    /** يبدأ تجهيز فيديو جديد في الخلفية: ضغط ← Kinescope (إن كان مفعّلاً) ← HLS على سيرفرنا (احتياطي) */
    public static function start(Lecture $lecture): void
    {
        self::queue($lecture);
    }

    /** المراحل كاملة؛ تعمل داخل app:prepare-video */
    public static function process(Lecture $lecture): void
    {
        self::compress($lecture);
        if (Kinescope::configured() && (! $lecture->kinescope_id || $lecture->kinescope_status === 'failed')) {
            try {
                Kinescope::delete($lecture->kinescope_id);
                Kinescope::import($lecture->fresh());
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::error("Kinescope import for lecture #{$lecture->id}: ".$e->getMessage());
            }
        }
        self::prepare($lecture->fresh());
    }

    /**
     * يضغط الفيديو الأصلي (مثلاً 5GB لمحاضرة 50 دقيقة ← بضع مئات من الميغابايت) ويستبدله.
     * أقصى دقة 1080p (للضلع الأقصر) ومعدل بت محدود؛ مناسب لمحاضرات الشرائح والشرح بلا فرق ملحوظ.
     * لا يُضغط ما هو مضغوط أصلاً، ولا يُستبدل الأصل إن لم يصغر الحجم فعلاً.
     */
    public static function compress(Lecture $lecture): void
    {
        $disk = Storage::disk('local');
        if ($lecture->video_compressed_at || ! $lecture->video_path || ! $disk->exists($lecture->video_path)) {
            return;
        }
        $source = $disk->path($lecture->video_path);
        $size = filesize($source);
        $lecture->update(['hls_status' => 'compressing', 'hls_error' => null, 'video_original_size' => $size]);

        $probe = new Process([self::binary('ffprobe'), '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', $source]);
        $probe->setTimeout(120)->run();
        $info = json_decode($probe->getOutput(), true) ?: [];
        $seconds = (float) ($info['format']['duration'] ?? 0);
        $short = min((int) ($info['streams'][0]['width'] ?? 0), (int) ($info['streams'][0]['height'] ?? 0));
        $maxHeight = (int) config('platform.video.compress_height', 1080);
        $maxRate = (int) config('platform.video.compress_kbps', 4500);
        // مضغوط أصلاً: معدل البت قريب من الحد ودقته لا تتجاوزه، فإعادة ضغطه تضرّ الجودة دون توفير يُذكر
        if ($seconds > 0 && $size * 8 / $seconds / 1000 <= $maxRate * 1.3 && $short <= $maxHeight) {
            $lecture->update(['video_size' => $size, 'video_compressed_at' => now()]);

            return;
        }

        $target = preg_replace('/\.[^.\/]+$/', '', $lecture->video_path).'-c.mp4';
        $out = $disk->path($target);
        $ffmpeg = new Process([...self::lowPriority(),
            self::binary('ffmpeg'), '-y', '-hide_banner', '-loglevel', 'error', '-i', $source,
            '-map', '0:v:0', '-map', '0:a:0?',
            '-vf', self::scaleFilter($maxHeight), '-c:v', 'libx264', '-preset', 'faster', '-crf', '23',
            '-maxrate', "{$maxRate}k", '-bufsize', ($maxRate * 2).'k', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', $out,
        ]);
        $ffmpeg->setTimeout(8 * 3600)->run();
        if (! $ffmpeg->isSuccessful() || ! is_file($out) || filesize($out) < 1024) {
            @unlink($out);
            // الضغط ليس شرطاً للتشغيل: نكمل بالأصل ونسجّل الخطأ
            \Illuminate\Support\Facades\Log::warning("Compress lecture #{$lecture->id} failed: ".trim($ffmpeg->getErrorOutput()));
            $lecture->update(['video_size' => $size, 'video_compressed_at' => now()]);

            return;
        }
        $newSize = filesize($out);
        if ($newSize >= $size) {
            @unlink($out);
            $lecture->update(['video_size' => $size, 'video_compressed_at' => now()]);

            return;
        }
        $old = $lecture->video_path;
        $lecture->update(['video_path' => $target, 'video_mime' => 'video/mp4', 'video_size' => $newSize, 'video_compressed_at' => now()]);
        if ($old !== $target) {
            $disk->delete($old);
        }
    }

    public static function meta(Lecture $lecture): ?array
    {
        if ($lecture->hls_status !== 'ready' || ! $lecture->hls_path) {
            return null;
        }
        $file = $lecture->hls_path.'/meta.json';

        return Storage::disk('local')->exists($file) ? json_decode(Storage::disk('local')->get($file), true) : null;
    }

    public static function prepare(Lecture $lecture): void
    {
        $disk = Storage::disk('local');
        abort_unless($lecture->video_path && $disk->exists($lecture->video_path), 404);
        $lecture->update(['hls_status' => 'processing', 'hls_error' => null]);

        $version = Str::lower(Str::random(16));
        $dir = "hls/{$lecture->id}/$version";
        $disk->makeDirectory($dir);
        $out = $disk->path($dir);
        $source = $disk->path($lecture->video_path);
        $segment = (int) config('platform.video.segment_seconds', 6);
        $height = (int) config('platform.video.max_height', 1080);

        try {
            // المدة لتعبئة مدة المحاضرة تلقائياً
            $probe = new Process([self::binary('ffprobe'), '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', $source]);
            $probe->setTimeout(120)->run();
            $seconds = (float) trim($probe->getOutput());

            $ffmpeg = new Process([...self::lowPriority(),
                self::binary('ffmpeg'), '-y', '-hide_banner', '-loglevel', 'error', '-i', $source,
                '-map', '0:v:0', '-map', '0:a:0?',
                '-vf', self::scaleFilter($height), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
                // إطار مفتاحي في بداية كل جزء ليعمل التنقل بدقة
                '-force_key_frames', "expr:gte(t,n_forced*$segment)", '-sc_threshold', '0',
                '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
                '-f', 'hls', '-hls_time', (string) $segment, '-hls_playlist_type', 'vod',
                '-hls_segment_filename', "$out/raw_%05d.ts", "$out/raw.m3u8",
            ]);
            $ffmpeg->setTimeout(6 * 3600)->run();
            if (! $ffmpeg->isSuccessful()) {
                throw new RuntimeException(trim($ffmpeg->getErrorOutput()) ?: 'ffmpeg failed');
            }

            // قراءة مدد الأجزاء من قائمة FFmpeg ثم تشفير كل جزء
            $lines = file("$out/raw.m3u8", FILE_IGNORE_NEW_LINES);
            $segments = [];
            $duration = null;
            foreach ($lines as $line) {
                if (str_starts_with($line, '#EXTINF:')) {
                    $duration = (float) substr($line, 8);
                } elseif ($line !== '' && ! str_starts_with($line, '#')) {
                    $segments[] = ['file' => $line, 'd' => $duration];
                }
            }
            if (! $segments) {
                throw new RuntimeException('لم تُنتج أجزاء للفيديو');
            }

            $perKey = max(1, (int) config('platform.video.segments_per_key', 5));
            $keys = [];
            $meta = ['version' => $version, 'target' => $segment, 'per_key' => $perKey, 'segments' => []];
            foreach ($segments as $i => $s) {
                $group = intdiv($i, $perKey);
                $keys[$group] ??= random_bytes(16);
                $iv = random_bytes(16);
                $plain = file_get_contents("$out/{$s['file']}");
                $cipher = openssl_encrypt($plain, 'aes-128-cbc', $keys[$group], OPENSSL_RAW_DATA, $iv);
                file_put_contents(sprintf('%s/%05d.bin', $out, $i), $cipher);
                @unlink("$out/{$s['file']}");
                $meta['segments'][] = ['d' => round($s['d'], 3), 'iv' => bin2hex($iv), 'k' => $group];
            }
            @unlink("$out/raw.m3u8");
            file_put_contents("$out/meta.json", json_encode($meta));

            DB::transaction(function () use ($lecture, $version, $keys, $dir, $seconds) {
                foreach ($keys as $idx => $key) {
                    DB::table('video_keys')->insert(['lecture_id' => $lecture->id, 'version' => $version, 'idx' => $idx, 'secret' => Crypt::encryptString(bin2hex($key))]);
                }
                $old = $lecture->hls_path;
                $lecture->update([
                    'hls_status' => 'ready', 'hls_path' => $dir, 'hls_error' => null,
                    'duration_minutes' => $lecture->duration_minutes ?: max(1, (int) round($seconds / 60)),
                ]);
                // حذف النسخة السابقة ومفاتيحها بعد نجاح الجديدة
                if ($old && $old !== $dir) {
                    Storage::disk('local')->deleteDirectory($old);
                    DB::table('video_keys')->where('lecture_id', $lecture->id)->where('version', '!=', $version)->delete();
                }
            });
        } catch (\Throwable $e) {
            $disk->deleteDirectory($dir);
            $lecture->update(['hls_status' => 'failed', 'hls_error' => Str::limit($e->getMessage(), 900)]);
            throw $e;
        }
    }

    public static function key(Lecture $lecture, string $version, int $idx): ?string
    {
        $secret = DB::table('video_keys')->where(['lecture_id' => $lecture->id, 'version' => $version, 'idx' => $idx])->value('secret');

        return $secret ? hex2bin(Crypt::decryptString($secret)) : null;
    }

    public static function purge(Lecture $lecture): void
    {
        Kinescope::delete($lecture->kinescope_id);
        Storage::disk('local')->deleteDirectory("hls/{$lecture->id}");
        DB::table('video_keys')->where('lecture_id', $lecture->id)->delete();
    }
}
