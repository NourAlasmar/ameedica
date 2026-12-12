<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Question extends Model
{
    protected $guarded = [];

    protected $casts = ['options' => 'array', 'answer_data' => 'array'];

    protected $hidden = ['image_path', 'explanation_image_path'];

    protected $appends = ['image_url', 'explanation_image_url'];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    private function mediaUrl(string $kind, ?string $path): ?string
    {
        return $path ? "/api/media/questions/{$this->id}/{$kind}?v=".substr(md5($path), 0, 8) : null;
    }

    public function getImageUrlAttribute(): ?string
    {
        return $this->mediaUrl('question', $this->image_path);
    }

    public function getExplanationImageUrlAttribute(): ?string
    {
        return $this->mediaUrl('explanation', $this->explanation_image_path);
    }
}
