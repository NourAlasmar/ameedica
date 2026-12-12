<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** المنصة تعمل على Kinescope فقط: إزالة أعمدة VdoCipher و Bunny و Gumlet غير المستخدمة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->dropIndex(['vdo_id']);
            $t->dropIndex(['bunny_id']);
            $t->dropIndex(['gumlet_id']);
        });
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn([
            'vdo_id', 'vdo_status', 'vdo_error', 'bunny_id', 'bunny_status', 'bunny_error', 'gumlet_id', 'gumlet_status', 'gumlet_error',
        ]));
    }

    public function down(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            foreach (['vdo', 'bunny', 'gumlet'] as $p) {
                $t->string("{$p}_id", 64)->nullable()->index();
                $t->string("{$p}_status", 20)->nullable();
                $t->text("{$p}_error")->nullable();
            }
        });
    }
};
