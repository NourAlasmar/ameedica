<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** نسخة Bunny Stream من فيديو المحاضرة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->string('bunny_id', 64)->nullable()->after('vdo_error')->index();
            $t->string('bunny_status', 20)->nullable()->after('bunny_id'); // uploading | processing | ready | failed
            $t->text('bunny_error')->nullable()->after('bunny_status');
        });
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['bunny_id', 'bunny_status', 'bunny_error']));
    }
};
