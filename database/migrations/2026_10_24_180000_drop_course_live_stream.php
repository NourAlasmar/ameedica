<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** البث المباشر عاد إلى Google Meet (جلسات Live Course): إزالة أعمدة بث الدورة على Kinescope */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('courses', fn (Blueprint $t) => $t->dropIndex(['kinescope_live_id']));
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn(['live_url', 'live_title', 'live_started_at', 'kinescope_live_id', 'kinescope_stream_key', 'kinescope_rtmp']));
    }

    public function down(): void
    {
        Schema::table('courses', function (Blueprint $t) {
            $t->string('live_url', 500)->nullable();
            $t->string('live_title')->nullable();
            $t->timestamp('live_started_at')->nullable();
            $t->string('kinescope_live_id', 64)->nullable()->index();
            $t->text('kinescope_stream_key')->nullable();
            $t->string('kinescope_rtmp', 255)->nullable();
        });
    }
};
