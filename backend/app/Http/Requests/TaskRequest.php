<?php

namespace App\Http\Requests;

use App\Models\Task;
use Illuminate\Validation\Rule;

class TaskRequest extends ApiRequest
{
    public function rules(): array
    {
        $rules = $this->taskRules($this->requiredOnCreate(), $this->route('task'));

        return $this->isMethod('POST') ? $rules + [
            'start_at' => ['nullable', self::DATETIME],
            'client_request_id' => ['nullable', 'uuid'],
        ] : $rules;
    }

    protected function taskRules(string $titlePresence, ?Task $task = null): array
    {
        // 他のメンバーが設定済みのメモは、変更しない限りそのまま送り返せる
        $noteRule = Rule::exists('notes', 'id')->where('user_id', $this->user()->id);
        $noteRules = $task?->note_id !== null && (int) $this->input('note_id') === $task->note_id ? [] : [$noteRule];

        return [
            'title' => [$titlePresence, 'required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'due_at' => ['nullable', self::DATETIME],
            'estimated_minutes' => ['nullable', 'integer', 'between:1,1440'],
            'urgency' => ['sometimes', 'required', 'integer', 'between:1,5'],
            'importance' => ['sometimes', 'required', 'integer', 'between:1,5'],
            'intent' => ['nullable', 'in:want,must'],
            'on_train' => ['sometimes', 'boolean'],
            'is_completed' => ['sometimes', 'required', 'boolean'],
            'remind_at' => ['nullable', self::DATETIME],
            'note_id' => ['nullable', 'integer', ...$noteRules],
            'community_id' => [
                'nullable', 'integer',
                Rule::exists('community_user', 'community_id')->where('user_id', $this->user()->id),
            ],
        ];
    }

    /** @return array{0: array, 1: ?bool} モデルに入れる値と、完了状態の指定 */
    public function taskData(): array
    {
        return self::split($this->validated());
    }

    /** @return array{0: array, 1: ?bool} */
    protected static function split(array $data): array
    {
        $completed = array_key_exists('is_completed', $data)
            ? filter_var($data['is_completed'], FILTER_VALIDATE_BOOLEAN)
            : null;
        unset($data['is_completed'], $data['start_at'], $data['client_request_id']);

        return [self::toAppTimezone($data, ['due_at', 'remind_at']), $completed];
    }
}
