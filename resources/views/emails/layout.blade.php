@php($rtl = app()->getLocale() === 'ar')
<!doctype html>
<html lang="{{ app()->getLocale() }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{{ $subject ?? config('platform.name') }}</title>
</head>
<body style="margin:0;padding:0;background:#f1f6fd;font-family:-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;color:#0f1b2d;">
@isset($preheader)<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{ $preheader }}</div>@endisset
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f6fd;padding:32px 12px;">
<tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td align="center" style="padding:0 0 20px;">
            <a href="{{ config('app.url') }}" style="text-decoration:none;">
                {{-- الشعار مُضمَّن داخل الرسالة نفسها (CID) فيظهر دون الحاجة لرابط عام --}}
                <img src="{{ isset($message) ? $message->embed(public_path('brand/logo-email.png')) : rtrim(config('app.url'), '/').'/brand/logo-email.png' }}" alt="{{ config('platform.name') }}" width="190" style="display:block;width:190px;height:auto;border:0;">
            </a>
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e3ecf7;border-radius:20px;padding:36px 32px;text-align:{{ $rtl ? 'right' : 'left' }};line-height:1.75;font-size:15px;">
            @yield('content')
        </td></tr>
        <tr><td align="center" style="padding:22px 10px 0;color:#7a8aa3;font-size:12px;line-height:1.7;">
            {{ __('هذه رسالة تلقائية من :name — Medical Platform.', ['name' => config('platform.name')]) }}<br>
            <a href="{{ config('app.url') }}" style="color:#2563eb;text-decoration:none;">{{ preg_replace('#^https?://#', '', config('app.url')) }}</a>
        </td></tr>
    </table>
</td></tr>
</table>
</body>
</html>
