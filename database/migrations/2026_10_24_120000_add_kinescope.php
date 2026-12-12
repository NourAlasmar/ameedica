<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Kinescope: نسخة الفيديو للمحاضرة، وحدث البث المباشر المحمي للدورة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->string('kinescope_id', 64)->nullable()->after('gumlet_error')->index();
            $t->string('kinescope_status', 20)->nullable()->after('kinescope_id'); // processing | ready | failed
            $t->string('kinescope_play', 255)->nullable()->after('kinescope_status');
            $t->text('kinescope_error')->nullable()->after('kinescope_play');
        });
        Schema::table('courses', function (Blueprint $t) {
            $t->string('kinescope_live_id', 64)->nullable()->index();
            $t->text('kinescope_stream_key')->nullable(); // مشفّر
            $t->string('kinescope_rtmp', 255)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['kinescope_id', 'kinescope_status', 'kinescope_play', 'kinescope_error']));
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn(['kinescope_live_id', 'kinescope_stream_key', 'kinescope_rtmp']));
    }
};
