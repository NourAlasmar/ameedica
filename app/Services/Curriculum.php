<?php

namespace App\Services;

use App\Models\Course;
use App\Models\Lecture;
use App\Models\Quiz;
use App\Models\Section;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * منهج الدورة: أقسام مرتّبة، وكل قسم يحوي عناصر مرتّبة من نوعين — محاضرة (فيديو أو نصية) واختبار.
 * العمود position يحمل تسلسلاً واحداً على مستوى الدورة لكل العناصر، فترتيب المحاضرات به صحيح دائماً.
 */
class Curriculum
{
    /** @return Collection<int, array{section: Section, items: Collection<int, Lecture|Quiz>}> */
    public static function sections(Course $course, bool $publishedQuizzesOnly = false): Collection
    {
        $lectures = $course->lectures()->with('attachments')->get()->groupBy('section_id');
        $quizzes = $course->quizzes()->whereNotNull('section_id')
            ->when($publishedQuizzesOnly, fn ($q) => $q->where('is_published', true))
            ->withCount('questions')->get()->groupBy('section_id');

        return $course->sections()->get()->map(fn (Section $s) => [
            'section' => $s,
            'items' => collect($lectures->get($s->id, []))->concat($quizzes->get($s->id, []))
                ->sortBy(fn ($item) => [$item->position, $item->id])->values(),
        ]);
    }

    /** يعيد ترقيم الأقسام والعناصر بتسلسل واحد حسب ترتيبها الحالي */
    public static function resequence(Course $course): void
    {
        $n = 0;
        foreach (self::sections($course)->values() as $i => $row) {
            $row['section']->update(['position' => $i + 1]);
            foreach ($row['items'] as $item) {
                $item->newQuery()->whereKey($item->id)->update(['position' => ++$n]);
            }
        }
        foreach ($course->quizzes()->whereNull('section_id')->orderBy('position')->orderBy('id')->get() as $quiz) {
            Quiz::whereKey($quiz->id)->update(['position' => ++$n]);
        }
    }

    /**
     * يطبّق ترتيباً كاملاً قادماً من محرّر المنهج.
     * @param  array<int, array{id: int, items: array<int, array{kind: string, id: int}>}>  $order
     */
    public static function reorder(Course $course, array $order): void
    {
        $sectionIds = $course->sections()->pluck('id')->all();
        $lectureIds = $course->lectures()->pluck('id')->all();
        $quizIds = $course->quizzes()->pluck('id')->all();

        DB::transaction(function () use ($course, $order, $sectionIds, $lectureIds, $quizIds) {
            $n = 0;
            foreach (array_values($order) as $i => $row) {
                abort_unless(in_array($row['id'], $sectionIds), 422);
                Section::whereKey($row['id'])->update(['position' => $i + 1]);
                foreach ($row['items'] ?? [] as $item) {
                    if ($item['kind'] === 'lecture' && in_array($item['id'], $lectureIds)) {
                        Lecture::whereKey($item['id'])->update(['section_id' => $row['id'], 'position' => ++$n]);
                    } elseif ($item['kind'] === 'quiz' && in_array($item['id'], $quizIds)) {
                        Quiz::whereKey($item['id'])->update(['section_id' => $row['id'], 'position' => ++$n]);
                    }
                }
            }
            self::resequence($course);
        });
    }
}
