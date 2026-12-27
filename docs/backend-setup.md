# バックエンドの環境構築

必要なのは Docker Desktop だけです。PHPやPostgreSQLをPCに入れる必要はありません。

## 起動

Docker Desktopを起動してから、ターミナルで実行します。

```
cd backend
docker compose up -d --build --wait
```

初回は、部品のダウンロードに数分かかります。`.env` の作成、アプリキーの生成、DBのテーブル作成は自動で行われます。

確認: http://localhost:8000/api/health を開き、`{"data":{"status":"ok"}}` と出れば成功です。

## サンプルデータ

```
docker compose exec app php artisan db:seed
```

| メールアドレス | パスワード | 内容 |
|---|---|---|
| demo@example.com | password | タスク、予定、メモあり。コミュニティのオーナー |
| member@example.com | password | 同じコミュニティのメンバー |

手元のPC専用のアカウントです。ローカル環境以外では登録できないようにしてあります。

## 公開リポジトリでの注意

このリポジトリは公開されているため、上のパスワードと `compose.yaml` のDBパスワード（`local-dev-only`）は誰でも見られます。APIとDBは自分のPCからしか接続できない設定（`127.0.0.1`）なので、手元の開発では問題ありません。次の点を守ってください。

- 普段使っているパスワードや、実在の個人情報を登録しない
- `compose.yaml` の `127.0.0.1:` を外さない
- インターネットに公開するときは、この `compose.yaml` とサンプルデータを使わず、別のパスワードを用意する
- APIキーなどの秘密情報は `backend/.env` だけに書く（GitHubには上がらない）

## よく使うコマンド

`backend` フォルダで実行します。

| 目的 | コマンド |
|---|---|
| テスト | `docker compose exec app php artisan test` |
| ログを見る | `docker compose logs -f app` |
| 停止（データは残る） | `docker compose stop` |
| DBの更新 | `docker compose exec app php artisan migrate` |
| コードの整形 | `docker compose exec app ./vendor/bin/pint` |

テストは専用のDB（`app_test`）を使うため、開発中のデータは消えません。

## 設定（backend/.env）

`.env` はコミットしないでください。変更後は `docker compose restart app scheduler` で反映します。

| 項目 | 内容 |
|---|---|
| `FRONTEND_URL` | CORSで許可するURL。既定は `http://localhost:5173`。カンマ区切りで複数可 |
| `AI_DRIVER` | `openai`（`.env.example` の既定）、`none`。`mock` はテスト専用 |
| `AI_API_KEY`、`AI_MODEL` | `openai` のときに必要 |

### AI機能

- `mock`: テスト専用です。外部には何も送信しません
- `openai`: OpenAI互換のAPIを使います。メモの内容が外部サービスに送信され、利用料がかかる場合があります
- `none`: `503` を返します。`openai` でもキーまたはモデルが未設定なら `503` です

## 困ったとき

| 症状 | 対処 |
|---|---|
| ポート8000が使用中 | `backend/.env` に `APP_PORT=8001` を追加し、もう一度起動する |
| ポート54320が使用中 | `backend/.env` に `DB_FORWARD_PORT=54321` を追加し、もう一度起動する |
| 起動に失敗する | `docker compose logs app` の最後のほうを確認する |
| ブラウザでCORSエラーになる | `FRONTEND_URL` を、フロントエンドのURLと完全に一致させる |
