<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('devices', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('token_hash', 64);
            $t->string('type'); // computer | phone | tablet
            $t->string('name');
            $t->string('ip', 45)->nullable();
            $t->timestamp('last_seen_at')->nullable();
            $t->timestamp('verified_until')->nullable(); // نهاية صلاحية الجلسة الموثّقة (48 ساعة)
            $t->string('otp_hash')->nullable();
            $t->timestamp('otp_expires_at')->nullable();
            $t->timestamp('otp_sent_at')->nullable();
            $t->unsignedTinyInteger('otp_attempts')->default(0);
            $t->timestamps();
            $t->unique(['user_id', 'type']); // جهاز واحد من كل نوع
            $t->unique(['user_id', 'token_hash']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('devices');
    }
};
