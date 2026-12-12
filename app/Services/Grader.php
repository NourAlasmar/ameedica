<?php

namespace App\Services;

use App\Models\Question;

/** التصحيح التلقائي حسب نوع السؤال. الأسئلة المقالية تُعاد null وتنتظر تصحيح المحاضر. */
class Grader
{
    /** ينظّف إجابة الطالب إلى الشكل المتوقع لنوع السؤال */
    public static function normalize(Question $q, mixed $given): mixed
    {
        return match ($q->type) {
            'multi' => is_array($given) ? collect($given)->filter(fn ($v) => is_numeric($v))->map(fn ($v) => (int) $v)->unique()->sort()->values()->all() : [],
            'match' => is_array($given) ? collect($q->options)->keys()->map(fn ($i) => isset($given[$i]) && is_string($given[$i]) ? $given[$i] : null)->all() : [],
            'essay' => is_string($given) ? mb_substr(trim($given), 0, 10000) : '',
            default => is_numeric($given) ? (int) $given : null,
        };
    }

    public static function isCorrect(Question $q, mixed $answer): ?bool
    {
        return match ($q->type) {
            'essay' => null,
            'multi' => $answer === collect($q->answer_data)->map(fn ($v) => (int) $v)->sort()->values()->all(),
            'match' => $answer === array_values($q->answer_data ?? []),
            default => $answer === $q->answer,
        };
    }

    /** الإجابة الصحيحة بالشكل الذي تعرضه الواجهة في المراجعة */
    public static function solution(Question $q): mixed
    {
        return match ($q->type) {
            'multi', 'match' => array_values($q->answer_data ?? []),
            'essay' => null,
            default => $q->answer,
        };
    }

    /**
     * يصحح محاولة كاملة.
     * @param  array<int|string, mixed>  $answers  إجابات الطالب بمفتاح رقم السؤال
     * @param  array<int|string, array{points: int, feedback: ?string}>  $grades  درجات المحاضر للمقالي
     * @return array{score: int, total: int, pending: bool, answers: array, review: array}
     */
    public static function attempt($questions, array $answers, array $grades = []): array
    {
        $score = $total = 0;
        $pending = false;
        $clean = $review = [];

        foreach ($questions as $q) {
            $answer = $clean[$q->id] = self::normalize($q, $answers[$q->id] ?? null);
            $correct = self::isCorrect($q, $answer);
            $grade = $grades[$q->id] ?? null;
            $awarded = $correct === null ? ($grade ? min((int) $grade['points'], $q->points) : null) : ($correct ? $q->points : 0);

            $total += $q->points;
            $score += $awarded ?? 0;
            $pending = $pending || $awarded === null;

            $review[] = [
                'id' => $q->id, 'type' => $q->type, 'text' => $q->text, 'options' => $q->options, 'points' => $q->points,
                'chosen' => $answer, 'answer' => self::solution($q), 'correct' => $correct, 'awarded' => $awarded,
                'explanation' => $q->explanation, 'feedback' => $grade['feedback'] ?? null,
                'image_url' => $q->image_url, 'explanation_image_url' => $q->explanation_image_url,
            ];
        }

        return compact('score', 'total', 'pending', 'review') + ['answers' => $clean];
    }
}
