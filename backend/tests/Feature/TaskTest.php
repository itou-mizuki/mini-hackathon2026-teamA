<?php

namespace Tests\Feature;

use App\Models\Community;
use App\Models\Event;
use App\Models\Note;
use App\Models\Task;
use App\Models\User;
use Tests\TestCase;

class TaskTest extends TestCase
{
    public function test_bulk_retries_return_existing_tasks_without_duplicates(): void
    {
        $this->login();
        $payload = ['tasks' => [
            ['title' => '資料を確認する', 'client_request_id' => (string) \Illuminate\Support\Str::uuid()],
            ['title' => '構成を書く', 'client_request_id' => (string) \Illuminate\Support\Str::uuid()],
        ]];
        $first = $this->postJson('/api/tasks/bulk', $payload)->assertCreated()->json('data');
        $retry = $this->postJson('/api/tasks/bulk', $payload)->assertCreated()->json('data');
        $this->assertSame(array_column($first, 'id'), array_column($retry, 'id'));
        $this->assertDatabaseCount('tasks', 2);
        $payload['tasks'][1]['client_request_id'] = $payload['tasks'][0]['client_request_id'];
        $this->postJson('/api/tasks/bulk', $payload)->assertUnprocessable();
    }

    public function test_create_returns_documented_shape(): void
    {
        $user = $this->login();
        $note = $user->notes()->create(['body' => 'メモ']);

        $this->postJson('/api/tasks', [
            'title' => '企画書を提出する', 'description' => 'PDFにして送る',
            'due_at' => '2026-12-28T18:00:00+09:00', 'estimated_minutes' => 60,
            'urgency' => 5, 'importance' => 4, 'priority' => 1,
            'remind_at' => '2026-12-28T00:00:00.000Z', 'note_id' => $note->id,
        ])->assertCreated()->assertExactJson(['data' => [
            'id' => Task::sole()->id,
            'title' => '企画書を提出する', 'description' => 'PDFにして送る',
            'due_at' => '2026-12-28T18:00:00+09:00', 'estimated_minutes' => 60,
            'urgency' => 5, 'importance' => 4, 'priority' => 20,
            'is_completed' => false, 'completed_at' => null,
            'remind_at' => '2026-12-28T09:00:00+09:00', 'note_id' => $note->id,
            'community' => null, 'created_by' => ['id' => $user->id, 'name' => $user->name],
            'created_at' => '2026-12-27T10:00:00+09:00', 'updated_at' => '2026-12-27T10:00:00+09:00',
        ]]);
    }

    public function test_defaults_and_validation(): void
    {
        $this->login();
        $this->postJson('/api/tasks', ['title' => 'A'])->assertCreated()
            ->assertJsonPath('data.urgency', 3)->assertJsonPath('data.importance', 3)->assertJsonPath('data.priority', 9);

        $this->postJson('/api/tasks', [
            'urgency' => 6, 'importance' => 0, 'due_at' => '2026-12-28', 'estimated_minutes' => 0,
            'note_id' => Note::factory()->create()->id, 'community_id' => Community::factory()->create()->id,
        ])->assertUnprocessable()->assertJsonPath('errors.title.0', 'タイトルは必須です。')
            ->assertJsonValidationErrors(['urgency', 'importance', 'due_at', 'estimated_minutes', 'note_id', 'community_id']);
    }

    public function test_patch_changes_only_sent_fields(): void
    {
        $user = $this->login();
        $task = Task::factory()->for($user)->create(['description' => '説明', 'due_at' => '2026-12-28 12:00', 'urgency' => 2]);

        $this->patchJson("/api/tasks/$task->id", ['due_at' => null, 'importance' => 5])->assertOk()
            ->assertJsonPath('data.due_at', null)->assertJsonPath('data.description', '説明')->assertJsonPath('data.priority', 10);
        $this->patchJson("/api/tasks/$task->id", ['title' => null])->assertUnprocessable();
        $this->patchJson("/api/tasks/$task->id", ['is_completed' => true])->assertOk()
            ->assertJsonPath('data.is_completed', true)->assertJsonPath('data.completed_at', '2026-12-27T10:00:00+09:00');
        $this->travel(1)->hours();
        $this->patchJson("/api/tasks/$task->id", ['is_completed' => true])->assertJsonPath('data.completed_at', '2026-12-27T10:00:00+09:00');
        $this->patchJson("/api/tasks/$task->id", ['is_completed' => false])->assertJsonPath('data.completed_at', null);
    }

    public function test_list_sorts_by_priority_then_due_date(): void
    {
        $user = $this->login();
        $make = fn (string $title, int $urgency, ?string $due) => Task::factory()->for($user)
            ->create(['title' => $title, 'urgency' => $urgency, 'due_at' => $due]);
        $make('締切なし', 4, null);
        $make('遅い', 4, '2026-12-30 10:00');
        $make('早い', 4, '2026-12-29 10:00');
        $make('最優先', 5, null);

        $titles = fn (string $query) => array_column($this->getJson("/api/tasks?$query")->assertOk()->json('data'), 'title');
        $this->assertSame(['最優先', '早い', '遅い', '締切なし'], $titles(''));
        $this->assertSame(['早い', '遅い', '締切なし', '最優先'], $titles('sort=due_at'));
        $this->assertSame(['最優先', '早い', '遅い', '締切なし'], $titles('sort=created_at'));
        $this->getJson('/api/tasks?per_page=3&page=2')->assertJsonPath('meta', [
            'current_page' => 2, 'last_page' => 2, 'per_page' => 3, 'total' => 4,
        ])->assertJsonCount(1, 'data');
        $this->getJson('/api/tasks?per_page=101')->assertUnprocessable();
    }

    public function test_list_filters(): void
    {
        $user = $this->login();
        $community = Community::factory()->withMembers($user)->create();
        $note = $user->notes()->create(['body' => 'x']);
        Task::factory()->for($user)->create(['title' => 'done', 'completed_at' => now()]);
        Task::factory()->for($user)->create(['title' => 'team', 'community_id' => $community->id]);
        Task::factory()->for($user)->create(['title' => 'note', 'note_id' => $note->id]);
        Task::factory()->for($user)->create(['title' => '100%', 'due_at' => '2026-12-31 23:59:59']);

        $titles = function (string $query) {
            $titles = array_column($this->getJson("/api/tasks?$query")->assertOk()->json('data'), 'title');
            sort($titles);

            return $titles;
        };
        $this->assertSame(['100%', 'note', 'team'], $titles(''));
        $this->assertSame(['done'], $titles('status=completed'));
        $this->assertCount(4, $titles('status=all'));
        $this->assertSame(['team'], $titles("community_id=$community->id"));
        $this->assertSame(['100%', 'note'], $titles('personal=1'));
        $this->assertSame(['note'], $titles("note_id=$note->id"));
        $this->assertSame(['100%'], $titles('due_from=2026-12-31&due_to=2026-12-31'));
        $this->assertSame([], $titles('due_from=2027-01-01'));
        $this->assertSame(['100%'], $titles('q=%25'));
        $this->assertSame(['team'], $titles('q=TEA'));
    }

    public function test_other_users_tasks_are_hidden(): void
    {
        $task = Task::factory()->create();
        $this->login();

        $this->getJson('/api/tasks')->assertJsonCount(0, 'data');
        $this->getJson("/api/tasks/$task->id")->assertNotFound();
        $this->patchJson("/api/tasks/$task->id", ['title' => 'x'])->assertNotFound();
        $this->deleteJson("/api/tasks/$task->id")->assertNotFound();
        $this->getJson('/api/tasks/99999999999999999999')->assertNotFound();
    }

    public function test_community_tasks_are_private_to_their_author(): void
    {
        [$owner, $author, $member] = User::factory(3)->create();
        $community = Community::factory()->withMembers($owner, $author, $member)->create();
        $other = Community::factory()->withMembers($member)->create();
        $note = $author->notes()->create(['body' => 'x']);
        $task = Task::factory()->for($author)->create(['community_id' => $community->id, 'note_id' => $note->id]);

        $this->login($member);
        $this->getJson("/api/tasks/$task->id")->assertNotFound();
        $this->getJson('/api/tasks?status=all')->assertJsonCount(0, 'data');
        $this->patchJson("/api/tasks/$task->id", ['title' => '更新'])->assertNotFound();
        $this->deleteJson("/api/tasks/$task->id")->assertNotFound();

        $this->login($owner);
        $this->deleteJson("/api/tasks/$task->id")->assertNotFound();
        $this->login($author);
        $this->getJson("/api/tasks/$task->id")->assertOk()->assertJsonPath('data.community.id', $community->id);
        $this->patchJson("/api/tasks/$task->id", ['title' => '更新', 'note_id' => $note->id])->assertOk();
    }

    public function test_delete_keeps_linked_events(): void
    {
        $user = $this->login();
        $task = Task::factory()->for($user)->create();
        $event = Event::factory()->create(['user_id' => $user->id, 'task_id' => $task->id]);

        $this->deleteJson("/api/tasks/$task->id")->assertNoContent();
        $this->assertNull($event->refresh()->task_id);
    }

    public function test_bulk_is_all_or_nothing(): void
    {
        $user = $this->login();
        $note = $user->notes()->create(['body' => 'x']);

        $this->postJson('/api/tasks/bulk', ['tasks' => [['title' => 'A'], ['urgency' => 9]]])->assertUnprocessable()
            ->assertJsonValidationErrors(['tasks.1.title', 'tasks.1.urgency']);
        $this->assertSame(0, Task::count());
        $this->postJson('/api/tasks/bulk', ['tasks' => array_fill(0, 21, ['title' => 'A'])])->assertUnprocessable();
        $this->postJson('/api/tasks/bulk', ['tasks' => ['x']])->assertUnprocessable();

        $this->postJson('/api/tasks/bulk', ['tasks' => [
            ['title' => 'A', 'urgency' => 4, 'importance' => 4, 'note_id' => $note->id],
            ['title' => 'B', 'due_at' => '2026-12-28T00:00:00Z'],
        ]])->assertCreated()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.priority', 16)->assertJsonPath('data.1.due_at', '2026-12-28T09:00:00+09:00');
    }
}
