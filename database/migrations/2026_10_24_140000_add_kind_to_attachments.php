<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** كتب ومواد المحاضرة: نوع الملف (كتاب/مادة) وعنوان يظهر للطالب */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attachments', function (Blueprint $t) {
            $t->string('kind', 20)->default('material')->after('lecture_id'); // book | material
            $t->string('title')->nullable()->after('kind');
        });
    }

    public function down(): void
    {
        Schema::table('attachments', fn (Blueprint $t) => $t->dropColumn(['kind', 'title']));
    }
};
