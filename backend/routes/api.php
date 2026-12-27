<?php

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CalendarController;
use App\Http\Controllers\Api\CommunityController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\GoogleCalendarController;
use App\Http\Controllers\Api\NoteController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\TaskController;
use Illuminate\Support\Facades\Route;

Route::get('health', fn () => response()->json(['data' => ['status' => 'ok']]));
Route::get('google-calendar/callback', [GoogleCalendarController::class, 'callback'])->middleware('throttle:30,1');

Route::middleware('throttle:auth')->group(function () {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);

    Route::controller(TaskController::class)->prefix('tasks')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::post('bulk', 'bulk');
        Route::get('{task}', 'show');
        Route::patch('{task}', 'update');
        Route::delete('{task}', 'destroy');
    });

    Route::controller(EventController::class)->prefix('events')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::get('{event}', 'show');
        Route::patch('{event}', 'update');
        Route::delete('{event}', 'destroy');
    });

    Route::get('calendar/month', [CalendarController::class, 'month']);
    Route::get('calendar/day', [CalendarController::class, 'day']);
    Route::post('schedule/suggestions', [ScheduleController::class, 'suggest'])->middleware('throttle:30,1');
    Route::get('tasks/{task}/schedule', [ScheduleController::class, 'show']);
    Route::put('tasks/{task}/schedule', [ScheduleController::class, 'update']);
    Route::delete('tasks/{task}/schedule/{event}', [ScheduleController::class, 'destroy']);

    Route::controller(GoogleCalendarController::class)->prefix('google-calendar')->group(function () {
        Route::get('/', 'show');
        Route::post('start', 'start')->middleware('throttle:10,1');
        Route::post('confirm', 'confirm')->middleware('throttle:10,1');
        Route::get('calendars', 'calendars');
        Route::put('calendars', 'select');
        Route::post('sync', 'sync')->middleware('throttle:20,1');
        Route::delete('/', 'disconnect');
    });

    Route::controller(NoteController::class)->prefix('notes')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::get('{note}', 'show');
        Route::patch('{note}', 'update');
        Route::delete('{note}', 'destroy');
    });

    Route::post('ai/task-suggestions', [AiController::class, 'suggest'])->middleware('throttle:ai');

    Route::controller(CommunityController::class)->prefix('communities')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::post('join', 'join')->middleware('throttle:join');
        Route::get('{community}', 'show');
        Route::patch('{community}', 'update');
        Route::delete('{community}', 'destroy');
        Route::delete('{community}/members/{user}', 'removeMember');
    });

    Route::controller(NotificationController::class)->prefix('notifications')->group(function () {
        Route::get('/', 'index');
        Route::post('read-all', 'readAll');
        Route::patch('{notification}/read', 'read');
    });
});
