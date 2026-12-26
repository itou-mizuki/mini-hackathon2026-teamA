<?php

namespace App\Services\Ai;

class DisabledTaskSuggester implements TaskSuggester
{
    public function suggest(string $text): array
    {
        throw new AiUnavailableException('AIが設定されていません。');
    }
}
