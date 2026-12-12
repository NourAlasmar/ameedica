<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Device extends Model
{
    protected $guarded = [];

    protected $hidden = ['token_hash', 'prints', 'otp_hash', 'otp_expires_at', 'otp_sent_at', 'otp_attempts'];

    protected $casts = [
        'last_seen_at' => 'datetime', 'verified_until' => 'datetime',
        'otp_expires_at' => 'datetime', 'otp_sent_at' => 'datetime', 'prints' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isVerified(): bool
    {
        return $this->verified_until && $this->verified_until->isFuture();
    }
}
