<?php

namespace App\Services;

use App\Models\Event;
use App\Models\GoogleCalendar;
use App\Models\Task;
use App\Models\User;
use Carbon\CarbonImmutable as Time;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Scheduling
{
    private const ZONE = 'Asia/Tokyo';

    public static function lock(User $user): void
    {
        User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
    }

    public static function isTrain(Event $event): bool
    {
        return ! $event->task_id && ($event->kind === 'train'
            || ($event->kind === null && preg_match('/^(移動|通学|電車)(?:$|[\s：:（(])/u', $event->title)));
    }

    public function suggest(User $user, array $input): array
    {
        $now = Time::now(self::ZONE)->ceilMinute();
        $limit = $now->startOfDay()->addDays(14);
        if (! empty($input['due_at'])) {
            $limit = min($limit, Time::parse($input['due_at'])->setTimezone(self::ZONE));
        }
        $minutes = (int) $input['estimated_minutes'];
        if ($limit <= $now || $now->addMinutes($minutes) > $limit) {
            return ['slots' => [], 'reason' => '締切までに必要な作業時間を確保できません。'];
        }
        [$busy, $trains] = $this->intervals($user, $now, $limit, $input['event_id'] ?? null);
        $choices = [];
        for ($date = $now->startOfDay(); $date < $limit; $date = $date->addDay()) {
            $windows = [[max($now, $date->setHour(7)), min($limit, $date->setHour(22)), 'free']];
            if (! empty($input['on_train'])) {
                foreach ($trains as [$start, $end]) {
                    $windows[] = [max($start, $now, $date), min($end, $limit, $date->setTime(23, 59)), 'train'];
                }
            }
            foreach ($windows as [$start, $end, $kind]) {
                $blocked = $kind === 'free' ? [...$busy, ...$trains] : $busy;
                foreach ($this->gaps($start, $end, $blocked) as [$from, $to]) {
                    for ($cursor = $from->ceilMinute(); $cursor->addMinutes($minutes) <= $to; $cursor = $cursor->addMinutes(max($minutes, 30))) {
                        $key = $cursor->toIso8601String();
                        $choices[$key] = ['start_at' => $key, 'end_at' => $cursor->addMinutes($minutes)->toIso8601String(), 'kind' => $kind];
                    }
                }
            }
        }
        usort($choices, fn ($a, $b) => [$a['kind'] !== 'train', $a['start_at']] <=> [$b['kind'] !== 'train', $b['start_at']]);

        return ['slots' => array_slice($choices, 0, 18), 'reason' => $choices ? null : '今後14日間に、条件に合う連続した空き時間がありません。'];
    }

    /** Call inside a transaction holding the user's row lock. */
    public function place(User $user, Task $task, string $startAt, ?int $eventId = null): Event
    {
        $minutes = (int) $task->estimated_minutes;
        $start = Time::parse($startAt)->setTimezone(self::ZONE);
        $end = $start->addMinutes($minutes);
        if ($minutes < 1 || $task->completed_at || $start < Time::now(self::ZONE)
            || $start->second !== 0 || $start->microsecond !== 0
            || $start->toDateString() !== $end->toDateString()
            || ($task->due_at && $end > $task->due_at)) {
            throw ValidationException::withMessages(['start_at' => '締切、所要時間、開始日時を確認してください。実行予定は同じ日付内に収めてください。']);
        }
        $query = $user->events()->where('task_id', $task->id);
        $event = $eventId ? $query->findOrFail($eventId) : $query->where('managed_slot', true)->first();
        [$busy, $trains] = $this->intervals($user, $start, $end, $event?->id);
        foreach ($busy as [$from, $to]) {
            abort_if($from < $end && $start < $to, 409, 'その時間には予定があります。別の時間を選んでください。');
        }
        foreach ($trains as [$from, $to]) {
            if ($from < $end && $start < $to) {
                abort_unless($task->on_train && $from <= $start && $end <= $to, 409, '移動中に実行可能なタスクを、移動時間内に配置してください。');
            }
        }
        $values = ['title' => $task->title, 'date' => $start->toDateString(), 'start_time' => $start->format('H:i'),
            'end_time' => $end->format('H:i'), 'task_id' => $task->id];
        if ($event) {
            $event->update($values);

            return $event->refresh();
        }

        return $user->events()->create($values + ['managed_slot' => true]);
    }

    private function intervals(User $user, Time $from, Time $to, ?int $skip): array
    {
        $busy = [];
        $trains = [];
        $events = $user->events()->whereBetween('date', [$from->toDateString(), $to->toDateString()])
            ->when($skip, fn ($query) => $query->where('id', '!=', $skip))->get();
        foreach ($events as $event) {
            $interval = [
                Time::parse("$event->date $event->start_time", self::ZONE),
                Time::parse("$event->date $event->end_time", self::ZONE),
            ];
            if (self::isTrain($event)) {
                $trains[] = $interval;
            } else {
                $busy[] = $interval;
            }
        }
        $google = GoogleCalendar::find($user->id);
        if ($google?->selected) {
            abort_unless($google->sync_state === 'connected' && $google->synced_at?->gt(now()->subMinutes(15))
                && $google->coverage_from <= $from && $google->coverage_to >= $to,
                409, 'Google カレンダーを更新してから、候補を取得・登録してください。');
            $external = DB::table('google_calendar_events')->where('user_id', $user->id)->where('busy', true)
                ->where('starts_at', '<', $to->toIso8601String())->where('ends_at', '>', $from->toIso8601String())->get();
            foreach ($external as $event) {
                $busy[] = [Time::parse($event->starts_at)->setTimezone(self::ZONE), Time::parse($event->ends_at)->setTimezone(self::ZONE)];
            }
        }

        return [$busy, $this->merge($trains)];
    }

    private function merge(array $intervals): array
    {
        usort($intervals, fn ($a, $b) => $a[0] <=> $b[0]);
        $merged = [];
        foreach ($intervals as [$from, $to]) {
            $last = array_key_last($merged);
            if ($last !== null && $from <= $merged[$last][1]) {
                $merged[$last][1] = max($merged[$last][1], $to);
            } else {
                $merged[] = [$from, $to];
            }
        }

        return $merged;
    }

    private function gaps(Time $start, Time $end, array $blocked): array
    {
        $cursor = $start;
        $gaps = [];
        foreach ($this->merge($blocked) as [$from, $to]) {
            if ($to <= $cursor || $from >= $end) {
                continue;
            }
            if ($from > $cursor) {
                $gaps[] = [$cursor, $from];
            }
            $cursor = max($cursor, $to);
        }
        if ($cursor < $end) {
            $gaps[] = [$cursor, $end];
        }

        return $gaps;
    }
}
