<?php

namespace App\Http\Requests;

class BulkTaskRequest extends TaskRequest
{
    public function rules(): array
    {
        $rules = ['tasks' => ['required', 'array', 'list', 'between:1,20'], 'tasks.*' => ['required', 'array']];
        foreach ($this->taskRules('required') as $key => $rule) {
            $rules["tasks.*.$key"] = $rule;
        }

        return $rules;
    }

    /** @return list<array{0: array, 1: ?bool}> */
    public function tasksData(): array
    {
        return array_map(self::split(...), $this->validated('tasks'));
    }
}
