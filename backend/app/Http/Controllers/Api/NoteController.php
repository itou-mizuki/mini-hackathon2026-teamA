<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\NoteResource;
use App\Models\Note;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class NoteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $q = $request->validate(['q' => ['nullable', 'string', 'max:100']])['q'] ?? null;
        $query = $request->user()->notes()->withCount('tasks')
            ->orderByDesc('updated_at')->orderByDesc('id');
        if ($q !== null) {
            $like = $this->likePattern($q);
            $query->where(fn ($w) => $w->whereLike('title', $like)->orWhereLike('body', $like));
        }

        return $this->paginated($request, $query, NoteResource::class);
    }

    public function store(Request $request): JsonResponse
    {
        $note = $request->user()->notes()->create($this->validated($request, 'required'));

        return $this->respond($note, 201);
    }

    public function show(Note $note): JsonResponse
    {
        return $this->respond($note);
    }

    public function update(Request $request, Note $note): JsonResponse
    {
        $note->update($this->validated($request, 'sometimes'));

        return $this->respond($note);
    }

    public function destroy(Note $note): Response
    {
        $note->delete();

        return response()->noContent();
    }

    private function validated(Request $request, string $presence): array
    {
        return $request->validate([
            'title' => ['nullable', 'string', 'max:100'],
            'body' => [$presence, 'required', 'string', 'max:10000'],
        ]);
    }

    private function respond(Note $note, int $status = 200): JsonResponse
    {
        return response()->json(['data' => new NoteResource($note->loadCount('tasks'))], $status);
    }
}
