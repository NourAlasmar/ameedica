<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** جلسة مباشرة خاصة (Zoom داخل المنصة، أو رابط Google Meet) ضمن اشتراك Live لطالب واحد */
class LiveSession extends Model
{
    protected $guarded = [];

    protected $casts = ['starts_at' => 'datetime', 'reminded_at' => 'datetime', 'reported_at' => 'datetime', 'duration_minutes' => 'integer', 'attended_minutes' => 'integer', 'joined_at' => 'datetime', 'last_ping_at' => 'datetime', 'present_seconds' => 'integer'];

    /** إحصائيات الحضور لمجموعة جلسات (للطالب والإدارة) */
    public static function attendanceStats($sessions): array
    {
        $reported = collect($sessions)->whereNotNull('attendance');

        return [
            'reported' => $reported->count(),
            'present' => $reported->where('attendance', 'present')->count(),
            'late' => $reported->where('attendance', 'late')->count(),
            'absent' => $reported->where('attendance', 'absent')->count(),
            'minutes' => (int) $reported->whereIn('attendance', ['present', 'late'])->sum('attended_minutes'),
        ];
    }

    /** حسم الحضور من وقت وجود الطالب في غرفة Zoom (إن لم يسجّله المدير يدوياً) */
    public function finalizeAttendance(): void
    {
        if ($this->attendance) {
            return;
        }
        $minutes = intdiv((int) $this->present_seconds, 60);
        $attendance = ! $this->joined_at || $minutes < 1 ? 'absent' : ($this->joined_at->gt($this->starts_at->copy()->addMinutes(10)) ? 'late' : 'present');
        $this->update(['attendance' => $attendance, 'attended_minutes' => $attendance === 'absent' ? 0 : min($minutes, $this->duration_minutes)]);
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function recordings(): HasMany
    {
        return $this->hasMany(Lecture::class)->withoutGlobalScope('public');
    }

    public function endsAt()
    {
        return $this->starts_at->copy()->addMinutes($this->duration_minutes);
    }
}
