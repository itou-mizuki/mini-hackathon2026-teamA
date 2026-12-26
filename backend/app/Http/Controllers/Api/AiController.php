<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Ai\TaskSuggester;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AiController extends Controller
{
    /** 分解案を返すだけで、タスクは登録しない */
    public function suggest(Request $request, TaskSuggester $suggester): JsonResponse
    {
        $data = $request->validate([
            'note_id' => [
                'nullable', 'required_without:text', 'prohibits:text', 'integer',
                Rule::exists('notes', 'id')->where('user_id', $request->user()->id),
            ],
            'text' => ['nullable', 'required_without:note_id', 'string', 'max:10000'],
        ]);

        $text = $data['text'] ?? $request->user()->notes()->findOrFail($data['note_id'])->body;

        return response()->json(['data' => [
            'note_id' => isset($data['note_id']) ? (int) $data['note_id'] : null,
            'suggestions' => $suggester->suggest($text),
        ]]);
    }
}
