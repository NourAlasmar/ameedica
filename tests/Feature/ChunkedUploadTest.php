<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Lecture;
use App\Models\Section;
use App\Models\User;
use App\Services\Uploads\ChunkedUpload;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/** رفع الفيديو على أجزاء (Cloudflare يرفض الطلب الأكبر من 100MB) ثم حفظه كمحاضرة */
class ChunkedUploadTest extends TestCase
{
    use RefreshDatabase;

    public function test_video_uploaded_in_chunks_is_saved_as_lecture(): void
    {
        Storage::fake('local');
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $student = User::factory()->create(['role' => 'student', 'is_active' => true]);
        $course = Course::create(['title' => 'IM', 'instructor_id' => $admin->id, 'description' => 'x']);
        $section = Section::create(['course_id' => $course->id, 'title' => 'S', 'position' => 1]);

        // فيديو MP4 صغير مقسوم إلى 3 قطع
        $video = "\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom".str_repeat("\x00\x00\x00\x08free", 3000);
        $parts = str_split($video, (int) ceil(strlen($video) / 3));
        $id = (string) Str::uuid();
        $send = fn (int $i) => $this->actingAs($admin)->post('/api/uploads/chunk', [
            'upload_id' => $id, 'index' => $i, 'total' => count($parts), 'name' => 'lesson.mp4', 'size' => strlen($video),
            'chunk' => UploadedFile::fake()->createWithContent('blob', $parts[$i]),
        ], ['Accept' => 'application/json']);

        $send(0)->assertOk()->assertJsonPath('complete', false);
        $send(0)->assertOk()->assertJsonPath('received', 1);     // تكرار القطعة نفسها لا يضرّ
        $send(2)->assertStatus(409);                              // قطعة خارج الترتيب
        $send(1)->assertOk();
        $send(2)->assertOk()->assertJsonPath('complete', true);

        // الطالب لا يرفع قطعاً
        $this->app['auth']->forgetGuards();
        $denied = $this->actingAs($student)->post('/api/uploads/chunk', ['upload_id' => (string) Str::uuid(), 'index' => 0, 'total' => 1, 'name' => 'x', 'size' => 1,
            'chunk' => UploadedFile::fake()->createWithContent('blob', 'x')], ['Accept' => 'application/json']);
        $this->assertContains($denied->status(), [401, 403]);
        $this->app['auth']->forgetGuards();

        // رفعة غير مكتملة تُرفض في الطلب النهائي
        $this->actingAs($admin)->postJson("/api/instructor/courses/{$course->id}/lectures", [
            'title' => 'L0', 'type' => 'video', 'section_id' => $section->id, 'video_upload' => (string) Str::uuid(),
        ])->assertStatus(422);

        $this->actingAs($admin)->postJson("/api/instructor/courses/{$course->id}/lectures", [
            'title' => 'L1', 'type' => 'video', 'section_id' => $section->id, 'video_upload' => $id,
        ])->assertOk();

        $lecture = Lecture::withoutGlobalScope('public')->where('title', 'L1')->first();
        $this->assertNotNull($lecture->video_path);
        $this->assertSame($video, Storage::disk('local')->get($lecture->video_path));
        $this->assertSame('video/mp4', $lecture->video_mime);
        $this->assertDirectoryDoesNotExist(ChunkedUpload::dir($admin, $id)); // الأجزاء حُذفت بعد الاستخدام
    }
}
