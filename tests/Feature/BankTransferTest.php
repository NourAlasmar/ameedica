<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Device;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Role;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\DeviceGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** التحويل البنكي: يبقى قيد المراجعة حتى تؤكده الإدارة، ثم يُفتح الاشتراك */
class BankTransferTest extends TestCase
{
    use RefreshDatabase;

    private array $tokens = [];

    private function as(User $user)
    {
        $this->app['auth']->forgetGuards();
        $req = $this->actingAs($user);

        return $user->role === 'student' ? $req->withUnencryptedCookies([DeviceGuard::COOKIE => $this->tokens[$user->id]])->withCredentials() : $req;
    }

    public function test_transfer_waits_for_admin_then_opens_subscription(): void
    {
        Storage::fake('local');
        Mail::fake();
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $student = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $other = User::factory()->create(['role' => 'student', 'is_active' => true]);
        foreach ([$student, $other] as $i => $u) {
            $this->tokens[$u->id] = str_repeat((string) $i, 64);
            Device::create(['user_id' => $u->id, 'token_hash' => hash('sha256', $this->tokens[$u->id]), 'type' => 'computer', 'name' => 'Mac', 'verified_until' => now()->addDay(), 'last_seen_at' => now()]);
        }
        $course = Course::create(['title' => 'IM', 'instructor_id' => $admin->id, 'is_published' => true, 'description' => 'x']);
        $plan = Plan::create(['course_id' => $course->id, 'name' => 'Month', 'period' => '1m', 'months' => 1, 'price' => 100, 'is_active' => true]);
        $form = fn (array $extra = []) => ['plan_id' => $plan->id, 'sender_name' => 'Ahmad', 'transfer_ref' => 'TX-1', 'proof' => UploadedFile::fake()->image('r.jpg'), ...$extra];

        // معطّل افتراضياً
        $this->as($student)->getJson('/api/billing/bank-transfer')->assertJsonPath('enabled', false);
        $this->as($student)->post('/api/billing/bank-transfer', $form(), ['Accept' => 'application/json'])->assertStatus(422);

        // لا يُفعَّل بلا بيانات حساب، والطالب لا يغيّر الإعدادات
        $this->as($admin)->putJson('/api/admin/bank-transfer', ['enabled' => true, 'details' => ''])->assertStatus(422);
        $this->as($admin)->putJson('/api/admin/bank-transfer', ['enabled' => true, 'details' => 'Bank: Test bank', 'instructions' => 'Upload receipt', 'notify_emails' => 'owner@x.test, bad'])->assertStatus(422);
        $this->as($admin)->putJson('/api/admin/bank-transfer', ['enabled' => true, 'details' => 'Bank: Test bank', 'instructions' => 'Upload receipt', 'notify_emails' => 'owner@x.test'])->assertOk();
        $this->as($student)->putJson('/api/admin/bank-transfer', ['enabled' => false])->assertForbidden();
        $this->as($student)->getJson('/api/billing/bank-transfer')->assertJsonPath('details', 'Bank: Test bank');

        // حسابات متعددة تكفي وحدها للتفعيل، والأسطر الفارغة تُحذف
        $this->as($admin)->putJson('/api/admin/bank-transfer', ['enabled' => true, 'details' => '', 'notify_emails' => 'owner@x.test', 'accounts' => [
            ['name' => 'Bank A', 'rows' => [['label' => 'USD', 'value' => 'TEST-USD-1'], ['label' => 'ILS', 'value' => 'TEST-ILS-1']]],
            ['name' => 'Wallet', 'rows' => [['label' => '', 'value' => 'TEST-W-1']]],
        ]])->assertOk();
        $this->as($student)->getJson('/api/billing/bank-transfer')->assertJsonPath('enabled', true)
            ->assertJsonPath('accounts.0.name', 'Bank A')->assertJsonPath('accounts.0.rows.1.value', 'TEST-ILS-1')->assertJsonPath('accounts.1.rows.0.label', '');
        $this->as($admin)->putJson('/api/admin/bank-transfer', ['enabled' => true, 'accounts' => [['name' => 'X', 'rows' => []]]])->assertStatus(422);

        // الإيصال مطلوب
        $this->as($student)->post('/api/billing/bank-transfer', $form(['proof' => null]), ['Accept' => 'application/json'])->assertStatus(422);

        $id = $this->as($student)->post('/api/billing/bank-transfer', $form(), ['Accept' => 'application/json'])->assertOk()->json('payment_id');
        $payment = Payment::find($id);
        $this->assertSame(['pending', 'bank', 100.0], [$payment->status, $payment->provider, $payment->amount]);
        Storage::disk('local')->assertExists($payment->proof_path);
        $this->assertFalse((bool) $student->fresh()->activeSubscription($course->id, $plan->type));
        $this->assertSame(1, UserNotification::where('user_id', $admin->id)->where('type', 'transfer_pending')->count());
        Mail::assertSent(\App\Mail\PlatformMail::class, fn ($m) => $m->hasTo('owner@x.test') && $m->template === 'transfer-pending' && count($m->attachments) === 1);

        // تحويل مكرر للخطة نفسها أثناء المراجعة مرفوض، وصفحة الحالة لا تسأل Stripe
        $this->as($student)->post('/api/billing/bank-transfer', $form(), ['Accept' => 'application/json'])->assertStatus(422);
        $this->as($student)->getJson("/api/billing/payments/{$id}")->assertJsonPath('payment.status', 'pending')->assertJsonMissingPath('payment.proof_path');

        // الإيصال: لصاحبه وللإدارة فقط
        $this->as($student)->get("/api/billing/payments/{$id}/proof")->assertOk();
        $this->as($admin)->get("/api/billing/payments/{$id}/proof")->assertOk();
        $this->as($other)->get("/api/billing/payments/{$id}/proof")->assertNotFound();

        // الطالب لا يؤكد لنفسه؛ موظف بصلاحية المدفوعات يؤكد
        $this->as($student)->postJson("/api/admin/payments/{$id}/approve")->assertForbidden();
        $role = Role::create(['name' => 'Accountant', 'permissions' => ['payments']]);
        $accountant = User::factory()->create(['role' => 'staff', 'role_id' => $role->id, 'is_active' => true]);
        $this->as($admin)->getJson('/api/admin/payments')->assertOk()->assertJsonPath('payments.0.sender_name', 'Ahmad')->assertJsonPath('payments.0.has_proof', true);
        $this->as($accountant)->postJson("/api/admin/payments/{$id}/approve")->assertOk();

        $this->assertSame('paid', $payment->fresh()->status);
        $this->assertSame($accountant->id, $payment->fresh()->reviewed_by);
        $this->assertTrue((bool) $student->fresh()->activeSubscription($course->id, $plan->type));
        $this->assertSame(1, UserNotification::where('user_id', $student->id)->where('type', 'transfer_approved')->count());
        $this->as($admin)->postJson("/api/admin/payments/{$id}/approve")->assertStatus(422); // مرة واحدة فقط

        // الرفض: لا اشتراك، ويصل السبب للطالب
        $id2 = $this->as($other)->post('/api/billing/bank-transfer', $form(['proof' => UploadedFile::fake()->create('r.pdf', 100, 'application/pdf')]), ['Accept' => 'application/json'])->assertOk()->json('payment_id');
        $this->as($admin)->postJson("/api/admin/payments/{$id2}/reject", ['reason' => 'Amount not received'])->assertOk();
        $this->assertSame(['failed', 'Amount not received'], [Payment::find($id2)->status, Payment::find($id2)->review_note]);
        $this->assertFalse((bool) $other->fresh()->activeSubscription($course->id, $plan->type));
        $this->assertSame(1, UserNotification::where('user_id', $other->id)->where('type', 'transfer_rejected')->count());
    }
}
