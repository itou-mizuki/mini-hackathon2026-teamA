<?php

return [
    // none: 無効（503を返す） / mock: 外部通信なしの簡易分割 / openai: OpenAI互換API
    'driver' => env('AI_DRIVER', 'none'),
    'base_url' => env('AI_BASE_URL', 'https://api.openai.com/v1'),
    'api_key' => env('AI_API_KEY'),
    'model' => env('AI_MODEL'),
    'timeout' => (int) env('AI_TIMEOUT', 30),
];
