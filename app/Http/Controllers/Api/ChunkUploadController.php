<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Uploads\ChunkedUpload;
use Illuminate\Http\Request;

/** استقبال قطع الملفات الكبيرة (فيديوهات، تسجيلات، كتب) */
class ChunkUploadController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'upload_id' => ['required', 'uuid'],
            'index' => ['required', 'integer', 'min:0', 'max:999'],
            'total' => ['required', 'integer', 'min:1', 'max:1000'],
            'name' => ['required', 'string', 'max:255'],
            'size' => ['required', 'integer', 'min:1', 'max:'.ChunkedUpload::MAX_SIZE],
            'chunk' => ['required', 'file', 'max:'.ChunkedUpload::MAX_CHUNK_KB],
        ]);

        return ChunkedUpload::append($request->user(), strtolower($data['upload_id']), (int) $data['index'], (int) $data['total'],
            basename($data['name']), (int) $data['size'], $request->file('chunk'));
    }
}
