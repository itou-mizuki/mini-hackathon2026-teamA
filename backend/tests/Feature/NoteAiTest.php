<?php

namespace Tests\Feature;

use App\Models\Note;
use App\Models\Task;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class NoteAiTest extends TestCase
{
    public function test_note_crud(): void
    {
        $user = $this->login();
        $id = $this->postJson('/api/notes', ['body' => '本文'])->assertCreated()->assertJsonPath('data.title', null)->json('data.id');
        $task = Task::factory()->for($user)->create(['note_id' => $id]);

        $this->patchJson("/api/notes/$id", ['title' => '題名'])->assertOk()->assertExactJson(['data' => [
            'id' => $id, 'title' => '題名', 'body' => '本文', 'tasks_count' => 1,
            'created_at' => '2026-12-27T10:00:00+09:00', 'updated_at' => '2026-12-27T10:00:00+09:00',
        ]]);
        $this->patchJson("/api/notes/$id", ['body' => ''])->assertUnprocessable();
        $this->deleteJson("/api/notes/$id")->assertNoContent();
        $this->assertNull($task->refresh()->note_id);
    }

    public function test_note_list_and_privacy(): void
    {
        $user = $this->login();
        $other = Note::factory()->create();
        $old = $user->notes()->create(['body' => '買い物']);
        $this->travel(1)->minutes();
        $new = $user->notes()->create(['title' => '会議', 'body' => 'x']);

        $data = $this->getJson('/api/notes')->assertOk()->assertJsonPath('meta.total', 2)->json('data');
        $this->assertSame([$new->id, $old->id], array_column($data, 'id'));
        $this->getJson('/api/notes?q='.urlencode('買い'))->assertJsonCount(1, 'data');
        $this->getJson("/api/notes/$other->id")->assertNotFound();
        $this->patchJson("/api/notes/$other->id", ['body' => 'x'])->assertNotFound();
        $this->deleteJson("/api/notes/$other->id")->assertNotFound();
    }

    public function test_mock_suggestions_can_be_registered_but_are_not_saved(): void
    {
        $user = $this->login();
        $note = $user->notes()->create(['body' => "・構成を決める\n下書きを書く。"]);

        $suggestions = $this->postJson('/api/ai/task-suggestions', ['note_id' => $note->id])->assertOk()
            ->assertJsonPath('data.note_id', $note->id)->json('data.suggestions');
        $this->assertSame(['構成を決める', '下書きを書く'], array_column($suggestions, 'title'));
        $this->assertSame(0, Task::count());
        $this->postJson('/api/tasks/bulk', ['tasks' => $suggestions])->assertCreated();
    }

    public function test_suggestion_input_is_validated(): void
    {
        $this->login();
        $url = '/api/ai/task-suggestions';
        $this->postJson($url, [])->assertUnprocessable();
        $this->postJson($url, ['note_id' => Note::factory()->create()->id])->assertUnprocessable();
        $this->postJson($url, ['note_id' => 1, 'text' => 'x'])->assertUnprocessable();
        $this->postJson($url, ['text' => '。。'])->assertOk()->assertExactJson(['data' => ['note_id' => null, 'suggestions' => []]]);
    }

    public function test_openai_output_is_normalized(): void
    {
        $this->useOpenAi();
        Http::fake(['ai.test/*' => Http::response(['choices' => [['message' => ['content' => json_encode(['tasks' => [
            ['title' => str_repeat('あ', 150), 'due_at' => '2026-12-28T00:00:00Z', 'estimated_minutes' => 99999, 'urgency' => 9, 'importance' => '2'],
            ['title' => 'B', 'due_at' => '来週', 'urgency' => null],
            ['title' => ''], 'こわれた値',
        ]])]]]])]);
        $this->login();

        $suggestions = $this->postJson('/api/ai/task-suggestions', ['text' => 'x'])->assertOk()->assertJsonCount(2, 'data.suggestions')
            ->assertJsonPath('data.suggestions.0.due_at', '2026-12-28T09:00:00+09:00')
            ->assertJsonPath('data.suggestions.0.estimated_minutes', 1440)
            ->assertJsonPath('data.suggestions.0.urgency', 5)->assertJsonPath('data.suggestions.0.importance', 2)
            ->assertJsonPath('data.suggestions.1.due_at', null)->assertJsonPath('data.suggestions.1.urgency', 3)
            ->json('data.suggestions');
        $this->postJson('/api/tasks/bulk', ['tasks' => $suggestions])->assertCreated();
        Http::assertSent(fn ($request) => $request->url() === 'https://ai.test/v1/chat/completions' && $request->hasHeader('Authorization', 'Bearer dummy'));
    }

    public function test_ai_failures_return_503(): void
    {
        $this->login();
        $post = fn () => $this->postJson('/api/ai/task-suggestions', ['text' => 'x']);

        config(['ai.driver' => 'none']);
        $post()->assertServiceUnavailable()->assertJsonStructure(['message']);
        $this->useOpenAi();
        Http::fakeSequence('ai.test/*')->push('error', 500)->push(['choices' => [['message' => ['content' => 'not json']]]])->pushFailedConnection();
        $post()->assertServiceUnavailable();
        $post()->assertServiceUnavailable();
        $post()->assertServiceUnavailable();
        config(['ai.api_key' => null]);
        $post()->assertServiceUnavailable();
    }

    public function test_ai_is_rate_limited_per_user(): void
    {
        $this->login();
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/ai/task-suggestions', ['text' => 'x'])->assertOk();
        }
        $this->postJson('/api/ai/task-suggestions', ['text' => 'x'])->assertTooManyRequests();
        $this->login();
        $this->postJson('/api/ai/task-suggestions', ['text' => 'x'])->assertOk();
    }

    private function useOpenAi(): void
    {
        config(['ai.driver' => 'openai', 'ai.base_url' => 'https://ai.test/v1', 'ai.api_key' => 'dummy', 'ai.model' => 'test']);
    }
}
