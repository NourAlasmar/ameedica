<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#ffffff">
    <title>{{ config('platform.name') }} — Internal Medicine Board Review • Medical Courses</title>
    <meta name="description" content="AMEEDICA Medical Platform — Internal Medicine Board Review and OSCE for Palestinian, Jordanian and Arab Board exams: video lectures, question banks with explanations, self assessments, books and certificates.">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" type="image/png" sizes="512x512" href="/brand/icon-512.png">
    <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.bunny.net">
    <link href="https://fonts.bunny.net/css?family=ibm-plex-sans-arabic:400,500,600,700&display=swap" rel="stylesheet">
    <script>
        try { if (localStorage.getItem('lang') === 'ar') { document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; } } catch (e) {}
        window.__APP__ = {{ Illuminate\Support\Js::from(['name' => config('platform.name'), 'currency' => config('platform.currency'), 'demo' => app()->isLocal(), 'google' => App\Http\Controllers\GoogleAuthController::configured(), 'trial' => App\Services\TrialService::publicInfo()]) }};
    </script>
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/main.jsx'])
</head>
<body>
    <div id="root"></div>
</body>
</html>
