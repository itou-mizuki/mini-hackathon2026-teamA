# Focus フロントエンド

React、Vite、JavaScript、Tailwind CSS を使用した画面の試作です。

## 起動

Node.js 20.19+ または 22.12+ を使用します。

```sh
cd frontend
npm ci
npm run dev
```

表示された URL を開いてください。成果物の確認には `npm run build` と `npm run preview` を使用します。

## 構成

- `src/main.jsx` 画面、ナビゲーション、編集操作
- `src/mock.js` 初期モックデータ
- `src/icons.jsx` SVG アイコン
- `src/style.css` レスポンシブスタイル

既定はモックモードです。画面上の「接続モード」から API 接続に切り替えられます。モックの操作結果はブラウザーの localStorage に保存されます。分解案は画面確認用の固定モックです。

API の既定の接続先は `http://localhost:8000/api` です。変更する場合は Vite 起動時に `VITE_API_BASE_URL` を指定してください。初期モードは `VITE_DATA_MODE` に `mock` または `api` を指定できます。画面で選択したモードはブラウザーに保存されます。API のトークンは同じタブの sessionStorage に保存され、ログアウト時に削除されます。

進捗は [progress.md](./progress.md) を参照してください。
