@php($tz = config('platform.timezone'))
@extends('emails.layout', ['preheader' => $kind === 'ended' ? __('انتهت تجربتك المجانية') : ($kind === 'ending' ? __('تجربتك المجانية تنتهي قريباً') : __('بدأت تجربتك المجانية'))])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">
    @if($kind === 'ended') {{ __('انتهت تجربتك المجانية') }}
    @elseif($kind === 'ending') {{ __('تجربتك المجانية تنتهي قريباً ⏳') }}
    @else {{ __('بدأت تجربتك المجانية 🎉') }} @endif
</h1>
<p style="margin:0;color:#47566e;">
    @if($kind === 'ended')
        {{ __('مرحباً :name، انتهت تجربتك المجانية. نتمنى أن تكون أعجبتك طريقة الشرح. اشترك في الدورة التي تناسبك لتحصل على كامل المحاضرات وبنك الأسئلة والتقييمات الذاتية والكتب.', ['name' => $user->name]) }}
    @elseif($kind === 'ending')
        {{ __('مرحباً :name، تنتهي تجربتك المجانية في :date. استغل الوقت المتبقي، ثم اشترك لتكمل المراجعة دون انقطاع.', ['name' => $user->name, 'date' => $trial->ends_at->copy()->timezone($tz)->translatedFormat('l j F، g:i A')]) }}
    @else
        {{ __('مرحباً :name، بدأت تجربتك المجانية لمحتوى مختار من دوراتنا. تنتهي التجربة في :date ولن يُخصم منك أي مبلغ.', ['name' => $user->name, 'date' => $trial->ends_at->copy()->timezone($tz)->translatedFormat('l j F، g:i A')]) }}
    @endif
</p>
@include('emails.button', ['url' => $kind === 'started' ? $link : rtrim(config('app.url'), '/').'/plans', 'label' => $kind === 'started' ? __('ابدأ المشاهدة') : __('الأسعار والاشتراكات')])
@endsection
