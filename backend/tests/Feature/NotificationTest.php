<?php

namespace Tests\Feature;

use App\Models\Community;
use App\Models\Notification;
use App\Models\Task;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    public function test_reminder_is_created_once(): void
    {
        $user = $this->login();
        $task = Task::factory()->for($user)->create(['title' => '提出', 'remind_at' => now()]);
        Task::factory()->for($user)->create(['remind_at' => now()->addMinute()]);
        Task::factory()->for($user)->create(['remind_at' => now(), 'completed_at' => now()]);

        $this->artisan('reminders:send')->assertSuccessful();
        $this->artisan('reminders:send')->assertSuccessful();

        $this->getJson('/api/notifications')->assertOk()->assertJsonPath('meta.unread_count', 1)->assertJsonPath('data', [[
            'id' => Notification::sole()->id, 'type' => 'task_reminder', 'message' => '「提出」の時間です',
            'task_id' => $task->id, 'read_at' => null, 'created_at' => '2026-12-27T10:00:00+09:00',
        ]]);
    }

    public function test_changing_remind_at_notifies_again(): void
    {
        $user = $this->login();
        $task = Task::factory()->for($user)->create(['remind_at' => now()]);
        $this->artisan('reminders:send');
        $this->patchJson("/api/tasks/$task->id", ['title' => '変更'])->assertOk();
        $this->artisan('reminders:send');
        $this->assertSame(1, Notification::count());

        $this->patchJson("/api/tasks/$task->id", ['remind_at' => '2026-12-27T10:05:00+09:00'])->assertOk();
        $this->travel(5)->minutes();
        $this->artisan('reminders:send');
        $this->assertSame(2, Notification::count());
    }

    public function test_author_who_left_the_community_is_not_notified(): void
    {
        [$owner, $left] = User::factory(2)->create();
        $community = Community::factory()->withMembers($owner)->create();
        Task::factory()->for($left)->create(['community_id' => $community->id, 'remind_at' => now()]);
        Task::factory()->for($owner)->create(['community_id' => $community->id, 'remind_at' => now()]);

        $this->artisan('reminders:send');
        $this->assertSame($owner->id, Notification::sole()->user_id);
    }

    public function test_read(): void
    {
        $user = $this->login();
        $make = fn (User $u) => $u->notifications()->create(['type' => 'task_reminder', 'message' => 'x']);
        $first = $make($user);
        $make($user);
        $other = $make(User::factory()->create());

        $this->patchJson("/api/notifications/$first->id/read")->assertOk()->assertJsonPath('data.read_at', '2026-12-27T10:00:00+09:00');
        $this->patchJson("/api/notifications/$other->id/read")->assertNotFound();
        $this->getJson('/api/notifications?unread=1')->assertJsonCount(1, 'data');
        $this->postJson('/api/notifications/read-all')->assertNoContent();
        $this->getJson('/api/notifications')->assertJsonPath('meta.unread_count', 0)->assertJsonCount(2, 'data');
        $this->assertNull($other->refresh()->read_at);
    }

    public function test_seeder_can_run_twice(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);
        $this->assertSame(2, User::count());
        $this->postJson('/api/login', ['email' => 'demo@example.com', 'password' => 'password'])->assertOk();

        // 公開済みのパスワードを使うため、ローカル以外では登録できない
        $this->app['env'] = 'staging';
        $this->expectException(\RuntimeException::class);
        $this->seed(DatabaseSeeder::class);
    }
}
