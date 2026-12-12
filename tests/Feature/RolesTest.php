<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** أدوار مخصصة: كل دور يصل لشاشاته فقط، ولا يمنح نفسه أكثر */
class RolesTest extends TestCase
{
    use RefreshDatabase;

    private function as(User $user)
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user);
    }

    public function test_custom_roles_limit_screens(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $teacher = User::factory()->create(['role' => 'instructor', 'is_active' => true]);
        Course::create(['title' => 'A', 'instructor_id' => $teacher->id, 'description' => 'x']);

        // الأدمن ينشئ دور «محرر» بصلاحية المحتوى والدورات
        $roleId = $this->as($admin)->postJson('/api/admin/roles', ['name' => 'محرر', 'permissions' => ['content', 'courses']])->assertOk()->json('role.id');
        $this->as($admin)->postJson('/api/admin/users', ['name' => 'Editor', 'email' => 'ed@x.test', 'password' => 'password123', 'role' => 'staff', 'role_id' => $roleId])->assertOk();
        $editor = User::where('email', 'ed@x.test')->first();

        $this->as($editor)->getJson('/api/me')->assertJsonPath('user.permissions', ['content', 'courses'])->assertJsonPath('user.role_name', 'محرر');
        $this->as($editor)->getJson('/api/admin/courses')->assertOk();
        $this->as($editor)->getJson('/api/instructor/courses')->assertOk()->assertJsonCount(1, 'courses'); // كل الدورات لا دوراته فقط
        $this->as($editor)->getJson('/api/admin/stats')->assertForbidden();
        $this->as($editor)->getJson('/api/admin/payments')->assertForbidden();
        $this->as($editor)->getJson('/api/admin/users')->assertForbidden();
        $this->as($editor)->getJson('/api/admin/roles')->assertForbidden();

        // دور «دعم» بصلاحية المستخدمين: يدير الطلاب، ولا يمنح الإدارة أو يعدّل الأدمن
        $support = $this->as($admin)->postJson('/api/admin/roles', ['name' => 'دعم', 'permissions' => ['users']])->json('role.id');
        $agent = User::factory()->create(['role' => 'staff', 'role_id' => $support, 'is_active' => true]);
        $this->as($agent)->getJson('/api/admin/users')->assertOk();
        $this->as($agent)->postJson('/api/admin/users', ['name' => 'S', 'email' => 's@x.test', 'password' => 'password123', 'role' => 'student'])->assertOk();
        $this->as($agent)->postJson('/api/admin/users', ['name' => 'B', 'email' => 'b@x.test', 'password' => 'password123', 'role' => 'admin'])->assertForbidden();
        $this->as($agent)->putJson("/api/admin/users/{$admin->id}", ['is_active' => false])->assertForbidden();
        $this->as($agent)->putJson("/api/admin/users/{$agent->id}", ['role' => 'admin'])->assertStatus(422);
        $this->as($agent)->getJson('/api/instructor/courses')->assertForbidden();

        // تعديل الدور ينعكس فوراً، والطالب والمحاضر خارج اللوحة
        $this->as($admin)->putJson("/api/admin/roles/{$support}", ['name' => 'دعم', 'permissions' => ['users', 'payments']])->assertOk();
        $this->as($agent->fresh())->getJson("/api/admin/payments")->assertOk();
        $this->as($teacher)->getJson('/api/admin/courses')->assertForbidden();
        $this->as($admin)->deleteJson("/api/admin/roles/{$support}")->assertStatus(422); // له مستخدمون
    }
}
