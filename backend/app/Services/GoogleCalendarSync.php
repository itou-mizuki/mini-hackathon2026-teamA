<?php

namespace App\Services;

use App\Models\GoogleCalendar;
use App\Models\User;
use Carbon\CarbonImmutable as Time;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GoogleCalendarSync
{
    public const SCOPES = [
        'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
        'https://www.googleapis.com/auth/calendar.events.readonly',
    ];

    private const API = 'https://www.googleapis.com/calendar/v3';

    public static function configured(): bool
    {
        return filled(config('google_calendar.client_id')) && filled(config('google_calendar.client_secret'));
    }

    public function exchange(string $code, string $verifier): array
    {
        $token = $this->token([
            'grant_type' => 'authorization_code', 'code' => $code,
            'redirect_uri' => config('google_calendar.redirect_uri'), 'code_verifier' => $verifier,
        ]);
        if (! empty($token['scope']) && array_diff(self::SCOPES, explode(' ', $token['scope']))) {
            throw new RuntimeException('missing_scope');
        }

        return $token;
    }

    public function calendars(GoogleCalendar $connection): array
    {
        $token = $this->accessToken($connection);
        $remaining = 8;
        $items = $this->pages('/users/me/calendarList', [
            'fields' => 'nextPageToken,items(id,summary,summaryOverride,primary,timeZone,accessRole)',
            'minAccessRole' => 'reader',
        ], $token, $remaining);

        return array_map(fn ($item) => ['id' => $item['id'], 'name' => $item['summaryOverride'] ?? $item['summary'] ?? 'Google カレンダー',
            'primary' => $item['primary'] ?? false, 'timezone' => $item['timeZone'] ?? 'Asia/Tokyo'], $items);
    }

    public function sync(User $user, GoogleCalendar $connection, bool $force): void
    {
        if ((! $force && $connection->attempted_at?->gt(now()->subMinutes(5)))
            || ($force && $connection->attempted_at?->gt(now()->subSeconds(15)))) {
            return;
        }
        $this->mark($user, $connection, ['attempted_at' => now(), 'sync_state' => 'syncing']);
        $from = Time::now('Asia/Tokyo')->startOfDay()->subDays(35);
        $to = $from->addDays(100);
        try {
            $token = $this->accessToken($connection);
            $remaining = 30;
            $rows = [];
            foreach ($connection->selected ?? [] as $calendar) {
                $items = $this->pages('/calendars/'.rawurlencode($calendar['id']).'/events', [
                    'timeMin' => $from->toIso8601String(), 'timeMax' => $to->toIso8601String(),
                    'singleEvents' => 'true', 'showDeleted' => 'false', 'maxResults' => 500,
                    'fields' => 'nextPageToken,items(id,summary,status,visibility,transparency,start,end,recurringEventId)',
                ], $token, $remaining);
                foreach ($items as $item) {
                    $row = $this->eventRow($user, $calendar, $item);
                    if ($row) {
                        $rows[$row['source_key']] = $row;
                    }
                }
            }
            DB::transaction(function () use ($user, $connection, $rows, $from, $to) {
                Scheduling::lock($user);
                $query = DB::table('google_calendar_events')->where('user_id', $user->id);
                $query->delete();
                foreach (array_chunk($rows, 200) as $chunk) {
                    DB::table('google_calendar_events')->insert($chunk);
                }
                $connection->update(['sync_state' => 'connected', 'synced_at' => now(),
                    'coverage_from' => $from, 'coverage_to' => $to]);
            });
        } catch (RuntimeException|ConnectionException|\InvalidArgumentException $error) {
            $this->mark($user, $connection, ['sync_state' => $error->getMessage() === 'expired' ? 'expired' : 'failed']);
        }
    }

    public function revoke(GoogleCalendar $connection): void
    {
        Http::asForm()->timeout(5)->post('https://oauth2.googleapis.com/revoke', [
            'token' => $connection->refresh_token ?: $connection->access_token,
        ]);
    }

    private function mark(User $user, GoogleCalendar $connection, array $state): void
    {
        DB::transaction(function () use ($user, $connection, $state) {
            Scheduling::lock($user);
            $connection->update($state);
        });
    }

    private function eventRow(User $user, array $calendar, array $event): ?array
    {
        if (($event['status'] ?? '') === 'cancelled' || empty($event['id']) || empty($event['start']) || empty($event['end'])) {
            return null;
        }
        $allDay = isset($event['start']['date']);
        $start = $event['start']['dateTime'] ?? $event['start']['date'] ?? null;
        $end = $event['end']['dateTime'] ?? $event['end']['date'] ?? null;
        if (! $start || ! $end) {
            return null;
        }
        $start = Time::parse($start, $event['start']['timeZone'] ?? $calendar['timezone']);
        $end = Time::parse($end, $event['end']['timeZone'] ?? $calendar['timezone']);
        if ($end <= $start) {
            return null;
        }
        $private = in_array($event['visibility'] ?? '', ['private', 'confidential'], true);

        return [
            'user_id' => $user->id, 'source_key' => hash('sha256', $calendar['id']."\0".$event['id']),
            'calendar_id' => $calendar['id'], 'external_id' => $event['id'],
            'title' => $private ? '非公開の予定' : mb_substr($event['summary'] ?? 'Google の予定', 0, 200),
            'starts_at' => $start->toIso8601String(), 'ends_at' => $end->toIso8601String(),
            'all_day' => $allDay, 'busy' => ($event['transparency'] ?? '') !== 'transparent',
            'recurring' => isset($event['recurringEventId']),
        ];
    }

    private function accessToken(GoogleCalendar $connection): string
    {
        if ($connection->token_expires_at > now()->addMinute()) {
            return $connection->access_token;
        }
        if (! $connection->refresh_token) {
            throw new RuntimeException('expired');
        }
        $updated = $this->token(['grant_type' => 'refresh_token', 'refresh_token' => $connection->refresh_token]);
        $connection->update([
            'access_token' => $updated['access_token'],
            'refresh_token' => $updated['refresh_token'] ?? $connection->refresh_token,
            'token_expires_at' => now()->addSeconds((int) $updated['expires_in']),
        ]);

        return $connection->access_token;
    }

    private function token(array $params): array
    {
        $reply = Http::asForm()->timeout(8)->post('https://oauth2.googleapis.com/token', $params + [
            'client_id' => config('google_calendar.client_id'), 'client_secret' => config('google_calendar.client_secret'),
        ]);
        if ($reply->json('error') === 'invalid_grant') {
            throw new RuntimeException('expired');
        }
        $data = $this->verified($reply);
        if (empty($data['access_token']) || empty($data['expires_in'])) {
            throw new RuntimeException('invalid_response');
        }

        return $data;
    }

    private function pages(string $path, array $query, string $token, int &$remaining): array
    {
        $items = [];
        do {
            if ($remaining-- <= 0) {
                throw new RuntimeException('page_limit');
            }
            $reply = $this->verified(Http::withToken($token)->timeout(8)->get(self::API.$path, $query));
            array_push($items, ...($reply['items'] ?? []));
            $query['pageToken'] = $reply['nextPageToken'] ?? null;
        } while ($query['pageToken']);

        return $items;
    }

    private function verified(Response $reply): array
    {
        if ($reply->status() === 401) {
            throw new RuntimeException('expired');
        }
        if (! $reply->successful() || ! is_array($reply->json())) {
            throw new RuntimeException('provider_error');
        }

        return $reply->json();
    }
}
