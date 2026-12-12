<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // حدود أجهزة مخصّصة لكل طالب تضبطها الإدارة، مثل {"computer": 2}. الافتراضي جهاز واحد لكل نوع.
        Schema::table('users', fn (Blueprint $t) => $t->json('device_limits')->nullable());
        Schema::table('devices', function (Blueprint $t) {
            $t->dropUnique(['user_id', 'type']);
            $t->index(['user_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $t) {
            $t->dropIndex(['user_id', 'type']);
            $t->unique(['user_id', 'type']);
        });
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('device_limits'));
    }
};
