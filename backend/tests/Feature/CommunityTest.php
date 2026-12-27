<?php

namespace Tests\Feature;

use App\Models\Community;
use App\Models\Task;
use App\Models\User;
use Tests\TestCase;

class CommunityTest extends TestCase
{
    public function test_create_join_and_show(): void
    {
        $owner = $this->login();
        $created = $this->postJson('/api/communities', ['name' => '開発チーム'])->assertCreated()
            ->assertJsonPath('data.role', 'owner')->assertJsonPath('data.members_count', 1)
            ->assertJsonMissingPath('data.members')->json('data');
        $this->assertMatchesRegularExpression('/^[A-Z0-9]{8}$/', $created['invite_code']);

        $member = $this->login();
        $this->getJson("/api/communities/{$created['id']}")->assertNotFound();
        $this->postJson('/api/communities/join', ['invite_code' => 'WRONG'])->assertUnprocessable();
        $this->postJson('/api/communities/join', ['invite_code' => strtolower($created['invite_code'])])->assertOk()
            ->assertJsonPath('data.role', 'member')->assertJsonPath('data.invite_code', null)->assertJsonPath('data.members_count', 2);
        $this->postJson('/api/communities/join', ['invite_code' => $created['invite_code']])->assertConflict()
            ->assertExactJson(['message' => 'すでに参加しています。']);

        $this->getJson("/api/communities/{$created['id']}")->assertOk()->assertJsonPath('data.members', [
            ['id' => $owner->id, 'name' => $owner->name, 'role' => 'owner'],
            ['id' => $member->id, 'name' => $member->name, 'role' => 'member'],
        ]);
        $this->getJson('/api/communities')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_only_owner_can_update_and_delete(): void
    {
        [$owner, $member] = User::factory(2)->create();
        $community = Community::factory()->withMembers($owner, $member)->create();
        $task = Task::factory()->for($member)->create(['community_id' => $community->id]);

        $this->login($member);
        $this->patchJson("/api/communities/$community->id", ['name' => 'x'])->assertForbidden();
        $this->deleteJson("/api/communities/$community->id")->assertForbidden();

        $this->login($owner);
        $this->patchJson("/api/communities/$community->id", ['name' => '新しい名前'])->assertOk()->assertJsonPath('data.name', '新しい名前');
        $this->deleteJson("/api/communities/$community->id")->assertNoContent();
        $this->getJson("/api/tasks/$task->id")->assertNotFound();
        $this->login($member);
        $this->getJson("/api/tasks/$task->id")->assertOk()->assertJsonPath('data.community', null);
    }

    public function test_community_color_is_saved_and_returned_with_tasks(): void
    {
        $user = $this->login();
        $community = $this->postJson('/api/communities', ['name' => 'POSSE', 'color' => '#299B77'])
            ->assertCreated()->assertJsonPath('data.color', '#299B77')->json('data');
        $this->postJson('/api/tasks', ['title' => '個人の課題', 'community_id' => $community['id']])->assertCreated()
            ->assertJsonPath('data.community.color', '#299B77');
        $this->patchJson("/api/communities/{$community['id']}", ['color' => '#9671CA'])
            ->assertOk()->assertJsonPath('data.color', '#9671CA');
        $this->getJson('/api/tasks')->assertJsonPath('data.0.community.color', '#9671CA');
        $this->patchJson("/api/communities/{$community['id']}", ['color' => 'invalid'])->assertUnprocessable();
    }

    public function test_removing_members(): void
    {
        [$owner, $a, $b] = User::factory(3)->create();
        $community = Community::factory()->withMembers($owner, $a, $b)->create();
        $url = "/api/communities/$community->id/members";

        $this->login($a);
        $this->deleteJson("$url/$b->id")->assertForbidden();
        $this->deleteJson("$url/$a->id")->assertNoContent();
        $this->getJson("/api/communities/$community->id")->assertNotFound();

        $this->login($owner);
        $this->deleteJson("$url/$b->id")->assertNoContent();
        $this->deleteJson("$url/$b->id")->assertNotFound();
        $this->deleteJson("$url/$owner->id")->assertConflict();
    }
}
