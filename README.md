# CommuteTask

複数のコミュニティのタスクを整理し、空き時間に配置するアプリです。

## ローカル起動

Docker Desktop と Node.js 20.19 以上または 22.12 以上を用意してください。

```sh
cd backend
cp -n .env.example .env
docker compose up -d --build --wait
cd ../frontend
npm ci
npm run dev
```

画面は [http://localhost:5173/](http://localhost:5173/)、API は [health](http://localhost:8000/api/health) で確認できます。

## AI・Google カレンダー

実連携には各サービスの認証情報が必要です。設定方法と再起動手順は [AI・Google の設定](docs/ai-google-setup.md) を参照してください。未設定でも手動タスク管理は利用できます。

秘密情報は Git 管理対象外の `backend/.env` にのみ設定してください。API キーや OAuth クライアントシークレットをコミットしないでください。

## テスト

```sh
cd backend
docker compose exec -T app php artisan test
cd ../frontend
npm test
npm run build
```
