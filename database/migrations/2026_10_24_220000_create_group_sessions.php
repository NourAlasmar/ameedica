<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** جلسات مباشرة جماعية لكل مشتركي دورة (Zoom داخل المنصة)، مع حضور منفصل لكل طالب */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('group_sessions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('audience', 20)->default('all'); // all = كل المشتركين في الدورة | live = مشتركو Live فقط
            $t->string('title');
            $t->text('description')->nullable();
            $t->timestamp('starts_at')->index();
            $t->unsignedSmallInteger('duration_minutes')->default(60);
            $t->string('status', 20)->default('scheduled'); // scheduled | done | cancelled
            $t->string('zoom_meeting_id', 32)->nullable();
            $t->string('zoom_password', 64)->nullable();
            $t->text('summary')->nullable();
            $t->text('homework')->nullable();
            $t->timestamp('reported_at')->nullable();
            $t->timestamp('reminded_at')->nullable();
            $t->timestamp('finalized_at')->nullable(); // حُسم الحضور بعد انتهاء الجلسة
            $t->foreignId('recording_lecture_id')->nullable()->constrained('lectures')->nullOnDelete();
            $t->timestamps();
        });
        Schema::create('group_session_attendees', function (Blueprint $t) {
            $t->id();
            $t->foreignId('group_session_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->timestamp('joined_at')->nullable();
            $t->unsignedInteger('present_seconds')->default(0);
            $t->timestamp('last_ping_at')->nullable();
            $t->string('attendance', 10)->nullable(); // present | late | absent
            $t->unsignedSmallInteger('attended_minutes')->nullable();
            $t->timestamps();
            $t->unique(['group_session_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('group_session_attendees');
        Schema::dropIfExists('group_sessions');
    }
};
