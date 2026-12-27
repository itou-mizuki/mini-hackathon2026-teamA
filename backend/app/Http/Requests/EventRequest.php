<?php

namespace App\Http\Requests;

use App\Models\Task;
use Illuminate\Validation\Validator;

class EventRequest extends ApiRequest
{
    public function rules(): array
    {
        $presence = $this->requiredOnCreate();

        return [
            'title' => [$presence, 'required', 'string', 'max:100'],
            'date' => [$presence, 'required', 'date_format:Y-m-d'],
            'start_time' => [$presence, 'required', 'date_format:H:i'],
            'end_time' => [$presence, 'required', 'date_format:H:i'],
            'task_id' => ['nullable', 'integer'],
            'kind' => ['nullable', 'in:normal,train,free'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            // PATCHで片方だけ送られた場合は、保存済みの値と比べる
            $event = $this->route('event');
            $start = $this->input('start_time') ?? substr($event->start_time, 0, 5);
            $end = $this->input('end_time') ?? substr($event->end_time, 0, 5);
            if ($end <= $start) {
                $validator->errors()->add('end_time', '終了時刻は開始時刻より後にしてください。');
            }

            $taskId = $this->input('task_id');
            if ($taskId !== null && (int) $taskId !== $event?->task_id
                && ! Task::visibleTo($this->user())->whereKey($taskId)->exists()) {
                $validator->errors()->add('task_id', '選択されたタスクは存在しません。');
            }
        }];
    }
}
