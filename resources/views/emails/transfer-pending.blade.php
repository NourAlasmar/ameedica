@extends('emails.layout', ['preheader' => __('تحويل بنكي بقيمة :amount من :name بانتظار تأكيدك', ['amount' => $amount, 'name' => $payment->user->name])])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('تحويل بنكي جديد بانتظار التأكيد') }}</h1>
<p style="margin:0;color:#47566e;">{{ __('أرسل طالب إيصال تحويل. راجع الحساب البنكي، ثم أكّد التحويل من لوحة الإدارة ليُفتح اشتراكه.') }}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#f8fbff;border:1px solid #e3ecf7;border-radius:14px;font-size:14px;">
    <tr><td style="padding:16px 18px;">
        <div style="font-size:22px;font-weight:700;">{{ $amount }}</div>
        <div style="margin-top:6px;"><b>{{ __('الطالب') }}:</b> <span dir="auto">{{ $payment->user->name }}</span> — <span dir="ltr">{{ $payment->user->email }}</span></div>
        <div style="margin-top:4px;"><b>{{ __('الدورة') }}:</b> <span dir="auto">{{ $course }}</span> · {{ $plan->name }}</div>
        <div style="margin-top:4px;"><b>{{ __('اسم المحوِّل') }}:</b> <span dir="auto">{{ $payment->sender_name }}</span></div>
        @if($payment->transfer_ref)<div style="margin-top:4px;"><b>{{ __('رقم الحوالة') }}:</b> <span dir="ltr">{{ $payment->transfer_ref }}</span></div>@endif
        @if($payment->coupon)<div style="margin-top:4px;"><b>{{ __('كود الخصم') }}:</b> <span dir="ltr">{{ $payment->coupon->code }}</span></div>@endif
        @if($payment->transfer_note)<div style="margin-top:4px;"><b>{{ __('ملاحظة') }}:</b> <span dir="auto">{{ $payment->transfer_note }}</span></div>@endif
        <div style="margin-top:4px;color:#47566e;">{{ __('رقم العملية') }}: <span dir="ltr">{{ $payment->provider_ref }}</span></div>
    </td></tr>
</table>
<p style="margin:0;color:#47566e;font-size:14px;">{{ __('الإيصال مرفق بهذه الرسالة، ويمكنك فتحه أيضاً من لوحة الإدارة.') }}</p>
@include('emails.button', ['url' => $link, 'label' => __('مراجعة التحويل')])
@endsection
