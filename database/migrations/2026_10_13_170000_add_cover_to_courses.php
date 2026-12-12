<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // الصورة المميزة للدورة (تظهر في البطاقات وصفحة الدورة)
        Schema::table('courses', fn (Blueprint $t) => $t->string('cover_path')->nullable());
    }

    public function down(): void
    {
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn('cover_path'));
    }
};
