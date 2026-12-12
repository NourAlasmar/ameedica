@extends('emails.layout', ['preheader' => __('أهلاً بك في :name', ['name' => config('platform.name')])])
@section('content')
<h1 style="margin:0 0 8px;font-size:21px;">{{ __('أهلاً بك يا :name 👋', ['name' => $user->name]) }}</h1>
<p style="margin:0;color:#47566e;">{{ __('تم إنشاء حسابك في :platform بنجاح. هنا ستجد مراجعات البورد والفيديوهات وبنك الأسئلة والتقييمات الذاتية والكتب.', ['platform' => config('platform.name')]) }}</p>
<ul style="margin:18px 0 0;padding-{{ app()->getLocale() === 'ar' ? 'right' : 'left' }}:20px;color:#47566e;">
    <li>{{ __('اختر دورتك ومدة اشتراكك.') }}</li>
    <li>{{ __('حسابك يعمل على جهاز واحد فقط: أول جهاز تدخل منه. لتغييره قدّم طلباً للإدارة من حسابك.') }}</li>
    <li>{{ __('تابع تقدّمك واحصل على شهادة عند الإتمام.') }}</li>
</ul>
@include('emails.button', ['url' => rtrim(config('app.url'), '/').'/plans', 'label' => __('تصفّح الدورات والأسعار')])
@endsection
