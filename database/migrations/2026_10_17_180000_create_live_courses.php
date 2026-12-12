<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Live Course: اشتراك خاص لكل طالب في دورة، فيه جلسات مباشرة عبر Google Meet وتسجيلات خاصة به وحده.
 * - plans.type / subscriptions.type: standard | live
 * - lectures.private_user_id: تسجيل جلسة خاص بطالب واحد (لا يظهر في منهج الدورة)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', fn (Blueprint $t) => $t->string('type', 20)->default('standard')->after('course_id')->index());
        Schema::table('subscriptions', fn (Blueprint $t) => $t->string('type', 20)->default('standard')->after('course_id')->index());

        Schema::create('live_sessions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('subscription_id')->constrained()->cascadeOnDelete();
            $t->string('title');
            $t->text('description')->nullable();
            $t->timestamp('starts_at')->index();
            $t->unsignedSmallInteger('duration_minutes')->default(60);
            $t->string('meet_url', 500)->nullable();
            $t->string('status', 20)->default('scheduled'); // scheduled | done | cancelled
            $t->text('admin_notes')->nullable();
            $t->timestamp('reminded_at')->nullable();
            $t->timestamps();
        });

        Schema::table('lectures', function (Blueprint $t) {
            $t->foreignId('private_user_id')->nullable()->after('course_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('live_subscription_id')->nullable()->after('private_user_id')->constrained('subscriptions')->cascadeOnDelete();
            $t->foreignId('live_session_id')->nullable()->after('live_subscription_id')->constrained('live_sessions')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('lectures', function (Blueprint $t) {
            $t->dropConstrainedForeignId('live_session_id');
            $t->dropConstrainedForeignId('live_subscription_id');
            $t->dropConstrainedForeignId('private_user_id');
        });
        Schema::dropIfExists('live_sessions');
        Schema::table('subscriptions', fn (Blueprint $t) => $t->dropColumn('type'));
        Schema::table('plans', fn (Blueprint $t) => $t->dropColumn('type'));
    }
};
