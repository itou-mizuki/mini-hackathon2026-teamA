<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Task;
use Tests\TestCase;

class EventCalendarTest extends TestCase
{
    private const INPUT = ['title' => '打ち合わせ', 'date' => '2026-12-28', 'start_time' => '10:00', 'end_time' => '11:30'];

    public function test_crud(): void
    {
        $this->login();
        $id = $this->postJson('/api/events', self::INPUT)->assertCreated()->json('data.id');

        $this->getJson("/api/events/$id")->assertOk()->assertExactJson(['data' => [
            'id' => $id, ...self::INPUT, 'task_id' => null,
            'created_at' => '2026-12-27T10:00:00+09:00', 'updated_at' => '2026-12-27T10:00:00+09:00',
        ]]);
        $this->patchJson("/api/events/$id", ['end_time' => '12:00'])->assertOk()
            ->assertJsonPath('data.start_time', '10:00')->assertJsonPath('data.end_time', '12:00');
        $this->deleteJson("/api/events/$id")->assertNoContent();
        $this->getJson("/api/events/$id")->assertNotFound();
    }

    public function test_validation(): void
    {
        $user = $this->login();
        $this->postJson('/api/events', [...self::INPUT, 'end_time' => '10:00'])->assertUnprocessable()->assertJsonValidationErrors('end_time');
        $this->postJson('/api/events', [...self::INPUT, 'end_time' => '24:00'])->assertUnprocessable();
        $this->postJson('/api/events', [...self::INPUT, 'date' => '2026-02-30'])->assertUnprocessable();
        $this->postJson('/api/events', [...self::INPUT, 'task_id' => Task::factory()->create()->id])->assertUnprocessable()->assertJsonValidationErrors('task_id');

        $event = Event::factory()->create(['user_id' => $user->id]);
        $this->patchJson("/api/events/$event->id", ['start_time' => '11:00'])->assertUnprocessable();
    }

    public function test_list_by_range(): void
    {
        $user = $this->login();
        foreach ([['2026-12-28', '10:00'], ['2026-12-28', '09:00'], ['2026-12-27', '10:30'], ['2026-12-29', '08:00']] as [$date, $start]) {
            Event::factory()->create(['user_id' => $user->id, 'date' => $date, 'start_time' => $start]);
        }
        Event::factory()->create();

        $data = $this->getJson('/api/events?from=2026-12-27&to=2026-12-28')->assertOk()->json('data');
        $this->assertSame(['10:30', '09:00', '10:00'], array_column($data, 'start_time'));
        $this->getJson('/api/events?from=2026-01-01&to=2026-03-03')->assertOk();
        $this->getJson('/api/events?from=2026-01-01&to=2026-03-04')->assertUnprocessable();
        $this->getJson('/api/events')->assertUnprocessable();
    }

    public function test_other_users_event_is_hidden(): void
    {
        $event = Event::factory()->create();
        $this->login();
        $this->getJson("/api/events/$event->id")->assertNotFound();
        $this->patchJson("/api/events/$event->id", ['title' => 'x'])->assertNotFound();
        $this->deleteJson("/api/events/$event->id")->assertNotFound();
    }

    public function test_month_contains_every_day(): void
    {
        $user = $this->login();
        Event::factory()->create(['user_id' => $user->id, 'date' => '2028-02-29']);
        Event::factory()->create(['date' => '2028-02-29']);
        Task::factory()->for($user)->create(['due_at' => '2028-02-01 00:00:00', 'completed_at' => now()]);
        Task::factory()->for($user)->create(['due_at' => '2028-02-29 23:59:00']);
        Task::factory()->for($user)->create(['due_at' => '2028-03-01 00:00:00']);

        $days = $this->getJson('/api/calendar/month?month=2028-02')->assertOk()->assertJsonPath('data.month', '2028-02')->json('data.days');
        $this->assertCount(29, $days);
        $this->assertCount(1, $days[0]['tasks']);
        $this->assertCount(1, $days[28]['tasks']);
        $this->assertCount(1, $days[28]['events']);
        $this->getJson('/api/calendar/month?month=2028-13')->assertUnprocessable();
    }

    public function test_day(): void
    {
        $user = $this->login();
        Event::factory()->create(['user_id' => $user->id, 'start_time' => '10:30']);
        Event::factory()->create(['user_id' => $user->id, 'start_time' => '09:00']);
        Task::factory()->for($user)->create(['due_at' => '2026-12-28 18:00', 'urgency' => 1]);
        Task::factory()->for($user)->create(['due_at' => '2026-12-28 19:00', 'urgency' => 5]);

        $data = $this->getJson('/api/calendar/day?date=2026-12-28')->assertOk()->json('data');
        $this->assertSame(['date', 'events', 'tasks'], array_keys($data));
        $this->assertSame(['09:00', '10:30'], array_column($data['events'], 'start_time'));
        $this->assertSame([15, 3], array_column($data['tasks'], 'priority'));
        $this->getJson('/api/calendar/day?date=2026-12-01')->assertExactJson(['data' => ['date' => '2026-12-01', 'events' => [], 'tasks' => []]]);
    }
}
