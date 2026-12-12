<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Payments\PaymentGateway;
use Illuminate\Support\Facades\DB;

class Billing
{
    public function __construct(private PaymentGateway $gateway) {}

    /** @return array{price: float, discount: float, total: float, coupon: ?Coupon} */
    public function quote(Plan $plan, ?string $code): array
    {
        $coupon = $code ? Coupon::whereRaw('upper(code) = ?', [mb_strtoupper(trim($code))])->first() : null;
        abort_if($code && (! $coupon || ! $coupon->isUsable()), 422, __('كود الخصم غير صالح أو منتهي'));

        $discount = $coupon ? round($plan->price * $coupon->percent / 100, 2) : 0.0;

        return ['price' => $plan->price, 'discount' => $discount, 'total' => round($plan->price - $discount, 2), 'coupon' => $coupon];
    }

    /** @return array{payment: Payment, redirect_url: string} */
    public function checkout(User $user, Plan $plan, ?string $code): array
    {
        $quote = $this->quote($plan, $code);

        $payment = Payment::create([
            'user_id' => $user->id,
            'plan_id' => $plan->id,
            'coupon_id' => $quote['coupon']?->id,
            'amount' => $quote['total'],
            'discount' => $quote['discount'],
            'provider' => $this->gateway->name(),
        ]);

        if ($quote['total'] <= 0) {
            $this->markPaid($payment);

            return ['payment' => $payment, 'redirect_url' => '/dashboard'];
        }

        try {
            $session = $this->gateway->createSession($payment);
        } catch (\Throwable $e) {
            // رفض البوابة (حد أدنى للمبلغ، مفتاح غير صالح…): نسجّل العملية فاشلة ونعرض رسالة واضحة بدل خطأ الخادم
            $payment->update(['status' => 'failed']);
            \Illuminate\Support\Facades\Log::error("gateway {$this->gateway->name()} createSession failed for payment #{$payment->id}: ".$e->getMessage());
            abort(502, __('تعذّر فتح صفحة الدفع الآن. حاول مجدداً بعد قليل أو تواصل معنا.'));
        }
        $payment->update(['provider_ref' => $session['ref']]);

        return ['payment' => $payment, 'redirect_url' => $session['redirect_url']];
    }

    /** يُستدعى عند تأكيد البوابة للدفع (webhook). آمن ضد التكرار. */
    public function markPaid(Payment $payment): void
    {
        // يُرسَل بريد التفعيل مرة واحدة فقط، حتى لو وصل تأكيد الدفع أكثر من مرة
        $activated = DB::transaction(function () use ($payment) {
            $payment = Payment::lockForUpdate()->find($payment->id);
            if ($payment->status === 'paid') {
                return false;
            }
            $payment->update(['status' => 'paid', 'paid_at' => now()]);
            $payment->coupon?->increment('used_count');

            // التجديد يبدأ من نهاية الاشتراك الحالي في الدورة نفسها إن وُجد
            $plan = $payment->plan;
            $current = $payment->user->activeSubscription($plan->course_id, $plan->type);
            $start = $current && ! $current->lifetime ? $current->ends_at : now();

            Subscription::create([
                'user_id' => $payment->user_id,
                'plan_id' => $plan->id,
                'payment_id' => $payment->id,
                'course_id' => $plan->course_id,
                'type' => $plan->type,
                'starts_at' => now(),
                'ends_at' => $plan->endsFrom($start),
            ]);
            $current?->update(['status' => 'replaced']);
            Enrollment::firstOrCreate(['user_id' => $payment->user_id, 'course_id' => $plan->course_id]);
            \App\Models\Trial::where('user_id', $payment->user_id)->whereNull('converted_at')->update(['converted_at' => now()]);

            return true;
        });
        $payment = $payment->fresh(['user', 'plan.course']);
        if ($activated && ($sub = $payment->user->activeSubscription($payment->plan->course_id, $payment->plan->type))) {
            self::notifyActivated($sub, '$'.number_format((float) $payment->amount, 2));
        }
    }

    /** رسالة «تم تفعيل اشتراكك» للطالب */
    public static function notifyActivated(Subscription $sub, ?string $amount = null): void
    {
        $sub->loadMissing('user', 'course');
        Mailer::send($sub->user, 'subscription', 'تم تفعيل اشتراكك في :course', ['course' => $sub->course->title], [
            'course' => $sub->course->title, 'lifetime' => $sub->lifetime, 'ends' => $sub->ends_at,
            'amount' => $amount, 'link' => rtrim(config('app.url'), '/')."/courses/{$sub->course_id}",
        ]);
    }

    public function markFailed(Payment $payment): void
    {
        if ($payment->status === 'pending') {
            $payment->update(['status' => 'failed']);
        }
    }
}
