<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        // زائر غير مسجّل يفتح رابط ملف مباشرة يُحوَّل لصفحة الدخول؛ طلبات الواجهة البرمجية تأخذ 401
        $middleware->redirectGuestsTo(fn (Request $request) => $request->expectsJson() ? null : '/login');
        $middleware->append(\App\Http\Middleware\SetLocale::class);
        $middleware->alias(['role' => \App\Http\Middleware\EnsureRole::class, 'perm' => \App\Http\Middleware\EnsurePermission::class, 'device' => \App\Http\Middleware\EnsureDevice::class, 'chunks' => \App\Http\Middleware\ResolveChunkedUploads::class]);
        $middleware->encryptCookies(except: [\App\Services\DeviceGuard::COOKIE, \App\Services\DevicePrint::COOKIE]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
