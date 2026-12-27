<?php

namespace App\Http\Resources;

use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Task */
class TaskResource extends JsonResource
{
    /** N+1を防ぐため、一覧ではこの関連を先に読み込む */
    public const RELATIONS = ['user:id,name', 'community:id,name,color'];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'due_at' => $this->due_at?->toIso8601String(),
            'estimated_minutes' => $this->estimated_minutes,
            'urgency' => $this->urgency,
            'importance' => $this->importance,
            'priority' => $this->priority,
            'is_completed' => $this->completed_at !== null,
            'completed_at' => $this->completed_at?->toIso8601String(),
            'remind_at' => $this->remind_at?->toIso8601String(),
            'note_id' => $this->note_id,
            'intent' => $this->whenNotNull($this->intent),
            'on_train' => $this->when($this->on_train, true),
            'scheduled_for_user' => $this->whenHas('scheduled_for_user'),
            'community' => $this->community ? array_merge($this->community->only(['id', 'name']), $this->community->color ? ['color' => $this->community->color] : []) : null,
            'created_by' => $this->user->only(['id', 'name']),
            'created_at' => $this->created_at->toIso8601String(),
            'updated_at' => $this->updated_at->toIso8601String(),
        ];
    }
}
