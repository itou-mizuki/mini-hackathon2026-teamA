<?php

namespace App\Http\Resources;

use App\Enums\CommunityRole;
use App\Models\Community;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * ログイン中のユーザーの communities() から取得したもの（pivotあり）を渡す
 *
 * @mixin Community
 */
class CommunityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $role = $this->pivot->role;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'color' => $this->color,
            'role' => $role,
            'members_count' => $this->users_count,
            'invite_code' => $role === CommunityRole::Owner->value ? $this->invite_code : null,
            'members' => $this->whenLoaded('users', fn () => $this->users->map(fn ($user) => [
                'id' => $user->id,
                'name' => $user->name,
                'role' => $user->pivot->role,
            ])->values()),
            'created_at' => $this->created_at->toIso8601String(),
            'updated_at' => $this->updated_at->toIso8601String(),
        ];
    }
}
