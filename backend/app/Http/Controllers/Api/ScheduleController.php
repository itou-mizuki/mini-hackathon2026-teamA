<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\ApiRequest;
use App\Http\Resources\EventResource;
use App\Models\Event;
use App\Models\Task;
use App\Services\Scheduling;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class ScheduleController
{
    public function suggest(Request $request, Scheduling $scheduling): JsonResponse
    {
        $input = $request->validate([
            'due_at' => ['nullable', ApiRequest::DATETIME],
            'estimated_minutes' => ['required', 'integer', 'between:1,1440'],
            'on_train' => ['sometimes', 'boolean'],
            'event_id' => ['nullable', 'integer'],
        ]);
        if (isset($input['event_id'])) {
            $request->user()->events()->whereNotNull('task_id')->findOrFail($input['event_id']);
        }

        return response()->json(['data' => $scheduling->suggest($request->user(), $input)]);
    }

    public function show(Request $request, Task $task): JsonResponse
    {
        $events = $request->user()->events()->where('task_id', $task->id)->orderBy('date')->orderBy('start_time')->get();

        return response()->json(['data' => EventResource::collection($events)]);
    }

    public function update(Request $request, Task $task, Scheduling $scheduling): JsonResponse
    {
        $input = $request->validate(['start_at' => ['required', ApiRequest::DATETIME], 'event_id' => ['nullable', 'integer']]);
        $user = $request->user();
        $event = DB::transaction(function () use ($user, $task, $input, $scheduling) {
            Scheduling::lock($user);
            $current = Task::visibleTo($user)->whereKey($task->id)->lockForUpdate()->firstOrFail();

            return $scheduling->place($user, $current, $input['start_at'], $input['event_id'] ?? null);
        });

        return response()->json(['data' => new EventResource($event)]);
    }

    public function destroy(Request $request, Task $task, Event $event): Response
    {
        abort_unless($event->task_id === $task->id, 404);
        DB::transaction(function () use ($request, $event, $task) {
            Scheduling::lock($request->user());
            $request->user()->events()->where('task_id', $task->id)->findOrFail($event->id)->delete();
        });

        return response()->noContent();
    }
}
