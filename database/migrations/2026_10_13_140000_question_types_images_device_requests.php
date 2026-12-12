<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $t) {
            // الأنواع: mcq | tf | multi (عدة إجابات) | match (مطابقة) | essay (مقالي يصححه المحاضر)
            $t->json('answer_data')->nullable(); // multi: فهارس الإجابات الصحيحة — match: عناصر العمود المقابل بالترتيب
            $t->string('image_path')->nullable(); // صورة السؤال (ECG، أشعة، شريحة…)
            $t->string('explanation_image_path')->nullable();
        });

        Schema::table('attempts', function (Blueprint $t) {
            $t->string('status')->default('graded')->index(); // pending = بانتظار تصحيح الأسئلة المقالية
            $t->json('grades')->nullable(); // {question_id: {points, feedback}} للأسئلة المقالية
        });

        Schema::create('device_requests', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('device_id')->nullable()->constrained()->nullOnDelete();
            $t->string('type');
            $t->string('device_name')->nullable();
            $t->string('reason', 500)->nullable();
            $t->string('status')->default('pending')->index(); // pending | approved | rejected
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_requests');
        Schema::table('attempts', fn (Blueprint $t) => $t->dropColumn(['status', 'grades']));
        Schema::table('questions', fn (Blueprint $t) => $t->dropColumn(['answer_data', 'image_path', 'explanation_image_path']));
    }
};
