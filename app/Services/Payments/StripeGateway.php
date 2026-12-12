<?php

namespace App\Services\Payments;

use App\Models\Payment;
use Stripe\StripeClient;

/**
 * Stripe Checkout: الطالب يُحوَّل لصفحة الدفع المستضافة لدى Stripe (بطاقات، Apple Pay، Google Pay)،
 * ثم يعود إلى /pay/{id}. التأكيد يصل عبر webhook، ومع ذلك نتحقق مباشرة عند عودة الطالب.
 * يكفي مفتاح مقيّد (rk_) بصلاحية Checkout Sessions: Write.
 */
class StripeGateway implements PaymentGateway
{
    public function __construct(private string $secret) {}

    public function name(): string
    {
        return 'stripe';
    }

    private function client(): StripeClient
    {
        return new StripeClient($this->secret);
    }

    public function createSession(Payment $payment): array
    {
        $payment->loadMissing('user', 'plan.course');
        $plan = $payment->plan;
        $base = rtrim(config('app.url'), '/');
        $duration = match (true) {
            (bool) $plan->days => $plan->days === 1 ? '1 Day' : "{$plan->days} Days",
            (bool) $plan->months => $plan->months === 12 ? '1 Year' : "{$plan->months} Months",
            default => 'Lifetime Access',
        };

        $session = $this->client()->checkout->sessions->create([
            'mode' => 'payment',
            'customer_email' => $payment->user->email,
            'client_reference_id' => (string) $payment->id,
            'metadata' => ['payment_id' => (string) $payment->id, 'user_id' => (string) $payment->user_id, 'plan_id' => (string) $plan->id],
            'payment_intent_data' => ['metadata' => ['payment_id' => (string) $payment->id]],
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => strtolower(config('platform.currency', 'USD')),
                    'unit_amount' => (int) round($payment->amount * 100),
                    'product_data' => ['name' => "{$plan->course->title} — {$duration}", 'description' => config('platform.name').' course subscription'],
                ],
            ]],
            // صفحة Stripe لا تدعم العربية؛ الإنجليزية لمن يستخدمها، وإلا لغة متصفح الطالب
            'locale' => $payment->user->locale === 'en' ? 'en' : 'auto',
            'success_url' => "{$base}/pay/{$payment->id}?status=return",
            'cancel_url' => "{$base}/courses/{$plan->course_id}#pricing",
            'expires_at' => now()->addMinutes(60)->timestamp,
        ], ['idempotency_key' => 'ameedica-'.sha1($payment->id.'|'.$payment->created_at?->getTimestamp().'|'.$payment->amount.'|'.$payment->user_id)]);

        return ['ref' => $session->id, 'redirect_url' => $session->url];
    }

    public function status(Payment $payment): ?string
    {
        if (! $payment->provider_ref) {
            return null;
        }
        $session = $this->client()->checkout->sessions->retrieve($payment->provider_ref);

        return match (true) {
            $session->payment_status === 'paid' => 'paid',
            $session->status === 'expired' => 'failed',
            default => null,
        };
    }
}
