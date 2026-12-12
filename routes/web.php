<?php

use Illuminate\Support\Facades\Route;

// الدخول والتسجيل بحساب Google
Route::get('auth/google/redirect', [\App\Http\Controllers\GoogleAuthController::class, 'redirect'])->middleware('throttle:20,1');
Route::get('auth/google/callback', [\App\Http\Controllers\GoogleAuthController::class, 'callback'])->middleware('throttle:20,1');

// تطبيق React (SPA): كل المسارات غير الـ API تُعرض من الواجهة
Route::view('/{any?}', 'app')->where('any', '^(?!api|up|sanctum|storage|auth/google).*$');
