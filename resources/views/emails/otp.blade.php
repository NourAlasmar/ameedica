@extends('emails.layout', ['preheader' => __('رمز التحقق: :code', ['code' => $code])])
@section('content')
<h1 style="margin:0 0 6px;font-size:21px;">{{ __('رمز التحقق من الجهاز') }}</h1>
<p style="margin:0 0 4px;color:#47566e;">{{ __('مرحباً :name، استخدم هذا الرمز لتأكيد الدخول من جهازك:', ['name' => $user->name]) }}</p>
<div style="margin:24px 0;padding:18px;background:#eff6ff;border:1px dashed #93c5fd;border-radius:14px;text-align:center;">
    <span dir="ltr" style="font-size:34px;font-weight:800;letter-spacing:10px;color:#1d4ed8;font-family:'SF Mono',Menlo,Consolas,monospace;">{{ $code }}</span>
</div>
<p style="margin:0;color:#47566e;font-size:14px;">{{ __('الرمز صالح لمدة دقيقتين فقط. لا تشاركه مع أي شخص.') }}</p>
<p style="margin:14px 0 0;color:#7a8aa3;font-size:13px;">{{ __('إن لم تحاول الدخول، فتجاهل هذه الرسالة وغيّر كلمة المرور.') }}</p>
@endsection
