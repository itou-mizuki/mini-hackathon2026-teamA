<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Tests\TestCase;

class SchedulingTest extends TestCase
{
    public function test_train_preference_respects_free_time_deadline_and_conflicting_intervals(): void
    {
        $user = $this->login();
        foreach ([
            ['train', '10:15', '11:15'], ['normal', '10:15', '10:35'],
            ['free', '11:15', '12:30'], ['normal', '12:15', '13:00'],
        ] as [$kind, $from, $to]) {
            $user->events()->create(['title' => $kind, 'kind' => $kind, 'date' => '2026-12-27', 'start_time' => $from, 'end_time' => $to]);
        }
        $input = ['due_at' => '2026-12-27T13:30:00+09:00', 'estimated_minutes' => 30, 'on_train' => true];
        $slots = $this->postJson('/api/schedule/suggestions', $input)->assertOk()->json('data.slots');
        $this->assertSame('train', $slots[0]['kind']);
        $this->assertSame('2026-12-27T10:35:00+09:00', $slots[0]['start_at']);
        $this->assertSame('2026-12-27T13:00:00+09:00', $slots[1]['start_at']);
        $this->postJson('/api/schedule/suggestions', array_replace($input, ['on_train' => false]))
            ->assertOk()->assertJsonCount(1, 'data.slots')->assertJsonPath('data.slots.0.kind', 'free');
        $this->postJson('/api/schedule/suggestions', array_replace($input, ['estimated_minutes' => 120]))
            ->assertOk()->assertJsonCount(0, 'data.slots');
    }

    public function test_atomic_creation_idempotency_conflicts_reschedule_and_remove(): void
    {
        $user = $this->login();
        $input = ['title' => '新規タスク', 'estimated_minutes' => 30, 'due_at' => '2026-12-27T18:00:00+09:00',
            'client_request_id' => '4f3aa753-6581-422a-b85a-b4faa3e446d2', 'start_at' => '2026-12-27T13:00:00+09:00'];
        $id = $this->postJson('/api/tasks', $input)->assertCreated()->json('data.id');
        $this->postJson('/api/tasks', $input)->assertCreated()->assertJsonPath('data.id', $id);
        $this->assertSame(1, $user->events()->count());
        $this->postJson('/api/tasks', array_replace($input, ['client_request_id' => null, 'title' => '重複']))
            ->assertConflict();
        $this->assertDatabaseMissing('tasks', ['title' => '重複']);
        $this->getJson('/api/tasks')->assertJsonPath('data.0.scheduled_for_user', true);
        $eventId = $this->getJson("/api/tasks/$id/schedule")->assertOk()->json('data.0.id');
        $this->putJson("/api/tasks/$id/schedule", ['event_id' => $eventId, 'start_at' => '2026-12-27T14:00:00+09:00'])
            ->assertOk()->assertJsonPath('data.end_time', '14:30');
        $this->getJson("/api/tasks/$id")->assertJsonPath('data.due_at', '2026-12-27T18:00:00+09:00');
        $this->deleteJson("/api/tasks/$id/schedule/$eventId")->assertNoContent();
        $this->getJson('/api/tasks')->assertJsonPath('data.0.scheduled_for_user', false);
        $this->assertDatabaseHas('tasks', ['id' => $id]);
        $other = User::factory()->create();
        $this->login($other);
        $this->getJson("/api/tasks/$id/schedule")->assertNotFound();
        $this->putJson("/api/tasks/$id/schedule", ['start_at' => '2026-12-27T15:00:00+09:00'])->assertNotFound();
    }

    public function test_existing_unplaced_task_can_be_placed_after_a_raced_candidate_becomes_busy(): void
    {
        $user = $this->login();
        $id = $this->postJson('/api/tasks', ['title' => 'あとで決める', 'estimated_minutes' => 30])->assertCreated()->json('data.id');
        $first = $this->postJson('/api/schedule/suggestions', ['estimated_minutes' => 30])->assertOk()->json('data.slots.0.start_at');
        $user->events()->create(['title' => '追加された予定', 'date' => '2026-12-27', 'start_time' => '10:00', 'end_time' => '10:30']);
        $this->putJson("/api/tasks/$id/schedule", ['start_at' => $first])->assertConflict();
        $this->assertFalse($user->events()->where('task_id', $id)->exists());
        $this->putJson("/api/tasks/$id/schedule", ['start_at' => '2026-12-27T10:30:00+09:00'])->assertOk();
        $this->assertNull(Task::findOrFail($id)->due_at);
    }
}
