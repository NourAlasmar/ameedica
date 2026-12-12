@extends('emails.layout', ['preheader' => __('رسالة تجريبية')])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('البريد يعمل ✅') }}</h1>
<p style="margin:0;color:#47566e;">{{ __('هذه رسالة تجريبية من لوحة الإدارة. إعدادات إرسال البريد في المنصة تعمل بشكل صحيح.') }}</p>
<p style="margin:14px 0 0;color:#7a8aa3;font-size:13px;" dir="ltr">{{ $mailer }} · {{ now()->toDateTimeString() }}</p>
@endsection
