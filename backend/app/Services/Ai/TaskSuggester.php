<?php

namespace App\Services\Ai;

interface TaskSuggester
{
    public const MAX_SUGGESTIONS = 10;

    /**
     * @return list<array{title: string, description: ?string, due_at: ?string, estimated_minutes: ?int, urgency: int, importance: int}>
     *
     * @throws AiUnavailableException
     */
    public function suggest(string $text, ?string $imageDataUrl = null): array;
}
