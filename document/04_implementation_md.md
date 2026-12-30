実装手順書：Arkham Roller（クトゥルフ神話TRPG 6版 キャラ作成・ダイスボット）
アプリ識別名: `arkham`（タスクIDプレフィックス: `TASK-arkham-連番`）
プロジェクトルート: `ITproject-Dicebot`
基準文書: `document/01_request_md.md`、`document/02_requirements_md.md`、`document/03_design_md.md`
目標完了日: 2027年1月13日（必須機能完成・Vercel公開確認まで）
更新日: 2026年12月30日（ルーム削除・探索者個別削除・ルーム退出・ルーム検索・自由ダイス・ステータス同期拡張の完了タスクを反映）
---
1. 全体方針・スケジュール概要（〜2027年1月13日）
基本方針
既存の `ITproject-Dicebot`（Express 5 / TypeScript / EJS / Neon）を維持し、既存ファイルへの変更は `package.json` と `index.ts` の最小限 に限定する。
1タスク＝1〜3ファイル程度に小さく分解し、安全に実装・確認できるようにする。
各タスク終了時 に必ず「型チェック（`npm run build`）→ 動作確認 → 既存機能（`/`, `/api/db-check`）の回帰確認 → Gitコミット」を行う。
追加機能（後回し確定）：ココフォリア用JSON出力、URLのUUID／ランダムトークン化、レート制限は本計画の対象外とする。
スケジュール目安（2026年12月22日 〜 2027年1月13日）
期間	フェーズ	対象タスク	ゴール
12/22〜12/25	Phase 1: 基盤・DB・認証	`TASK-arkham-01` 〜 `04`	パッケージ導入、Neonテーブル作成、`index.ts` 統合、ログイン／登録動作確認
12/26〜12/30	Phase 2: 探索者作成・CRUD	`TASK-arkham-05` 〜 `08`	59技能・計算サービス、探索者CRUD・検索・共有ビュー完成
12/31〜1/4	Phase 3: ルーム・判定・Vercel初回公開	`TASK-arkham-09` 〜 `11`	ルーム作成／参加、`CCB` 判定、3秒HTTPポーリング、安全な最小構成でVercel初回デプロイ確認
1/5〜1/10	Phase 4: Socket.IOハイブリッド化・UI調整	`TASK-arkham-12` 〜 `13`	ローカルでのSocket.IO即時配信＋切断時ポーリング自動切替、見た目調整
12/30（追加完了）	Phase 4.5: ルーム管理・同期拡張	`TASK-arkham-15` 〜 `18`	自由ダイス、ステータス同期、ルーム削除、探索者個別削除、ルーム退出、ルーム検索
1/11〜1/13	Phase 5: 最終確認・予備日	`TASK-arkham-14`	全受入条件チェック、セキュリティ確認、本番Vercel最終確認
---
2. 既存npm scripts・実行環境と前提条件
確認済みの `package.json` スクリプト
`npm run dev`：`tsx watch ./index.ts`（ローカル開発サーバー起動）
`npm run build`：`tsc`（TypeScript型チェック・ビルド → `dist/` 出力）
`npm start`：`node ./dist/index.js`（ビルド済みサーバー起動）
環境変数（秘密情報はGitにコミットしない）
`DATABASE_URL`（既存）：Neon PostgreSQL 接続文字列
`SESSION_SECRET`（新規）：セッション署名用のランダム文字列（ローカルの `.env` および Vercel の Environment Variables に設定）
---
3. データベース構築手順（安全な実行方法）
3.1 接続先確認手順
`.env` の `DATABASE_URL` が Neon の対象データベース を指していることを確認する。
既存サーバーを起動（`npm run dev`）し、`http://localhost:3000/api/db-check` にアクセスして `{"status":"ok","database":"connected"}` が返ることを確認する。
3.2 新規テーブル定義SQL（プレフィックス `arkham_` 固定）
※ ルーム削除・探索者個別削除・ルーム退出・ルーム検索の追加要件についても、既存の7テーブル構成のままマイグレーション不要で対応する。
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
---
4. タスク分解（実装手順）
Phase 1〜3（基盤・探索者CRUD・ルーム・判定・ポーリング）
`TASK-arkham-01`：追加パッケージ導入（`socket.io`, `express-session`, `connect-pg-simple`, `bcryptjs` 等）と `.env` 設定
`TASK-arkham-02`：Neonへの `arkham_` 7テーブル作成
`TASK-arkham-03`：認証・セッション・CSRF基盤と `index.ts` 統合
`TASK-arkham-04`：ユーザー登録・ログイン・ログアウト画面実装
`TASK-arkham-05`：基本59技能プリセット（`skills.ts`）と計算サービス（`calcService.ts`）
`TASK-arkham-06`：探索者DBモデルとダッシュボード（一覧・検索 `?q=`）
`TASK-arkham-07`：探索者作成・編集・削除画面とリアルタイム計算JS
`TASK-arkham-08`：探索者詳細（ログイン必須・共有ビュー）
`TASK-arkham-09`：`diceService`（6版 `CCB` 判定）とルーム作成・参加機能
`TASK-arkham-10`：ダイス判定APIと3秒間隔HTTPポーリング実装
`TASK-arkham-11`：安全な最小構成でのVercel初回デプロイ確認
Phase 4（Socket.IOハイブリッド化・UI調整）
`TASK-arkham-12`：Socket.IO組み込み（`roomSocket.ts`、`index.ts`、`public/js/arkham_room.js`）
`TASK-arkham-13`：UI・レスポンシブ調整
Phase 4.5（追加要件：ルーム管理・自由ダイス・同期拡張）
`TASK-arkham-15`：自由ダイス・HP/MP/SANリアルタイム更新
対応ID: `REQ-arkham-08a`, `REQ-arkham-10a`
対象ファイル: `src/arkham/services/diceService.ts`, `src/arkham/controllers/arkhamController.ts`, `src/arkham/routes/arkhamRouter.ts`, `src/arkham/services/roomSocket.ts`, `public/js/arkham_room.js`, `views/arkham/room.ejs`
変更概要: `POST /api/arkham/rooms/:id/custom-dice` と `POST /api/arkham/characters/:id/status` を実装し、`characterStatusUpdated` イベントで他画面のHP/MP/SAN表示を即時更新。
`TASK-arkham-16`：ルーム削除・探索者の個別削除（「外す」）とリアルタイム通知
対応ID: `REQ-arkham-07`, `REQ-arkham-10a`, `REQ-arkham-SEC-05`
対象ファイル: `src/arkham/models/arkhamModels.ts`, `src/arkham/controllers/arkhamController.ts`, `src/arkham/routes/arkhamRouter.ts`, `src/arkham/services/roomSocket.ts`, `public/js/arkham_room.js`, `views/arkham/room.ejs`, `views/arkham/dashboard.ejs`
変更概要:
`deleteRoom`（作成者のみ）：参加者・判定ログを含め一括削除し、`roomDeleted` 通知で入室中の他ユーザーをダッシュボードへ遷移。
`removeParticipantFromRoom`（本人または作成者のみ）：特定の探索者をルームから外し、`participantRemoved` 通知でカードをリアルタイム削除（過去ログは探索者名文字列で保持）。
`TASK-arkham-17`：ルーム検索（`?roomQ=`）と条件保持
対応ID: `REQ-arkham-07a`
対象ファイル: `src/arkham/models/arkhamModels.ts`, `src/arkham/controllers/arkhamController.ts`, `views/arkham/dashboard.ejs`
変更概要: `findRoomsByUser` でルーム名・招待コードによる絞り込み検索に対応し、探索者検索（`?q=`）とルーム検索（`?roomQ=`）の条件を互いに `hidden` input やリンククエリで保持。
`TASK-arkham-18`：ルーム退出機能（一覧からの非表示・参加探索者一括解除）
対応ID: `REQ-arkham-07`, `REQ-arkham-10a`, `REQ-arkham-SEC-05`
対象ファイル: `src/arkham/models/arkhamModels.ts`, `src/arkham/controllers/arkhamController.ts`, `src/arkham/routes/arkhamRouter.ts`, `views/arkham/dashboard.ejs`
変更概要: `leaveRoom` を追加し、作成者以外の参加者が自身の参加探索者をまとめて外してダッシュボードの一覧から非表示にできる処理を実装（ルーム本体・過去ログは保持し、`participantRemoved` を全参加者へ配信）。
Phase 5（最終確認・予備日）
`TASK-arkham-14`：全受入条件・セキュリティ・本番最終チェック（1月13日目標）
---
5. 各作業終了時の共通チェックリスト
[ ] `npm run build` で TypeScript の型チェック・ビルドがエラー0で通る
[ ] `npm run dev` で対象機能の正常系・異常系を動作確認した
[ ] 既存機能（`/` が `Hello World!`、`/api/db-check` が `connected`）の回帰確認をした
[ ] `.env` や秘密情報が含まれていないことを確認し、`git status` / `git commit` / `git push` した