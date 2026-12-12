<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Setting;
use App\Models\User;
use App\Services\Billing;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * التحويل البنكي: الطالب يحوّل المبلغ ويرفع الإيصال، فتبقى العملية «قيد المراجعة»
 * حتى يؤكدها من يملك صلاحية المدفوعات، وعندها فقط يُفتح الاشتراك.
 */
class BankTransferController extends Controller
{
    private const DEFAULTS = ['enabled' => false, 'details' => '', 'instructions' => '', 'notify_emails' => '', 'accounts' => []];

    public static function settings(): array
    {
        return [...self::DEFAULTS, ...(array) Setting::get('bank_transfer', [])];
    }

    public static function enabled(): bool
    {
        $s = self::settings();

        return $s['enabled'] && (trim($s['details']) !== '' || ! empty($s['accounts']));
    }

    /** بيانات الحساب للطالب في صفحة الدفع */
    public function info()
    {
        $s = self::settings();

        return self::enabled() ? ['enabled' => true, 'accounts' => $s['accounts'], 'details' => $s['details'], 'instructions' => $s['instructions']] : ['enabled' => false];
    }

    public function submit(Request $request, Billing $billing)
    {
        abort_unless(self::enabled(), 422, __('التحويل البنكي غير متاح حالياً.'));
        $data = $request->validate([
            'plan_id' => ['required', 'integer'],
            'coupon' => ['nullable', 'string', 'max:40'],
            'sender_name' => ['required', 'string', 'max:120'],
            'transfer_ref' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:1000'],
            'proof' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,heic,heif,pdf', 'max:10240'],
        ], [], ['proof' => __('إيصال التحويل'), 'sender_name' => __('اسم صاحب الحساب المحوِّل')]);

        $user = $request->user();
        $plan = Plan::where('is_active', true)->whereHas('course', fn ($q) => $q->where('is_published', true))->findOrFail($data['plan_id']);
        abort_if(Payment::where('user_id', $user->id)->where('plan_id', $plan->id)->where('provider', 'bank')->where('status', 'pending')->exists(),
            422, __('لديك تحويل لهذه الخطة قيد المراجعة. سنفعّل اشتراكك فور تأكيده.'));
        $quote = $billing->quote($plan, $data['coupon'] ?? null);
        abort_if($quote['total'] <= 0, 422, __('هذه الخطة مجانية بعد الخصم، لا حاجة للتحويل.'));

        $payment = Payment::create([
            'user_id' => $user->id, 'plan_id' => $plan->id, 'coupon_id' => $quote['coupon']?->id,
            'amount' => $quote['total'], 'discount' => $quote['discount'], 'provider' => 'bank',
            'sender_name' => $data['sender_name'], 'transfer_ref' => $data['transfer_ref'] ?? null, 'transfer_note' => $data['note'] ?? null,
        ]);
        $file = $request->file('proof');
        $payment->update([
            'provider_ref' => 'BT-'.$payment->id,
            'proof_path' => $file->store("payments/{$payment->id}", 'local'),
            'proof_name' => mb_substr($file->getClientOriginalName(), 0, 200),
        ]);

        Notify::send(self::reviewers(), 'transfer_pending', [
            'by' => $user->name, 'amount' => $payment->amount, 'course' => $plan->course->title,
        ], '/admin?tab=payments', $user->id);
        $this->emailReviewers($payment->fresh(['user', 'plan.course', 'coupon']));

        return ['payment_id' => $payment->id];
    }

    /** بريد «تحويل جديد بانتظار التأكيد» للعناوين المحددة في الإعدادات، مع الإيصال مرفقاً */
    private function emailReviewers(Payment $payment): void
    {
        $emails = self::notifyEmails();
        if (! $emails) {
            return;
        }
        $disk = Storage::disk('local');
        $attach = $payment->proof_path && $disk->exists($payment->proof_path) && $disk->size($payment->proof_path) <= 10 * 1024 * 1024
            ? [$disk->path($payment->proof_path) => 'receipt-'.$payment->id.'.'.pathinfo($payment->proof_path, PATHINFO_EXTENSION)] : [];
        foreach ($emails as $email) {
            \App\Services\Mailer::sendTo($email, 'transfer-pending', 'تحويل بنكي جديد بانتظار التأكيد: :name', ['name' => $payment->user->name], [
                'payment' => $payment, 'course' => $payment->plan->course->title, 'plan' => $payment->plan,
                'amount' => '$'.number_format((float) $payment->amount, 2),
                'link' => rtrim(config('app.url'), '/').'/admin?tab=payments',
            ], $attach);
        }
    }

    /** @return string[] */
    private static function notifyEmails(): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/[\s,;]+/', (string) self::settings()['notify_emails']))));
    }

    /** الإيصال: لصاحبه ولمن يراجع المدفوعات فقط */
    public function proof(Request $request, Payment $payment)
    {
        $user = $request->user();
        abort_unless($payment->user_id === $user->id || $user->hasPermission('payments'), 404);
        abort_unless($payment->proof_path && Storage::disk('local')->exists($payment->proof_path), 404);

        return response()->file(Storage::disk('local')->path($payment->proof_path), [
            'Cache-Control' => 'private, no-store',
            'Content-Disposition' => 'inline; filename="receipt-'.$payment->id.'.'.pathinfo($payment->proof_path, PATHINFO_EXTENSION).'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    // ---------- الإدارة ----------
    public function saveSettings(Request $request)
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'details' => ['nullable', 'string', 'max:3000'],
            'instructions' => ['nullable', 'string', 'max:1500'],
            'notify_emails' => ['nullable', 'string', 'max:500'],
            // حسابات منفصلة (بنك فلسطين، البنك العربي، محفظة…): لكل حساب اسم وأسطر «عنوان: قيمة»
            'accounts' => ['nullable', 'array', 'max:10'],
            'accounts.*.name' => ['required', 'string', 'max:100'],
            'accounts.*.rows' => ['required', 'array', 'min:1', 'max:10'],
            'accounts.*.rows.*.label' => ['nullable', 'string', 'max:60'],
            'accounts.*.rows.*.value' => ['required', 'string', 'max:120'],
        ]);
        $data['accounts'] = collect($data['accounts'] ?? [])->map(fn ($a) => [
            'name' => trim($a['name']),
            'rows' => collect($a['rows'])->map(fn ($r) => ['label' => trim($r['label'] ?? ''), 'value' => trim($r['value'])])->filter(fn ($r) => $r['value'] !== '')->values()->all(),
        ])->filter(fn ($a) => $a['rows'])->values()->all();
        $emails = array_values(array_filter(array_map('trim', preg_split('/[\s,;]+/', (string) ($data['notify_emails'] ?? '')))));
        foreach ($emails as $email) {
            abort_unless(filter_var($email, FILTER_VALIDATE_EMAIL), 422, __('بريد غير صالح: :email', ['email' => $email]));
        }
        $data['notify_emails'] = implode(', ', $emails);
        $data['details'] = trim($data['details'] ?? '');
        $data['instructions'] = trim($data['instructions'] ?? '');
        abort_if($data['enabled'] && $data['details'] === '' && ! $data['accounts'], 422, __('أدخل بيانات الحساب البنكي قبل تفعيل التحويل.'));
        Setting::put('bank_transfer', $data);

        return ['bank' => self::settings()];
    }

    public function approve(Request $request, Payment $payment, Billing $billing)
    {
        $this->pending($payment);
        $payment->update(['reviewed_by' => $request->user()->id, 'reviewed_at' => now()]);
        $billing->markPaid($payment);
        $payment->load('plan.course');
        Notify::send($payment->user_id, 'transfer_approved', ['course' => $payment->plan->course->title], "/courses/{$payment->plan->course_id}");

        return ['ok' => true];
    }

    public function reject(Request $request, Payment $payment)
    {
        $this->pending($payment);
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);
        $payment->update(['status' => 'failed', 'reviewed_by' => $request->user()->id, 'reviewed_at' => now(), 'review_note' => $data['reason'] ?? null]);
        $payment->load('plan.course');
        Notify::send($payment->user_id, 'transfer_rejected', ['course' => $payment->plan->course->title, 'reason' => $payment->review_note], "/pay/{$payment->id}");

        return ['ok' => true];
    }

    private function pending(Payment $payment): void
    {
        abort_unless($payment->provider === 'bank', 404);
        abort_unless($payment->status === 'pending', 422, __('تمت مراجعة هذا التحويل مسبقاً.'));
    }

    /** من يصله تنبيه التحويل: الأدمن وفريق العمل بصلاحية المدفوعات */
    private static function reviewers(): array
    {
        return User::whereIn('role', ['admin', 'staff'])->where('is_active', true)->get()
            ->filter(fn (User $u) => $u->hasPermission('payments'))->pluck('id')->all();
    }
}
