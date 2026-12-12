<?php

namespace App\Console\Commands;

use App\Models\Payment;
use App\Services\Billing;
use App\Services\Payments\PaymentGateway;
use Illuminate\Console\Command;

/** احتياطي للـ webhook: يسأل البوابة عن المدفوعات المعلّقة في آخر 24 ساعة ويفعّل المدفوع منها */
class SyncPayments extends Command
{
    protected $signature = 'app:sync-payments';

    protected $description = 'Confirm pending gateway payments directly with the provider';

    public function handle(PaymentGateway $gateway, Billing $billing): int
    {
        $pending = Payment::where('status', 'pending')->where('provider', $gateway->name())->where('provider', '!=', 'mock')
            ->whereNotNull('provider_ref')->where('created_at', '>', now()->subDay())->get();
        foreach ($pending as $payment) {
            try {
                match ($gateway->status($payment)) {
                    'paid' => $billing->markPaid($payment),
                    'failed' => $billing->markFailed($payment),
                    default => null,
                };
            } catch (\Throwable $e) {
                $this->warn("#{$payment->id}: ".$e->getMessage());
            }
        }
        $this->info("Checked {$pending->count()} pending payment(s).");

        return self::SUCCESS;
    }
}
