<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** عدد محاولات تصوير الشاشة المرصودة (اختصارات التصوير) في كل جلسة مشاهدة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('playback_sessions', fn (Blueprint $t) => $t->unsignedInteger('capture_attempts')->default(0)->after('keys_served'));
    }

    public function down(): void
    {
        Schema::table('playback_sessions', fn (Blueprint $t) => $t->dropColumn('capture_attempts'));
    }
};
