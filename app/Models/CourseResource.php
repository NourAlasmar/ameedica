<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ملف في مكتبة الدورة: كتاب أو مادة علمية */
class CourseResource extends Model
{
    /** محتوى Live الخاص بطالب واحد مخفي من كل الاستعلامات؛ يُجلب صراحة عبر withoutGlobalScope('public') */
    protected static function booted(): void
    {
        static::addGlobalScope('public', fn ($q) => $q->whereNull($q->getModel()->getTable().'.private_user_id'));
    }

    public function resolveRouteBinding($value, $field = null)
    {
        return static::withoutGlobalScope('public')->where($field ?? $this->getRouteKeyName(), $value)->first();
    }

    public function isPrivate(): bool
    {
        return (bool) $this->private_user_id;
    }

    public function liveSubscription(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Subscription::class, 'live_subscription_id');
    }

    protected $guarded = [];

    protected $hidden = ['path'];

    protected $casts = ['allow_download' => 'boolean'];

    protected $appends = ['readable'];

    /** يُقرأ داخل العارض المحمي: PDF والصور */
    public function getReadableAttribute(): bool
    {
        return (bool) preg_match('/\.(pdf|png|jpe?g|webp)$/i', $this->name ?? '');
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }
}
