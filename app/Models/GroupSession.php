<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;

/** جلسة مباشرة جماعية لمشتركي دورة (كل المشتركين أو مشتركي Live فقط) */
class GroupSession extends Model
{
    /** الدخول متاح قبل الجلسة بـ 15 دقيقة وحتى نهايتها */
    public const JOIN_BEFORE_MINUTES = 15;

    protected $guarded = [];

    // قيم افتراضية في الذاكرة أيضاً (وليس في قاعدة البيانات فقط): الجلسة الجديدة «مجدولة» فيُنشأ اجتماعها
    protected $attributes = ['status' => 'scheduled', 'audience' => 'all'];

    protected $casts = ['starts_at' => 'datetime', 'reported_at' => 'datetime', 'reminded_at' => 'datetime', 'finalized_at' => 'datetime', 'duration_minutes' => 'integer'];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function attendees(): HasMany
    {
        return $this->hasMany(GroupSessionAttendee::class);
    }

    public function recording(): BelongsTo
    {
        return $this->belongsTo(Lecture::class, 'recording_lecture_id')->withoutGlobalScope('public');
    }

    public function endsAt()
    {
        return $this->starts_at->copy()->addMinutes($this->duration_minutes);
    }

    public function joinable(): bool
    {
        return $this->status === 'scheduled' && now()->gte($this->starts_at->copy()->subMinutes(self::JOIN_BEFORE_MINUTES)) && now()->lte($this->endsAt());
    }

    /** المستهدفون: اشتراك فعّال في الدورة (أو Live فقط حسب الجمهور) */
    public function eligibleQuery()
    {
        return Subscription::active()->where('course_id', $this->course_id)->when($this->audience === 'live', fn ($q) => $q->where('type', 'live'));
    }

    public function eligibleUserIds(): Collection
    {
        return $this->eligibleQuery()->distinct()->pluck('user_id');
    }

    /** حسم حضور من دخل الغرفة: حضر / تأخر (دخل بعد 10 دقائق) / غاب (أقل من دقيقة) */
    public function finalizeAttendance(): void
    {
        foreach ($this->attendees()->whereNull('attendance')->get() as $a) {
            $minutes = intdiv((int) $a->present_seconds, 60);
            $status = ! $a->joined_at || $minutes < 1 ? 'absent' : ($a->joined_at->gt($this->starts_at->copy()->addMinutes(10)) ? 'late' : 'present');
            $a->update(['attendance' => $status, 'attended_minutes' => $status === 'absent' ? 0 : min($minutes, $this->duration_minutes)]);
        }
        $this->update(['finalized_at' => now()]);
    }

    public function isEligible(User $user): bool
    {
        return $this->eligibleQuery()->where('user_id', $user->id)->exists();
    }
}
