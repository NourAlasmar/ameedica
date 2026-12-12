<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** ميزة «شهادة إتمام موثّقة» اختيارية لكل دورة ومطفأة افتراضياً */
class CertificatePerkTest extends TestCase
{
    use RefreshDatabase;

    public function test_certificate_perk_is_optional_per_course(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $course = Course::create(['title' => 'IM', 'instructor_id' => $admin->id, 'is_published' => true, 'description' => 'x']);
        $this->assertNotContains('certificate', $course->fresh()->modules);

        $body = ['title' => 'IM', 'description' => 'x', 'category' => 'IM', 'level' => 'Board', 'color' => '#143f7a', 'is_published' => true];
        $this->actingAs($admin)->putJson("/api/instructor/courses/{$course->id}", [...$body, 'modules' => ['videos', 'certificate']])->assertOk();
        $this->getJson("/api/courses/{$course->id}")->assertJsonPath('course.modules', ['videos', 'certificate']);
        $this->actingAs($admin)->putJson("/api/instructor/courses/{$course->id}", [...$body, 'modules' => ['videos', 'nope']])->assertStatus(422);
    }
}
