<?php

namespace App\Models;

use App\Enums\CommunityRole;
use Database\Factories\TaskFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    /** @use HasFactory<TaskFactory> */
    use HasFactory;

    protected $fillable = [
        'title', 'description', 'due_at', 'estimated_minutes',
        'urgency', 'importance', 'remind_at', 'note_id', 'community_id', 'intent', 'on_train',
    ];

    protected function casts(): array
    {
        return [
            'due_at' => 'datetime',
            'completed_at' => 'datetime',
            'remind_at' => 'datetime',
            'reminded_at' => 'datetime',
            'on_train' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        // 通知時刻を変えたら、もう一度通知できるようにする
        static::updating(function (Task $task) {
            if ($task->isDirty('remind_at')) {
                $task->reminded_at = null;
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function community(): BelongsTo
    {
        return $this->belongsTo(Community::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(Event::class);
    }

    /** 自分の個人タスクと、参加中のコミュニティのタスク */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $query->where(fn (Builder $q) => $q
            ->where(fn (Builder $p) => $p->whereNull('community_id')->where('user_id', $user->id))
            ->orWhereIn('community_id', $user->communities()->select('communities.id')));
    }

    /** 優先度順。同じ場合は締切の早い順、締切なしは最後 */
    public function scopeByPriority(Builder $query): void
    {
        $query->orderByDesc('priority')->byDueAt();
    }

    public function scopeByDueAt(Builder $query): void
    {
        $query->orderByRaw('due_at ASC NULLS LAST')->orderBy('id');
    }

    public function setCompleted(bool $completed): void
    {
        $this->completed_at = $completed ? ($this->completed_at ?? now()) : null;
    }

    public function deletableBy(User $user): bool
    {
        return $this->user_id === $user->id
            || $this->community?->roleOf($user) === CommunityRole::Owner;
    }
}
