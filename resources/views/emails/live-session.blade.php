@php($tz = config('platform.timezone'))
@php($when = $session->starts_at->copy()->timezone($tz))
@extends('emails.layout', ['preheader' => $session->title.' — '.$when->translatedFormat('j F, g:i A')])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">
    @if($kind === 'reminder') {{ __('جلستك المباشرة تبدأ بعد قليل ⏰') }}
    @elseif($kind === 'cancelled') {{ __('أُلغيت الجلسة المباشرة') }}
    @elseif($kind === 'updated') {{ __('تغيّر موعد الجلسة المباشرة') }}
    @else {{ __('جلسة مباشرة جديدة 🎥') }} @endif
</h1>
<p style="margin:0;color:#47566e;">{{ __('مرحباً :name، تفاصيل جلستك الخاصة في :course:', ['name' => $user->name, 'course' => $course]) }}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#f8fbff;border:1px solid #e3ecf7;border-radius:14px;">
    <tr><td style="padding:16px 18px;">
        <div style="font-size:17px;font-weight:700;{{ $kind === 'cancelled' ? 'text-decoration:line-through;color:#7a8aa3;' : '' }}" dir="auto">{{ $session->title }}</div>
        <div style="margin-top:6px;color:#47566e;font-size:14px;">📅 {{ $when->translatedFormat('l j F Y') }}</div>
        <div style="margin-top:2px;color:#47566e;font-size:14px;">🕒 <span dir="ltr">{{ $when->format('g:i A') }}</span> · {{ __(':minutes دقيقة', ['minutes' => $session->duration_minutes]) }} <span style="color:#7a8aa3;">({{ __('توقيت فلسطين') }})</span></div>
    </td></tr>
</table>
@if($kind !== 'cancelled')
<p style="margin:0;color:#47566e;font-size:14px;">{{ __('رابط Google Meet يظهر في صفحة Live Course قبل الجلسة بـ 15 دقيقة.') }}</p>
@include('emails.button', ['url' => $link, 'label' => __('فتح صفحة Live Course')])
@endif
@endsection
