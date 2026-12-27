<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EventResource;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\GoogleCalendar;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class CalendarController extends Controller
{
    public function month(Request $request): JsonResponse
    {
        $month = $request->validate(['month' => ['required', 'date_format:Y-m']])['month'];
        $start = Carbon::parse("$month-01");
        $connection = GoogleCalendar::find($request->user()->id);

        return response()->json(['data' => [
            'month' => $month,
            'days' => $this->days($request->user(), $start, $start->daysInMonth),
        ]] + ($connection ? ['google' => GoogleCalendarController::state($connection)] : []));
    }

    public function day(Request $request): JsonResponse
    {
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];

        $connection = GoogleCalendar::find($request->user()->id);

        return response()->json(['data' => $this->days($request->user(), Carbon::parse($date), 1)[0]]
            + ($connection ? ['google' => GoogleCalendarController::state($connection)] : []));
    }

    private function days(User $user, Carbon $start, int $count): array
    {
        $end = $start->copy()->addDays($count);

        $events = $user->events()
            ->where('date', '>=', $start->toDateString())
            ->where('date', '<', $end->toDateString())
            ->orderBy('start_time')->orderBy('id')
            ->get()->groupBy('date');
        $external = DB::table('google_calendar_events')->where('user_id', $user->id)
            ->where('starts_at', '<', $end->toIso8601String())->where('ends_at', '>', $start->toIso8601String())
            ->orderBy('starts_at')->get();

        $tasks = Task::visibleTo($user)->with(TaskResource::RELATIONS)
            ->where('due_at', '>=', $start)
            ->where('due_at', '<', $end)
            ->byPriority()
            ->get()->groupBy(fn (Task $task) => $task->due_at->toDateString());

        $days = [];
        for ($i = 0; $i < $count; $i++) {
            $beginDay = $start->copy()->addDays($i);
            $endDay = $beginDay->copy()->addDay();
            $date = $beginDay->toDateString();
            $imports = [];
            foreach ($external as $event) {
                $from = Carbon::parse($event->starts_at)->setTimezone(config('app.timezone'));
                $until = Carbon::parse($event->ends_at)->setTimezone(config('app.timezone'));
                if ($from >= $endDay || $until <= $beginDay) {
                    continue;
                }
                $imports[] = ['id' => 'google:'.$event->id.':'.$date, 'date' => $date, 'source' => 'google',
                    'title' => $event->title, 'calendar_id' => $event->calendar_id, 'external_id' => $event->external_id,
                    'starts_at' => $from->toIso8601String(), 'ends_at' => $until->toIso8601String(),
                    'start_time' => $from <= $beginDay ? '00:00' : $from->format('H:i'),
                    'end_time' => $until >= $endDay ? '24:00' : $until->format('H:i'),
                    'all_day' => (bool) $event->all_day, 'busy' => (bool) $event->busy, 'recurring' => (bool) $event->recurring,
                    'task_id' => null];
            }
            $days[] = [
                'date' => $date,
                'events' => EventResource::collection($events->get($date, [])),
                'tasks' => TaskResource::collection($tasks->get($date, [])),
            ] + ($imports ? ['external_events' => $imports] : []);
        }

        return $days;
    }
}
