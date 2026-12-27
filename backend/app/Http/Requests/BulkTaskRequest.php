<?php

namespace App\Http\Requests;

class BulkTaskRequest extends TaskRequest
{
    public function rules(): array
    {
        $rules = ['tasks' => ['required', 'array', 'list', 'between:1,20'], 'tasks.*' => ['required', 'array'],
            'tasks.*.client_request_id' => ['nullable', 'uuid', 'distinct']];
        foreach ($this->taskRules('required') as $key => $rule) {
            $rules["tasks.*.$key"] = $rule;
        }

        return $rules;
    }

    /** @return list<array{0: array, 1: ?bool, 2: ?string}> */
    public function tasksData(): array
    {
        return array_map(fn (array $task) => [...self::split($task), $task['client_request_id'] ?? null], $this->validated('tasks'));
    }
}
