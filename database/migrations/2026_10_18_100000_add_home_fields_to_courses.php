<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** حقول بطاقة الدورة في الصفحة الرئيسية: وصف قصير، سطر مميز، وشارة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('courses', function (Blueprint $t) {
            $t->string('summary', 500)->nullable()->after('description');
            $t->string('tagline', 190)->nullable()->after('summary');
            $t->string('badge', 60)->nullable()->after('tagline');
        });
    }

    public function down(): void
    {
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn(['summary', 'tagline', 'badge']));
    }
};
