<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'role', 'role_id', 'is_active', 'headline', 'device_limits', 'phone', 'country', 'specialty', 'institution', 'training_level', 'exam_date', 'bio', 'avatar_path', 'locale', 'terms_accepted_at'])]
#[Hidden(['password', 'remember_token', 'avatar_path'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'device_limits' => 'array',
            'exam_date' => 'date',
        ];
    }

    /** البريد يُحفظ دائماً بأحرف صغيرة ودون مسافات، فلا يفشل الدخول بسبب حالة الأحرف */
    public function setEmailAttribute(?string $value): void
    {
        $this->attributes['email'] = $value === null ? null : mb_strtolower(trim($value));
    }

    public function getAvatarUrlAttribute(): ?string
    {
        return $this->avatar_path ? "/api/media/avatars/{$this->id}?v=".substr(md5($this->avatar_path), 0, 8) : null;
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isInstructor(): bool
    {
        return $this->role === 'instructor';
    }

    /** فريق العمل بدور مخصص (محرر، محاسب…) */
    public function isStaff(): bool
    {
        return $this->role === 'staff';
    }

    public function staffRole(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    /** صلاحيات المستخدم في لوحة الإدارة: الأدمن كلها، المحاضر إدارة محتواه، وفريق العمل حسب دوره */
    public function permissions(): array
    {
        return match ($this->role) {
            'admin' => [...Role::PERMISSIONS, 'roles'],
            'instructor' => ['content'],
            'staff' => array_values(array_intersect(Role::PERMISSIONS, $this->staffRole?->permissions ?? [])),
            default => [],
        };
    }

    public function hasPermission(string $permission): bool
    {
        return in_array($permission, $this->permissions(), true);
    }

    /** يدير كل الدورات (لا دوراته فقط): الأدمن وفريق العمل بصلاحية المحتوى */
    public function managesAllCourses(): bool
    {
        return $this->isAdmin() || ($this->isStaff() && $this->hasPermission('content'));
    }

    public function passkeys(): HasMany
    {
        return $this->hasMany(Passkey::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /** الاشتراك الفعّال في دورة محددة (standard أو live؛ null = أي نوع) */
    public function activeSubscription(int $courseId, ?string $type = 'standard'): ?Subscription
    {
        return $this->subscriptions()->active()->where('course_id', $courseId)->when($type, fn ($q) => $q->where('type', $type))
            ->with('plan')->orderByDesc('ends_at')->first();
    }

    public function hasLive(): bool
    {
        return $this->subscriptions()->active()->where('type', 'live')->exists();
    }

    public function hasActiveSubscription(?int $courseId = null): bool
    {
        return $this->subscriptions()->active()->when($courseId, fn ($q) => $q->where('course_id', $courseId))->exists();
    }

    /** كل الاشتراكات الفعّالة، واحد لكل دورة (الأبعد انتهاءً) */
    public function activeSubscriptions()
    {
        return $this->subscriptions()->active()->with('plan:id,name,months,days', 'course:id,title')->orderByDesc('ends_at')->get()
            ->unique(fn ($s) => $s->course_id.'-'.$s->type)->values();
    }

    public function courses(): HasMany
    {
        return $this->hasMany(Course::class, 'instructor_id');
    }

    public function enrolledCourses(): BelongsToMany
    {
        return $this->belongsToMany(Course::class, 'enrollments')->withTimestamps();
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(Attempt::class);
    }

    public function devices(): HasMany
    {
        return $this->hasMany(Device::class);
    }

    public function certificates(): HasMany
    {
        return $this->hasMany(Certificate::class);
    }
}
