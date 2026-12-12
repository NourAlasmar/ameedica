<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** تجربة مجانية واحدة لكل حساب */
class Trial extends Model
{
    public const HOURS = 72;

    protected $guarded = [];

    protected $casts = [
        'started_at' => 'datetime', 'ends_at' => 'datetime', 'cancelled_at' => 'datetime',
        'reminded_at' => 'datetime', 'ended_notified_at' => 'datetime', 'converted_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isActive(): bool
    {
        return ! $this->cancelled_at && $this->ends_at->isFuture();
    }
}
