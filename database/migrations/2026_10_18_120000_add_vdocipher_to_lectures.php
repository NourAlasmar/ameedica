<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** نسخة VdoCipher من فيديو المحاضرة (DRM: Widevine + FairPlay) */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->string('vdo_id', 64)->nullable()->after('hls_error')->index();
            $t->string('vdo_status', 20)->nullable()->after('vdo_id'); // queued | processing | ready | failed
            $t->text('vdo_error')->nullable()->after('vdo_status');
        });
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['vdo_id', 'vdo_status', 'vdo_error']));
    }
};
