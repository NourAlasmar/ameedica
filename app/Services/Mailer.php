<?php

namespace App\Services;

use App\Mail\PlatformMail;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * إرسال رسائل المنصة بلغة المستخدم.
 * الرسائل الأساسية (رمز التحقق، إعادة كلمة المرور) ترمي الخطأ ليعرف المستخدم أنها لم تصل؛
 * الرسائل الثانوية (ترحيب، تفعيل اشتراك، تذكير) تُسجَّل في السجل ولا تُعطّل العملية.
 */
class Mailer
{
    public static function send(User $user, string $template, string $subject, array $replace = [], array $data = [], bool $critical = false): bool
    {
        try {
            Mail::to($user->email, $user->name)->locale($user->locale ?: config('app.locale'))
                ->send(new PlatformMail($template, $subject, $replace, ['user' => $user, ...$data]));

            return true;
        } catch (\Throwable $e) {
            Log::error("mail [$template] to {$user->email} failed: ".$e->getMessage());
            if ($critical) {
                abort(503, __('تعذّر إرسال البريد الآن. حاول بعد قليل.'));
            }

            return false;
        }
    }

    /** رسالة لعنوان بريد ليس حساباً على المنصة (تنبيهات الإدارة)، مع مرفقات اختيارية. لا تُعطّل العملية إن فشلت. */
    public static function sendTo(string $email, string $template, string $subject, array $replace = [], array $data = [], array $attach = [], string $locale = 'ar'): bool
    {
        try {
            $mail = new PlatformMail($template, $subject, $replace, $data);
            foreach ($attach as $path => $name) {
                $mail->attach($path, ['as' => $name]);
            }
            Mail::to($email)->locale($locale)->send($mail);

            return true;
        } catch (\Throwable $e) {
            Log::error("mail [$template] to {$email} failed: ".$e->getMessage());

            return false;
        }
    }

    /** هل الإرسال الفعلي مُفعّل (وليس مجرد كتابة في ملف السجل)؟ */
    public static function live(): bool
    {
        return ! in_array(config('mail.default'), ['log', 'array'], true);
    }
}
