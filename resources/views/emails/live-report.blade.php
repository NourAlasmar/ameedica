@extends('emails.layout', ['preheader' => __('ملخص جلستك: :title', ['title' => $session->title])])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('ملخص جلستك المباشرة 📝') }}</h1>
<p style="margin:0;color:#47566e;">{{ __('مرحباً :name، هذا ملخص جلسة «:title» في :course:', ['name' => $user->name, 'title' => $session->title, 'course' => $course]) }}</p>
@if(filled($session->summary))
<h2 style="margin:22px 0 6px;font-size:16px;">{{ __('ما تمت مراجعته') }}</h2>
<div style="padding:14px 16px;background:#f8fbff;border:1px solid #e3ecf7;border-radius:14px;color:#334155;white-space:pre-line;" dir="auto">{{ $session->summary }}</div>
@endif
@if(filled($session->homework))
<h2 style="margin:22px 0 6px;font-size:16px;">{{ __('المطلوب قبل الجلسة القادمة') }}</h2>
<div style="padding:14px 16px;background:#fffbeb;border:1px solid #fde68a;border-radius:14px;color:#334155;white-space:pre-line;" dir="auto">{{ $session->homework }}</div>
@endif
@include('emails.button', ['url' => $link, 'label' => __('فتح صفحة Live Course')])
@endsection
