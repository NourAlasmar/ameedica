<?php

namespace Database\Seeders;

use App\Models\Course;
use App\Models\Plan;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/** دورات AMEEDICA الأربع وخطط أسعارها. آمن للتكرار: لا يُنشئ دورة موجودة بالعنوان نفسه. */
class CoursesSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::where('role', 'admin')->orderBy('id')->firstOrFail();
        $all = ['videos', 'qbank', 'assessments', 'books', 'material'];

        $courses = [
            [
                'title' => 'Internal Medicine Part 1', 'cover' => 'internal-medicine-part-1', 'color' => '#2563eb', 'category' => 'Internal Medicine', 'level' => 'Board',
                'description' => 'مراجعة شاملة للجزء الأول من بورد الباطنة: محاضرات فيديو، بنك أسئلة تدريبي بشرح بعد كل سؤال، تقييمات ذاتية بنظام الامتحان، كتب ومواد مساندة.',
                'modules' => $all,
                'plans' => [['3 Months', 3, 200], ['6 Months', 6, 300], ['1 Year', 12, 400]],
            ],
            [
                'title' => 'Internal Medicine Part 2', 'cover' => 'internal-medicine-part-2', 'color' => '#0284c7', 'category' => 'Internal Medicine', 'level' => 'Board',
                'description' => 'مراجعة متقدمة للجزء الثاني من بورد الباطنة: محاضرات فيديو، بنك أسئلة تدريبي، تقييمات ذاتية بنظام الامتحان، كتب ومواد مساندة.',
                'modules' => $all,
                'plans' => [['3 Months', 3, 300], ['6 Months', 6, 450], ['1 Year', 12, 600]],
            ],
            [
                'title' => 'Clinical OSCE Exam', 'cover' => 'clinical-osce-exam', 'color' => '#0891b2', 'category' => 'Clinical Skills', 'level' => 'OSCE',
                'description' => 'تحضير عملي لامتحان OSCE السريري: محاضرات فيديو للمحطات، كتب ومواد مساندة.',
                'modules' => ['videos', 'books', 'material'],
                'plans' => [['4 Months', 4, 180]],
            ],
            [
                'title' => 'Medical Students Course', 'cover' => 'medical-students', 'color' => '#059669', 'category' => 'Medical Students', 'level' => 'Students',
                'description' => 'دورة لطلاب الطب بوصول مفتوح مدى الحياة: محاضرات فيديو، بنك أسئلة، تقييمات ذاتية، كتب ومواد.',
                'modules' => $all,
                'plans' => [['Lifetime Access', null, 25]],
            ],
        ];

        foreach ($courses as $c) {
            if (Course::where('title', $c['title'])->exists()) {
                continue;
            }
            $course = Course::create([
                'instructor_id' => $admin->id, 'title' => $c['title'], 'description' => $c['description'],
                'category' => $c['category'], 'level' => $c['level'], 'color' => $c['color'], 'modules' => $c['modules'], 'is_published' => true,
            ]);
            $cover = __DIR__.'/covers/'.$c['cover'].'.jpg';
            if (is_file($cover)) {
                Storage::disk('local')->put($path = "courses/{$course->id}/cover.jpg", file_get_contents($cover));
                $course->update(['cover_path' => $path]);
            }
            foreach ($c['plans'] as [$name, $months, $price]) {
                Plan::create(['course_id' => $course->id, 'name' => $name, 'months' => $months, 'price' => $price, 'is_active' => true]);
            }
        }
    }
}
