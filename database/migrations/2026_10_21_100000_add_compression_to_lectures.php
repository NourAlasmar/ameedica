<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** ضغط الفيديو الأصلي بعد الرفع: الحجم قبل وبعد */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->unsignedBigInteger('video_original_size')->nullable()->after('video_mime');
            $t->unsignedBigInteger('video_size')->nullable()->after('video_original_size');
            $t->timestamp('video_compressed_at')->nullable()->after('video_size');
        });
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['video_original_size', 'video_size', 'video_compressed_at']));
    }
};
