<?php

namespace App\Http\Middleware;

use App\Services\Uploads\ChunkedUpload;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * يحوّل «video_upload=<id>» في الطلب إلى ملف «video» عادي من رفعة مكتملة على أجزاء،
 * فتعمل قواعد التحقق وحفظ الملف في كل المسارات كما هي دون تعديل.
 */
class ResolveChunkedUploads
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $used = [];
        if ($user && in_array($user->role, ['admin', 'instructor', 'staff'], true)) {
            foreach ($request->request->all() as $key => $value) {
                if (! str_ends_with($key, '_upload') || ! is_string($value) || ! Str::isUuid($value)) {
                    continue;
                }
                $id = strtolower($value);
                $file = ChunkedUpload::file($user, $id);
                abort_unless($file, 422, __('لم يكتمل رفع الملف. أعد رفعه.'));
                $request->files->set(substr($key, 0, -7), $file);
                $used[] = $id;
            }
            if ($used) {
                // الطلب يحفظ قائمة الملفات بعد أول قراءة؛ نعيد بناءها لتشمل الملف الجديد
                (fn () => $this->convertedFiles = null)->call($request);
            }
        }

        try {
            return $next($request);
        } finally {
            foreach ($used as $id) {
                ChunkedUpload::discard($user, $id);
            }
        }
    }
}
