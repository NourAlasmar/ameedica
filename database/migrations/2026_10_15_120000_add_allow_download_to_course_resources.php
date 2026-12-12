<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** التحميل اختياري لكل ملف؛ الافتراضي قراءة فقط داخل العارض المحمي */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('course_resources', fn (Blueprint $t) => $t->boolean('allow_download')->default(false)->after('size'));
    }

    public function down(): void
    {
        Schema::table('course_resources', fn (Blueprint $t) => $t->dropColumn('allow_download'));
    }
};
