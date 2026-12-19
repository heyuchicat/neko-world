# Cloudflare Workers AI 中継Worker（無料エンジン用）

GitHub Pages版 Image Studio から、無料の FLUX.2 [klein] 4B
（`@cf/black-forest-labs/flux-2-klein-4b`）を使うための最小中継Worker。
ブラウザから `api.cloudflare.com` はCORSで直接呼べないため、自分のWorkerを1つ置く。
CloudflareのAPIトークンはブラウザにもGitHubにも置かれず、Workers AIバインディング経由で
自分のアカウントの無料枠（毎日10,000 Neurons、UTC 0時リセット）を使う。

## デプロイ（Wrangler）

1. Cloudflareアカウントを作る（無料プランで可。カード登録なしでWorkers AI無料枠が使える）
2. このフォルダで:
   ```
   npx wrangler login
   npx wrangler deploy
   ```
3. （推奨）中継トークンを設定する。未設定だとURLを知る誰でも無料枠を使える:
   ```
   npx wrangler secret put RELAY_TOKEN
   ```
   好きな長い文字列を入れる。
4. デプロイで表示されたURL（例 `https://neko-image-studio-relay.<あなた>.workers.dev`）を、
   Image Studio設定画面の「Cloudflare Worker中継URL」に貼る。
   トークンを設定した場合は「中継トークン」にも同じ値を入れる（このブラウザだけに保存、バックアップに含めない）。
5. 設定画面の「Cloudflare接続テスト」で確認する。

## ダッシュボードだけで作る場合

Workers & Pages → Create Worker → `worker.js` の中身を貼る →
Settings → Bindings で Workers AI バインディング名 `AI` を追加 →
（任意）Settings → Variables and Secrets で `RELAY_TOKEN` をシークレットとして追加 → Deploy。

## 仕様メモ

- `GET /` … ヘルスチェック（`{ok:true, model}`）
- `POST /` … multipart/form-data。`prompt`（必須）、`width`/`height`（256〜1920）、
  任意で `guidance`/`seed`、参照画像 `input_image_0`〜`input_image_3`（最大4枚、各8MBまで）
- 参照画像は512x512未満が必須。Image Studio側で511px以下へ自動縮小して送る
- 応答は `{image: "<base64>"}` JSON、または画像バイナリ
- CORSは既定で `https://heyuchicat.github.io` と localhost のみ許可。
  追加は `ALLOWED_ORIGINS`（カンマ区切り）
- 無料枠を使い切ると429。UTC 0時（日本時間9時）にリセット
