# 実装手順書：Arkham Roller（クトゥルフ神話TRPG 6版 キャラ作成・ダイスボット）

* **アプリ識別名**: `arkham`（タスクIDプレフィックス: `TASK-arkham-連番`）
* **プロジェクトルート**: `ITproject-Dicebot`
* **基準文書**: `document/01_request_md.md`、`document/02_requirements_md.md`、`document/03_design_md.md`
* **目標完了日**: **2027年1月13日**（必須機能完成・Vercel公開確認まで）
* **作成日**: 2026年12月22日

---

## 1. 全体方針・スケジュール概要（〜2027年1月13日）

### 基本方針
* 既存の `ITproject-Dicebot`（Express 5 / TypeScript / EJS / Neon）を維持し、既存ファイルへの変更は **`package.json` と `index.ts` の最小限** に限定する。
* 1タスク＝1〜3ファイル程度に小さく分解し、無料AIでもコンテキスト不足にならず安全に実装・確認できるようにする。
* **各タスク終了時** に必ず「型チェック（`npm run build`）→ 動作確認 → 既存機能（`/`, `/api/db-check`）の回帰確認 → Gitコミット」を行う。
* **追加機能（後回し確定）**：ココフォリア用JSON出力、URLのUUID／ランダムトークン化、レート制限は本計画の対象外とする。

### スケジュール目安（2026年12月22日 〜 2027年1月13日）

| 期間 | フェーズ | 対象タスク | ゴール |
| :--- | :--- | :--- | :--- |
| **12/22〜12/25** | Phase 1: 基盤・DB・認証 | `TASK-arkham-01` 〜 `04` | パッケージ導入、Neonテーブル作成、`index.ts` 統合、ログイン／登録動作確認 |
| **12/26〜12/30** | Phase 2: 探索者作成・CRUD | `TASK-arkham-05` 〜 `08` | 59技能・計算サービス、探索者CRUD・検索・共有ビュー完成 |
| **12/31〜1/4** | Phase 3: ルーム・判定・Vercel初回公開 | `TASK-arkham-09` 〜 `11` | ルーム作成／参加、`CCB` 判定、3秒HTTPポーリング、**安全な最小構成でVercel初回デプロイ確認** |
| **1/5〜1/10** | Phase 4: Socket.IOハイブリッド化・UI調整 | `TASK-arkham-12` 〜 `13` | ローカルでのSocket.IO即時配信＋切断時ポーリング自動切替、見た目調整 |
| **1/11〜1/13** | Phase 5: 最終確認・予備日 | `TASK-arkham-14` | 全受入条件チェック、セキュリティ確認、本番Vercel最終確認 |

---

## 2. 既存npm scripts・実行環境と前提条件

### 確認済みの `package.json` スクリプト
* `npm run dev`：`tsx watch ./index.ts`（ローカル開発サーバー起動）
* `npm run build`：`tsc`（TypeScript型チェック・ビルド → `dist/` 出力）
* `npm start`：`node ./dist/index.js`（ビルド済みサーバー起動）

### 環境変数（秘密情報はGitにコミットしない）
* `DATABASE_URL`（既存）：Neon PostgreSQL 接続文字列
* `SESSION_SECRET`（新規）：セッション署名用のランダム文字列（ローカルの `.env` および Vercel の Environment Variables に設定）

### 前提・未確定事項
* **Vercel設定ファイル**：現在リポジトリ内に `vercel.json` は未確認のため、Vercel初回デプロイ（`TASK-arkham-11`）でビルド／ルーティング挙動を確認し、必要に応じて最小限の `vercel.json` を追加する。
* **CSRF対策方式**：既存にCSRFミドルウェアがないため、`TASK-arkham-03` でセッションにランダムトークンを保持してフォーム／Fetchヘッダー（`X-CSRF-Token`）で検証するシンプルな自前ミドルウェアを採用する。

---

## 3. データベース構築手順（安全な実行方法）

### 3.1 接続先確認手順
1. `.env` の `DATABASE_URL` が **Neon の対象データベース（既存データを壊さない確認済みのDB）** を指していることを確認する。
2. 既存サーバーを起動（`npm run dev`）し、`http://localhost:3000/api/db-check` にアクセスして `{"status":"ok","database":"connected"}` が返ることを確認する。

### 3.2 新規テーブル定義SQL（プレフィックス `arkham_` 固定）
Neon Console の SQL Editor 等で以下のSQLを実行する（`IF NOT EXISTS` 付きのため既存テーブルへの影響なし）。

```sql
-- セッション保存用（connect-pg-simple）
CREATE TABLE IF NOT EXISTS arkham_sessions (
  sid varchar NOT NULL PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);

-- ユーザー情報
CREATE TABLE IF NOT EXISTS arkham_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 探索者シート
CREATE TABLE IF NOT EXISTS arkham_characters (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  furigana VARCHAR(100),
  occupation VARCHAR(100),
  age INTEGER,
  gender VARCHAR(20),
  height VARCHAR(50),
  weight VARCHAR(50),
  image_url TEXT,
  str INTEGER NOT NULL,
  con INTEGER NOT NULL,
  pow INTEGER NOT NULL,
  dex INTEGER NOT NULL,
  app INTEGER NOT NULL,
  siz INTEGER NOT NULL,
  int_val INTEGER NOT NULL,
  edu INTEGER NOT NULL,
  hp_max INTEGER NOT NULL,
  hp_current INTEGER NOT NULL,
  mp_max INTEGER NOT NULL,
  mp_current INTEGER NOT NULL,
  san_init INTEGER NOT NULL,
  san_current INTEGER NOT NULL,
  ide INTEGER NOT NULL,
  luck INTEGER NOT NULL,
  know INTEGER NOT NULL,
  db VARCHAR(20) NOT NULL,
  indefinite_insanity INTEGER NOT NULL,
  job_points_max INTEGER NOT NULL,
  interest_points_max INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 探索者の技能
CREATE TABLE IF NOT EXISTS arkham_character_skills (
  id SERIAL PRIMARY KEY,
  character_id INTEGER NOT NULL REFERENCES arkham_characters(id) ON DELETE CASCADE,
  category VARCHAR(50) NOT NULL,
  skill_name VARCHAR(100) NOT NULL,
  base_value INTEGER NOT NULL,
  is_job_skill BOOLEAN DEFAULT FALSE,
  job_points INTEGER DEFAULT 0,
  interest_points INTEGER DEFAULT 0,
  other_points INTEGER DEFAULT 0,
  is_custom BOOLEAN DEFAULT FALSE
);

-- セッションルーム
CREATE TABLE IF NOT EXISTS arkham_rooms (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  invite_code VARCHAR(32) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ルーム参加情報
CREATE TABLE IF NOT EXISTS arkham_room_participants (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES arkham_rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES arkham_characters(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW()
);

-- 判定ログ
CREATE TABLE IF NOT EXISTS arkham_dice_logs (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES arkham_rooms(id) ON DELETE CASCADE,
  character_id INTEGER REFERENCES arkham_characters(id) ON DELETE SET NULL,
  user_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  command VARCHAR(100) NOT NULL,
  roll_value INTEGER NOT NULL,
  target_value INTEGER NOT NULL,
  result_label VARCHAR(50) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 3.3 実行後の確認
* `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'arkham_%';` を実行し、**7テーブル**が作成されたことを確認する。

---

## 4. タスク分解（実装手順）

### Phase 1: 基盤・DB・認証（12/22〜12/25）

#### `TASK-arkham-01`：追加パッケージ導入と環境変数設定
* **対応ID**: `REQ-arkham-01`, `REQ-arkham-10`, `DES-arkham-01`
* **目的**: 認証・セッション・ハッシュ化・リアルタイム通信に必要な依存パッケージを追加する。
* **依存関係**: なし
* **対象ファイル**: `package.json`（既存変更：パッケージ追加のため）、`.env`（Git管理外）
* **変更概要**: `socket.io`, `express-session`, `connect-pg-simple`, `bcryptjs` および型定義（`@types/express-session`, `@types/connect-pg-simple`, `@types/bcryptjs`）をインストールし、`.env` に `SESSION_SECRET` を追加する。
* **確認方法**: `npm run build` が成功し、`npm run dev` で既存ルート `/`・`/api/db-check` が正常応答すること。
* **完了条件**: ビルドエラーなし・既存回帰OK → Gitコミット。

#### `TASK-arkham-02`：Neonへの `arkham_` テーブル作成
* **対応ID**: `REQ-arkham-14`, `DES-arkham-05`
* **目的**: アプリ専用の7テーブルを安全に作成する。
* **依存関係**: `TASK-arkham-01`
* **対象ファイル**: なし（Neon SQL Editorで実行）
* **変更概要**: セクション3.2のSQLを実行し、7テーブル作成を確認する。
* **確認方法**: テーブル一覧確認クエリで7テーブルが表示されること。既存 `/api/db-check` がOKであること。
* **完了条件**: 7テーブル存在確認OK →（ドキュメント更新時のみコミット）。

#### `TASK-arkham-03`：認証・セッション・CSRF基盤と `index.ts` 統合
* **対応ID**: `REQ-arkham-01`, `REQ-arkham-SEC-01`, `REQ-arkham-SEC-04`, `REQ-arkham-SEC-06`, `DES-arkham-SEC-01`
* **目的**: セッション管理（PostgreSQL保存）・認証ミドルウェア・CSRF検証を共通組み込みする。
* **依存関係**: `TASK-arkham-02`
* **対象ファイル**: `index.ts`（既存変更：`express.json()`・セッション・CSRF・`/arkham` マウント・404/500エラーハンドラ・Vercel用 `export default app` の追加のため最小変更）、`src/arkham/middlewares/auth.ts`（新規）
* **変更概要**: `connect-pg-simple`（`arkham_sessions`）でセッションを設定し、`requireAuth` と CSRF検証ミドルウェアを定義して `index.ts` に最小限組み込む。
* **確認方法**: `npm run build` 成功、`/` が `Hello World!`、`/api/db-check` が `connected` を返すこと。未ログインで保護テストURLが弾かれること。
* **完了条件**: 型チェック・既存回帰OK → Gitコミット。

#### `TASK-arkham-04`：ユーザー登録・ログイン・ログアウト画面実装
* **対応ID**: `REQ-arkham-01`, `REQ-arkham-SEC-01`, `REQ-arkham-SEC-02`, `REQ-arkham-SEC-03`, `DES-arkham-02`, `DES-arkham-03`
* **目的**: `/arkham/register`・`/arkham/login`・`/arkham/logout` を実装し、認証フローを完成させる。
* **依存関係**: `TASK-arkham-03`
* **対象ファイル**: `src/arkham/models/arkhamUserModel.ts`、`src/arkham/controllers/authController.ts`、`src/arkham/routes/arkhamRouter.ts`、`views/arkham/login.ejs`、`views/arkham/register.ejs`、`public/arkham/css/arkham.css`（すべて新規）
* **変更概要**: `bcryptjs` でのハッシュ化保存・検証、重複メール拒否、ログアウト時のセッション破棄を実装する。
* **確認方法**: ユーザー登録 → ログイン → リロードで維持 → ログアウト → 未ログインで `/arkham` が `/arkham/login` へ遷移すること。
* **完了条件**: 型チェック・認証フロー・既存回帰OK → Gitコミット。

---

### Phase 2: 探索者作成・自動計算・CRUD（12/26〜12/30）

#### `TASK-arkham-05`：基本59技能プリセットと計算サービス（`calcService`）
* **対応ID**: `REQ-arkham-02`, `REQ-arkham-03`, `REQ-arkham-04`, `DES-arkham-04`
* **目的**: 6版の基本59技能定義と派生値・DB・不定の狂気境界値・技能P計算ロジックを分離実装する。
* **依存関係**: `TASK-arkham-04`
* **対象ファイル**: `src/arkham/constants/skills.ts`、`src/arkham/services/calcService.ts`（新規）
* **変更概要**: 戦闘12・探索12・行動11・交渉5・知識19（計59種）と、HP / MP / SAN / IDE / 幸運 / 知識 / DB / 不定の狂気（`SAN * 0.2`）/ 職業P（`EDU * 20`）/ 興味P（`INT * 10`）の計算関数を実装する。
* **確認方法**: `npm run build` および簡単な計算確認（`npx tsx` で境界値チェック）。
* **完了条件**: 計算値・DB表が要件通り、型チェックOK → Gitコミット。

#### `TASK-arkham-06`：探索者DBモデルとダッシュボード（一覧・検索）
* **対応ID**: `REQ-arkham-05`, `REQ-arkham-SEC-02`, `REQ-arkham-SEC-05`, `DES-arkham-02`, `DES-arkham-05`
* **目的**: 自身の探索者一覧表示・キーワード検索・ダッシュボード画面を作る。
* **依存関係**: `TASK-arkham-05`
* **対象ファイル**: `src/arkham/models/arkhamCharacterModel.ts`、`src/arkham/controllers/characterController.ts`、`views/arkham/dashboard.ejs`（新規）、`src/arkham/routes/arkhamRouter.ts`（ルート追加）
* **変更概要**: `user_id` で絞り込んだ探索者一覧取得・検索（`?q=`）と、作成ボタン・ルーム一覧枠を配置する。
* **確認方法**: ログイン後に `/arkham` が表示され、検索クエリでエラーが出ないこと。
* **完了条件**: 型チェック・画面表示・既存回帰OK → Gitコミット。

#### `TASK-arkham-07`：探索者作成・編集・削除画面とリアルタイム計算JS
* **対応ID**: `REQ-arkham-02`, `REQ-arkham-03`, `REQ-arkham-04`, `REQ-arkham-05`, `REQ-arkham-SEC-07`, `DES-arkham-02`, `DES-arkham-03`
* **目的**: 探索者の作成・編集・削除（CRUD）と能力値ロール・職業Pチェック制・警告表示・自由技能追加を実装する。
* **依存関係**: `TASK-arkham-06`
* **対象ファイル**: `src/arkham/controllers/characterController.ts`（追記）、`views/arkham/character_form.ejs`、`public/arkham/js/characterForm.js`（新規）
* **変更概要**: 基本情報・画像URL、能力値プルダウン（2〜18）＆ランダムロール、派生値＆不定の狂気色変化、職業技能チェック制＆超過時は警告のみで保存許可、基本59技能＋自由追加技能を実装する。サーバー側で型・範囲・本人確認を検証する。
* **確認方法**: 作成 → リロード保持確認 → 編集（職業P超過で警告表示＆保存可）→ 削除。他ユーザーのIDで編集／削除アクセス時に403が返ること。
* **完了条件**: CRUD一式・認可・型チェック・既存回帰OK → Gitコミット。

#### `TASK-arkham-08`：探索者詳細（ログイン必須・共有ビュー）
* **対応ID**: `REQ-arkham-06`, `REQ-arkham-SEC-03`, `REQ-arkham-SEC-05`, `DES-arkham-02`
* **目的**: 共有URLでアクセスできる閲覧専用画面とURLコピーボタンを実装する。
* **依存関係**: `TASK-arkham-07`
* **対象ファイル**: `views/arkham/character_detail.ejs`（新規）、`src/arkham/controllers/characterController.ts`・`arkhamRouter.ts`（ルート追加）
* **変更概要**: ログインユーザーであれば閲覧可能な専用ビューを表示し、XSS対策（`<%= %>`）を徹底する。
* **確認方法**: 別アカウント（またはログイン状態）で閲覧でき、未ログイン時はログイン画面へリダイレクトされること。
* **完了条件**: 型チェック・共有ビュー・認証制御・既存回帰OK → Gitコミット。

---

### Phase 3: ルーム・ダイス判定・Vercel初回デプロイ（12/31〜1/4）

#### `TASK-arkham-09`：`diceService`（6版 `CCB` 判定）とルーム作成・参加機能
* **対応ID**: `REQ-arkham-07`, `REQ-arkham-08`, `REQ-arkham-09`, `DES-arkham-03`, `DES-arkham-04`
* **目的**: 6版準拠の `CCB` 判定サービスと、シンプルなルーム作成・招待コード参加・ルーム画面を実装する。
* **依存関係**: `TASK-arkham-08`
* **対象ファイル**: `src/arkham/services/diceService.ts`、`src/arkham/models/arkhamRoomModel.ts`、`src/arkham/controllers/roomController.ts`、`views/arkham/room.ejs`（新規）、`src/arkham/routes/arkhamRouter.ts`・`views/arkham/dashboard.ejs`（導線追加）
* **変更概要**: 100は常にファンブル、96〜100かつ目標値超はファンブル、1〜5かつ目標値以下はクリティカルの判定ロジック、およびルーム作成・参加（探索者紐付け）・一覧表示を実装する。
* **確認方法**: ルーム作成 → 招待コードで別探索者参加 → 参加一覧に表示されること。
* **完了条件**: 型チェック・ルーム作成／参加・既存回帰OK → Gitコミット。

#### `TASK-arkham-10`：ダイス判定APIと3秒間隔HTTPポーリング実装
* **対応ID**: `REQ-arkham-08`, `REQ-arkham-09`, `REQ-arkham-15`, `DES-arkham-03`, `DES-arkham-04`
* **目的**: 技能ボタンからのワンクリック判定API、DB保存、3秒間隔ポーリングによるログ共有を完成させる。
* **依存関係**: `TASK-arkham-09`
* **対象ファイル**: `src/arkham/controllers/roomController.ts`（API追加）、`public/arkham/js/roomClient.js`（新規）
* **変更概要**: `POST /api/arkham/rooms/:id/dice` と `GET /api/arkham/rooms/:id/logs?afterId=` を実装し、`roomClient.js` でログID重複排除と3秒間隔更新を行う（`textContent` を徹底）。
* **確認方法**: 2ブラウザタブで同じルームを開き、技能ボタン押下でDB保存・3秒以内に相手タブに重複なく反映・リロード後も履歴が残ること。
* **完了条件**: 型チェック・判定／ログ共有・既存回帰OK → Gitコミット。

#### `TASK-arkham-11`：安全な最小構成でのVercel初回デプロイ確認
* **対応ID**: `REQ-arkham-13`, `REQ-arkham-15`, `DES-arkham-01`
* **目的**: 重大な問題がない最小構成（認証・探索者CRUD・ルーム・ポーリング判定）をVercelへ初回デプロイし、本番環境で動作検証する。
* **依存関係**: `TASK-arkham-10`
* **対象ファイル**: 必要に応じて `vercel.json`（新規・最小構成のみ）
* **変更概要**: Vercelの環境変数（`DATABASE_URL`, `SESSION_SECRET`）を設定しデプロイする。
* **確認方法**:
  1. 新規URL（`/arkham/login`, `/arkham`）が表示されること
  2. 既存機能（`/`, `/api/db-check`）が正常応答し、DB接続先が正しいこと
  3. 実装済み操作（登録・探索者作成・ルーム参加・判定・ポーリング更新）が動作すること
  4. Vercelログに重大なエラーが出ていないこと
* **完了条件**: 本番動作確認OK（重大問題がある場合は修正完了まで公開しない）→ Gitコミット。

---

### Phase 4: Socket.IOハイブリッド化・UI調整（1/5〜1/10）

#### `TASK-arkham-12`：Socket.IO組み込み（ハイブリッド通信化）
* **対応ID**: `REQ-arkham-10`, `REQ-arkham-15`, `DES-arkham-04`
* **目的**: ローカル環境ではSocket.IOで即時反映し、切断時・Vercel環境では自動で3秒HTTPポーリングへ切り替える。
* **依存関係**: `TASK-arkham-11`
* **対象ファイル**: `src/arkham/services/roomSocket.ts`（新規）、`index.ts`（ローカル起動時に `http.createServer(app)` ＋ Socket.IO をアタッチ）、`public/arkham/js/roomClient.js`（接続状態バッジ・自動切替追加）
* **変更概要**: `joinRoom` と `newDiceLog` イベントを実装し、受信ログも `afterId` と既存ID集合で重複排除する。
* **確認方法**:
  * ローカル：Socket.IOで即時反映され、接続バッジが `Socket.IO` になること。
  * Vercel／Socket切断時：自動でポーリングへ切り替わり、3秒以内に反映されること。
* **完了条件**: ハイブリッド切替・重複なし・型チェック・既存回帰OK → Gitコミット。

#### `TASK-arkham-13`：UI・レスポンシブ調整
* **対応ID**: `REQ-arkham-02`, `REQ-arkham-08`, `DES-arkham-02`
* **目的**: PC・スマホの両方で探索者作成フォームとルーム画面の操作性・視認性を整える。
* **依存関係**: `TASK-arkham-12`
* **対象ファイル**: `public/arkham/css/arkham.css`、各EJSテンプレートの軽微なクラス調整
* **変更概要**: 技能ボタンの押しやすさ、クリティカル／ファンブル／不定の狂気時の色分け、超過警告の見やすさを調整する。
* **確認方法**: PC幅・スマホ幅で崩れやボタンの押しにくさがないこと。
* **完了条件**: 表示確認・型チェックOK → Gitコミット。

---

### Phase 5: 最終確認・予備日（1/11〜1/13）

#### `TASK-arkham-14`：全受入条件・セキュリティ・本番最終チェック
* **対応ID**: 全必須要件（`REQ-arkham-01`〜`15`, `REQ-arkham-SEC-01`〜`07`）
* **目的**: 1月13日までに全必須機能の品質・安全性・既存共存を最終確認する。
* **依存関係**: `TASK-arkham-13`
* **対象ファイル**: 確認で発見した軽微な不具合修正のみ
* **確認方法**:
  * 要件定義書「9. 各要件の受入条件」を1項目ずつチェック
  * XSS文字列（`<script>alert(1)</script>` 等）をキャラ名・技能名に入れてスクリプトが実行されないことを確認
  * 未ログイン・他ユーザーIDアクセスが拒否されることを確認
  * 既存 `/`・`/api/db-check` の回帰確認と Vercel 最終デプロイ確認
* **完了条件**: 全必須受入条件クリア・最終Gitコミット・Vercel反映完了（**1月13日目標達成**）。

---

## 5. 各作業終了時の共通チェックリスト
すべてのタスク完了時に以下を実施してから次タスクへ進む。

- [ ] `npm run build` で TypeScript の型チェック・ビルドがエラー0で通る
- [ ] `npm run dev` で対象機能の正常系・異常系を動作確認した
- [ ] 既存機能（`/` が `Hello World!`、`/api/db-check` が `connected`）の回帰確認をした
- [ ] `.env` や秘密情報が含まれていないことを確認し、`git status` / `git commit` した