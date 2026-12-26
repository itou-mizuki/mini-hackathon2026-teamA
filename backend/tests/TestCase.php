<?php

namespace Tests;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    use LazilyRefreshDatabase;

    public function createApplication()
    {
        $app = parent::createApplication();

        // テストはDBを初期化するため、開発用DBでは絶対に動かさない
        $connection = $app['config']['database.default'];
        $database = (string) $app['config']["database.connections.$connection.database"];
        if (! str_ends_with($database, '_test')) {
            throw new RuntimeException("テスト用ではないDB（{$database}）が指定されています。");
        }

        return $app;
    }

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-27 10:00:00');
    }

    protected function login(?User $user = null): User
    {
        $user ??= User::factory()->create();
        Sanctum::actingAs($user);

        return $user;
    }
}
