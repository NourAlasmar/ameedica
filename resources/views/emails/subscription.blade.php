@extends('emails.layout', ['preheader' => __('تم تفعيل اشتراكك في :course', ['course' => $course])])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('تم تفعيل اشتراكك ✅') }}</h1>
<p style="margin:0;color:#47566e;">{{ __('مرحباً :name، أصبح لديك الآن وصول كامل إلى:', ['name' => $user->name]) }}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#f8fbff;border:1px solid #e3ecf7;border-radius:14px;">
    <tr><td style="padding:16px 18px;">
        <div style="font-size:17px;font-weight:700;" dir="auto">{{ $course }}</div>
        <div style="margin-top:4px;color:#47566e;font-size:14px;">{{ $lifetime ? __('وصول مدى الحياة') : __('ينتهي في :date', ['date' => $ends->translatedFormat('j F Y')]) }}</div>
        @if($amount !== null)<div style="margin-top:4px;color:#47566e;font-size:14px;">{{ __('المبلغ المدفوع: :amount', ['amount' => $amount]) }}</div>@endif
    </td></tr>
</table>
@include('emails.button', ['url' => $link, 'label' => __('ابدأ التعلّم')])
@endsection
