<?php

namespace App\Http\Controllers;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

abstract class Controller
{
    /** @param class-string $resource */
    protected function paginated(Request $request, Builder|Relation $query, string $resource, array $meta = []): JsonResponse
    {
        $request->validate([
            'page' => ['nullable', 'integer', 'between:1,100000'],
            'per_page' => ['nullable', 'integer', 'between:1,100'],
        ]);
        $page = $query->paginate($request->integer('per_page') ?: 20);

        return response()->json([
            'data' => $resource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                ...$meta,
            ],
        ]);
    }

    /** LIKE検索で % と _ を文字として扱う */
    protected function likePattern(string $keyword): string
    {
        return '%'.addcslashes($keyword, '\\%_').'%';
    }
}
