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
                'nullable', 'required_without_all:text,image', 'prohibits:text,image', 'integer',
                Rule::exists('notes', 'id')->where('user_id', $request->user()->id),
            ],
            'text' => ['nullable', 'required_without_all:note_id,image', 'string', 'max:10000'],
            'image' => ['nullable', 'required_without_all:note_id,text', 'prohibits:note_id', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $text = $data['text'] ?? (isset($data['note_id']) ? $request->user()->notes()->findOrFail($data['note_id'])->body : '');
        $image = $request->file('image');
        $imageDataUrl = $image ? 'data:'.$image->getMimeType().';base64,'.base64_encode(file_get_contents($image->getRealPath())) : null;

        return response()->json(['data' => [
            'note_id' => isset($data['note_id']) ? (int) $data['note_id'] : null,
            'suggestions' => $suggester->suggest($text, $imageDataUrl),
        ]]);
    }
}
