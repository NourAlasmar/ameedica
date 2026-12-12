<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** اجتماع Zoom لكل جلسة Live (يُنشأ تلقائياً ويُفتح داخل المنصة) */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('live_sessions', function (Blueprint $t) {
            $t->string('zoom_meeting_id', 32)->nullable()->after('meet_url');
            $t->string('zoom_password', 64)->nullable()->after('zoom_meeting_id');
        });
    }

    public function down(): void
    {
        Schema::table('live_sessions', fn (Blueprint $t) => $t->dropColumn(['zoom_meeting_id', 'zoom_password']));
    }
};
