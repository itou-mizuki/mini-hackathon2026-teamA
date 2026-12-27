# CommuteTask

複数のコミュニティに所属する人が、メモをタスクに整理し、優先順位を決め、空き時間に配置するアプリです。大学・サークル・仕事などの予定を両立したい学生を主な対象としています。

コンセプトは **「ユーザーは一度しか入力しない」** です。メモの内容をタスクに引き継ぎ、必要に応じてAIで分解します。タスクの実行予定は本人が選びます。

## 採点者向けクイックスタート

**A. 簡単起動モード（推奨）** は外部APIの認証情報が不要です。Laravel・PostgreSQLを起動するため、手動のコミュニティ、メモ、タスク、予定、空き時間の候補、順位、完了操作を評価できます。実AI分解とGoogle予定の取得は使えません。初回の依存関係ダウンロードにはインターネット接続が必要です。

**B. 完全機能モード** はAと同じ手順で起動後、後述のOpenAI・Google OAuth設定を追加します。どちらも認証情報は各自のPCだけに保存します。

### 必要な環境

- Git、Docker Desktop（起動済み、Docker Compose v2の `--wait` 対応版）
- Node.js 20.19以上の20系、または22.12以上の22系と付属のnpm
- ブラウザー。PHP・Composer・PostgreSQLのPCへの個別インストールは不要です。Docker内でPHP 8.3、PostgreSQL 17、Composerを使用します。

### A. 初回セットアップ

以下はターミナル（WindowsではPowerShell）で順番に実行してください。

1. GitHubから対象ブランチを取得し、リポジトリに移動します。

```sh
git clone --branch feature/integration https://github.com/itou-mizuki/mini-hackathon2026-teamA.git
cd mini-hackathon2026-teamA
git switch feature/integration
cd backend
```

2. 環境変数のひな形をコピーします。既存の `.env` がある場合は上書きせず、そのまま次に進んでください。

Mac（bash / zsh）

```sh
cp -n .env.example .env
```

Windows（PowerShell）

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

3. Docker Desktopを起動してから、同じ `backend` ディレクトリで実行します。

```sh
docker compose up -d --build --wait
docker compose ps
```

起動スクリプトがComposer依存関係のインストール、APP_KEY生成（未設定時）、DBマイグレーションを行います。DBは新規のDockerボリュームに作成されます。マイグレーションを再実行する場合は次を使用します。

```sh
docker compose exec app php artisan migrate
```

任意でサンプルデータを投入できます。ローカル専用のデモアカウント `demo@example.com`、パスワード `password` が作成されます。新規登録して使う場合は不要です。

```sh
docker compose exec app php artisan db:seed
```

4. フロントエンドを起動します。Dockerのコマンドを実行したターミナルはそのままで構いません。

```sh
cd ../frontend
npm ci
npm run dev
```

5. [http://localhost:5173/](http://localhost:5173/) を開き、「新規登録はこちら」からアカウントを作成するか、デモデータ投入時は上記アカウントでログインします。Viteを停止するときは Ctrl+C を押します。

アクセス先

- フロントエンド [http://localhost:5173/](http://localhost:5173/)
- APIベース [http://localhost:8000/api](http://localhost:8000/api)（操作APIはログインが必要です）
- ヘルスチェック [http://localhost:8000/api/health](http://localhost:8000/api/health)

停止するときは `backend` で `docker compose stop` を実行します。停止してもDBのボリュームは残ります。

### 外部APIなしのAI表示を試す場合

既定の `AI_DRIVER=none` では実APIのAI分解は利用できません。固定の候補だけを画面で確認したい場合は、フロントエンドの開発用モックを別途起動できます。これはブラウザーの保存領域を使い、Laravel・PostgreSQLとは同期しません。固定候補を返すため実際のAI分解やサーバー側の空き時間判定、Google連携は評価できません。

`frontend` でViteを停止してから実行します。

Mac

```sh
VITE_ENABLE_MOCK_MODE=true VITE_DATA_MODE=mock npm run dev
```

Windows（PowerShell）

```powershell
$env:VITE_ENABLE_MOCK_MODE="true"
$env:VITE_DATA_MODE="mock"
npm run dev
```

接続モードの選択が以前ブラウザーに保存されている場合は「モック」を選択します。通常のAPI接続に戻すにはモック用の環境変数を外して再起動します。PowerShellでは `Remove-Item Env:VITE_ENABLE_MOCK_MODE, Env:VITE_DATA_MODE` を実行してください。

## 主な機能と技術

- 今日のタイムライン、月・日カレンダー、手動の予定登録
- コミュニティの作成・招待、コミュニティ別と個人のタスク表示
- メモからのタスク化、AIによる分解案、タスクの編集・完了・削除
- 緊急度と重要度による順位、所要時間と締切、空き時間への実行予定の配置
- Googleカレンダーの読み取り同期と空き時間判定、通知

HTML、React、JavaScript、Tailwind CSS、Vite、Laravel、PHP、PostgreSQL、Docker Composeを使用しています。

## 採点時の操作

1. 「その他の機能」→「コミュニティ」で追加ボタンを押し、名前を入力して保存します。
2. 「メモ」で追加ボタンを押し、本文を入力して保存します。
3. メモの「タスク化」を押します。タイトルと本文を引き継いだ画面でコミュニティなどを選び、タスクを登録します。「保存してタスク化」も利用できます。
4. BでOpenAIを設定した場合は、タスク追加の「スクショから」で課題画像を選び、「分解案を取得」を押します。文章の入力は不要です。JPEG・PNG・WebPに対応し、上限は5MBです。「メモから」では保存済みメモを選択できます。候補を確認・編集し、必要な案を選んで登録します。Aでは手動のタスク化を使用できます。
5. タスク編集画面で締切、見積時間、重要度を設定します。緊急度は締切と現在時刻から算出され、順位に反映されます。
6. 「タスク」で順位とコミュニティ別表示を確認します。順位調整ボタンから手動調整や自動順位への復帰もできます。
7. タスクを開き、所要時間を設定して「実行時間を決める」を選びます。候補または日時を選び、実行予定を登録します。「今日」や「カレンダー」で反映を確認します。
8. タスク詳細または実行予定から「タスクを始める」を選び、完了操作を行います。「完了済みを見る」で確認できます。

## B. 完全機能モード

### OpenAI API

1. [OpenAI Platform の API Keys](https://platform.openai.com/api-keys) でプロジェクトのキーを作成します。必要に応じて [APIの課金設定](https://platform.openai.com/settings/organization/billing/overview) を行います。ChatGPTの契約とAPIの利用料金は別です。
2. `backend/.env` をエディターで開き、既存の行を次の値に変更します。キーは自分のものをローカルで入力してください。

```dotenv
AI_DRIVER=openai
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=ここに自分のAPIキー
AI_MODEL=gpt-4o-mini
```

`gpt-4o-mini` は画像入力に対応します。設定後は `backend` で `docker compose restart app scheduler` を実行し、スクショまたはメモから分解案を取得します。入力文と選択画像は設定したAIサービスに送信されます。画像はタスク案の生成時に使用し、アプリには永続保存しません。画像アップロード設定を反映するには `docker compose up -d --build --wait` で再ビルドしてください。

`AI_DRIVER=none` はAIを無効にし、手動管理は利用できます。バックエンドの `mock` は自動テスト専用です。画面用の固定候補は前述のフロントエンドモックで確認できます。
フロントエンドモックでは画像を選択できますが、画像認識は行わず固定候補を表示します。

### Googleカレンダー

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成し、Google Calendar APIを有効化します。
2. Google Auth PlatformでOAuth同意画面を設定します。外部向けのテスト公開の場合は「対象」から利用するGoogleアカウントをテストユーザーに追加します。
3. OAuthクライアントを「ウェブアプリケーション」として作成し、承認済みリダイレクトURIに `http://localhost:8000/api/google-calendar/callback` を正確に登録します。
4. `backend/.env` の該当行を設定します。

```dotenv
GOOGLE_CALENDAR_CLIENT_ID=ここにクライアントID
GOOGLE_CALENDAR_CLIENT_SECRET=ここにクライアントシークレット
GOOGLE_CALENDAR_REDIRECT_URI=http://localhost:8000/api/google-calendar/callback
GOOGLE_CALENDAR_FRONTEND_URL=http://localhost:5173/
```

5. `backend` で `docker compose restart app scheduler` を実行します。アプリの「カレンダー」→「Google カレンダー連携」→「Google と連携する」から同意し、同じタブで戻ります。連携画面で状態を確認し、必要ならカレンダーを選んで同期します。

予定は読み取り専用で取得し、今日・カレンダー表示と空き時間判定に使用します。連携しなくても手動予定とタスク管理は利用できます。OAuthは各自のCloudプロジェクトで設定してください。テスト公開のアプリでは登録済みテストユーザーのみ認証できます。

## テストとビルド

リポジトリ直下から実行します。Dockerが起動している必要があります。

```sh
cd backend
docker compose exec app php artisan test
cd ../frontend
npm test
npm run build
```

Laravelテストは分離した `app_test` DBを使用します。初回DB作成時にComposeの初期化SQLで作成されます。既存ボリュームのDBを削除せず、未作成の場合は管理者に確認してください。

## トラブルシューティング

- **Dockerが起動しない**　Docker Desktopを起動し、`docker info` と `docker compose version` を確認します。
- **DBに接続できない**　`backend` で `docker compose ps` と `docker compose logs db` を確認します。Compose内のDB接続先は `db:5432` です。既存DBの初期化・削除は行わないでください。
- **ポート競合**　8000、5173、54320を使用します。既存サービスの停止可否を確認してください。APIポートを変える場合はComposeの `APP_PORT`、フロントの `VITE_API_BASE_URL`、OAuthのURIも合わせて変更が必要です。DBの公開ポートは `DB_FORWARD_PORT` で変更できます。Viteの表示URLが変わった場合は `FRONTEND_URL` とGoogle側の設定も見直してください。
- **APIに接続できない**　ヘルスチェック、`docker compose ps`、`docker compose logs app` を確認します。フロントの既定接続先は `http://localhost:8000/api` です。
- **OpenAIの401・429**　401ではキーとプロジェクトを、429では課金・利用枠・レート制限を確認します。キーはログやチャットに貼らないでください。
- **Google認証に失敗する**　Calendar APIの有効化、テストユーザー、クライアントIDとシークレット、同じタブでの認証を確認します。
- **redirect_uri_mismatch**　Cloud Consoleと `GOOGLE_CALENDAR_REDIRECT_URI` のスキーム・ホスト・ポート・パスが完全一致するか確認し、設定変更後はappとschedulerを再起動します。

## 制約と注意

- `backend/.env` はGit管理対象外です。APIキー、OAuthシークレット、個人の予定をリポジトリに追加しないでください。
- この構成はローカル評価用です。Google OAuthの外部テスト公開にはテストユーザー登録が必要です。
- 実AIとGoogle同期にはそれぞれの外部サービス設定が必要です。スクリーンショットからの入力は画像プレビューと端末でコピーした文字の貼り付けを利用します。画像の自動文字認識は実装していません。
- 設計・APIの詳細は [予定配置の仕様](docs/calendar-scheduling.md)、[API仕様](docs/api.md)、[外部サービス設定](docs/ai-google-setup.md) を参照してください。
