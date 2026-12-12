<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sections', function (Blueprint $t) {
            $t->id();
            $t->foreignId('course_id')->constrained()->cascadeOnDelete();
            $t->string('title');
            $t->unsignedInteger('position')->default(0);
            $t->timestamps();
        });

        Schema::table('lectures', function (Blueprint $t) {
            $t->foreignId('section_id')->nullable()->constrained()->cascadeOnDelete();
            $t->string('type')->default('video'); // video | article
            $t->longText('content')->nullable(); // نص المحاضرة المكتوبة (Markdown مبسّط)
        });

        // الاختبار يمكن وضعه داخل قسم (بين المحاضرات) أو تركه عاماً للدورة
        Schema::table('quizzes', function (Blueprint $t) {
            $t->foreignId('section_id')->nullable()->constrained()->nullOnDelete();
            $t->unsignedInteger('position')->default(0);
        });

        // تحويل أسماء الأقسام النصية القديمة إلى أقسام فعلية
        foreach (DB::table('lectures')->orderBy('position')->orderBy('id')->get() as $lecture) {
            $title = $lecture->section ?: 'القسم الأول';
            $section = DB::table('sections')->where('course_id', $lecture->course_id)->where('title', $title)->first();
            $id = $section->id ?? DB::table('sections')->insertGetId([
                'course_id' => $lecture->course_id, 'title' => $title,
                'position' => DB::table('sections')->where('course_id', $lecture->course_id)->count() + 1,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('lectures')->where('id', $lecture->id)->update(['section_id' => $id]);
        }

        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn('section'));
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->string('section')->nullable());
        Schema::table('quizzes', function (Blueprint $t) {
            $t->dropConstrainedForeignId('section_id');
            $t->dropColumn('position');
        });
        Schema::table('lectures', function (Blueprint $t) {
            $t->dropConstrainedForeignId('section_id');
            $t->dropColumn(['type', 'content']);
        });
        Schema::dropIfExists('sections');
    }
};
