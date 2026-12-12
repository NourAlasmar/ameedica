<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('role')->default('student')->index(); // student | instructor | admin
            $t->boolean('is_active')->default(true);
            $t->string('headline')->nullable();
        });

        Schema::create('plans', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('period'); // monthly | yearly
            $t->decimal('price', 10, 2);
            $t->json('features')->nullable();
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });

        Schema::create('coupons', function (Blueprint $t) {
            $t->id();
            $t->string('code')->unique();
            $t->unsignedTinyInteger('percent');
            $t->unsignedInteger('max_uses')->default(0); // 0 = unlimited
            $t->unsignedInteger('used_count')->default(0);
            $t->timestamp('expires_at')->nullable();
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('plan_id')->constrained();
            $t->timestamp('starts_at');
            $t->timestamp('ends_at')->index();
            $t->string('status')->default('active'); // active | cancelled
            $t->timestamps();
        });

        Schema::create('payments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('plan_id')->constrained();
            $t->foreignId('coupon_id')->nullable()->constrained()->nullOnDelete();
            $t->decimal('amount', 10, 2);
            $t->decimal('discount', 10, 2)->default(0);
            $t->string('status')->default('pending')->index(); // pending | paid | failed
            $t->string('provider')->default('mock');
            $t->string('provider_ref')->nullable()->index();
            $t->timestamp('paid_at')->nullable();
            $t->timestamps();
        });

        Schema::create('courses', function (Blueprint $t) {
            $t->id();
            $t->foreignId('instructor_id')->constrained('users')->cascadeOnDelete();
            $t->string('title');
            $t->text('description')->nullable();
            $t->string('category')->default('عام')->index();
            $t->string('level')->default('مبتدئ');
            $t->string('color')->default('#0f766e');
            $t->boolean('is_published')->default(false)->index();
            $t->timestamps();
        });

        Schema::create('lectures', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('title');
            $t->text('description')->nullable();
            $t->unsignedInteger('position')->default(0);
            $t->string('video_path')->nullable();
            $t->string('video_mime')->nullable();
            $t->unsignedInteger('duration_minutes')->default(0);
            $t->boolean('is_free')->default(false);
            $t->timestamps();
        });

        Schema::create('attachments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->string('name');
            $t->string('path');
            $t->unsignedBigInteger('size')->default(0);
            $t->timestamps();
        });

        Schema::create('questions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('type')->default('mcq'); // mcq | tf
            $t->text('text');
            $t->json('options');
            $t->unsignedTinyInteger('answer');
            $t->unsignedInteger('points')->default(1);
            $t->text('explanation')->nullable();
            $t->timestamps();
        });

        Schema::create('quizzes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('title');
            $t->string('kind')->default('quiz'); // quiz | assignment
            $t->unsignedTinyInteger('pass_mark')->default(60);
            $t->unsignedInteger('time_limit')->nullable(); // minutes
            $t->boolean('is_published')->default(true);
            $t->timestamps();
        });

        Schema::create('question_quiz', function (Blueprint $t) {
            $t->foreignId('quiz_id')->constrained()->cascadeOnDelete();
            $t->foreignId('question_id')->constrained()->cascadeOnDelete();
            $t->unsignedInteger('position')->default(0);
            $t->primary(['quiz_id', 'question_id']);
        });

        Schema::create('attempts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('quiz_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->unsignedInteger('score');
            $t->unsignedInteger('total');
            $t->unsignedTinyInteger('percent');
            $t->boolean('passed');
            $t->json('answers');
            $t->timestamps();
        });

        Schema::create('enrollments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->timestamps();
            $t->unique(['user_id', 'course_id']);
        });

        Schema::create('lecture_progress', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->unsignedInteger('position_seconds')->default(0);
            $t->timestamp('completed_at')->nullable();
            $t->timestamps();
            $t->unique(['user_id', 'lecture_id']);
        });

        Schema::create('certificates', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('code')->unique();
            $t->timestamps();
            $t->unique(['user_id', 'course_id']);
        });

        Schema::create('reviews', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->unsignedTinyInteger('rating');
            $t->text('comment')->nullable();
            $t->timestamps();
            $t->unique(['user_id', 'course_id']);
        });
    }

    public function down(): void
    {
        foreach (['reviews', 'certificates', 'lecture_progress', 'enrollments', 'attempts', 'question_quiz', 'quizzes', 'questions', 'attachments', 'lectures', 'courses', 'payments', 'subscriptions', 'coupons', 'plans'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['role', 'is_active', 'headline']));
    }
};
