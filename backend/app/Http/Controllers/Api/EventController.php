<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\EventRequest;
use App\Http\Resources\EventResource;
use App\Models\Event;
use App\Models\User;
use App\Services\Scheduling;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EventController extends Controller
{
    private const MAX_DAYS = 62;

    public function index(Request $request): JsonResponse
    {
        $range = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        if (Carbon::parse($range['from'])->diffInDays(Carbon::parse($range['to'])) >= self::MAX_DAYS) {
            throw ValidationException::withMessages(['to' => '期間は'.self::MAX_DAYS.'日以内にしてください。']);
        }

        $events = $request->user()->events()
            ->whereBetween('date', [$range['from'], $range['to']])
            ->orderBy('date')->orderBy('start_time')->orderBy('id')
            ->get();

        return response()->json(['data' => EventResource::collection($events)]);
    }

    public function store(EventRequest $request): JsonResponse
    {
        $event = DB::transaction(function () use ($request) {
            $user = $request->user();
            Scheduling::lock($user);
            $event = new Event($request->validated() + ['kind' => null, 'task_id' => null]);
            $this->guardManagedSlots($user, $event);

            return $user->events()->create($request->validated());
        });

        return response()->json(['data' => new EventResource($event)], 201);
    }

    public function show(Event $event): JsonResponse
    {
        return response()->json(['data' => new EventResource($event)]);
    }

    public function update(EventRequest $request, Event $event): JsonResponse
    {
        $event = DB::transaction(function () use ($request, $event) {
            $user = $request->user();
            Scheduling::lock($user);
            $record = $user->events()->findOrFail($event->id);
            $record->fill($request->validated());
            if ($record->isDirty(['date', 'start_time', 'end_time', 'task_id', 'kind'])) {
                abort_if($record->managed_slot && $record->getOriginal('task_id'), 409, 'タスク詳細の実行予定から変更してください。');
                $this->guardManagedSlots($user, $record, $record->id);
            }
            $record->save();

            return $record->refresh();
        });

        return response()->json(['data' => new EventResource($event)]);
    }

    public function destroy(Event $event): Response
    {
        $event->delete();

        return response()->noContent();
    }

    private function guardManagedSlots(User $user, Event $event, ?int $except = null): void
    {
        if (Scheduling::isTrain($event)) {
            return;
        }
        $conflict = $user->events()->where('managed_slot', true)->whereNotNull('task_id')->where('date', $event->date)
            ->where('start_time', '<', $event->end_time)->where('end_time', '>', $event->start_time)
            ->when($except, fn ($query) => $query->where('id', '!=', $except))->exists();
        abort_if($conflict, 409, 'その時間にはタスクの実行予定があります。');
    }
}
