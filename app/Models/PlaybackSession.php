<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** جلسة مشاهدة واحدة لفيديو محمي: سجلّها يُستخدم لرصد التنزيل الجماعي والمشاركة */
class PlaybackSession extends Model
{
    /** الجلسة تُعدّ منتهية إن لم يصل نبض من المشغّل خلال هذه المدة */
    public const IDLE_SECONDS = 90;

    protected $guarded = [];

    protected $hidden = ['token'];

    protected $casts = ['last_seen_at' => 'datetime', 'ended_at' => 'datetime', 'flagged_at' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function lecture(): BelongsTo
    {
        return $this->belongsTo(Lecture::class)->withoutGlobalScope('public');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    public function isLive(): bool
    {
        return ! $this->ended_at && $this->last_seen_at && $this->last_seen_at->gt(now()->subSeconds(self::IDLE_SECONDS));
    }

    public function scopeLive($query)
    {
        return $query->whereNull('ended_at')->where('last_seen_at', '>', now()->subSeconds(self::IDLE_SECONDS));
    }
}
