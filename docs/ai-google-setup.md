# AI と Google カレンダーのローカル設定

秘密情報は `backend/.env` にのみ設定してください。このファイルは Git の対象外です。

## OpenAI 互換 API

1. [OpenAI Platform](https://platform.openai.com/) にログインし、プロジェクトの API Keys で「Create new secret key」を選びます。
2. [API billing](https://platform.openai.com/settings/organization/billing/overview) で利用可能な課金設定を確認します。Codex・ChatGPT の利用料金とは別です。
3. `backend/.env` の `AI_DRIVER=openai`、`AI_BASE_URL=https://api.openai.com/v1`、`AI_API_KEY`、`AI_MODEL` を設定します。モデルは Chat Completions と JSON モードに対応する利用可能なものを選びます。
4. `backend` で `docker compose restart app scheduler` を実行し、メモから分解案を取得してください。入力文は設定した API に送信されます。

キーや秘密情報はチャットや GitHub に貼り付けないでください。未設定時は AI が 503 を返し、手動登録は利用できます。

## Google カレンダー

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを選び、API とサービスから Google Calendar API を有効化します。
2. Google Auth Platform で同意画面を設定します。テスト運用時は利用するアカウントをテストユーザーに追加します。
3. 「クライアントを作成」でウェブアプリケーションを選び、承認済みリダイレクト URI に `http://localhost:8000/api/google-calendar/callback` を登録します。
4. `backend/.env` に `GOOGLE_CALENDAR_CLIENT_ID`、`GOOGLE_CALENDAR_CLIENT_SECRET`、`GOOGLE_CALENDAR_REDIRECT_URI`、`GOOGLE_CALENDAR_FRONTEND_URL` を設定します。後二者は `.env.example` の既定値を使用できます。
5. `backend` で `docker compose restart app scheduler` を実行し、アプリの Google カレンダー連携から認証します。実予定の表示と候補時間を確認してください。

詳細は [予定配置の仕様](calendar-scheduling.md) と [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) を参照してください。
