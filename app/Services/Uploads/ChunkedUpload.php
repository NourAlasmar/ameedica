<?php

namespace App\Services\Uploads;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

/**
 * رفع الملفات الكبيرة على أجزاء: Cloudflare يرفض أي طلب أكبر من 100MB، فترسل الواجهة
 * الملف قطعاً متتالية تُلحق بملف واحد على الخادم، ثم يُشار إليه في الطلب النهائي بـ «{field}_upload».
 */
class ChunkedUpload
{
    public const MAX_CHUNK_KB = 61440; // 60MB

    public const MAX_SIZE = 15 * 1024 * 1024 * 1024; // 15GB كحد الرفع العام

    public static function dir(User $user, string $id): string
    {
        return Storage::disk('local')->path("chunks/{$user->id}/{$id}");
    }

    public static function meta(User $user, string $id): ?array
    {
        $file = self::dir($user, $id).'/meta.json';

        return is_file($file) ? json_decode(file_get_contents($file), true) : null;
    }

    /** يُلحق قطعة بالملف. القطع تصل بالترتيب؛ المكرر يُتجاهل. @return array{received:int,total:int,complete:bool} */
    public static function append(User $user, string $id, int $index, int $total, string $name, int $size, UploadedFile $chunk): array
    {
        $dir = self::dir($user, $id);
        if (! is_dir($dir)) {
            abort_if($index !== 0, 409, __('انقطع الرفع. أعد اختيار الملف وارفعه من جديد.'));
            mkdir($dir, 0775, true);
        }
        $lock = fopen("$dir/.lock", 'c');
        flock($lock, LOCK_EX);
        try {
            $meta = self::meta($user, $id) ?? ['name' => $name, 'size' => $size, 'total' => $total, 'received' => 0];
            abort_if($meta['total'] !== $total || $meta['size'] !== $size, 422, __('بيانات الرفع غير متطابقة. أعد رفع الملف.'));
            if ($index < $meta['received']) {
                return ['received' => $meta['received'], 'total' => $total, 'complete' => $meta['received'] === $total];
            }
            abort_if($index > $meta['received'], 409, __('وصلت قطعة خارج الترتيب. أعد رفع الملف.'));

            $in = fopen($chunk->getRealPath(), 'rb');
            $out = fopen("$dir/data", 'ab');
            stream_copy_to_stream($in, $out);
            fclose($in);
            fclose($out);
            $meta['received']++;
            if ($meta['received'] === $total) {
                clearstatcache(true, "$dir/data");
                if (filesize("$dir/data") !== $size) {
                    File::deleteDirectory($dir);
                    abort(422, __('اكتمل الرفع لكن حجم الملف غير مطابق. أعد رفعه.'));
                }
            }
            file_put_contents("$dir/meta.json", json_encode($meta));

            return ['received' => $meta['received'], 'total' => $total, 'complete' => $meta['received'] === $total];
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    /** الملف المكتمل بصيغة ملف مرفوع، أو null إن لم يكتمل */
    public static function file(User $user, string $id): ?ChunkedFile
    {
        $meta = self::meta($user, $id);
        $data = self::dir($user, $id).'/data';
        if (! $meta || $meta['received'] !== $meta['total'] || ! is_file($data)) {
            return null;
        }

        return new ChunkedFile($data, $meta['name'], null, UPLOAD_ERR_OK, true);
    }

    public static function discard(User $user, string $id): void
    {
        File::deleteDirectory(self::dir($user, $id));
    }

    /** حذف الرفعات المتروكة (أقدم من يوم) */
    public static function prune(int $hours = 24): int
    {
        $root = Storage::disk('local')->path('chunks');
        $removed = 0;
        foreach (glob("$root/*/*", GLOB_ONLYDIR) ?: [] as $dir) {
            if (filemtime($dir) < time() - $hours * 3600) {
                File::deleteDirectory($dir);
                $removed++;
            }
        }

        return $removed;
    }
}
