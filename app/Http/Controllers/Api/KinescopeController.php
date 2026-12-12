<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lecture;
use App\Services\Access;
use App\Services\Video\Kinescope;
use Illuminate\Http\Request;

/** Kinescope ← سيرفرنا: التفويض قبل فك تشفير الفيديو، وإشعار (Webhook) جاهزية الفيديو */
class KinescopeController extends Controller
{
    /**
     * يسأل Kinescope قبل إصدار مفتاح DRM: هل لصاحب هذا الرمز حق مشاهدة هذا الفيديو؟
     * 200 = سماح، 403 = منع (الوضع الصارم: أي خطأ يمنع التشغيل أيضاً).
     */
    public function check(Request $request)
    {
        $creds = Kinescope::authCredentials();
        abort_unless(
            hash_equals($creds['username'], (string) $request->getUser()) && hash_equals($creds['password'], (string) $request->getPassword()),
            403
        );
        $auth = Kinescope::verify((string) $request->input('token'));
        abort_unless($auth, 403);
        ['user' => $user, 'scope' => $scope] = $auth;
        $id = (string) $request->input('id');

        // فيديو محاضرة ← نفس قواعد المنصة (اشتراك، تجربة، محاضرة مجانية…)
        $lecture = Lecture::withoutGlobalScopes()->where('kinescope_id', $id)->first();
        $allowed = $request->input('type') !== 'live' && $lecture && $scope === 'l'.$lecture->id && Access::lecture($user, $lecture);

        return response()->noContent($allowed ? 200 : 403);
    }

    /** Kinescope لا يوقّع الإشعارات: الرابط يحمل رمزاً سرياً، وحالة الفيديو تُقرأ من الـ API لا من نص الإشعار */
    public function webhook(Request $request, string $token)
    {
        abort_unless(hash_equals(Kinescope::webhookToken(), $token), 404);
        $event = (string) $request->input('event');
        $data = (array) $request->input('data', []);

        if ($event === 'media.update.status' && ($id = $data['id'] ?? null)) {
            $lecture = Lecture::withoutGlobalScopes()->where('kinescope_id', $id)->first();
            $lecture && Kinescope::refresh($lecture);
        }

        return response()->noContent();
    }
}
