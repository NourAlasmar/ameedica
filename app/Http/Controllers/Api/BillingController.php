<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\Plan;
use App\Services\Billing;
use Illuminate\Http\Request;

class BillingController extends Controller
{
    public function __construct(private Billing $billing) {}

    private function plan(Request $request): Plan
    {
        $request->validate(['plan_id' => ['required', 'integer'], 'coupon' => ['nullable', 'string', 'max:40']]);

        return Plan::where('is_active', true)->whereHas('course', fn ($q) => $q->where('is_published', true))->findOrFail($request->plan_id);
    }

    public function quote(Request $request)
    {
        $quote = $this->billing->quote($this->plan($request), $request->coupon);

        return [...$quote, 'coupon' => $quote['coupon']?->only(['code', 'percent'])];
    }

    public function checkout(Request $request)
    {
        // بوابة الدفع التجريبية لا تعمل أبداً على الموقع الحقيقي (كانت ستمنح الاشتراك مجاناً)
        abort_if($this->mockLocked(), 503, __('الدفع الإلكتروني غير متاح حالياً. تواصل مع الإدارة لتفعيل اشتراكك.'));
        $result = $this->billing->checkout($request->user(), $this->plan($request), $request->coupon);

        return ['payment_id' => $result['payment']->id, 'redirect_url' => $result['redirect_url']];
    }

    public function show(Request $request, Payment $payment)
    {
        abort_unless($payment->user_id === $request->user()->id, 404);
        // عند عودة الطالب من صفحة البوابة: نسأل البوابة مباشرة إن لم يصل الـ webhook بعد
        if ($payment->status === 'pending' && ! in_array($payment->provider, ['mock', 'bank'], true)) {
            try {
                match (app(\App\Services\Payments\PaymentGateway::class)->status($payment)) {
                    'paid' => $this->billing->markPaid($payment),
                    'failed' => $this->billing->markFailed($payment),
                    default => null,
                };
                $payment->refresh();
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("payment #{$payment->id} status check failed: ".$e->getMessage());
            }
        }

        return ['payment' => $payment->load('plan:id,name,months,days,course_id', 'plan.course:id,title'), 'currency' => config('platform.currency')];
    }

    /**
     * محاكاة رد بوابة الدفع (بديل الـ webhook في الوضع التجريبي فقط).
     * في الإنتاج يُستبدل بـ webhook موقّع من البوابة يستدعي Billing::markPaid.
     */
    public function mockComplete(Request $request, Payment $payment)
    {
        abort_unless(config('platform.payment_provider') === 'mock' && $payment->provider === 'mock', 404);
        abort_if($this->mockLocked(), 404);
        abort_unless($payment->user_id === $request->user()->id, 404);
        abort_unless($payment->status === 'pending', 422, __('تمت معالجة هذه العملية مسبقاً'));
        $data = $request->validate(['outcome' => ['required', 'in:success,fail']]);

        $data['outcome'] === 'success' ? $this->billing->markPaid($payment) : $this->billing->markFailed($payment);

        return ['status' => $payment->fresh()->status];
    }

    private function mockLocked(): bool
    {
        return (config('platform.payment_provider') === 'mock' && app()->isProduction())
            // Stripe مفعّل لكن بلا مفتاح بعد
            || (config('platform.payment_provider') === 'stripe' && ! config('services.stripe.secret'));
    }

    public function mine(Request $request)
    {
        return [
            'payments' => $request->user()->payments()->with('plan:id,name,months,days,course_id', 'plan.course:id,title')->latest()->get(),
            'currency' => config('platform.currency'),
        ];
    }
}
