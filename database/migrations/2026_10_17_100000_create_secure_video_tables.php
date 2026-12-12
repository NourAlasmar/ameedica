<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * حماية الفيديو: نسخة HLS مشفّرة لكل محاضرة بمفاتيح متغيّرة، وجلسات مشاهدة لرصد التنزيل والمشاركة.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->string('hls_status')->nullable()->after('video_mime'); // pending | processing | ready | failed
            $t->string('hls_path')->nullable()->after('hls_status');
            $t->text('hls_error')->nullable()->after('hls_path');
        });

        // مفاتيح AES-128 مخزّنة مشفّرة بمفتاح التطبيق؛ كل مفتاح يغطي مجموعة أجزاء متتالية
        Schema::create('video_keys', function (Blueprint $t) {
            $t->id();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->string('version', 32);
            $t->unsignedInteger('idx');
            $t->text('secret');
            $t->unique(['lecture_id', 'version', 'idx']);
        });

        Schema::create('playback_sessions', function (Blueprint $t) {
            $t->id();
            $t->string('token', 64)->unique();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->foreignId('device_id')->nullable()->constrained()->nullOnDelete();
            $t->string('ip', 45)->nullable();
            $t->string('country', 2)->nullable();
            $t->string('user_agent', 255)->nullable();
            $t->unsignedInteger('segments_served')->default(0);
            $t->unsignedInteger('keys_served')->default(0);
            $t->unsignedInteger('position_seconds')->default(0);
            $t->timestamp('last_seen_at')->nullable()->index();
            $t->timestamp('ended_at')->nullable();
            $t->string('end_reason')->nullable(); // other_device | bulk_download | devtools | expired
            $t->timestamp('flagged_at')->nullable()->index();
            $t->timestamps();
            $t->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('playback_sessions');
        Schema::dropIfExists('video_keys');
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['hls_status', 'hls_path', 'hls_error']));
    }
};
