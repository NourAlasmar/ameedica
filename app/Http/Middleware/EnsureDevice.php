<?php

namespace App\Http\Middleware;

use App\Services\DeviceGuard;
use App\Services\DevicePrint;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/** يتحقق أن الطالب يستخدم جهازاً مسجَّلاً وجلسته (48 ساعة) لم تنتهِ */
class EnsureDevice
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (DeviceGuard::applies($user)) {
            $device = DeviceGuard::current($request, $user);

            if (! $device?->isVerified()) {
                Auth::guard('web')->logout();

                return response()->json([
                    'message' => __('انتهت جلستك. سجّل الدخول وأكّد برمز التحقق المرسل إلى بريدك.'),
                    'code' => 'session_expired',
                ], 401);
            }
            if (! $device->last_seen_at || $device->last_seen_at->lt(now()->subMinutes(5))) {
                $device->update(['last_seen_at' => now(), 'ip' => $request->ip()]);
                // أجهزة سُجّلت قبل البصمة: نحفظ بصمتها ليُتعرَّف عليها إن ضاع الكوكي
                if (! $device->prints) {
                    DeviceGuard::remember($device, DevicePrint::from($request, $device->type));
                }
            }
        }

        return $next($request);
    }
}
