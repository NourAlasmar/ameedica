<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Attempt extends Model
{
    protected $guarded = [];

    protected $casts = ['answers' => 'array', 'grades' => 'array', 'passed' => 'boolean'];

    public function quiz(): BelongsTo
    {
        return $this->belongsTo(Quiz::class)->withoutGlobalScope('public');
    }
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
