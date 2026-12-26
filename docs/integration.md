# 統合開発ガイド

## 現在の構成

`feature/integration` を統合開発用ブランチとする。frontend と backend の履歴を保持して取り込んでいる。main、develop、既存 feature ブランチへの変更やマージは行っていない。

React / Vite / Tailwind CSS の画面と Laravel 13 / PostgreSQL の REST API を同じリポジトリで開発する。認証、タスク、予定、カレンダー、メモ、コミュニティ、通知、タスク分解案に対応している。API の契約は [API仕様](./api.md) を参照する。

## 起動

Docker Desktop を起動した状態でリポジトリのルートから実行する。

```sh
cd backend
docker compose up -d --build --wait
docker compose exec app php artisan db:seed
cd ../frontend
npm install
npm run dev
```

- 画面 [http://localhost:5173](http://localhost:5173)
- ヘルス [http://localhost:8000/api/health](http://localhost:8000/api/health)
- 画面の接続モードで API接続を選ぶ。既定の CORS 許可先は `http://localhost:5173`。
- API の接続先は `VITE_API_BASE_URL` で指定できる。初期モードは `VITE_DATA_MODE` で指定できる。ブラウザーでの選択が保存されている場合はそちらが優先される。
- ローカル設定は各ディレクトリの無視対象の環境ファイルに置く。秘密情報をコミットしない。
- 停止は backend ディレクトリで `docker compose stop`。ボリュームは保持する。

## 統合時の修正

Laravel の開発 HTTP サーバーがコンテナの DB 環境変数を引き継がず、ホスト用アドレスに接続していた。起動時に `serve --no-reload` を使用して Compose の設定を保持するよう修正した。環境変数変更時はコンテナを再作成して反映する。

## テスト結果

- Laravel 既存テスト 38件成功、0件失敗、330 assertions。専用の `app_test` DB を使用。
- フロント既存テスト 1件成功、0件失敗。Vite ビルド成功。
- 実 API スモーク 12項目成功、0件失敗。登録、認証、タスク CRUD・優先度、通知、メモからのタスク化、AI案と一括登録、予定・カレンダー、コミュニティを確認。
- ブラウザーで API ログイン、実データの表示、カレンダー、メモ、コミュニティ、通知、再読み込み後の保持を確認。
- health は HTTP 200、CORS のプリフライトは HTTP 204。

再検証は `backend` で `docker compose exec -T app php artisan test`、`frontend` で `npm test` と `npm run build` を実行する。実 API の追加検証にはルートから `node frontend/tests/integration-smoke.mjs` を実行する。通知の定期処理を待つため最大90秒程度かかる。テスト用の合成ユーザー2件は API に削除機能がないためローカル DB に残る。

## 既知の制約と今後の課題

- AI はバックエンドの開発用モック。外部 AI サービスの選定・接続は未実施。
- 本番向けの配備、監視、セキュリティ評価は未実施。開発用サンプルを公開環境で使用しない。
- 開発サーバーの health は API プロセスの稼働確認であり、認証や DB の正常性は別途確認する。
- 次は統合環境で画面ごとの回帰テストを拡充し、権限差や通信失敗時の表示を継続確認する。
