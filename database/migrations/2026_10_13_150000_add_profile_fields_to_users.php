<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('phone', 30)->nullable();
            $t->string('country', 80)->nullable();
            $t->string('specialty', 120)->nullable();
            $t->string('institution', 160)->nullable();
            $t->string('training_level', 80)->nullable(); // طالب طب، امتياز، مقيم، أخصائي…
            $t->date('exam_date')->nullable(); // موعد الامتحان المستهدف
            $t->text('bio')->nullable();
            $t->string('avatar_path')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['phone', 'country', 'specialty', 'institution', 'training_level', 'exam_date', 'bio', 'avatar_path']));
    }
};
