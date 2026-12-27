<?php

namespace Tests\Feature;

use App\Models\GoogleCalendar;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleCalendarTest extends TestCase
{
    public function test_oauth_is_bound_to_the_user_and_sync_replaces_private_and_recurring_records(): void
    {
        config()->set('google_calendar.client_id', 'synthetic-client');
        config()->set('google_calendar.client_secret', 'synthetic-secret');
        $items = [
            ['id' => 'all-day', 'summary' => '終日', 'start' => ['date' => '2026-12-28'], 'end' => ['date' => '2026-12-29']],
            ['id' => 'recurrence-instance', 'summary' => 'secret title', 'visibility' => 'private', 'recurringEventId' => 'series',
                'start' => ['dateTime' => '2026-12-27T14:30:00Z'], 'end' => ['dateTime' => '2026-12-27T16:30:00Z']],
            ['id' => 'transparent', 'summary' => '参考', 'transparency' => 'transparent',
                'start' => ['dateTime' => '2026-12-27T10:00:00+09:00'], 'end' => ['dateTime' => '2026-12-27T12:00:00+09:00']],
        ];
        $outage = false;
        $expired = false;
        Http::preventStrayRequests();
        Http::fake(function ($request) use (&$items, &$outage, &$expired) {
            $url = $request->url();
            if (str_ends_with($url, '/token')) {
                return $expired ? Http::response(['error' => 'invalid_grant'], 400)
                    : Http::response(['access_token' => 'synthetic-access', 'refresh_token' => 'synthetic-refresh', 'expires_in' => 3600]);
            }
            if (str_contains($url, 'calendarList')) {
                return Http::response(['items' => [['id' => 'school', 'summary' => '授業', 'primary' => true, 'timeZone' => 'Asia/Tokyo']]]);
            }
            if (str_contains($url, '/calendars/school/events')) {
                return $outage ? Http::response([], 503) : Http::response(['items' => $items]);
            }
            if (str_ends_with($url, '/revoke')) {
                return Http::response();
            }
            $this->fail('Unexpected provider request');
        });

        $user = $this->login();
        $start = $this->postJson('/api/google-calendar/start')->assertOk()->json('data');
        $this->assertStringContainsString('code_challenge_method=S256', $start['url']);
        $this->get('/api/google-calendar/callback?state='.$start['nonce'].'&code=synthetic-code')->assertRedirect();
        $proof = ['nonce' => $start['nonce'], 'proof' => $start['proof']];
        $other = User::factory()->create();
        $this->login($other);
        $this->postJson('/api/google-calendar/confirm', $proof)->assertConflict();
        $this->login($user);
        $this->postJson('/api/google-calendar/confirm', $proof)->assertOk()->assertJsonPath('data.status', 'connected')
            ->assertJsonMissing(['access_token' => 'synthetic-access']);
        $this->postJson('/api/google-calendar/confirm', $proof)->assertConflict();
        $this->assertNotSame('synthetic-access', DB::table('google_calendars')->where('user_id', $user->id)->value('access_token'));
        $this->assertSame(3, DB::table('google_calendar_events')->count());
        $this->getJson('/api/calendar/day?date=2026-12-27')->assertJsonPath('data.external_events.1.title', '非公開の予定')
            ->assertJsonPath('data.external_events.1.end_time', '24:00');
        $this->getJson('/api/calendar/day?date=2026-12-28')->assertJsonCount(2, 'data.external_events');
        $this->postJson('/api/schedule/suggestions', ['estimated_minutes' => 30, 'due_at' => '2026-12-28T23:00:00+09:00'])
            ->assertOk()->assertJsonPath('data.slots.0.start_at', '2026-12-27T10:00:00+09:00');
        $this->login($other);
        $this->getJson('/api/calendar/day?date=2026-12-27')->assertJsonMissingPath('data.external_events');
        $this->login($user);

        $items = [array_replace($items[2], ['summary' => '変更済み'])];
        GoogleCalendar::whereKey($user->id)->update(['attempted_at' => null]);
        $this->postJson('/api/google-calendar/sync', ['force' => true])->assertJsonPath('data.status', 'connected');
        $this->assertSame(1, DB::table('google_calendar_events')->count());
        $this->assertDatabaseHas('google_calendar_events', ['title' => '変更済み']);
        $outage = true;
        GoogleCalendar::whereKey($user->id)->update(['attempted_at' => null]);
        $this->postJson('/api/google-calendar/sync', ['force' => true])->assertJsonPath('data.status', 'failed')->assertJsonPath('data.stale', true);
        $this->postJson('/api/schedule/suggestions', ['estimated_minutes' => 30])->assertConflict();
        $expired = true;
        $connection = GoogleCalendar::findOrFail($user->id);
        $connection->update(['attempted_at' => null, 'token_expires_at' => now()->subMinute()]);
        $this->postJson('/api/google-calendar/sync', ['force' => true])->assertJsonPath('data.status', 'expired');
        $this->deleteJson('/api/google-calendar')->assertNoContent();
        $this->assertDatabaseCount('google_calendar_events', 0);
        $this->assertDatabaseCount('google_calendars', 0);
    }
}
