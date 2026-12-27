<?php

namespace App\Providers;

use App\Models\Task;
use App\Services\Ai\DisabledTaskSuggester;
use App\Services\Ai\MockTaskSuggester;
use App\Services\Ai\OpenAiTaskSuggester;
use App\Services\Ai\TaskSuggester;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(TaskSuggester::class, fn () => match (config('ai.driver')) {
            'mock' => $this->app->environment('testing') ? new MockTaskSuggester : new DisabledTaskSuggester,
            'openai' => new OpenAiTaskSuggester(
                config('ai.base_url'), config('ai.api_key'), config('ai.model'), config('ai.timeout'),
            ),
            default => new DisabledTaskSuggester,
        });
    }

    public function boot(): void
    {
        Model::shouldBeStrict(! $this->app->isProduction());

        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('ai', fn (Request $request) => Limit::perMinute(10)->by('ai:'.$request->user()->id));
        RateLimiter::for('join', fn (Request $request) => Limit::perMinute(10)->by('join:'.$request->user()->id));

        // URLのIDは、閲覧できるものだけを取得する。それ以外は404になる
        $id = '[0-9]{1,18}';
        Route::patterns(['task' => $id, 'event' => $id, 'note' => $id, 'community' => $id, 'notification' => $id, 'user' => $id]);
        Route::bind('task', fn (string $id) => Task::visibleTo(request()->user())->findOrFail($id));
        foreach (['event' => 'events', 'note' => 'notes', 'community' => 'communities', 'notification' => 'notifications'] as $key => $relation) {
            Route::bind($key, fn (string $id) => request()->user()->{$relation}()->findOrFail($id));
        }
    }
}
