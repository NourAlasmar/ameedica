<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $guarded = [];

    protected $casts = ['paid_at' => 'datetime', 'reviewed_at' => 'datetime', 'amount' => 'float', 'discount' => 'float'];

    // الإيصال يُفتح عبر رابط محمي فقط، لا بمساره
    protected $hidden = ['proof_path'];

    protected $appends = ['has_proof'];

    public function getHasProofAttribute(): bool
    {
        return (bool) $this->proof_path;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function coupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class);
    }
}
