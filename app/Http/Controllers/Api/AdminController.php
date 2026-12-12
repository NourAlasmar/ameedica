<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\Coupon;
use App\Models\Course;
use App\Models\Device;
use App\Models\DeviceRequest;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\DeviceGuard;
use App\Services\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class AdminController extends Controller
{
    // ---------- التقارير ----------
    public function stats()
    {
        $paid = Payment::where('status', 'paid');
        $months = collect(range(5, 0))->map(fn ($i) => now()->startOfMonth()->subMonths($i));
        $byMonth = (clone $paid)->where('paid_at', '>=', $months->first())->get(['amount', 'paid_at'])
            ->groupBy(fn ($p) => $p->paid_at->format('Y-m'))->map->sum('amount');
        $signups = User::where('created_at', '>=', $months->first())->get(['created_at'])
            ->groupBy(fn ($u) => $u->created_at->format('Y-m'))->map->count();

        // مقارنة هذا الشهر بالشهر الماضي
        $thisMonth = (clone $paid)->where('paid_at', '>=', now()->startOfMonth())->sum('amount');
        $lastMonth = (clone $paid)->whereBetween('paid_at', [now()->subMonthNoOverflow()->startOfMonth(), now()->startOfMonth()])->sum('amount');
        $signupsNow = User::where('created_at', '>=', now()->startOfMonth())->count();
        $signupsBefore = User::whereBetween('created_at', [now()->subMonthNoOverflow()->startOfMonth(), now()->startOfMonth()])->count();
        $delta = fn ($now, $before) => $before > 0 ? (int) round(($now - $before) / $before * 100) : null;

        return [
            'currency' => config('platform.currency'),
            'totals' => [
                'revenue' => round((clone $paid)->sum('amount'), 2),
                'revenue_month' => round((clone $paid)->where('paid_at', '>=', now()->startOfMonth())->sum('amount'), 2),
                'students' => User::where('role', 'student')->count(),
                'instructors' => User::where('role', 'instructor')->count(),
                'pending_instructors' => User::where('role', 'instructor')->where('is_active', false)->count(),
                'pending_device_requests' => DeviceRequest::where('status', 'pending')->count(),
                'pending_transfers' => Payment::where('provider', 'bank')->where('status', 'pending')->count(),
                'active_subscriptions' => Subscription::where('status', 'active')->where('ends_at', '>', now())->count(),
                'courses' => Course::count(),
                'published_courses' => Course::where('is_published', true)->count(),
                'enrollments' => Enrollment::count(),
                'attempts' => Attempt::count(),
                'pass_rate' => (int) round((Attempt::avg('passed') ?? 0) * 100),
                'revenue_delta' => $delta($thisMonth, $lastMonth),
                'signups_month' => $signupsNow,
                'signups_delta' => $delta($signupsNow, $signupsBefore),
                'pending_grading' => Attempt::where('status', 'pending')->count(),
                'expiring_soon' => Subscription::where('status', 'active')->whereBetween('ends_at', [now(), now()->addDays(7)])->count(),
            ],
            'monthly' => $months->map(fn ($m) => [
                'month' => $m->format('Y-m'),
                'revenue' => round($byMonth[$m->format('Y-m')] ?? 0, 2),
                'signups' => $signups[$m->format('Y-m')] ?? 0,
            ]),
            'top_courses' => Course::withCount('students')->withAvg('reviews', 'rating')->with('instructor:id,name')
                ->orderByDesc('students_count')->limit(5)->get(['id', 'title', 'instructor_id']),
            'recent_payments' => Payment::where('status', 'paid')->with('user:id,name,email,avatar_path', 'plan:id,name,months,days,course_id', 'plan.course:id,title')->latest('paid_at')->limit(5)->get()
                ->each(fn ($p) => $p->user->append('avatar_url')),
            'recent_users' => User::latest()->limit(5)->get(['id', 'name', 'email', 'avatar_path', 'created_at'])->each->append('avatar_url'),
            'plans' => Course::orderBy('id')->get(['id', 'title'])->map(fn ($c) => [
                'name' => $c->title,
                'active' => Subscription::active()->where('course_id', $c->id)->count(),
            ]),
        ];
    }

    // ---------- المستخدمون ----------
    public function users(Request $request)
    {
        return ['roles' => \App\Models\Role::orderBy('name')->get(['id', 'name']), 'users' => User::with('staffRole:id,name')->when($request->role, fn ($q, $r) => str_starts_with($r, 'staff:') ? $q->where('role_id', (int) substr($r, 6)) : $q->where('role', $r))
            ->when($request->q, fn ($q, $t) => $q->where(fn ($w) => $w->where('name', 'like', "%$t%")->orWhere('email', 'like', "%$t%")))
            ->latest()->limit(300)->get()
            ->map(fn (User $u) => [...$u->only(['id', 'name', 'email', 'role', 'role_id', 'is_active', 'created_at']), 'role_name' => $u->staffRole?->name, 'avatar_url' => $u->avatar_url, 'subscribed' => $u->hasActiveSubscription(), 'devices_count' => $u->devices()->count(), 'devices_limit' => DeviceGuard::limit($u)])];
    }

    public function storeUser(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', Password::min(8)],
            'role' => ['required', 'in:student,instructor,admin,staff'],
            'role_id' => ['nullable', 'required_if:role,staff', 'exists:roles,id'],
        ]);
        $this->guardRoles($request, null, $data);

        return ['user' => User::create([...$data, 'email' => mb_strtolower($data['email']), 'role_id' => $data['role'] === 'staff' ? $data['role_id'] : null])];
    }

    /**
     * منع تصعيد الصلاحيات: فقط الأدمن يمنح دور أدمن أو دوراً مخصصاً، أو يعدّل/يحذف حساب أدمن أو فريق عمل.
     * فريق العمل بصلاحية «المستخدمون» يدير الطلاب والمحاضرين فقط.
     */
    private function guardRoles(Request $request, ?User $target, array $data = []): void
    {
        if ($request->user()->isAdmin()) {
            return;
        }
        abort_if(in_array($data['role'] ?? null, ['admin', 'staff'], true), 403, __('منح دور الإدارة أو فريق العمل للأدمن فقط.'));
        abort_if($target && in_array($target->role, ['admin', 'staff'], true), 403, __('حسابات الإدارة وفريق العمل يديرها الأدمن فقط.'));
    }

    public function updateUser(Request $request, User $user)
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'email' => ['sometimes', 'email', Rule::unique('users')->ignore($user->id)],
            'role' => ['sometimes', 'in:student,instructor,admin,staff'],
            'role_id' => ['nullable', 'required_if:role,staff', 'exists:roles,id'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['nullable', Password::min(8)],
            'headline' => ['nullable', 'string', 'max:190'],
            'phone' => ['nullable', 'string', 'max:30'],
            'country' => ['nullable', 'string', 'max:80'],
            'specialty' => ['nullable', 'string', 'max:120'],
            'institution' => ['nullable', 'string', 'max:160'],
            'training_level' => ['nullable', 'string', 'max:80'],
            'exam_date' => ['nullable', 'date'],
        ]);
        if ($user->id === $request->user()->id) {
            abort_if((isset($data['role']) && $data['role'] !== $user->role) || ($data['is_active'] ?? true) === false, 422, __('لا يمكنك تعطيل حسابك أو تغيير دورك'));
        }
        $this->guardRoles($request, $user, $data);
        if (isset($data['role'])) {
            $data['role_id'] = $data['role'] === 'staff' ? $data['role_id'] : null;
        }
        if (empty($data['password'])) {
            unset($data['password']);
        }
        $user->update($data);

        return ['ok' => true];
    }

    public function destroyUser(Request $request, User $user)
    {
        abort_if($user->id === $request->user()->id, 422, __('لا يمكنك حذف حسابك'));
        $this->guardRoles($request, $user);
        abort_if($user->payments()->where('status', 'paid')->exists(), 422, __('لا يمكن حذف مستخدم له مدفوعات — عطّل الحساب بدلاً من ذلك'));
        $user->delete();

        return ['ok' => true];
    }

    // ---------- أجهزة الطلاب ----------
    public function userDevices(User $user)
    {
        return [
            'limit' => DeviceGuard::limit($user),
            'devices' => $user->devices()->oldest()->get(['id', 'type', 'name', 'ip', 'last_seen_at', 'verified_until', 'created_at']),
        ];
    }

    /** تخصيص عدد الأجهزة المسموح لهذا الطالب (الافتراضي جهاز واحد) */
    public function updateDeviceLimits(Request $request, User $user)
    {
        $total = $request->validate(['total' => ['required', 'integer', 'between:1,10']])['total'];
        $user->update(['device_limits' => ['total' => $total]]);

        return ['limit' => DeviceGuard::limit($user)];
    }

    /** يحرّر خانة الجهاز ليتمكن الطالب من تسجيل جهاز بديل من النوع نفسه */
    public function destroyDevice(Device $device)
    {
        $device->delete();

        return ['ok' => true];
    }

    public function deviceRequests()
    {
        return ['requests' => DeviceRequest::with('user:id,name,email')->orderByRaw("status = 'pending' desc")->latest()->limit(200)->get()];
    }

    /** الموافقة تزيل الجهاز القديم فتتحرر خانته ليسجّل الطالب جهازه الجديد */
    public function decideDeviceRequest(DeviceRequest $deviceRequest, string $decision)
    {
        abort_unless($deviceRequest->status === 'pending', 422, __('تمت معالجة هذا الطلب مسبقاً'));
        if ($decision === 'approve') {
            $deviceRequest->device?->delete();
        }
        $deviceRequest->update(['status' => $decision === 'approve' ? 'approved' : 'rejected']);
        Notify::send($deviceRequest->user_id, $decision === 'approve' ? 'device_approved' : 'device_rejected', ['device' => $deviceRequest->device_name, 'device_type' => $deviceRequest->type], '/profile?tab=devices');

        return ['ok' => true];
    }

    // ---------- المحتوى ----------
    public function courses()
    {
        return ['courses' => Course::with('instructor:id,name')->withCount(['lectures', 'students'])->latest()->get()];
    }

    public function updateCourse(Request $request, Course $course)
    {
        $course->update($request->validate(['is_published' => ['required', 'boolean']]));

        return ['ok' => true];
    }

    // ---------- الاشتراكات والمدفوعات ----------
    /** كل الاشتراكات مع الطالب والدورة والخطة والدفعة (أو المنحة)، والمدة المتبقية، وإحصائيات سريعة */
    public function subscriptions()
    {
        $now = now();
        $subs = Subscription::with('user:id,name,email,phone,avatar_path', 'plan:id,name,months,days,type,price', 'course:id,title', 'payment:id,amount,discount,provider,provider_ref,paid_at,coupon_id', 'payment.coupon:id,code')
            ->latest()->limit(1000)->get();

        $rows = $subs->map(function (Subscription $s) use ($now) {
            $active = $s->status === 'active' && $s->ends_at->isFuture();
            $state = match (true) {
                $s->status === 'cancelled' => 'cancelled',
                $s->status === 'replaced' => 'renewed',
                $active && ! $s->lifetime && $s->ends_at->lt($now->copy()->addDays(7)) => 'expiring',
                $active => 'active',
                default => 'ended',
            };
            $total = max(1, $s->starts_at->diffInSeconds($s->ends_at));

            return [
                'id' => $s->id, 'type' => $s->type, 'status' => $s->status, 'state' => $state, 'lifetime' => $s->lifetime,
                'starts_at' => $s->starts_at->toIso8601String(), 'ends_at' => $s->ends_at->toIso8601String(), 'created_at' => $s->created_at->toIso8601String(),
                'days_left' => $active ? (int) ceil($now->diffInSeconds($s->ends_at) / 86400) : 0,
                'ended_days_ago' => ! $active && $s->ends_at->isPast() ? (int) floor($s->ends_at->diffInSeconds($now) / 86400) : null,
                'progress' => $s->lifetime ? null : (int) round(min(1, max(0, $s->starts_at->diffInSeconds($now, false) / $total)) * 100),
                'user' => $s->user ? [...$s->user->only(['id', 'name', 'email', 'phone']), 'avatar_url' => $s->user->avatar_url] : null,
                'course' => $s->course,
                'plan' => $s->plan,
                'payment' => $s->payment ? [
                    'amount' => (float) $s->payment->amount, 'discount' => (float) $s->payment->discount, 'provider' => $s->payment->provider,
                    'paid_at' => $s->payment->paid_at?->toIso8601String(), 'coupon' => $s->payment->coupon?->code,
                ] : null,
            ];
        });

        $active = $rows->whereIn('state', ['active', 'expiring']);

        return [
            'subscriptions' => $rows->values(),
            'courses' => \App\Models\Course::orderBy('title')->get(['id', 'title']),
            'stats' => [
                'active' => $active->count(),
                'active_live' => $active->where('type', 'live')->count(),
                'expiring' => $rows->where('state', 'expiring')->count(),
                'new_month' => $subs->where('created_at', '>=', $now->copy()->startOfMonth())->count(),
                'revenue_month' => (float) \App\Models\Payment::where('status', 'paid')->where('paid_at', '>=', $now->copy()->startOfMonth())->sum('amount'),
                'students' => $active->pluck('user.id')->unique()->count(),
            ],
        ];
    }

    public function cancelSubscription(Subscription $subscription)
    {
        $subscription->update(['status' => 'cancelled']);

        return ['ok' => true];
    }

    /** تمديد (أو تقصير بعدد سالب) مدة الاشتراك، وإعادة تفعيله إن كان ملغى أو منتهياً */
    public function extendSubscription(Request $request, Subscription $subscription)
    {
        $data = $request->validate(['days' => ['required', 'integer', 'between:-3650,3650'], 'reactivate' => ['boolean']]);
        $base = $subscription->ends_at->isPast() && $data['days'] > 0 ? now() : $subscription->ends_at;
        $subscription->ends_at = $base->copy()->addDays($data['days']);
        if ($request->boolean('reactivate')) {
            $subscription->status = 'active';
        }
        $subscription->save();

        return ['ok' => true];
    }

    public function payments()
    {
        return [
            'payments' => Payment::with('user:id,name,email', 'plan:id,name,months,days,course_id', 'plan.course:id,title', 'coupon:id,code', 'reviewer:id,name')->latest()->limit(500)->get(),
            'bank' => \App\Http\Controllers\Api\BankTransferController::settings(),
            'currency' => config('platform.currency'),
        ];
    }

    public function paymentsCsv()
    {
        $rows = Payment::with('user:id,name,email', 'plan:id,name,months,days,course_id', 'plan.course:id,title', 'coupon:id,code')->latest()->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM ليفتح العربية في Excel
            fputcsv($out, [__('رقم العملية'), __('المستخدم'), __('البريد'), __('الخطة'), __('المبلغ'), __('الخصم'), __('الكوبون'), __('الحالة'), __('المرجع'), __('التاريخ')]);
            foreach ($rows as $p) {
                fputcsv($out, [$p->id, $p->user->name, $p->user->email, trim(($p->plan->course?->title ?? '').' · '.$p->plan->name, ' ·'), $p->amount, $p->discount, $p->coupon?->code, $p->status, $p->provider_ref, $p->created_at]);
            }
            fclose($out);
        }, 'payments-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ---------- الخطط ----------
    public function plans()
    {
        return [
            'plans' => Plan::with('course:id,title')->withCount(['subscriptions' => fn ($q) => $q->active()])->orderBy('course_id')->orderBy('type')->orderBy('price')->get(),
            'courses' => Course::orderBy('id')->get(['id', 'title']),
        ];
    }

    private function planData(Request $request): array
    {
        $data = $request->validate([
            'course_id' => ['required', 'exists:courses,id'],
            'type' => ['required', 'in:standard,live'],
            'name' => ['required', 'string', 'max:80'],
            'months' => ['nullable', 'integer', 'between:1,120'],
            'days' => ['nullable', 'integer', 'between:1,365'],
            'price' => ['required', 'numeric', 'min:0', 'max:100000'],
            'is_active' => ['boolean'],
        ]);
        // مدة واحدة فقط: الأيام تتقدّم على الأشهر
        $data['days'] = $data['days'] ?? null;
        $data['months'] = $data['days'] ? null : ($data['months'] ?? null);

        return $data;
    }

    public function storePlan(Request $request)
    {
        return ['plan' => Plan::create($this->planData($request))];
    }

    public function updatePlan(Request $request, Plan $plan)
    {
        $plan->update($this->planData($request));

        return ['ok' => true];
    }

    public function destroyPlan(Plan $plan)
    {
        // الخطة المرتبطة بمدفوعات تُعطَّل فقط حفاظاً على السجل المالي
        Payment::where('plan_id', $plan->id)->exists() || Subscription::where('plan_id', $plan->id)->exists()
            ? $plan->update(['is_active' => false])
            : $plan->delete();

        return ['ok' => true];
    }

    // ---------- البريد ----------
    public function mailStatus()
    {
        $mailer = config('mail.default');

        return [
            'mailer' => $mailer,
            'live' => \App\Services\Mailer::live(),
            'host' => $mailer === 'smtp' ? config('mail.mailers.smtp.host') : null,
            'from' => config('mail.from.address'),
            'from_name' => config('mail.from.name'),
            'app_url' => config('app.url'),
        ];
    }

    public function mailTest(Request $request)
    {
        $data = $request->validate(['email' => ['nullable', 'email']]);
        $to = $data['email'] ?? $request->user()->email;
        try {
            \Illuminate\Support\Facades\Mail::to($to)->locale(app()->getLocale())
                ->send(new \App\Mail\PlatformMail('test', 'رسالة تجريبية', [], ['mailer' => config('mail.default')]));
        } catch (\Throwable $e) {
            abort(422, __('فشل الإرسال: :error', ['error' => \Illuminate\Support\Str::limit($e->getMessage(), 300)]));
        }

        return ['message' => \App\Services\Mailer::live() ? __('أُرسلت رسالة تجريبية إلى :email', ['email' => $to]) : __('البريد في وضع التجربة: كُتبت الرسالة في ملف السجل ولم تُرسل فعلياً.')];
    }

    // ---------- أكواد الخصم ----------
    public function coupons()
    {
        return ['coupons' => Coupon::latest()->get()];
    }

    private function couponData(Request $request, ?Coupon $coupon = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', Rule::unique('coupons')->ignore($coupon?->id)],
            'percent' => ['required', 'integer', 'between:1,100'],
            'max_uses' => ['nullable', 'integer', 'min:0'],
            'expires_at' => ['nullable', 'date'],
            'is_active' => ['boolean'],
        ]);
        $data['code'] = mb_strtoupper($data['code']);
        $data['max_uses'] ??= 0;

        return $data;
    }

    public function storeCoupon(Request $request)
    {
        return ['coupon' => Coupon::create($this->couponData($request))];
    }

    public function updateCoupon(Request $request, Coupon $coupon)
    {
        $coupon->update($this->couponData($request, $coupon));

        return ['ok' => true];
    }

    public function destroyCoupon(Coupon $coupon)
    {
        $coupon->delete();

        return ['ok' => true];
    }

    // ---------- النسخ الاحتياطي ----------
    public function backups()
    {
        $files = collect(File::glob(storage_path('app/backups/backup_*')))->sortDesc()->values();

        return ['backups' => $files->map(fn ($f) => ['name' => basename($f), 'size' => filesize($f), 'date' => date('c', filemtime($f))])];
    }

    public function runBackup()
    {
        abort_if(Artisan::call('app:backup') !== 0, 500, trim(Artisan::output()));

        return $this->backups();
    }
}
