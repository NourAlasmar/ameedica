<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** نسخة Gumlet من فيديو المحاضرة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->string('gumlet_id', 64)->nullable()->after('bunny_error')->index();
            $t->string('gumlet_status', 20)->nullable()->after('gumlet_id'); // processing | ready | failed
            $t->text('gumlet_error')->nullable()->after('gumlet_status');
        });
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn(['gumlet_id', 'gumlet_status', 'gumlet_error']));
    }
};
