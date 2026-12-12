<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Passkey extends Model
{
    protected $guarded = [];

    protected $hidden = ['public_key', 'credential_id'];

    protected $casts = ['last_used_at' => 'datetime', 'synced' => 'boolean', 'sign_count' => 'integer'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
