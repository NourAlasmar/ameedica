<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // أدوار مخصصة يعرّفها الأدمن (مثل «محرر»)، لكل دور قائمة صلاحيات على شاشات اللوحة
        Schema::create('roles', function (Blueprint $t) {
            $t->id();
            $t->string('name', 60);
            $t->string('description', 255)->nullable();
            $t->json('permissions');
            $t->timestamps();
        });
        // users.role = 'staff' مع role_id للدور المخصص
        Schema::table('users', fn (Blueprint $t) => $t->foreignId('role_id')->nullable()->after('role')->constrained('roles')->nullOnDelete());
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropConstrainedForeignId('role_id'));
        Schema::dropIfExists('roles');
    }
};
