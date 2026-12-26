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

API 接続は未実装です。操作結果はブラウザーの localStorage に保存されます。初期データに戻すには開発者ツールから `focus-workspace-v1` を削除してください。分解案は画面確認用の固定モックです。

進捗は [progress.md](./progress.md) を参照してください。
