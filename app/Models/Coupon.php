<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Coupon extends Model
{
    protected $guarded = [];

    protected $casts = ['expires_at' => 'datetime', 'is_active' => 'boolean'];

    public function isUsable(): bool
    {
        return $this->is_active
            && (! $this->expires_at || $this->expires_at->isFuture())
            && ($this->max_uses === 0 || $this->used_count < $this->max_uses);
    }
}
