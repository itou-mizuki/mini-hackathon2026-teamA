<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\BulkTaskRequest;
use App\Http\Requests\TaskRequest;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class TaskController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filter = $request->validate([
            'status' => ['nullable', 'in:open,completed,all'],
            'sort' => ['nullable', 'in:priority,due_at,created_at'],
            'community_id' => ['nullable', 'integer'],
            'personal' => ['nullable', 'boolean'],
            'note_id' => ['nullable', 'integer'],
            'due_from' => ['nullable', 'date_format:Y-m-d'],
            'due_to' => ['nullable', 'date_format:Y-m-d'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $query = Task::visibleTo($request->user())->with(TaskResource::RELATIONS);

        match ($filter['status'] ?? 'open') {
            'open' => $query->whereNull('completed_at'),
            'completed' => $query->whereNotNull('completed_at'),
            'all' => $query,
        };
        if (isset($filter['community_id'])) {
            $query->where('community_id', $filter['community_id']);
        }
        if ($request->boolean('personal')) {
            $query->whereNull('community_id');
        }
        if (isset($filter['note_id'])) {
            $query->where('note_id', $filter['note_id']);
        }
        if (isset($filter['due_from'])) {
            $query->where('due_at', '>=', Carbon::parse($filter['due_from'])->startOfDay());
        }
        if (isset($filter['due_to'])) {
            $query->where('due_at', '<', Carbon::parse($filter['due_to'])->addDay()->startOfDay());
        }
        if (isset($filter['q'])) {
            $like = $this->likePattern($filter['q']);
            $query->where(fn ($q) => $q->whereLike('title', $like)->orWhereLike('description', $like));
        }
        match ($filter['sort'] ?? 'priority') {
            'priority' => $query->byPriority(),
            'due_at' => $query->byDueAt(),
            'created_at' => $query->orderByDesc('created_at')->orderByDesc('id'),
        };

        return $this->paginated($request, $query, TaskResource::class);
    }

    public function store(TaskRequest $request): JsonResponse
    {
        [$data, $completed] = $request->taskData();
        $task = $this->create($request->user(), $data, $completed);

        return response()->json(['data' => new TaskResource($task)], 201);
    }

    public function bulk(BulkTaskRequest $request): JsonResponse
    {
        $tasks = DB::transaction(fn () => array_map(
            fn (array $item) => $this->create($request->user(), ...$item),
            $request->tasksData(),
        ));

        return response()->json(['data' => TaskResource::collection($tasks)], 201);
    }

    public function show(Task $task): JsonResponse
    {
        return response()->json(['data' => new TaskResource($task)]);
    }

    public function update(TaskRequest $request, Task $task): JsonResponse
    {
        [$data, $completed] = $request->taskData();
        $task->fill($data);

        // 他人のタスクを、作成者から見えない場所へ移せないようにする
        abort_if($task->isDirty('community_id') && $task->user_id !== $request->user()->id, 403);

        if ($completed !== null) {
            $task->setCompleted($completed);
        }
        $task->save();

        return response()->json(['data' => new TaskResource($task->refresh())]);
    }

    public function destroy(Request $request, Task $task): Response
    {
        abort_unless($task->deletableBy($request->user()), 403);
        $task->delete();

        return response()->noContent();
    }

    private function create(User $user, array $data, ?bool $completed): Task
    {
        $task = new Task($data);
        $task->user()->associate($user);
        $task->setCompleted($completed ?? false);
        $task->save();

        // DBが計算する priority と既定値を読み直す
        return $task->refresh();
    }
}
