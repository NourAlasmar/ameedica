<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Lecture extends Model
{
    protected $guarded = [];

    protected $hidden = ['video_path', 'content', 'hls_path', 'hls_error'];

    protected $casts = ['is_free' => 'boolean', 'in_trial' => 'boolean'];

    protected $appends = ['has_video'];

    /**
     * تسجيلات Live الخاصة بطالب واحد مخفية افتراضياً من كل الاستعلامات (المنهج، العدّادات، الصفحة الرئيسية).
     * تُجلب صراحة عبر withoutGlobalScope('public').
     */
    protected static function booted(): void
    {
        static::addGlobalScope('public', fn ($q) => $q->whereNull($q->getModel()->getTable().'.private_user_id'));
    }

    /** روابط المسارات تجد التسجيلات الخاصة أيضاً؛ الصلاحية تُفحص في Access::lecture */
    public function resolveRouteBinding($value, $field = null)
    {
        return static::withoutGlobalScope('public')->where($field ?? $this->getRouteKeyName(), $value)->first();
    }

    public function isPrivate(): bool
    {
        return (bool) $this->private_user_id;
    }

    public function liveSubscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class, 'live_subscription_id');
    }

    public function getHasVideoAttribute(): bool
    {
        return (bool) $this->video_path;
    }

    public function section(): BelongsTo
    {
        return $this->belongsTo(Section::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(Attachment::class);
    }
}
