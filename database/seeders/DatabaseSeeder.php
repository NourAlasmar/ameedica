<?php

namespace Database\Seeders;

use App\Models\Coupon;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * بيانات تجريبية للعرض. كلمة مرور كل الحسابات التجريبية: password
 * (غيّرها أو احذف الحسابات قبل النشر الفعلي).
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // المحاضر الوحيد حالياً هو مدير المنصة
        $admin = User::create([
            'name' => 'Dr. Ameed Dawabsheh', 'email' => 'admin@demo.test', 'password' => 'password', 'role' => 'admin',
            'headline' => 'محاضر مراجعات البورد في الباطنة و USMLE', 'specialty' => 'Internal Medicine',
            'bio' => 'يقدّم د. عميد دوابشة دورات AMEEDICA لمراجعة البورد في الباطنة و USMLE، بشرح مركّز على ما يتكرر في الامتحانات مع أسئلة سريرية بعد كل وحدة.',
        ]);
        if (is_file(__DIR__.'/instructor.jpg')) {
            Storage::disk('local')->put('avatars/dr-ameed.jpg', file_get_contents(__DIR__.'/instructor.jpg'));
            $admin->update(['avatar_path' => 'avatars/dr-ameed.jpg']);
        }
        $student = User::create(['name' => 'د. أحمد الشهري', 'email' => 'student@demo.test', 'password' => 'password', 'role' => 'student']);
        User::create(['name' => 'د. نورة السالم', 'email' => 'new@demo.test', 'password' => 'password', 'role' => 'student']);

        Coupon::create(['code' => 'WELCOME20', 'percent' => 20, 'max_uses' => 0]);
        Coupon::create(['code' => 'STUDENT50', 'percent' => 50, 'max_uses' => 100, 'expires_at' => now()->addMonths(3)]);
        Coupon::create(['code' => 'EXPIRED10', 'percent' => 10, 'expires_at' => now()->subDay()]);

        $this->call(CoursesSeeder::class);

        // الطالب التجريبي مشترك في دورة طلاب الطب (مدى الحياة)
        $this->subscribe($student, Plan::whereNull('months')->first(), now()->subDays(6));
    }

    private function subscribe(User $user, Plan $plan, $at): void
    {
        Payment::create([
            'user_id' => $user->id, 'plan_id' => $plan->id, 'amount' => $plan->price, 'status' => 'paid',
            'provider' => 'mock', 'provider_ref' => 'SEED-'.strtoupper(bin2hex(random_bytes(5))), 'paid_at' => $at, 'created_at' => $at,
        ]);
        $user->subscriptions()->where('status', 'active')->where('course_id', $plan->course_id)->update(['status' => 'replaced']);
        Subscription::create([
            'user_id' => $user->id, 'plan_id' => $plan->id, 'course_id' => $plan->course_id, 'starts_at' => $at, 'ends_at' => $plan->endsFrom($at), 'created_at' => $at,
        ]);
        Enrollment::firstOrCreate(['user_id' => $user->id, 'course_id' => $plan->course_id]);
    }

    /** محاولة بنتيجة تقريبية: يجيب صحيحاً عن أول N سؤالاً */
}
