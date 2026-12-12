<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // الإنجازات التي فتحها كل مستخدم (التعريفات نفسها في App\Services\Achievements)
        Schema::create('achievements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('key');
            $t->unsignedInteger('points');
            $t->timestamp('unlocked_at');
            $t->timestamp('seen_at')->nullable(); // متى عُرضت للمستخدم نافذة التهنئة
            $t->unique(['user_id', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('achievements');
    }
};
