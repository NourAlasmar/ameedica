<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/** خطة سعر لدورة محددة: مدة بالأيام أو بالأشهر، أو وصول مدى الحياة حين تكون المدتان فارغتين */
class Plan extends Model
{
    /** تاريخ انتهاء رمزي لاشتراكات مدى الحياة */
    public const LIFETIME_END = '2099-12-31 23:59:59';

    protected $guarded = [];

    protected $casts = ['features' => 'array', 'is_active' => 'boolean', 'price' => 'float', 'months' => 'integer', 'days' => 'integer'];

    protected $appends = ['lifetime'];

    protected static function booted(): void
    {
        static::saving(fn (Plan $p) => $p->period = $p->days ? "{$p->days}d" : ($p->months ? "{$p->months}m" : 'lifetime'));
    }

    public function subscriptions(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function isLive(): bool
    {
        return $this->type === 'live';
    }

    public function scopeStandard($query)
    {
        return $query->where('type', 'standard');
    }

    public function scopeLive($query)
    {
        return $query->where('type', 'live');
    }

    public function getLifetimeAttribute(): bool
    {
        return ! $this->months && ! $this->days;
    }

    public function endsFrom(Carbon $start): Carbon
    {
        return match (true) {
            (bool) $this->days => $start->copy()->addDays($this->days),
            (bool) $this->months => $start->copy()->addMonths($this->months),
            default => Carbon::parse(self::LIFETIME_END),
        };
    }
}
