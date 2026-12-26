<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EventResource;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class CalendarController extends Controller
{
    public function month(Request $request): JsonResponse
    {
        $month = $request->validate(['month' => ['required', 'date_format:Y-m']])['month'];
        $start = Carbon::parse("$month-01");

        return response()->json(['data' => [
            'month' => $month,
            'days' => $this->days($request->user(), $start, $start->daysInMonth),
        ]]);
    }

    public function day(Request $request): JsonResponse
    {
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];

        return response()->json(['data' => $this->days($request->user(), Carbon::parse($date), 1)[0]]);
    }

    private function days(User $user, Carbon $start, int $count): array
    {
        $end = $start->copy()->addDays($count);

        $events = $user->events()
            ->where('date', '>=', $start->toDateString())
            ->where('date', '<', $end->toDateString())
            ->orderBy('start_time')->orderBy('id')
            ->get()->groupBy('date');

        $tasks = Task::visibleTo($user)->with(TaskResource::RELATIONS)
            ->where('due_at', '>=', $start)
            ->where('due_at', '<', $end)
            ->byPriority()
            ->get()->groupBy(fn (Task $task) => $task->due_at->toDateString());

        $days = [];
        for ($i = 0; $i < $count; $i++) {
            $date = $start->copy()->addDays($i)->toDateString();
            $days[] = [
                'date' => $date,
                'events' => EventResource::collection($events->get($date, [])),
                'tasks' => TaskResource::collection($tasks->get($date, [])),
            ];
        }

        return $days;
    }
}
