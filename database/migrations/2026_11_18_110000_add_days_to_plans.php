<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $t) {
            // مدة بالأيام لدورات قصيرة (مثلاً 4 أيام)؛ عند تعبئتها تكون months فارغة
            $t->unsignedSmallInteger('days')->nullable()->after('months');
        });
    }

    public function down(): void
    {
        Schema::table('plans', function (Blueprint $t) {
            $t->dropColumn('days');
        });
    }
};
