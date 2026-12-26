# API仕様書

タスク・スケジュール管理アプリのREST API仕様です。フロントエンドはこの文書を基準に実装してください。

- 状態: **開発中**。この文書のAPIは一通り動作しますが、フロントエンドとの連携を通じて変わる可能性があります
- 起動方法: [backend-setup.md](backend-setup.md)
- 変更した場合は、末尾の「変更履歴」に記録します

## 1. 共通仕様

| 項目 | 内容 |
|---|---|
| ベースURL（ローカル） | `http://localhost:8000/api` |
| 形式 | JSON（UTF-8）、キーは `snake_case` |
| 必須ヘッダー | `Accept: application/json`、本文があるときは `Content-Type: application/json` |
| 認証 | `Authorization: Bearer <token>`（Laravel Sanctum） |
| ID | 整数 |
| 日時（`*_at`） | ISO 8601、オフセット付き。例: `2026-12-27T18:00:00+09:00` |
| 日付（`date`） | `YYYY-MM-DD`（日本時間） |
| 時刻（`*_time`） | `HH:MM`、24時間表記（日本時間） |

`POST /register`、`POST /login`、`GET /health` 以外は認証が必要です。

### 成功レスポンス

単体は `data` にオブジェクト、一覧は `data` に配列が入ります。

```json
{ "data": { "id": 1 } }
```

「ページあり」と書いた一覧には `meta` が付きます。`page`（既定 1）と `per_page`（既定 20、最大 100）を指定できます。

```json
{
  "data": [],
  "meta": { "current_page": 1, "last_page": 1, "per_page": 20, "total": 0 }
}
```

`204` のレスポンスには本文がありません。

### エラーレスポンス

```json
{
  "message": "入力内容に誤りがあります。",
  "errors": { "title": ["タイトルは必須です。"] }
}
```

`errors` が付くのは `422` のときだけです。

| コード | 意味 |
|---|---|
| 401 | 未ログイン、またはトークンが無効 |
| 403 | 閲覧はできるが、その操作の権限がない |
| 404 | 存在しない、または閲覧権限がない |
| 409 | 状態の競合（参加済みのコミュニティに参加するなど） |
| 422 | 入力エラー |
| 429 | リクエストが多すぎる |
| 503 | AI機能を利用できない |

### 更新（PATCH）

送った項目だけを更新します。任意項目に `null` を送ると値を消せます。

## 2. エンドポイント一覧

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/health` | 稼働確認 |
| POST | `/register` | ユーザー登録 |
| POST | `/login` | ログイン |
| POST | `/logout` | ログアウト |
| GET | `/me` | ログイン中のユーザー |
| GET / POST | `/tasks` | タスクの一覧 / 登録 |
| POST | `/tasks/bulk` | タスクの一括登録 |
| GET / PATCH / DELETE | `/tasks/{id}` | タスクの詳細 / 編集 / 削除 |
| GET / POST | `/events` | 予定の一覧 / 登録 |
| GET / PATCH / DELETE | `/events/{id}` | 予定の詳細 / 編集 / 削除 |
| GET | `/calendar/month` | 月間カレンダー |
| GET | `/calendar/day` | 日別スケジュール |
| GET / POST | `/notes` | メモの一覧 / 作成 |
| GET / PATCH / DELETE | `/notes/{id}` | メモの詳細 / 編集 / 削除 |
| POST | `/ai/task-suggestions` | AIによるタスク分解案（保存しない） |
| GET / POST | `/communities` | コミュニティの一覧 / 作成 |
| GET / PATCH / DELETE | `/communities/{id}` | コミュニティの詳細 / 編集 / 削除 |
| POST | `/communities/join` | 招待コードで参加 |
| DELETE | `/communities/{id}/members/{user_id}` | 退会 / メンバーの削除 |
| GET | `/notifications` | 通知の一覧 |
| PATCH | `/notifications/{id}/read` | 通知を既読にする |
| POST | `/notifications/read-all` | すべて既読にする |

`GET /health` は `{ "data": { "status": "ok" } }` を返します。

## 3. 認証

### POST /register → 201

| 項目 | 型 | 必須 | 条件 |
|---|---|---|---|
| name | string | ○ | 50文字以内 |
| email | string | ○ | メール形式、未登録のもの |
| password | string | ○ | 8〜72文字 |
| password_confirmation | string | ○ | `password` と一致 |

```json
{
  "data": {
    "token": "<token>",
    "user": { "id": 1, "name": "山田", "email": "yamada@example.com" }
  }
}
```

### POST /login → 200

`email` と `password` を送ります。レスポンスは `/register` と同じ形です。認証に失敗すると `422` で、`errors.email` に理由が入ります。

`/register` と `/login` は合わせて1分に10回までです（超えると `429`）。トークンの有効期間は30日で、切れると `401` になります。

### POST /logout → 204

使用中のトークンを無効にします。

### GET /me → 200

```json
{ "data": { "id": 1, "name": "山田", "email": "yamada@example.com" } }
```

## 4. タスク

### Taskオブジェクト

```json
{
  "id": 10,
  "title": "企画書を提出する",
  "description": "PDFにして送る",
  "due_at": "2026-12-28T18:00:00+09:00",
  "estimated_minutes": 60,
  "urgency": 5,
  "importance": 4,
  "priority": 20,
  "is_completed": false,
  "completed_at": null,
  "remind_at": "2026-12-28T09:00:00+09:00",
  "note_id": 3,
  "community": { "id": 2, "name": "開発チーム" },
  "created_by": { "id": 1, "name": "山田" },
  "created_at": "2026-12-27T10:00:00+09:00",
  "updated_at": "2026-12-27T10:00:00+09:00"
}
```

**優先度**: `priority = urgency × importance`（1〜25、大きいほど優先）。サーバーが計算するため、送信しても無視されます。

### 入力項目（POST /tasks、PATCH /tasks/{id}）

| 項目 | 型 | 登録時必須 | 条件 / 既定値 |
|---|---|---|---|
| title | string | ○ | 100文字以内 |
| description | string \| null | | 2000文字以内 |
| due_at | datetime \| null | | |
| estimated_minutes | integer \| null | | 1〜1440 |
| urgency | integer | | 1〜5、既定 3 |
| importance | integer | | 1〜5、既定 3 |
| is_completed | boolean | | 既定 false。`completed_at` は自動で設定 |
| remind_at | datetime \| null | | この時刻に通知を作成 |
| note_id | integer \| null | | 自分のメモのみ |
| community_id | integer \| null | | 参加中のコミュニティのみ。`null` は個人タスク |

入力は `community_id`、レスポンスは `community` オブジェクト（個人タスクは `null`）です。

### GET /tasks → 200（ページあり）

自分の個人タスクと、参加中のコミュニティのタスクを返します。

| クエリ | 値 |
|---|---|
| status | `open`（未完了、既定）/ `completed` / `all` |
| sort | `priority`（既定）/ `due_at` / `created_at` |
| community_id | 指定したコミュニティのみ |
| personal | `1` で個人タスクのみ |
| note_id | 指定したメモから作ったタスクのみ |
| due_from, due_to | 締切の範囲（日付、両端を含む） |
| q | タイトルと説明の部分一致 |

- `priority`: 優先度の高い順。同じ場合は締切の早い順、締切なしは最後
- `due_at`: 締切の早い順。締切なしは最後
- `created_at`: 新しい順

「今やるべきこと」は `GET /tasks?status=open&sort=priority&per_page=3` で取得できます。

### POST /tasks → 201 / GET /tasks/{id} → 200 / PATCH /tasks/{id} → 200

Taskオブジェクトを返します。完了の切り替えは `PATCH` で `{"is_completed": true}` を送ります。

`community_id` を変更できるのは、タスクの作成者だけです（それ以外は `403`）。

### DELETE /tasks/{id} → 204

タスクに紐づく予定は残り、予定の `task_id` が `null` になります。

### POST /tasks/bulk → 201

AIの分解案やメモから、確認済みのタスクをまとめて登録します。1〜20件。1件でも入力エラーがあれば、すべて登録されません。

```json
{
  "tasks": [
    { "title": "構成を決める", "urgency": 4, "importance": 4, "note_id": 3 },
    { "title": "下書きを書く", "estimated_minutes": 90, "note_id": 3 }
  ]
}
```

レスポンスの `data` はTaskの配列です。エラーのキーは `tasks.0.title` の形になります。

## 5. 予定

予定は本人だけが閲覧できます。

### Eventオブジェクト

```json
{
  "id": 5,
  "title": "打ち合わせ",
  "date": "2026-12-28",
  "start_time": "10:00",
  "end_time": "11:30",
  "task_id": null,
  "created_at": "2026-12-27T10:00:00+09:00",
  "updated_at": "2026-12-27T10:00:00+09:00"
}
```

### 入力項目（POST /events、PATCH /events/{id}）

| 項目 | 型 | 登録時必須 | 条件 |
|---|---|---|---|
| title | string | ○ | 100文字以内 |
| date | date | ○ | |
| start_time | time | ○ | |
| end_time | time | ○ | `start_time` より後 |
| task_id | integer \| null | | 閲覧できるタスクのみ。タスクの作業時間を確保するときに使う |

- 日をまたぐ予定は、日ごとに分けて登録してください（終了は最大 `23:59`）
- 時間の重なる予定も登録できます

### GET /events → 200

`from` と `to`（日付、必須、両端を含む、最大 62日間）を指定します。日付・開始時刻の順で返します。

### POST /events → 201 / GET /events/{id} → 200 / PATCH /events/{id} → 200 / DELETE /events/{id} → 204

## 6. カレンダー

### GET /calendar/month?month=2026-12 → 200

指定した月のすべての日を返します。`tasks` は締切がその日のタスクで、完了済みも含みます。

```json
{
  "data": {
    "month": "2026-12",
    "days": [
      { "date": "2026-12-01", "events": [], "tasks": [] }
    ]
  }
}
```

### GET /calendar/day?date=2026-12-28 → 200

```json
{
  "data": { "date": "2026-12-28", "events": [], "tasks": [] }
}
```

`events` はEventの配列（開始時刻順）、`tasks` はTaskの配列（優先度順）です。時間単位の表示には `start_time` と `end_time` を使います。

## 7. メモ

メモは本人だけが閲覧できます。

### Noteオブジェクト

```json
{
  "id": 3,
  "title": "企画のアイデア",
  "body": "構成を決めて、来週までに下書き",
  "tasks_count": 2,
  "created_at": "2026-12-27T10:00:00+09:00",
  "updated_at": "2026-12-27T10:00:00+09:00"
}
```

| 項目 | 型 | 作成時必須 | 条件 |
|---|---|---|---|
| title | string \| null | | 100文字以内 |
| body | string | ○ | 10000文字以内 |

- `GET /notes` → 200（ページあり）。更新の新しい順。`q` で部分一致検索
- `POST /notes` → 201、`GET /notes/{id}` → 200、`PATCH /notes/{id}` → 200
- `DELETE /notes/{id}` → 204。作成済みのタスクは残り、`note_id` が `null` になります

**メモからのタスク化**: `POST /tasks` または `POST /tasks/bulk` に `note_id` を付けて登録します。メモは残ります。

## 8. AIによるタスク分解

### POST /ai/task-suggestions → 200

**このAPIはタスクを登録しません。** 返るのは案だけです。

| 項目 | 型 | 条件 |
|---|---|---|
| note_id | integer | `note_id` と `text` のどちらか一方が必須 |
| text | string | 10000文字以内 |

```json
{
  "data": {
    "note_id": 3,
    "suggestions": [
      {
        "title": "構成を決める",
        "description": null,
        "due_at": null,
        "estimated_minutes": 30,
        "urgency": 4,
        "importance": 4
      }
    ]
  }
}
```

画面の流れ:

1. このAPIで案を取得する
2. ユーザーが案を確認・編集し、登録するものを選ぶ
3. `POST /tasks/bulk` で登録する（メモが元なら `note_id` を付ける）

- 案は最大 10件。案がなければ `suggestions` は空配列です
- `503` のときは、手入力でのタスク登録に案内してください
- 応答に時間がかかるため、読み込み中の表示が必要です
- 回数制限: 1ユーザーあたり 1分に10回

## 9. コミュニティ

### Communityオブジェクト

```json
{
  "id": 2,
  "name": "開発チーム",
  "description": null,
  "role": "owner",
  "members_count": 3,
  "invite_code": "AB12CD34",
  "created_at": "2026-12-27T10:00:00+09:00",
  "updated_at": "2026-12-27T10:00:00+09:00"
}
```

`role` はログイン中のユーザーの役割で、`owner` または `member` です。`invite_code` は `owner` 以外には `null` を返します。

| 操作 | owner | member |
|---|---|---|
| コミュニティとタスクの閲覧 | ○ | ○ |
| タスクの登録・編集・完了 | ○ | ○ |
| タスクの削除 | ○ | 自分が作成したもののみ |
| コミュニティの編集・削除 | ○ | × |
| メンバーの削除 | ○ | 自分の退会のみ |

- `GET /communities` → 200。参加中のものをすべて返します
- `POST /communities` → 201。`name`（必須、50文字以内）、`description`（500文字以内）。作成者が `owner` になります
- `GET /communities/{id}` → 200。上記に `members`（`[{ "id": 1, "name": "山田", "role": "owner" }]`）が加わります
- `PATCH /communities/{id}` → 200
- `DELETE /communities/{id}` → 204。所属タスクは削除されず、作成者の個人タスクになります
- `POST /communities/join` → 200。`{"invite_code": "AB12CD34"}` を送ります。参加済みは `409`、コードが無効なら `422`
- `DELETE /communities/{id}/members/{user_id}` → 204。`owner` 自身は退会できません（`409`）

## 10. 通知

タスクの `remind_at` を過ぎると、タスクの作成者に通知が作られます。完了済みのタスクの通知は作られません。アプリ内通知のみで、プッシュ通知とメールは対象外です。

```json
{
  "id": 7,
  "type": "task_reminder",
  "message": "「企画書を提出する」の時間です",
  "task_id": 10,
  "read_at": null,
  "created_at": "2026-12-28T09:00:00+09:00"
}
```

- `GET /notifications` → 200（ページあり）。新しい順。`unread=1` で未読のみ。`meta.unread_count` に未読件数が入ります
- `PATCH /notifications/{id}/read` → 200。通知オブジェクトを返します
- `POST /notifications/read-all` → 204

通知の作成は1分ごとです。フロントエンドは60秒程度の間隔で取得してください。

## 11. 要確認事項

次の点は仮の仕様です。変更がある場合は早めに知らせてください。

1. **コミュニティ**: 複数人がタスクを共有するグループとした（個人用の分類ではない）
2. **やりたいことの通知**: タスクに `remind_at` を設定し、その時刻にアプリ内で知らせる形とした
3. **緊急度・重要度**: それぞれ5段階とした
4. **AI**: 使用するサービスは未定。外部サービスを使う場合、メモの内容がそのサービスに送信される
5. **フロントエンドのURL**: CORSの設定に必要。仮に `http://localhost:5173` とする

## 12. 変更履歴

| 日付 | 内容 |
|---|---|
| 2026-12-27 | 初版 |
| 2026-12-27 | バックエンド実装に合わせて追記: `/health` の応答、パスワードの上限、ログインの回数制限とトークンの期限、`community_id` を変更できる人 |
