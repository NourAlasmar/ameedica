<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** محتوى Live خاص بطالب واحد: اختبارات وملفات (إضافة للتسجيلات) */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['quizzes', 'course_resources'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->foreignId('private_user_id')->nullable()->after('course_id')->constrained('users')->cascadeOnDelete();
                $t->foreignId('live_subscription_id')->nullable()->after('private_user_id')->constrained('subscriptions')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        foreach (['quizzes', 'course_resources'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->dropConstrainedForeignId('live_subscription_id');
                $t->dropConstrainedForeignId('private_user_id');
            });
        }
    }
};
