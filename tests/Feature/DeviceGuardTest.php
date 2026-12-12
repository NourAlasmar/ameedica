<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\User;
use App\Services\DeviceGuard;
use App\Services\DevicePrint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** جهاز واحد لكل طالب، والتعرّف على الجهاز نفسه ببصمته لا بشبكته */
class DeviceGuardTest extends TestCase
{
    use RefreshDatabase;

    private const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

    private const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

    private const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

    private const MACBOOK = ['s' => '900x1440', 'r' => 2, 'd' => 30, 'c' => 8, 'm' => 8, 't' => 'Asia/Hebron', 'p' => 0, 'o' => 'MacIntel', 'l' => 'ar', 'g' => 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'v' => 'abc'];

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create(['role' => 'student', 'is_active' => true, 'password' => bcrypt('secret-pass')]);
    }

    private function login(string $ua, ?array $print, ?string $token = null, string $ip = '1.1.1.1')
    {
        $this->app['auth']->forgetGuards();
        $req = $this->withHeaders(['User-Agent' => $ua, 'Origin' => 'http://localhost', 'Referer' => 'http://localhost/'])->withServerVariables(['REMOTE_ADDR' => $ip])->withCredentials();
        $req->withUnencryptedCookies(array_filter([
            DevicePrint::COOKIE => $print ? rtrim(strtr(base64_encode(json_encode($print)), '+/', '-_'), '=') : null,
            DeviceGuard::COOKIE => $token,
        ]));

        return $req->postJson('/api/auth/login', ['email' => $this->user->email, 'password' => 'secret-pass']);
    }

    private function tokenFrom($res): string
    {
        return collect($res->headers->getCookies())->first(fn ($c) => $c->getName() === DeviceGuard::COOKIE)->getValue();
    }

    /** يحاكي إكمال رمز البريد */
    private function verify(): void
    {
        Device::query()->update(['verified_until' => now()->addHours(48), 'last_seen_at' => now()]);
    }

    public function test_first_device_is_announced_then_only_it_is_allowed(): void
    {
        $res = $this->login(self::MAC, self::MACBOOK)->assertOk()->assertJson(['otp_required' => true, 'first_device' => true, 'device_limit' => 1]);
        $token = $this->tokenFrom($res);
        $this->verify();

        // الجهاز نفسه من شبكة أخرى: يدخل مباشرة
        $this->login(self::MAC, self::MACBOOK, $token, '9.9.9.9')->assertOk()->assertJsonStructure(['user']);
        $this->assertSame(1, Device::count());

        // جهاز آخر (هاتف): مرفوض
        $this->login(self::IPHONE, ['s' => '390x844', 'r' => 3, 'd' => 24, 'c' => 6, 't' => 'Asia/Hebron', 'p' => 5, 'o' => 'iPhone', 'l' => 'ar', 'v' => 'x1'])
            ->assertStatus(403)->assertJsonPath('code', 'device_limit');

        // كوكي الجهاز منسوخ إلى الهاتف: مرفوض أيضاً
        $this->login(self::IPHONE, ['s' => '390x844', 'r' => 3, 'd' => 24, 'c' => 6, 't' => 'Asia/Hebron', 'p' => 5, 'o' => 'iPhone', 'l' => 'ar', 'v' => 'x1'], $token)
            ->assertStatus(403);
        $this->assertSame(1, Device::count());
    }

    public function test_same_device_without_cookie_is_recognised_by_its_print(): void
    {
        $token = $this->tokenFrom($this->login(self::MAC, self::MACBOOK));
        $this->verify();
        $id = Device::first()->id;

        // مسح الكوكيز + شبكة أخرى + Safari بدل Chrome (Safari يخفي اسم كرت الشاشة ولا يذكر الذاكرة)
        $safari = [...self::MACBOOK, 'g' => 'Apple GPU', 'v' => 'zzz'];
        unset($safari['m']);
        $res = $this->login(self::MAC_SAFARI, $safari, null, '5.5.5.5')->assertOk()->assertJson(['otp_required' => true, 'first_device' => false]);
        $this->assertSame(1, Device::count());
        $this->assertSame($id, Device::first()->id);
        // رمز جديد للجهاز نفسه، والقديم توقف
        $this->assertNotSame($token, $this->tokenFrom($res));
        $this->assertNull(DeviceGuard::current(request()->merge([])->duplicate(cookies: [DeviceGuard::COOKIE => $token]), $this->user));

        // شاشة خارجية مختلفة على اللابتوب نفسه: يبقى الجهاز نفسه
        $this->verify();
        $this->login(self::MAC, [...self::MACBOOK, 's' => '1080x1920', 'r' => 1])->assertOk();
        $this->assertSame(1, Device::count());
    }

    public function test_unconfirmed_attempt_does_not_take_the_slot(): void
    {
        $this->login(self::MAC, self::MACBOOK)->assertOk();          // لم يُكمل الرمز
        $this->login(self::IPHONE, ['s' => '390x844', 'r' => 3, 'd' => 24, 'c' => 6, 't' => 'Asia/Hebron', 'p' => 5, 'o' => 'iPhone', 'l' => 'ar', 'v' => 'x1'])
            ->assertOk()->assertJson(['first_device' => true]);
        $this->assertSame(1, Device::count());
        $this->assertSame('phone', Device::first()->type);
    }

    public function test_admin_can_allow_a_second_device(): void
    {
        $this->login(self::MAC, self::MACBOOK);
        $this->verify();
        $this->user->update(['device_limits' => ['total' => 2]]);
        $this->login(self::IPHONE, ['s' => '390x844', 'r' => 3, 'd' => 24, 'c' => 6, 't' => 'Asia/Hebron', 'p' => 5, 'o' => 'iPhone', 'l' => 'ar', 'v' => 'x1'])
            ->assertOk()->assertJson(['otp_required' => true, 'device_limit' => 2]);
        $this->assertSame(2, Device::count());
    }

    public function test_different_machine_of_another_model_is_not_matched(): void
    {
        $this->login(self::MAC, self::MACBOOK);
        $this->verify();
        $other = [...self::MACBOOK, 's' => '1117x1728', 'c' => 12, 'm' => 16, 'g' => 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)', 'v' => 'def'];
        $this->login(self::MAC, $other)->assertStatus(403);
    }

    public function test_verification_code_expires_after_two_minutes(): void
    {
        \Illuminate\Support\Facades\Mail::fake();
        $user = \App\Models\User::factory()->create(['role' => 'student', 'is_active' => true]);
        $make = fn () => \App\Models\Device::create(['user_id' => $user->id, 'token_hash' => hash('sha256', \Illuminate\Support\Str::random(40)), 'type' => 'computer', 'name' => 'Mac']);

        $device = $make();
        $code = \App\Services\DeviceGuard::sendOtp($device, $user);
        $this->travel(119)->seconds();
        $this->assertTrue(\App\Services\DeviceGuard::verifyOtp($device->fresh(), $code));

        $device = $make();
        $code = \App\Services\DeviceGuard::sendOtp($device, $user);
        $this->travel(121)->seconds();
        $this->assertFalse(\App\Services\DeviceGuard::verifyOtp($device->fresh(), $code));
    }
}
