<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\Billing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;

/**
 * تأكيد الدفع من Stripe. التوقيع يُتحقق منه بسر الـ webhook، فلا يستطيع أحد تزوير «دفع ناجح».
 * Billing::markPaid آمن ضد التكرار (Stripe قد يرسل الحدث أكثر من مرة).
 */
class StripeWebhookController extends Controller
{
    public function __invoke(Request $request, Billing $billing)
    {
        $secret = (string) config('services.stripe.webhook_secret');
        abort_unless($secret !== '', 503, 'Stripe webhook secret is not configured');

        try {
            $event = Webhook::constructEvent($request->getContent(), (string) $request->header('Stripe-Signature'), $secret);
        } catch (SignatureVerificationException|\UnexpectedValueException) {
            abort(400, 'Invalid signature');
        }

        $session = $event->data->object;
        $payment = isset($session->metadata->payment_id) ? Payment::find((int) $session->metadata->payment_id) : null;
        if (! $payment || $payment->provider !== 'stripe') {
            return response()->json(['ignored' => true]);
        }

        match ($event->type) {
            'checkout.session.completed', 'checkout.session.async_payment_succeeded' => $session->payment_status === 'paid' ? $billing->markPaid($payment) : null,
            'checkout.session.async_payment_failed', 'checkout.session.expired' => $billing->markFailed($payment),
            default => null,
        };
        Log::info("stripe webhook {$event->type} for payment #{$payment->id}");

        return response()->json(['received' => true]);
    }
}
