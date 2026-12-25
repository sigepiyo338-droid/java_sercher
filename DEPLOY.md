# デプロイ・稼働開始ガイド (DEPLOY.md)

本アプリ（**Firebase Hosting + Cloud Firestore + Firebase Authentication** 構成）を無料枠（Sparkプラン）で公開し、Androidスマートフォンから利用開始するまでの全手順です。

---

## 全体フロー

1. Firebase プロジェクトを作成する（無料）
2. Firebase Authentication を有効化する（メール/パス・簡易ID・Googleログイン）
3. Cloud Firestore を作成する
4. Webアプリ設定値（`.env`）を設定する
5. Firestore セキュリティルールとアプリ本体を Firebase Hosting へデプロイする
6. GitHub リポジトリへプッシュする（任意で自動デプロイ連携）
7. Androidスマホからアクセス＆ホーム画面に追加（PWA）

---

## STEP 1: Firebase プロジェクトの作成

1. [Firebase Console](https://console.firebase.google.com/) にGoogleアカウントでログインします。
2. **「プロジェクトを作成」** をクリックします。
3. プロジェクト名（例：`java-sercher`）を入力して続行します。
4. Google アナリティクスはオフ（不要）で問題ありません。「プロジェクトを作成」を押して完了まで待ちます。
   - プランは無料の **Spark プラン** のままで利用できます。

---

## STEP 2: Firebase Authentication の有効化

1. 左メニューの **「構築」→「Authentication」** を開き、**「始める」** をクリックします。
2. **「Sign-in method（ログイン方法）」** タブを開き、以下2つを有効にします：
   - **メール / パスワード**: 「有効にする」をONにして保存（これにより「メール＋パスワード」と「簡易ID＋パスワード」の両方が動作します）。
   - **Google**: 「有効にする」をONにし、サポートメールにご自身のGmailを選択して保存。

---

## STEP 3: Cloud Firestore の作成

1. 左メニューの **「構築」→「Firestore Database」** を開き、**「データベースの作成」** をクリックします。
2. ロケーションは **`asia-northeast1`（東京）** を推奨します。
3. セキュリティルールは **「本番環境モードで開始」** を選択して作成します（後ほど本リポジトリの `firestore.rules` をデプロイして上書きします）。

---

## STEP 4: Webアプリ登録と `.env` の設定

1. Firebase Console 左上の歯車アイコン → **「プロジェクトの設定」** を開きます。
2. 下部「マイアプリ」欄の **`</>`（ウェブ）** アイコンをクリックします。
3. アプリのニックネーム（例：`java-sercher-web`）を入力し、**「このアプリの Firebase Hosting も設定します」** にチェックを入れて登録します。
4. 表示される `firebaseConfig` の各値を控え、本プロジェクト直下に `.env` ファイルを作成します（`.env.example` をコピーして編集してください）：

```env
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

5. `.firebaserc.example` を `.firebaserc` にコピーし、`your-firebase-project-id` を実際のプロジェクトIDに書き換えます。

---

## STEP 5: Firebase へデプロイ

PowerShell でプロジェクトフォルダを開き、以下を実行します（Firebase CLI を未インストールでも `npx` で実行できます）：

```powershell
# 1. Firebase にGoogleアカウントでログイン
npx firebase-tools login

# 2. テスト & 本番ビルド
npm test
npm run build

# 3. Firestoreセキュリティルール + Hosting を一括デプロイ
npx firebase-tools deploy --only firestore:rules,hosting
```

デプロイが完了すると、以下のような公開URLが表示されます：
```text
Hosting URL: https://<your-project-id>.web.app
```

> **Googleログインのドメイン許可確認**:
> Firebase Hosting の `.web.app` / `.firebaseapp.com` ドメインは自動で許可ドメインに登録されます。独自ドメインを追加した場合のみ、Firebase Console の Authentication → Settings → 承認済みドメイン に追加してください。

---

## STEP 6: GitHub リポジトリの作成と Push

本プロジェクトは既にローカルGitリポジトリ初期化・初回コミット・`v1.0.0` タグ付け済みです。

1. [GitHub](https://github.com/new) で新しいリポジトリ（例：`java_sercher`）を作成します（READMEや.gitignoreの自動生成は**チェックなし**）。
2. PowerShell でリモートを追加して初回プッシュします：

```powershell
git remote add origin https://github.com/<あなたのユーザー名>/java_sercher.git
git push -u origin main --tags
```

### （任意）GitHub への Push で自動デプロイを有効化したい場合

`.github/workflows/deploy.yml` を同梱しています。GitHub リポジトリの **Settings → Secrets and variables → Actions** に以下7つを登録すると、`main` ブランチへ `push` するたびに自動でテスト・ビルド・Firebase Hostingデプロイが走ります。

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `FIREBASE_SERVICE_ACCOUNT`（Firebase Console → プロジェクトの設定 → サービスアカウント → 「新しい秘密鍵の生成」で取得したJSON全文）

---

## STEP 7: Android スマートフォンで利用開始（PWA化）

1. Android の **Chrome** で `https://<your-project-id>.web.app` を開きます。
2. 簡易ID・メール・Google のいずれかでアカウント作成／ログインします。
3. Chrome 右上のメニュー（︙）→ **「ホーム画面に追加」** → **「インストール」** をタップします。
4. ホーム画面にアイコンが追加され、アドレスバーなしのネイティブアプリ感覚で利用できます。

---

## トラブルシューティング

- **「Firebase未設定（ローカル動作確認モード）」が表示される**
  - `.env` ファイルがプロジェクト直下にあるか、変数名が `VITE_FIREBASE_*` で正しく記載されているか確認し、`npm run build` を再実行してください。
- **Googleログイン時にエラーが出る**
  - Firebase Console の Authentication → Sign-in method で「Google」が有効化されているか確認してください。
- **データ保存時に権限エラーが出る**
  - `npx firebase-tools deploy --only firestore:rules` を実行して `firestore.rules` がデプロイされているか確認してください。
