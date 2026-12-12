@extends('emails.layout', ['preheader' => __('اشتراكك في :course ينتهي قريباً', ['course' => $course])])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('اشتراكك ينتهي خلال :days', ['days' => $days === 1 ? __('يوم واحد') : __(':count أيام', ['count' => $days])]) }}</h1>
<p style="margin:0;color:#47566e;">{{ __('مرحباً :name، ينتهي وصولك إلى «:course» في :date. جدّد الآن لتحافظ على تقدّمك وتتابع المراجعة دون انقطاع.', ['name' => $user->name, 'course' => $course, 'date' => $ends->translatedFormat('j F Y')]) }}</p>
@include('emails.button', ['url' => $link, 'label' => __('تجديد الاشتراك')])
@endsection
