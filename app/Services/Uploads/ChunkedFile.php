<?php

namespace App\Services\Uploads;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;

/**
 * ملف اكتمل رفعه على أجزاء، يُعامَل كأي ملف مرفوع (التحقق، store…).
 * على القرص المحلي يُنقل بإعادة التسمية بدل نسخ عدة غيغابايتات من جديد.
 */
class ChunkedFile extends UploadedFile
{
    private ?string $mime = null;

    private int|false|null $bytes = null;

    // النوع والحجم يُحفظان قبل نقل الملف، لأن الكود قد يسألهما بعد الحفظ
    public function getMimeType(): string
    {
        return $this->mime ??= parent::getMimeType();
    }

    public function getSize(): int|false
    {
        return $this->bytes ??= parent::getSize();
    }

    public function storeAs($path, $name = null, $options = [])
    {
        $this->getMimeType();
        $this->getSize();
        if (is_null($name) || is_array($name)) {
            [$path, $name, $options] = ['', $path, $name ?? []];
        }
        $options = $this->parseOptions($options);
        $disk = Storage::disk(Arr::pull($options, 'disk'));
        $target = trim(trim((string) $path, '/').'/'.$name, '/');
        try {
            $full = $disk->path($target);
            if (! is_dir(dirname($full))) {
                mkdir(dirname($full), 0775, true);
            }
            if (rename($this->getRealPath(), $full)) {
                return $target;
            }
        } catch (\Throwable) {
            // قرص غير محلي: النسخ العادي
        }

        return parent::storeAs($path, $name, ['disk' => $options['disk'] ?? null, ...$options]);
    }
}
