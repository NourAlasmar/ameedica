@extends('emails.layout', ['preheader' => __('رابط إعادة تعيين كلمة المرور')])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('إعادة تعيين كلمة المرور') }}</h1>
<p style="margin:0;color:#47566e;">{{ __('مرحباً :name، وصلنا طلب لتغيير كلمة مرور حسابك. اضغط الزر لاختيار كلمة مرور جديدة:', ['name' => $user->name]) }}</p>
@include('emails.button', ['url' => $url, 'label' => __('تعيين كلمة مرور جديدة')])
<p style="margin:14px 0 0;color:#7a8aa3;font-size:13px;">{{ __('الرابط صالح لمدة 60 دقيقة. إن لم تطلب ذلك فتجاهل الرسالة؛ كلمة مرورك لن تتغير.') }}</p>
@endsection
