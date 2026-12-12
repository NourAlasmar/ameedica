<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Question;
use App\Models\Quiz;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** تحديد أسئلة من «كل الأسئلة» وإضافتها إلى بنك أسئلة أو تقييم، أو إزالتها */
class AssignQuestionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_selected_questions_go_into_a_set(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $teacher = User::factory()->create(['role' => 'instructor', 'is_active' => true]);
        $course = Course::create(['title' => 'IM', 'instructor_id' => $admin->id, 'is_published' => true, 'description' => 'x']);
        $other = Course::create(['title' => 'Other', 'instructor_id' => $admin->id, 'description' => 'x']);
        $q = collect(range(1, 4))->map(fn ($i) => Question::create(['course_id' => $course->id, 'type' => 'mcq', 'text' => "Q$i", 'options' => ['a', 'b'], 'answer' => 0, 'points' => 1]));
        $foreign = Question::create(['course_id' => $other->id, 'type' => 'mcq', 'text' => 'X', 'options' => ['a', 'b'], 'answer' => 0, 'points' => 1]);
        $url = "/api/instructor/courses/{$course->id}/questions/assign";

        // مجموعة جديدة «بنك أسئلة» بسؤالين، وسؤال من دورة أخرى يُتجاهل
        $res = $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[0]->id, $q[1]->id, $foreign->id], 'action' => 'add', 'new_kind' => 'practice'])->assertOk();
        $bank = Quiz::find($res->json('quiz.id'));
        $this->assertSame(['practice', true, null], [$bank->kind, $bank->is_published, $bank->section_id]);
        $this->assertSame([$q[0]->id, $q[1]->id], $bank->questions()->orderBy('question_quiz.position')->pluck('questions.id')->all());

        // إضافة ما هو موجود لا يكرّره، والجديد يُلحق بالنهاية
        $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[1]->id, $q[2]->id], 'action' => 'add', 'quiz_id' => $bank->id])->assertOk()->assertJsonPath('changed', 1);
        $this->assertSame([$q[0]->id, $q[1]->id, $q[2]->id], $bank->questions()->orderBy('question_quiz.position')->pluck('questions.id')->all());

        // الإزالة، ولا يُسمح بإفراغ المجموعة
        $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[0]->id], 'action' => 'remove', 'quiz_id' => $bank->id])->assertOk();
        $this->assertSame(2, $bank->questions()->count());
        $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[1]->id, $q[2]->id], 'action' => 'remove', 'quiz_id' => $bank->id])->assertStatus(422);

        // مجموعة جديدة باسم يختاره المحاضر، ثم إعادة تسميتها
        $named = $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[3]->id], 'action' => 'add', 'new_kind' => 'practice', 'new_title' => 'Asthma'])->assertOk()->json('quiz.id');
        $this->assertSame('Asthma', Quiz::find($named)->title);
        $this->actingAs($admin)->patchJson("/api/instructor/quizzes/{$named}/title", ['title' => 'Asthma – Bank'])->assertOk();
        $this->assertSame('Asthma – Bank', Quiz::find($named)->title);
        $this->actingAs($admin)->patchJson("/api/instructor/quizzes/{$named}/title", ['title' => ''])->assertStatus(422);
        Quiz::find($named)->delete();

        // تظهر للمشترك في تبويب «بنك الأسئلة» بصفحة الدورة
        $this->getJson("/api/courses/{$course->id}")->assertJsonPath('qbank.0.id', $bank->id)->assertJsonPath('includes.qbank', 1);

        // مجموعة من دورة أخرى أو محاضر لا يدير الدورة: مرفوض
        $otherQuiz = Quiz::create(['course_id' => $other->id, 'title' => 'O', 'kind' => 'practice', 'pass_mark' => 60, 'is_published' => true]);
        $this->actingAs($admin)->postJson($url, ['question_ids' => [$q[3]->id], 'action' => 'add', 'quiz_id' => $otherQuiz->id])->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($teacher)->postJson($url, ['question_ids' => [$q[3]->id], 'action' => 'add', 'new_kind' => 'assessment'])->assertForbidden();
        $this->actingAs($teacher)->patchJson("/api/instructor/quizzes/{$bank->id}/title", ['title' => 'Hack'])->assertForbidden();
    }
}
