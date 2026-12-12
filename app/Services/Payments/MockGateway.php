<?php

namespace App\Services\Payments;

use App\Models\Payment;
use Illuminate\Support\Str;

/** بوابة تجريبية تحاكي صفحة دفع مستضافة — للاختبار فقط. */
class MockGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'mock';
    }

    public function createSession(Payment $payment): array
    {
        return [
            'ref' => 'MOCK-'.Str::upper(Str::random(12)),
            'redirect_url' => '/pay/'.$payment->id,
        ];
    }

    public function status(Payment $payment): ?string
    {
        return null;
    }
}
