# Google カレンダーと実行予定

## 利用方法

CommuteTask にログインし、カレンダーの「Google カレンダー連携」を開きます。最初に主カレンダーを同期し、連携画面で同期対象を最大8件まで選べます。Google 由来の予定には「G」が付きます。非公開予定のタイトルは「非公開の予定」として保存します。説明、場所、参加者は取得しません。

タスクの登録時は所要時間を入力すると実行候補が表示されます。日時を選んだ場合だけタスクと予定を同時に保存します。登録済みタスクは詳細の「実行時間を決める」から配置できます。カレンダーで「確保する自由時間」として登録した時間は候補から除外されます。「電車内でできる」を選んだタスクには、条件を満たす移動時間を優先表示します。

候補の検索期間は今から最大14日で、通常枠は日本時間の7時〜22時です。明示的に指定した時間には通常枠の制約を適用しません。実行予定は既存の予定形式に合わせて同じ日付内に収めます。Google の終日・日またぎ予定は終了を含まない区間として扱い、繰り返し予定は Google が展開した個別予定を使います。

Google 予定は日本時間の当日から過去35日・将来65日を取得します。通常の自動同期は5分間隔以上で実行し、手動同期は15秒間隔以上です。同期失敗時は最終同期日時と古いデータであることを表示します。選択した Google カレンダーが未同期、失敗、認証切れ、または最終成功から15分を超えた場合、重複を確かめられるまで空き時間の提案と実行予定の確定を停止します。未配置タスクは登録できます。

## API

| メソッドとパス | 用途 |
|---|---|
| `GET /api/google-calendar` | 接続・同期状態、最終同期、選択済みカレンダー |
| `POST /api/google-calendar/start` | 認証済みユーザー用の短命な OAuth state と認可 URL |
| `GET /api/google-calendar/callback` | Google からの受け口。トークンはバックエンドで一時保管 |
| `POST /api/google-calendar/confirm` | 開始したユーザーとタブの証明を確認し、接続を確定 |
| `GET /api/google-calendar/calendars` | 選択可能なカレンダー |
| `PUT /api/google-calendar/calendars` | `calendar_ids` の保存と同期 |
| `POST /api/google-calendar/sync` | 同期。手動時は `force: true` |
| `DELETE /api/google-calendar` | 認証情報と取り込み済み予定の削除、Google 側の失効を試行 |
| `POST /api/schedule/suggestions` | `estimated_minutes`、任意の `due_at`・`on_train`・`event_id` で候補取得 |
| `GET /api/tasks/{task}/schedule` | 自分の実行予定一覧 |
| `PUT /api/tasks/{task}/schedule` | `start_at` の確定。変更時は `event_id` も指定 |
| `DELETE /api/tasks/{task}/schedule/{event}` | 実行予定のみ解除 |

`POST /api/tasks` は任意の `start_at` と再送用の `client_request_id` を受け取ります。重複時は409を返し、タスクと予定をまとめてロールバックします。タスクには任意の `intent`（`want`・`must`）と `on_train` を設定できます。予定の `kind` は `normal`・`train`・`free`。月・日のAPIは、取り込み済みの予定がある場合だけ `external_events` を返します。Google の予定をローカル予定の編集APIへ送ることはできません。

## 開発環境で Google を接続する

1. Google Cloud プロジェクトで Google Calendar API を有効にします。
2. Google Auth Platform の同意画面で利用者を設定します。外部向けアプリをテスト中にする場合は、接続する Google アカウントをテストユーザーに追加します。
3. OAuth クライアントを「ウェブ アプリケーション」として作成し、承認済みリダイレクト URI に `http://localhost:8000/api/google-calendar/callback` を完全一致で追加します。公開環境では HTTPS の URI を登録します。
4. バックエンドのローカル環境変数に `GOOGLE_CALENDAR_CLIENT_ID`、`GOOGLE_CALENDAR_CLIENT_SECRET`、`GOOGLE_CALENDAR_REDIRECT_URI`、`GOOGLE_CALENDAR_FRONTEND_URL` を設定します。後者の既定は `http://localhost:5173/` です。Laravel と Google Cloud で URI を一致させます。
5. バックエンドを再起動してブラウザーで連携します。要求するスコープは `calendar.calendarlist.readonly` と `calendar.events.readonly` です。OAuth トークンは Laravel のアプリキーで暗号化し、サーバー側のみに保存します。

設定の詳細は [WebアプリケーションのOAuth](https://developers.google.com/identity/protocols/oauth2/web-server) と [Calendar APIのスコープ](https://developers.google.com/workspace/calendar/api/auth) を参照してください。
