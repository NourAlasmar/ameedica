<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** دور مخصص لفريق العمل: اسم وقائمة صلاحيات (كل صلاحية = شاشة أو مجموعة شاشات في اللوحة) */
class Role extends Model
{
    /** كل الصلاحيات الممكنة؛ الأدمن يملكها كلها دائماً، و«الأدوار» نفسها للأدمن وحده */
    public const PERMISSIONS = [
        'overview', 'content', 'courses', 'live', 'groups', 'playback',
        'users', 'devices', 'trials', 'subscriptions', 'payments', 'coupons', 'plans', 'mail', 'backups',
    ];

    protected $guarded = [];

    protected $casts = ['permissions' => 'array'];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
