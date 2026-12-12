<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** يضبط لغة الرسائل (عربي/إنجليزي) حسب ما ترسله الواجهة */
class SetLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        $lang = substr((string) ($request->query('lang') ?: $request->header('Accept-Language')), 0, 2);
        app()->setLocale($lang === 'en' ? 'en' : 'ar');

        return $next($request);
    }
}
