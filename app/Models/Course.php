<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Course extends Model
{
    protected $guarded = [];

    protected $casts = ['is_published' => 'boolean', 'modules' => 'array'];

    /** أقسام المحتوى المتاحة في الدورة */
    public const MODULES = ['videos', 'qbank', 'assessments', 'books', 'material'];

    /** مزايا اختيارية تُعرض في بطاقة السعر وصفحة الدورة، ومطفأة ما لم تُختَر */
    public const EXTRAS = ['certificate'];

    protected $hidden = ['cover_path'];

    protected $appends = ['cover_url'];

    /** رابط الصورة المميزة (عام، مع رقم نسخة لتجاوز التخزين المؤقت عند تغييرها) */
    public function getCoverUrlAttribute(): ?string
    {
        return $this->cover_path ? "/api/media/courses/{$this->id}/cover?v=".substr(md5($this->cover_path), 0, 8) : null;
    }

    public function instructor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'instructor_id');
    }

    public function lectures(): HasMany
    {
        return $this->hasMany(Lecture::class)->orderBy('position')->orderBy('id');
    }

    public function plans(): HasMany
    {
        return $this->hasMany(Plan::class)->orderBy('price');
    }

    public function livePlans(): HasMany
    {
        return $this->hasMany(Plan::class)->where('type', 'live')->orderBy('price');
    }

    public function resources(): HasMany
    {
        return $this->hasMany(CourseResource::class)->orderBy('position')->orderBy('id');
    }

    public function getModulesAttribute($value): array
    {
        return $value ? json_decode($value, true) : self::MODULES;
    }

    public function sections(): HasMany
    {
        return $this->hasMany(Section::class)->orderBy('position')->orderBy('id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function quizzes(): HasMany
    {
        return $this->hasMany(Quiz::class)->orderBy('position')->orderBy('id');
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'enrollments')->withTimestamps();
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class);
    }

    /** نسبة تقدم الطالب في الدورة (0-100) */
    public function progressFor(User $user): int
    {
        $total = $this->lectures()->count();
        if ($total === 0) {
            return 0;
        }
        $done = LectureProgress::where('user_id', $user->id)->whereNotNull('completed_at')
            ->whereIn('lecture_id', $this->lectures()->pluck('id'))->count();

        return (int) round($done / $total * 100);
    }
}
