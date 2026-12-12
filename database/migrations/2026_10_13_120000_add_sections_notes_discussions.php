<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // اسم القسم الذي تنتمي له المحاضرة؛ المحاضرات المتتالية بنفس الاسم تُعرض كقسم واحد
        Schema::table('lectures', fn (Blueprint $t) => $t->string('section')->nullable());

        Schema::create('notes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->unsignedInteger('seconds')->default(0);
            $t->text('body');
            $t->timestamps();
        });

        Schema::create('discussions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('lecture_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('parent_id')->nullable()->constrained('discussions')->cascadeOnDelete();
            $t->text('body');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('discussions');
        Schema::dropIfExists('notes');
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn('section'));
    }
};
