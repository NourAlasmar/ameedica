<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** تقرير ما بعد الجلسة (ملخص + واجب) وسجل الحضور */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('live_sessions', function (Blueprint $t) {
            $t->text('summary')->nullable()->after('admin_notes');
            $t->text('homework')->nullable()->after('summary');
            $t->string('attendance', 10)->nullable()->after('homework'); // present | late | absent
            $t->unsignedSmallInteger('attended_minutes')->nullable()->after('attendance');
            $t->timestamp('reported_at')->nullable()->after('attended_minutes');
        });
    }

    public function down(): void
    {
        Schema::table('live_sessions', fn (Blueprint $t) => $t->dropColumn(['summary', 'homework', 'attendance', 'attended_minutes', 'reported_at']));
    }
};
