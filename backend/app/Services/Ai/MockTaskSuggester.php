<?php

namespace App\Services\Ai;

/** 開発用。AIは使わず、改行と句読点で区切るだけ。外部には何も送らない */
class MockTaskSuggester implements TaskSuggester
{
    public function suggest(string $text, ?string $imageDataUrl = null): array
    {
        if ($imageDataUrl !== null) {
            return array_map(fn (string $title) => [
                'title' => $title, 'description' => 'デモ用の候補です。画像は解析していません。',
                'due_at' => null, 'estimated_minutes' => 30, 'urgency' => 3, 'importance' => 3,
            ], ['デモ：課題の内容を確認する', 'デモ：作業結果を確認する']);
        }
        $parts = preg_split('/[\r\n。、]+/u', $text) ?: [];
        $titles = array_filter(array_map(
            fn (string $part) => mb_substr(trim(preg_replace('/^[\s・\-*]+/u', '', $part)), 0, 100),
            $parts,
        ), fn (string $title) => $title !== '');

        return array_map(fn (string $title) => [
            'title' => $title,
            'description' => null,
            'due_at' => null,
            'estimated_minutes' => 30,
            'urgency' => 3,
            'importance' => 3,
        ], array_slice(array_values($titles), 0, self::MAX_SUGGESTIONS));
    }
}
