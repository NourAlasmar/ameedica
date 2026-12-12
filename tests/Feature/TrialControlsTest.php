<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Device;
use App\Models\Lecture;
use App\Models\Question;
use App\Models\Quiz;
use App\Models\Section;
use App\Models\Trial;
use App\Models\User;
use App\Services\DeviceGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** تحكم الأدمن بالفترة التجريبية: المدة، المحتوى المختار، حدود الاختبارات */
class TrialControlsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $student;

    private Course $course;

    private Quiz $quiz;

    private Lecture $article;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $this->student = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $this->course = Course::create(['title' => 'IM', 'instructor_id' => $this->admin->id, 'is_published' => true, 'description' => 'x']);
        $section = Section::create(['course_id' => $this->course->id, 'title' => 'S1', 'position' => 1]);
        $this->article = Lecture::create(['course_id' => $this->course->id, 'section_id' => $section->id, 'title' => 'Intro', 'type' => 'article', 'content' => '<p>x</p>', 'position' => 1]);
        $this->quiz = Quiz::create(['course_id' => $this->course->id, 'section_id' => $section->id, 'title' => 'Q', 'kind' => 'quiz', 'pass_mark' => 50, 'is_published' => true, 'position' => 2]);
        foreach (range(1, 5) as $i) {
            $q = Question::create(['course_id' => $this->course->id, 'type' => 'single', 'text' => "Q$i", 'options' => ['a', 'b'], 'answer' => 0, 'points' => 1]);
            $this->quiz->questions()->attach($q->id, ['position' => $i]);
        }
        // جهاز موثّق للطالب
        $this->token = str_repeat('a', 64);
        Device::create(['user_id' => $this->student->id, 'token_hash' => hash('sha256', $this->token), 'type' => 'computer', 'name' => 'Mac', 'verified_until' => now()->addDay(), 'last_seen_at' => now()]);
    }

    private function asAdmin()
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($this->admin);
    }

    private function asStudent()
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($this->student)->withUnencryptedCookies([DeviceGuard::COOKIE => $this->token])->withCredentials();
    }

    public function test_admin_controls_duration_content_and_limits(): void
    {
        // بلا محتوى مختار: التجربة غير متاحة
        $this->asStudent()->getJson('/api/me')->assertJsonPath('user.trial.status', 'ineligible');

        // الأدمن: 4 أيام، اختبار ومقال ضمن التجربة، 3 أسئلة فقط ومحاولة واحدة
        $this->asAdmin()->putJson('/api/admin/trials/settings', ['enabled' => true, 'length' => 4, 'unit' => 'days', 'per_device' => true, 'new_only' => false, 'quiz_attempts' => 1, 'quiz_questions' => 3, 'files' => false, 'reminder_hours' => 12])->assertOk();
        $this->asAdmin()->putJson("/api/admin/trials/content/{$this->course->id}", ['lectures' => [$this->article->id], 'quizzes' => [$this->quiz->id]])->assertOk();
        $this->assertTrue($this->quiz->fresh()->in_trial);

        // الطالب قبل التجربة: الاختبار مقفل
        $this->asStudent()->getJson("/api/quizzes/{$this->quiz->id}")->assertStatus(402);

        $this->asStudent()->postJson('/api/trial/start')->assertOk();
        $this->assertEqualsWithDelta(96, now()->diffInHours(Trial::first()->ends_at), 1);

        $res = $this->asStudent()->getJson("/api/quizzes/{$this->quiz->id}")->assertOk();
        $this->assertCount(3, $res->json('questions'));
        $this->assertSame(['attempts' => 1, 'used' => 0, 'questions' => 3, 'total' => 5], $res->json('trial_limit'));
        $this->asStudent()->getJson("/api/lectures/{$this->article->id}")->assertOk();

        $this->asStudent()->postJson("/api/quizzes/{$this->quiz->id}/submit", ['answers' => []])->assertOk()->assertJsonPath('attempt.total', 3);
        $this->asStudent()->postJson("/api/quizzes/{$this->quiz->id}/submit", ['answers' => []])->assertStatus(402);

        // الأدمن يمدّد يوماً
        $trial = Trial::first();
        $before = $trial->ends_at;
        $this->asAdmin()->postJson("/api/admin/trials/{$trial->id}/extend", ['hours' => 24])->assertOk();
        $this->assertEqualsWithDelta(24, $before->diffInHours($trial->fresh()->ends_at), 0.1);

        // إيقاف التجربة عامةً: لا تظهر لطالب جديد
        $this->asAdmin()->putJson('/api/admin/trials/settings', [...\App\Services\TrialService::settings(), 'enabled' => false])->assertOk();
        $other = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $this->assertSame('ineligible', \App\Services\TrialService::status($other));
    }
}
