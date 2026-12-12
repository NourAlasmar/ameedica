<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** الحضور المحسوب داخل المنصة: أول دخول للطالب وثواني وجوده في غرفة Zoom */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('live_sessions', function (Blueprint $t) {
            $t->timestamp('joined_at')->nullable()->after('zoom_password');
            $t->unsignedInteger('present_seconds')->default(0)->after('joined_at');
            $t->timestamp('last_ping_at')->nullable()->after('present_seconds');
        });
    }

    public function down(): void
    {
        Schema::table('live_sessions', fn (Blueprint $t) => $t->dropColumn(['joined_at', 'present_seconds', 'last_ping_at']));
    }
};
