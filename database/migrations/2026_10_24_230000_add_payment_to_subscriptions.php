<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** ربط الاشتراك بعملية الدفع التي أنشأته (بلا دفع = منحة من الإدارة) */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->foreignId('payment_id')->nullable()->after('plan_id')->constrained()->nullOnDelete();
        });
        // الاشتراكات السابقة: نفس الطالب والخطة، ودفعة مؤكدة قبل إنشاء الاشتراك بدقائق
        foreach (DB::table('subscriptions')->get(['id', 'user_id', 'plan_id', 'created_at']) as $s) {
            $created = \Illuminate\Support\Carbon::parse($s->created_at);
            $payment = DB::table('payments')->where('user_id', $s->user_id)->where('plan_id', $s->plan_id)->where('status', 'paid')
                ->whereBetween('paid_at', [$created->copy()->subMinutes(10), $created->copy()->addMinutes(10)])->value('id');
            if ($payment) {
                DB::table('subscriptions')->where('id', $s->id)->update(['payment_id' => $payment]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->dropConstrainedForeignId('payment_id');
        });
    }
};
