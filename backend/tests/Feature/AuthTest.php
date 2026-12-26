<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class AuthTest extends TestCase
{
    private const INPUT = [
        'name' => '山田', 'email' => 'Yamada@Example.com',
        'password' => 'password123', 'password_confirmation' => 'password123',
    ];

    public function test_register_returns_usable_token(): void
    {
        $response = $this->postJson('/api/register', self::INPUT)->assertCreated()
            ->assertJsonPath('data.user.email', 'yamada@example.com')
            ->assertJsonMissingPath('data.user.password');

        $this->withToken($response->json('data.token'))->getJson('/api/me')
            ->assertOk()->assertExactJson(['data' => $response->json('data.user')]);
    }

    public function test_register_validates_input(): void
    {
        User::factory()->create(['email' => 'yamada@example.com']);

        $this->postJson('/api/register', self::INPUT)->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'このメールアドレスはすでに使用されています。');
        $this->postJson('/api/register', [])->assertUnprocessable()
            ->assertJsonPath('message', '入力内容に誤りがあります。')
            ->assertJsonValidationErrors(['name', 'email', 'password']);
    }

    public function test_login_and_logout(): void
    {
        User::factory()->create(['email' => 'a@example.com']);

        $token = $this->postJson('/api/login', ['email' => 'A@example.com', 'password' => 'password'])
            ->assertOk()->json('data.token');
        $this->withToken($token)->postJson('/api/logout')->assertNoContent();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
    }

    public function test_login_fails_without_revealing_which_is_wrong(): void
    {
        User::factory()->create(['email' => 'a@example.com']);

        $wrongPassword = $this->postJson('/api/login', ['email' => 'a@example.com', 'password' => 'wrong'])->assertUnprocessable();
        $unknownEmail = $this->postJson('/api/login', ['email' => 'b@example.com', 'password' => 'wrong'])->assertUnprocessable();
        $this->assertSame($wrongPassword->json(), $unknownEmail->json());
    }

    public function test_login_is_rate_limited(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/login', ['email' => 'a@example.com', 'password' => 'x'])->assertUnprocessable();
        }
        $this->postJson('/api/login', ['email' => 'a@example.com', 'password' => 'x'])
            ->assertTooManyRequests()->assertHeader('Retry-After');
    }

    public function test_token_expires(): void
    {
        $token = User::factory()->create()->createToken('api')->plainTextToken;
        Carbon::setTestNow(now()->addDays(31));

        $this->withToken($token)->getJson('/api/me')->assertUnauthorized();
    }

    public function test_every_other_endpoint_requires_login(): void
    {
        $public = ['api/health', 'api/register', 'api/login'];
        foreach ($this->app['router']->getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/') || in_array($route->uri(), $public, true)) {
                continue;
            }
            $uri = preg_replace('/\{\w+\}/', '1', $route->uri());
            // Acceptヘッダーがなくても401のJSONを返す
            $this->call($route->methods()[0], $uri)->assertStatus(401)->assertExactJson(['message' => 'ログインが必要です。']);
        }
    }

    public function test_health_and_unknown_path_and_cors(): void
    {
        $this->getJson('/api/health')->assertOk()->assertExactJson(['data' => ['status' => 'ok']]);
        $this->getJson('/api/unknown')->assertNotFound()->assertExactJson(['message' => '見つかりません。']);
        $this->getJson('/api/health', ['Origin' => 'http://localhost:5173'])
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
        $evil = $this->getJson('/api/health', ['Origin' => 'http://evil.example']);
        $this->assertNotSame('http://evil.example', $evil->headers->get('Access-Control-Allow-Origin'));
    }
}
