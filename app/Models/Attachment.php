<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Attachment extends Model
{
    protected $guarded = [];

    protected $hidden = ['path'];

    protected $appends = ['readable'];

    /** يُفتح في المتصفح مباشرة (PDF والصور)؛ غيره يُنزَّل */
    public function getReadableAttribute(): bool
    {
        return in_array(strtolower(pathinfo($this->name, PATHINFO_EXTENSION)), ['pdf', 'png', 'jpg', 'jpeg', 'webp'], true);
    }

    public function lecture(): BelongsTo
    {
        // تشمل محاضرات Live الخاصة بطالب (المخفية بالنطاق العام)؛ الصلاحية تُفحص في Access::lecture
        return $this->belongsTo(Lecture::class)->withoutGlobalScope('public');
    }
}
