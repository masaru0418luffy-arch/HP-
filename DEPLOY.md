# 本番デプロイ手順（SO DESIGN 問い合わせ通知システム）

Chatwork テスト通知が成功したら、以下の順で本番設定を進めてください。

---

## チェックリスト

- [ ] 1. GitHub にコードを push
- [ ] 2. Railway でプロジェクト作成 + PostgreSQL 追加
- [ ] 3. 環境変数を設定
- [ ] 4. デプロイ完了・公開 URL を確認
- [ ] 5. 管理画面で Chatwork 設定（本番 DB）
- [ ] 6. Meta Instagram Webhook 設定
- [ ] 7. HP お問い合わせフォームの送信先変更
- [ ] 8. 石田さんへ管理画面 URL・パスワードを共有

---

## 1. GitHub に push

```bash
cd "/Users/masaruhiyakawa/インスタHP監視ツール"
git init
git add .
git commit -m "SO DESIGN 問い合わせ自動検知システム 初回"
```

GitHub で新しいリポジトリを作成し、push します。

```bash
git remote add origin https://github.com/<あなたのユーザー名>/so-design-notify.git
git branch -M main
git push -u origin main
```

> `backend/.env` は `.gitignore` 済みのため push されません。

---

## 2. Railway プロジェクト作成

1. [Railway](https://railway.app/) にログイン
2. **New Project** → **Deploy from GitHub repo**
3. 上記リポジトリを選択
4. プロジェクト内で **+ New** → **Database** → **PostgreSQL** を追加
5. PostgreSQL サービスを開き **Variables** の `DATABASE_URL` をコピー

### Web サービスと DB の連携

1. Node.js の Web サービス → **Variables** → **Add Reference**
2. PostgreSQL の `DATABASE_URL` を参照として追加

---

## 3. 環境変数（Railway Variables）

Web サービスの **Variables** に以下を設定します。

| 変数名 | 必須 | 説明・例 |
|--------|------|----------|
| `NODE_ENV` | ✅ | `production` |
| `DATABASE_URL` | ✅ | PostgreSQL から参照 |
| `SESSION_SECRET` | ✅ | 32文字以上のランダム文字列 |
| `ADMIN_PASSWORD` | ✅ | 石田さん用ログインパスワード（強めに） |
| `ANTHROPIC_API_KEY` | ✅ | Claude API キー |
| `CHATWORK_API_TOKEN` | ✅ | 取得済みトークン |
| `CHATWORK_ROOM_ID` | ✅ | 取得済みルーム ID |
| `META_APP_ID` | 後で可 | Meta アプリ ID |
| `META_APP_SECRET` | 後で可 | Meta アプリシークレット |
| `META_VERIFY_TOKEN` | 後で可 | Webhook 検証用（任意の文字列） |
| `META_PAGE_ACCESS_TOKEN` | 後で可 | Page Access Token |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | 後で可 | Instagram ビジネスアカウント ID |
| `SLACK_WEBHOOK_URL` | 任意 | Slack も使う場合 |

### SESSION_SECRET の生成（ターミナル）

```bash
openssl rand -hex 32
```

---

## 4. デプロイ確認

1. **Settings** → **Networking** → **Generate Domain**
2. 例: `https://so-design-notify-production.up.railway.app`
3. ブラウザで `https://<ドメイン>/health` → `{"status":"ok"}` が返れば OK
4. `https://<ドメイン>/login.html` で `ADMIN_PASSWORD` によりログイン

### 本番の Chatwork 設定

ログイン後 **設定** ページで:

- ✅ Chatwork に通知する → ON
- API Token・Room ID を入力（環境変数だけでも動作しますが、管理画面保存を推奨）
- **テスト通知を送信** で本番ルームに届くか確認

---

## 5. Meta Instagram Webhook（Instagram 連携）

デプロイ URL が確定してから設定します。

| 項目 | 値 |
|------|-----|
| コールバック URL | `https://<Railwayドメイン>/api/webhook/instagram` |
| 確認トークン | `.env` の `META_VERIFY_TOKEN` と同じ文字列 |
| 購読フィールド | `messages`, `comments` |

1. [Meta for Developers](https://developers.facebook.com/) → アプリ → Instagram → Webhook
2. 上記を入力し **Webhook を検証**
3. DM 利用には `instagram_manage_messages` の **Advanced Access 審査** が必要（README 参照）

---

## 6. HP お問い合わせフォーム

クライアント HP のフォーム送信先を変更:

```
POST https://<Railwayドメイン>/api/contact
Content-Type: application/json
```

```json
{
  "name": "お名前",
  "email": "email@example.com",
  "message": "お問い合わせ内容"
}
```

### 別ドメインの HP から送る場合

Railway Variables に追加:

```
CONTACT_ALLOWED_ORIGINS=https://so-design.jp,https://www.so-design.jp
```

（実際の HP ドメインに置き換え）

---

## 7. 石田さんへの共有

| 項目 | 内容 |
|------|------|
| 管理画面 URL | `https://<Railwayドメイン>/` |
| ログインパスワード | 設定した `ADMIN_PASSWORD` |
| 通知 | Chatwork（設定済みルームに自動投稿） |

---

## トラブルシューティング

| 症状 | 対処 |
|------|------|
| ログインできない | `ADMIN_PASSWORD` / `SESSION_SECRET` / `DATABASE_URL` を確認 |
| Chatwork に届かない | 設定画面で Token・Room ID・ON/OFF を確認、エラーログを確認 |
| Webhook 検証失敗 | サーバーが起動しているか、`META_VERIFY_TOKEN` が一致するか確認 |
| HP フォームが失敗 | CORS 設定 `CONTACT_ALLOWED_ORIGINS`、POST 先 URL を確認 |

---

## 本番 URL 記入欄（デプロイ後に記入）

- Railway ドメイン: `https://____________________`
- 管理画面: `https://____________________/`
- Webhook URL: `https://____________________/api/webhook/instagram`
- HP フォーム POST 先: `https://____________________/api/contact`
