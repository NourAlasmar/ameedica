<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** الدخول بالبصمة/الوجه (Passkeys): المفتاح العام فقط — البصمة نفسها لا تغادر جهاز الطالب */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('passkeys', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('credential_id', 512)->unique(); // base64url
            $t->text('public_key'); // PEM
            $t->unsignedBigInteger('sign_count')->default(0);
            $t->string('name', 120)->nullable(); // مثل «iPhone · Safari»
            $t->boolean('synced')->default(false); // متزامنة عبر iCloud / Google
            $t->timestamp('last_used_at')->nullable();
            $t->timestamps();
        });
        Schema::table('users', function (Blueprint $t) {
            $t->string('passkey_handle', 64)->nullable()->unique()->after('google_id'); // معرّف عشوائي للمستخدم لدى المتصفح (ليس رقمه)
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('passkeys');
        Schema::table('users', function (Blueprint $t) {
            $t->dropUnique(['passkey_handle']);
            $t->dropColumn('passkey_handle');
        });
    }
};
