<?php

return [
    'after_or_equal' => ':attributeは:date以降にしてください。',
    'array' => ':attributeの形式が正しくありません。',
    'between' => [
        'array' => ':attributeは:min〜:max件にしてください。',
        'numeric' => ':attributeは:min〜:maxで指定してください。',
    ],
    'boolean' => ':attributeはtrueかfalseで指定してください。',
    'confirmed' => ':attributeが確認用と一致しません。',
    'date_format' => ':attributeの形式が正しくありません。',
    'email' => ':attributeの形式が正しくありません。',
    'exists' => '選択された:attributeは存在しません。',
    'in' => ':attributeの値が正しくありません。',
    'integer' => ':attributeは整数で指定してください。',
    'list' => ':attributeの形式が正しくありません。',
    'max' => ['string' => ':attributeは:max文字以内で入力してください。'],
    'min' => ['string' => ':attributeは:min文字以上で入力してください。'],
    'prohibits' => ':attributeと:otherは同時に指定できません。',
    'required' => ':attributeは必須です。',
    'required_without' => ':attributeか:valuesのどちらかを指定してください。',
    'string' => ':attributeは文字列で指定してください。',
    'unique' => 'この:attributeはすでに使用されています。',

    'attributes' => [
        'body' => '本文', 'community_id' => 'コミュニティ', 'date' => '日付', 'description' => '説明',
        'due_at' => '締切', 'due_from' => '締切の開始日', 'due_to' => '締切の終了日', 'email' => 'メールアドレス',
        'end_time' => '終了時刻', 'estimated_minutes' => '必要時間', 'from' => '開始日', 'importance' => '重要度',
        'invite_code' => '招待コード', 'is_completed' => '完了状態', 'month' => '月', 'name' => '名前',
        'note_id' => 'メモ', 'password' => 'パスワード', 'q' => '検索語', 'remind_at' => '通知時刻',
        'start_time' => '開始時刻', 'task_id' => 'タスク', 'tasks' => 'タスク', 'text' => '文章',
        'title' => 'タイトル', 'to' => '終了日', 'urgency' => '緊急度',
        'tasks.*' => 'タスク', 'tasks.*.title' => 'タイトル', 'tasks.*.description' => '説明',
        'tasks.*.due_at' => '締切', 'tasks.*.estimated_minutes' => '必要時間', 'tasks.*.urgency' => '緊急度',
        'tasks.*.importance' => '重要度', 'tasks.*.is_completed' => '完了状態', 'tasks.*.remind_at' => '通知時刻',
        'tasks.*.note_id' => 'メモ', 'tasks.*.community_id' => 'コミュニティ',
    ],
];
