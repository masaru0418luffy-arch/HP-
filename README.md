# SO DESIGN株式会社 問い合わせ自動検知・通知システム

Instagram（DM・コメント・ストーリーズ返信）とHPお問い合わせフォームを自動検知し、Claude APIで整形したうえで Slack / Chatwork に通知するシステムです。

## システム概要

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Instagram      │     │  SO DESIGN HP    │     │  管理画面       │
│  (Meta Webhook) │     │  お問い合わせ    │     │  (Web)          │
└────────┬────────┘     └────────┬─────────┘     └────────┬────────┘
         │                       │                        │
         └───────────┬───────────┘                        │
                     ▼                                    │
            ┌────────────────┐                          │
            │  Railway       │◄─────────────────────────┘
            │  Node.js API   │   設定・一覧・既読管理
            │  PostgreSQL    │
            └───────┬────────┘
                    │
         ┌──────────┼──────────┐
         ▼          ▼          ▼
   ┌─────────┐ ┌────────┐ ┌──────────┐
   │ Claude  │ │ Slack  │ │ Chatwork │
   │ API     │ │ Webhook│ │ API      │
   └─────────┘ └────────┘ └──────────┘
                    │
                    ▼
            ┌────────────────┐
            │ 石田 豊さん    │
            │ （最終受信者） │
            └────────────────┘
```

### 検知する問い合わせの種類

| 種類 | 検知方法 |
|------|----------|
| Instagram DM | Meta Messaging Webhook `messages` |
| 投稿コメント | Meta Webhook `comments` |
| ストーリーズ返信 | `messages` 内 `story_reply` |
| HPフォーム | `POST /api/contact` |

---

## 1. Metaアプリの作成・Webhook設定

### 1-1. Meta for Developers でアプリを作成

1. [Meta for Developers](https://developers.facebook.com/) にログイン
2. **マイアプリ** → **アプリを作成** → タイプは **ビジネス**
3. アプリ名（例：`SO DESIGN Notify`）を入力して作成
4. ダッシュボードで **Instagram** プロダクトを追加

### 1-2. Instagramビジネスアカウントの接続

1. Meta Business Suite で **SO DESIGN** の Facebookページと Instagram（@so__design__）を連携済みであることを確認
2. アプリ設定 → **Instagram** → **基本設定**
3. Instagramビジネスアカウント ID をメモ（後で `INSTAGRAM_BUSINESS_ACCOUNT_ID` に設定）

### 1-3. Page Access Token の取得

1. [Graph API Explorer](https://developers.facebook.com/tools/explorer/)
2. アプリを選択 → **ユーザートークンを取得**
3. 権限に以下を追加：
   - `instagram_basic`
   - `instagram_manage_messages`
   - `pages_manage_metadata`
   - `pages_read_engagement`
4. **Page Access Token** を生成し、`.env` の `META_PAGE_ACCESS_TOKEN` に設定

### 1-4. Webhook の設定

1. アプリ → **Instagram** → **Webhook**
2. **コールバックURL**：`https://<your-railway-domain>/api/webhook/instagram`
3. **確認トークン**：任意の文字列（`.env` の `META_VERIFY_TOKEN` と同じ値）
4. 購読フィールド：
   - `messages`（DM・ストーリーズ返信）
   - `comments`（投稿コメント）
5. **Webhookを検証** をクリック（サーバーが起動・デプロイ済みである必要があります）

### 1-5. DM（メッセージ）のアクセス許可審査 ※重要

Instagram DM を自動取得するには Meta の **Advanced Access** 審査が必要です。

1. アプリ → **アプリレビュー** → **権限と機能**
2. `instagram_manage_messages` を **Advanced Access** で申請
3. 申請時に以下を準備：
   - スクリーンキャスト（DM受信→通知が届くデモ）
   - 利用目的の説明（「建築事務所への問い合わせを担当者に自動通知する」）
4. 審査通過まで DM 通知は動作しません（コメント・ストーリーズ・HPフォームは利用可能）

> **スクリーンショット推奨箇所**：Webhook設定画面、権限申請画面、審査ステータス画面

---

## 2. Slack Incoming Webhook の取得

1. [Slack API](https://api.slack.com/apps) → **Create New App** → **From scratch**
2. **Incoming Webhooks** を ON
3. **Add New Webhook to Workspace** で通知先チャンネルを選択
4. 表示された URL を管理画面の **Slack Webhook URL** に貼り付け、または `.env` の `SLACK_WEBHOOK_URL` に設定

---

## 3. Chatwork API Token・Room ID の取得

### API Token

1. Chatwork にログイン → 右上アイコン → **サービス連携**
2. **API Token** を発行・コピー

### Room ID

1. 通知先のグループチャットを開く
2. URL の `rid` パラメータ、またはルーム設定から **ルームID** を確認（数字のみ）

管理画面の設定ページ、または `.env` の `CHATWORK_API_TOKEN` / `CHATWORK_ROOM_ID` に設定します。

---

## 4. Railway へのデプロイ

### 4-1. リポジトリの準備

```bash
git init
git add .
git commit -m "Initial commit: SO DESIGN notify system"
# GitHub 等に push
```

### 4-2. Railway プロジェクト作成

1. [Railway](https://railway.app/) にログイン
2. **New Project** → **Deploy from GitHub repo**（または CLI）
3. ルートディレクトリで `package.json` を検出してデプロイ

### 4-3. PostgreSQL の追加

1. プロジェクト → **+ New** → **Database** → **PostgreSQL**
2. 生成された `DATABASE_URL` をアプリの **Variables** に追加（Railway は自動参照可）

### 4-4. 環境変数の設定

Railway の **Variables** に `backend/.env.example` を参考にすべて設定：

| 変数名 | 説明 |
|--------|------|
| `PORT` | Railway が自動設定（通常 3000 不要） |
| `DATABASE_URL` | PostgreSQL 接続文字列 |
| `META_*` | Meta / Instagram 連携 |
| `ANTHROPIC_API_KEY` | Claude API |
| `ADMIN_PASSWORD` | 管理画面ログインパスワード |
| その他 | Slack / Chatwork（初期値、後から管理画面でも変更可） |

### 4-5. 公開URLの確認

1. **Settings** → **Networking** → **Generate Domain**
2. ドメインを Meta Webhook のコールバックURLに使用
3. HPフォームの送信先：`https://<domain>/api/contact`

---

## 5. HPお問い合わせフォームの送信先変更

クライアントサイトのフォームを、本システムのエンドポイントへ POST するよう変更します。

### 送信先URL

```
POST https://<your-railway-domain>/api/contact
Content-Type: application/json
```

### リクエストボディ（JSON）

```json
{
  "name": "山田 太郎",
  "email": "yamada@example.com",
  "message": "新築について相談したいです。"
}
```

### 既存フォームから転送する場合

既存の送信処理のあと、または Zapier / Make 等で上記 URL へ同じ JSON を POST してください。

---

## 6. 管理画面の使い方（石田さん向け）

### URL

```
https://<your-railway-domain>/
```

初回アクセスでログイン画面が表示されます。

### ログイン

- パスワードは kubell 担当者からお渡しします（`ADMIN_PASSWORD` で設定）
- ログイン後、問い合わせ一覧が表示されます

### 主な操作

| 画面 | 操作 |
|------|------|
| ダッシュボード | 問い合わせ一覧・媒体フィルター・既読/未読・DMリンク |
| 設定 | Slack / Chatwork の ON/OFF・Webhook URL・テスト送信 |

### 通知テスト

設定画面の **テスト通知を送信** で、Slack / Chatwork にサンプルメッセージが届くか確認できます。

---

## ローカル開発

```bash
npm install
cp backend/.env.example backend/.env
# .env を編集
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。

---

## ディレクトリ構成

```
├── backend/
│   ├── server.js
│   ├── routes/       contact, webhook, notify, auth, api
│   ├── services/     claude, slack, chatwork
│   └── models/       inquiry
├── frontend/
│   ├── index.html, settings.html, login.html
│   └── assets/
├── package.json
└── README.md
```

---

## サポート

Meta Webhook・DM審査・Railwayデプロイは kubell パートナー担当者が初期設定を行います。  
運用中の不具合は管理画面の **通知エラー** 一覧をご確認ください。
