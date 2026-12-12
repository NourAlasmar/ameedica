<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Lecture;
use App\Models\Quiz;
use App\Models\Setting;
use App\Models\Trial;
use App\Models\User;
use App\Services\TrialService;
use Illuminate\Http\Request;

/** الفترة التجريبية المجانية: بدء التجربة للطالب، وإدارتها من لوحة الإدارة */
class TrialController extends Controller
{
    public function start(Request $request)
    {
        $trial = TrialService::start($request, $request->user());

        return ['trial' => TrialService::payload($request->user()), 'ends_at' => $trial->ends_at->toIso8601String()];
    }

    // ---------- الإدارة ----------
    public function index()
    {
        $trials = Trial::with('user:id,name,email,phone')->latest('started_at')->limit(500)->get();
        $total = Trial::count();
        $converted = Trial::whereNotNull('converted_at')->count();

        return [
            'trials' => $trials->map(fn (Trial $t) => [
                'id' => $t->id, 'user' => $t->user, 'started_at' => $t->started_at, 'ends_at' => $t->ends_at,
                'status' => $t->cancelled_at ? 'cancelled' : ($t->isActive() ? 'active' : 'ended'),
                'converted_at' => $t->converted_at, 'ip' => $t->ip,
            ]),
            'stats' => [
                'total' => $total, 'active' => Trial::whereNull('cancelled_at')->where('ends_at', '>', now())->count(),
                'converted' => $converted, 'rate' => $total ? round($converted / $total * 100) : 0,
                'lectures' => Lecture::where('in_trial', true)->count(),
                'quizzes' => Quiz::where('in_trial', true)->count(),
            ],
            'settings' => TrialService::settings(),
            'enabled' => TrialService::publicInfo()['enabled'],
        ];
    }

    /** إعدادات التجربة: المدة، التفعيل، الحدود */
    public function saveSettings(Request $request)
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'length' => ['required', 'integer', 'min:1', 'max:720'],
            'unit' => ['required', 'in:hours,days'],
            'per_device' => ['required', 'boolean'],
            'new_only' => ['required', 'boolean'],
            'quiz_attempts' => ['required', 'integer', 'min:0', 'max:100'],
            'quiz_questions' => ['required', 'integer', 'min:0', 'max:10000'],
            'files' => ['required', 'boolean'],
            'reminder_hours' => ['required', 'integer', 'min:0', 'max:720'],
        ]);
        abort_if(($data['unit'] === 'days' ? $data['length'] * 24 : $data['length']) > 24 * 90, 422, __('أقصى مدة للتجربة 90 يوماً.'));
        Setting::put('trial', $data);

        return ['settings' => TrialService::settings()];
    }

    /** شجرة المحتوى: كل الدورات بأقسامها ومحاضراتها واختباراتها، مع ما هو مختار للتجربة */
    public function content()
    {
        return ['courses' => Course::with(['sections:id,course_id,title,position', 'lectures:id,course_id,section_id,title,type,position,in_trial,duration_minutes',
            'quizzes' => fn ($q) => $q->withCount('questions')->select('id', 'course_id', 'section_id', 'title', 'kind', 'position', 'in_trial', 'is_published')])
            ->orderBy('id')->get(['id', 'title', 'is_published'])
            ->map(fn (Course $c) => [
                ...$c->only(['id', 'title', 'is_published']),
                'sections' => $c->sections->sortBy('position')->values()->map(fn ($s) => ['id' => $s->id, 'title' => $s->title]),
                'lectures' => $c->lectures->sortBy('position')->values(),
                'quizzes' => $c->quizzes->sortBy('position')->values(),
            ])];
    }

    /** يحفظ اختيار المحتوى: القائمة المرسلة هي كل ما يدخل التجربة لهذه الدورة */
    public function saveContent(Request $request, Course $course)
    {
        $data = $request->validate(['lectures' => ['present', 'array'], 'lectures.*' => ['integer'], 'quizzes' => ['present', 'array'], 'quizzes.*' => ['integer']]);
        $course->lectures()->update(['in_trial' => false]);
        $course->lectures()->whereIn('id', $data['lectures'])->update(['in_trial' => true]);
        Quiz::where('course_id', $course->id)->update(['in_trial' => false]);
        Quiz::where('course_id', $course->id)->whereIn('id', $data['quizzes'])->update(['in_trial' => true]);

        return ['lectures' => count($data['lectures']), 'quizzes' => count($data['quizzes'])];
    }

    /** تمديد تجربة طالب (أو تقصيرها بقيمة سالبة) */
    public function extend(Request $request, Trial $trial)
    {
        $hours = $request->validate(['hours' => ['required', 'integer', 'between:-720,720', 'not_in:0']])['hours'];
        $base = $trial->isActive() && $hours > 0 ? $trial->ends_at : now();
        $trial->update(['ends_at' => $hours > 0 ? $base->copy()->addHours($hours) : $trial->ends_at->copy()->addHours($hours), 'cancelled_at' => null,
            'reminded_at' => null, 'ended_notified_at' => null]);

        return ['ends_at' => $trial->ends_at];
    }

    /** منح تجربة لطالب بالبريد (ولو استخدمها سابقاً)، بالمدة الافتراضية أو مدة مخصصة */
    public function grant(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'hours' => ['nullable', 'integer', 'between:1,2160']]);
        $user = User::where('email', $data['email'])->first();
        abort_unless($user && $user->role === 'student', 422, __('لا يوجد طالب بهذا البريد.'));
        $trial = TrialService::open($user, null, null, $data['hours'] ?? null);

        return ['ends_at' => $trial->ends_at];
    }

    public function cancel(Trial $trial)
    {
        $trial->update(['cancelled_at' => now()]);

        return ['ok' => true];
    }

    /** حذف سجل التجربة: يتيح للطالب تجربة جديدة (استثناء يقرره الأدمن) */
    public function reset(Trial $trial)
    {
        $trial->delete();

        return ['ok' => true];
    }
}
