<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * خطط واشتراكات لكل دورة على حدة، أقسام محتوى الدورة (فيديو، بنك أسئلة، تقييم ذاتي، كتب، مواد)،
 * ومكتبة ملفات الدورة (الكتب والمواد).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $t) {
            $t->foreignId('course_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $t->unsignedSmallInteger('months')->nullable()->after('period'); // null = وصول مدى الحياة
        });
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->foreignId('course_id')->nullable()->after('plan_id')->constrained()->cascadeOnDelete();
        });
        Schema::table('courses', function (Blueprint $t) {
            $t->json('modules')->nullable()->after('level'); // videos | qbank | assessments | books | material
        });
        Schema::create('course_resources', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('kind'); // book | material
            $t->string('title');
            $t->text('description')->nullable();
            $t->string('name');
            $t->string('path');
            $t->unsignedBigInteger('size')->default(0);
            $t->unsignedInteger('position')->default(0);
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_resources');
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn('modules'));
        Schema::table('subscriptions', fn (Blueprint $t) => $t->dropConstrainedForeignId('course_id'));
        Schema::table('plans', function (Blueprint $t) {
            $t->dropConstrainedForeignId('course_id');
            $t->dropColumn('months');
        });
    }
};
