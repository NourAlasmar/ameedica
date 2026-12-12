<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            // بصمات الجهاز (حتى 5: متصفحات مختلفة على الجهاز نفسه) للتعرّف عليه إن ضاع كوكي الجهاز
            $table->json('prints')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->dropColumn('prints');
        });
    }
};
