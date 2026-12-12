<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** التحويل البنكي: بيانات المحوِّل وإيصاله، ومراجعة الإدارة */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $t) {
            $t->string('sender_name')->nullable();
            $t->string('transfer_ref')->nullable();
            $t->text('transfer_note')->nullable();
            $t->string('proof_path')->nullable();
            $t->string('proof_name')->nullable();
            $t->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('reviewed_at')->nullable();
            $t->string('review_note')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $t) {
            $t->dropConstrainedForeignId('reviewed_by');
            $t->dropColumn(['sender_name', 'transfer_ref', 'transfer_note', 'proof_path', 'proof_name', 'reviewed_at', 'review_note']);
        });
    }
};
