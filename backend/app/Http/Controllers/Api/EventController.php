<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\EventRequest;
use App\Http\Resources\EventResource;
use App\Models\Event;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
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
        $event = $request->user()->events()->create($request->validated());

        return response()->json(['data' => new EventResource($event)], 201);
    }

    public function show(Event $event): JsonResponse
    {
        return response()->json(['data' => new EventResource($event)]);
    }

    public function update(EventRequest $request, Event $event): JsonResponse
    {
        $event->update($request->validated());

        return response()->json(['data' => new EventResource($event)]);
    }

    public function destroy(Event $event): Response
    {
        $event->delete();

        return response()->noContent();
    }
}
