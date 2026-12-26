<?php

namespace Database\Factories;

use App\Enums\CommunityRole;
use App\Models\Community;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Community> */
class CommunityFactory extends Factory
{
    public function definition(): array
    {
        return ['name' => fake()->word(), 'description' => null];
    }

    public function withMembers(User $owner, User ...$members): static
    {
        return $this->afterCreating(function (Community $community) use ($owner, $members) {
            $community->users()->attach($owner, ['role' => CommunityRole::Owner->value]);
            foreach ($members as $member) {
                $community->users()->attach($member, ['role' => CommunityRole::Member->value]);
            }
        });
    }
}
