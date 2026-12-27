<?php

namespace App\Models;

use App\Enums\CommunityRole;
use Database\Factories\CommunityFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Str;

class Community extends Model
{
    /** @use HasFactory<CommunityFactory> */
    use HasFactory;

    protected $fillable = ['name', 'description', 'color'];

    protected static function booted(): void
    {
        static::creating(function (Community $community) {
            do {
                $code = Str::upper(Str::random(8));
            } while (static::where('invite_code', $code)->exists());

            $community->invite_code = $code;
        });
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withPivot('role')->withTimestamps();
    }

    public function roleOf(User $user): ?CommunityRole
    {
        $role = $this->users()->whereKey($user->id)->first()?->pivot->role;

        return $role === null ? null : CommunityRole::from($role);
    }
}
