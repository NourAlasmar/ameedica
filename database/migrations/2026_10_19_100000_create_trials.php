<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** الفترة التجريبية المجانية (72 ساعة، مرة واحدة لكل حساب ولكل جهاز) + المحاضرات المشمولة بها */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trials', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $t->string('device_hash', 64)->nullable()->index();
            $t->string('ip', 45)->nullable();
            $t->timestamp('started_at');
            $t->timestamp('ends_at')->index();
            $t->timestamp('cancelled_at')->nullable();
            $t->timestamp('reminded_at')->nullable();
            $t->timestamp('ended_notified_at')->nullable();
            $t->timestamp('converted_at')->nullable();
            $t->timestamps();
        });
        Schema::table('lectures', fn (Blueprint $t) => $t->boolean('in_trial')->default(false)->after('is_free'));
    }

    public function down(): void
    {
        Schema::table('lectures', fn (Blueprint $t) => $t->dropColumn('in_trial'));
        Schema::dropIfExists('trials');
    }
};
