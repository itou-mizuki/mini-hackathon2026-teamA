<?php

namespace Tests\Feature;

use App\Models\Task;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ScreenshotAiTest extends TestCase
{
    // A real, small PNG for MIME and data URL validation.
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

    public function test_image_is_sent_to_openai_and_response_is_normalized(): void
    {
        config(['ai.driver' => 'openai', 'ai.base_url' => 'https://ai.test/v1', 'ai.api_key' => 'dummy', 'ai.model' => 'gpt-4o-mini']);
        Http::fake(['ai.test/*' => Http::response(['choices' => [['message' => ['content' => json_encode([
            'tasks' => [['title' => '比較表を作る', 'description' => '3案を表にまとめる', 'estimated_minutes' => 25]],
        ])]]]])]);
        $this->login();
        $file = UploadedFile::fake()->createWithContent('assignment.png', base64_decode(self::PNG));

        $this->post('/api/ai/task-suggestions', ['image' => $file, 'text' => '表形式'], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.suggestions.0.title', '比較表を作る')
            ->assertJsonPath('data.suggestions.0.description', '3案を表にまとめる')
            ->assertJsonPath('data.suggestions.0.estimated_minutes', 25)
            ->assertJsonPath('data.suggestions.0.due_at', null);
        Http::assertSent(fn ($request) => $request->url() === 'https://ai.test/v1/chat/completions'
            && $request['model'] === 'gpt-4o-mini'
            && $request['messages'][1]['content'][1]['image_url']['url'] === 'data:image/png;base64,'.self::PNG
            && str_contains($request['messages'][1]['content'][0]['text'], '表形式'));
        $this->assertSame(0, Task::count());
    }

    public function test_image_only_and_invalid_inputs(): void
    {
        $this->login();
        $url = '/api/ai/task-suggestions';
        $image = fn () => UploadedFile::fake()->createWithContent('assignment.png', base64_decode(self::PNG));
        $headers = ['Accept' => 'application/json'];
        $this->post($url, ['image' => $image()], $headers)->assertOk()
            ->assertJsonPath('data.suggestions.0.description', 'デモ用の候補です。画像は解析していません。');
        $this->post($url, ['image' => UploadedFile::fake()->create('bad.txt', 1, 'text/plain')], $headers)
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->post($url, ['image' => UploadedFile::fake()->create('large.png', 5121, 'image/png')], $headers)
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        $note = auth()->user()->notes()->create(['body' => '本文']);
        $this->post($url, ['image' => $image(), 'note_id' => $note->id], $headers)
            ->assertUnprocessable()->assertJsonValidationErrors('note_id');
        $this->postJson($url, [])->assertUnprocessable();
    }

    public function test_text_and_saved_note_keep_the_text_only_openai_request(): void
    {
        config(['ai.driver' => 'openai', 'ai.base_url' => 'https://ai.test/v1', 'ai.api_key' => 'dummy', 'ai.model' => 'gpt-4o-mini']);
        Http::fake(['ai.test/*' => Http::response(['choices' => [['message' => ['content' => '{"tasks":[{"title":"確認する"}]}']]]])]);
        $user = $this->login();
        $note = $user->notes()->create(['body' => '展示資料を調べる']);
        $url = '/api/ai/task-suggestions';

        $this->postJson($url, ['text' => '数学問題を解く'])->assertOk();
        $this->postJson($url, ['note_id' => $note->id])->assertOk()->assertJsonPath('data.note_id', $note->id);
        Http::assertSent(fn ($request) => $request['messages'][1]['content'] === '数学問題を解く');
        Http::assertSent(fn ($request) => $request['messages'][1]['content'] === '展示資料を調べる');
    }
}
