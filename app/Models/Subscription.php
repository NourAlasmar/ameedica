<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Subscription extends Model
{
    protected $guarded = [];

    protected $casts = ['starts_at' => 'datetime', 'ends_at' => 'datetime'];

    protected $appends = ['lifetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function getLifetimeAttribute(): bool
    {
        return $this->ends_at && $this->ends_at->year >= 2099;
    }

    public function liveSessions(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(LiveSession::class)->orderBy('starts_at');
    }

    public function recordings(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(Lecture::class, 'live_subscription_id')->withoutGlobalScope('public')->latest();
    }

    public function liveQuizzes(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(Quiz::class, 'live_subscription_id')->withoutGlobalScope('public')->latest();
    }

    public function liveFiles(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(CourseResource::class, 'live_subscription_id')->withoutGlobalScope('public')->latest();
    }

    public function isLive(): bool
    {
        return $this->type === 'live';
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active')->where('ends_at', '>', now());
    }
}
