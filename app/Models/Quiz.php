<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Quiz extends Model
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

    protected $casts = ['is_published' => 'boolean', 'in_trial' => 'boolean'];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function questions(): BelongsToMany
    {
        return $this->belongsToMany(Question::class)->withPivot('position')->orderByPivot('position');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(Attempt::class);
    }
}
