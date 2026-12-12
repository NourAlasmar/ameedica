<?php

namespace App\Services\Payments;

use App\Models\Payment;

/**
 * واجهة موحّدة لبوابات الدفع. لإضافة بوابة حقيقية (Moyasar / Tap / HyperPay / Stripe ...)
 * أنشئ صنفاً يطبّق هذه الواجهة وسجّله في AppServiceProvider حسب config('platform.payment_provider').
 * بيانات البطاقة لا تمرّ بخوادم المنصة أبداً: المستخدم يُحوَّل إلى صفحة الدفع المستضافة لدى البوابة.
 */
interface PaymentGateway
{
    public function name(): string;

    /** ينشئ جلسة دفع ويعيد المرجع ورابط صفحة الدفع. @return array{ref: string, redirect_url: string} */
    public function createSession(Payment $payment): array;

    /** يسأل البوابة عن حالة العملية مباشرة (احتياطي إن تأخر الـ webhook): paid | failed | null = لم تُحسم */
    public function status(Payment $payment): ?string;
}
