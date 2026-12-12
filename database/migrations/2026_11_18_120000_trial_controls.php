<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // إعدادات عامة يتحكم بها الأدمن (key ← قيمة JSON)
        Schema::create('settings', function (Blueprint $t) {
            $t->string('key')->primary();
            $t->json('value')->nullable();
            $t->timestamps();
        });
        Schema::table('quizzes', fn (Blueprint $t) => $t->boolean('in_trial')->default(false)->after('is_published'));
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
        Schema::table('quizzes', fn (Blueprint $t) => $t->dropColumn('in_trial'));
    }
};
