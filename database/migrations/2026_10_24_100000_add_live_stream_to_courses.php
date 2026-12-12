<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** بث مباشر للدورة (Kinescope): رابط ثابت يُفعَّل وقت البث فيظهر لكل المشتركين داخل صفحة الدورة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('courses', function (Blueprint $t) {
            $t->string('live_url', 500)->nullable();
            $t->string('live_title')->nullable();
            $t->timestamp('live_started_at')->nullable(); // غير فارغ = البث يعمل الآن
        });
    }

    public function down(): void
    {
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn(['live_url', 'live_title', 'live_started_at']));
    }
};
