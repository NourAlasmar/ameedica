<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** حضور طالب في جلسة جماعية: محسوب من وجوده في غرفة Zoom داخل المنصة */
class GroupSessionAttendee extends Model
{
    protected $guarded = [];

    protected $casts = ['joined_at' => 'datetime', 'last_ping_at' => 'datetime', 'present_seconds' => 'integer', 'attended_minutes' => 'integer'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(GroupSession::class, 'group_session_id');
    }
}
