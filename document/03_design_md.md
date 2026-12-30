詳細設計書：Arkham Roller（クトゥルフ神話TRPG 6版 キャラ作成・ダイスボット）
アプリ識別名: `arkham`（設計IDプレフィックス: `DES-arkham-連番` / セキュリティ設計ID: `DES-arkham-SEC-連番`）
プロジェクトルート: `ITproject-Dicebot`
基準文書: `document/01_request_md.md`、`document/02_requirements_md.md`
ステータス: 更新版（ルーム削除・探索者削除・退出・ルーム検索・自由ダイス・リアルタイム同期拡張を反映）
更新日: 2026年12月30日
---
1. 概要・システム構成
1.1 システム概要
Arkham Roller は、クトゥルフ神話TRPG（第6版）の探索者（キャラクター）作成・管理と、シートの技能値と連動したワンクリックダイス判定（`CCB`）、自由ダイス、リアルタイム判定ログ・ステータス・参加者同期を行うWebアプリケーションである。
既存の `ITproject-Dicebot`（Node.js / Express 5 / TypeScript / EJS / Neon［PostgreSQL］）に追加する形で構築し、専用URL（`/arkham` 配下）、専用ディレクトリ（`src/arkham/`・`views/arkham/`・`public/`）、専用DBプレフィックス（`arkham_`）を用いて分離する。
1.2 確認済みの既存プロジェクト構成と依存パッケージ
Express バージョン: `express: ^5.3.0`（Express 5系）
テンプレートエンジン: `ejs: ^7.0.2`（`views/` 配下を参照）
DBドライバ: `pg: ^8.23.1`（`db.ts` にて `Pool` を `max: 2` で作成・export）
ビルド・起動: `dev`: `tsx watch ./index.ts` / `build`: `tsc` / `start`: `node ./dist/index.js`
1.3 追加インストールするパッケージ
リアルタイム通信: `socket.io`
認証・セッション管理: `express-session`、`@types/express-session`、`connect-pg-simple`（`@types/connect-pg-simple`）
※Vercel（サーバーレス）環境でもセッションが途切れないよう、PostgreSQL（`arkham_sessions` テーブル）にセッションを保存する。
パスワードハッシュ化: `bcryptjs`、`@types/bcryptjs`
※ネイティブビルド不要のため、Windowsローカル環境・Vercel環境の双方で安定動作する。
1.4 システム構成図
```
[ブラウザ (PC / スマホ)]
   ├── EJS描画画面 (HTML / CSS / JS: characterForm.js, arkham_room.js)
   ├── HTTP (Form / Fetch API: /arkham/*, /api/arkham/*)
   └── WebSocket (Socket.IO: ローカル環境メイン / 切断・Vercel時は3秒HTTPポーリングへ自動切替)
         │
         ▼
[Express サーバー (index.ts)]
   ├── 共通処理 (express.json / セッション / CSRF対策 / エラーハンドラ)
   ├── 既存ルート (/, /api/db-check)
   └── 新規アプリ: /arkham (arkhamRouter)
         ├── Controller層 (arkhamController.ts: 入力検証・認可・レスポンス制御)
         ├── Service層    (calcService: 6版計算 / diceService: CCB・自由ダイス / roomSocket: 配信)
         └── Model層      (arkhamModels.ts)
               │
               ▼
         [共通DB接続 (db.ts)] ──► [Neon (PostgreSQL): arkham_* テーブル]
```
---
2. 画面構成・画面遷移・利用手順（`DES-arkham-02`）
画面ID	画面名	URL	認証	主な表示内容・操作
`SCR-01`	ログイン / 新規登録画面	`/arkham/login`, `/arkham/register`	不要	メール・パスワードでのログイン／ユーザー登録
`SCR-02`	ダッシュボード	`/arkham`	必須	自分の探索者一覧・検索（`?q=`）、参加中ルーム一覧・検索（`?roomQ=`、互いの検索条件を保持）、各新規作成、作成者用のルーム削除ボタン、参加者用のルーム退出ボタン
`SCR-03`	探索者作成・編集画面	`/arkham/characters/new`, `/arkham/characters/:id/edit`	必須（本人のみ）	基本情報・画像、能力値（2〜18プルダウン＆ランダム）、派生値・不定の狂気色変化、職業P（チェック制）／興味P残り＆超過警告、基本59技能＋自由追加技能
`SCR-04`	探索者詳細（共有ビュー）	`/arkham/characters/:id`	必須（ログインユーザー）	閲覧専用のステータス・技能一覧、共有URLコピーボタン
`SCR-05`	セッションルーム画面	`/arkham/rooms/:id`	必須	参加探索者のステータス表示＆自分の探索者のHP/MP/SAN更新、探索者の後から追加・個別削除（「外す」）、作成者用のルーム削除、技能プルダウン `CCB` 判定、自由ダイス、判定ログタイムライン（新着が上）
---
3. URL・HTTPメソッド・API仕様（`DES-arkham-03`）
3.1 画面ルート（HTML / EJS返却）
`GET /arkham/login` / `POST /arkham/login` : ログイン画面表示・処理
`GET /arkham/register` / `POST /arkham/register` : 新規登録画面表示・処理
`POST /arkham/logout` : ログアウト処理
`GET /arkham` : ダッシュボード（探索者検索 `?q=`、ルーム検索 `?roomQ=` 対応）
`GET /arkham/characters/new` : 探索者新規作成画面
`POST /arkham/characters` : 探索者新規保存
`GET /arkham/characters/:id` : 探索者詳細（共有ビュー・ログイン必須）
`GET /arkham/characters/:id/edit` : 探索者編集画面（本人のみ）
`POST /arkham/characters/:id` : 探索者更新（本人のみ）
`POST /arkham/characters/:id/delete` : 探索者削除（本人のみ）
`POST /arkham/rooms` : ルーム新規作成
`POST /arkham/rooms/join` : 招待コードによるルーム参加（探索者紐付け・`participantAdded` 通知）
`GET /arkham/rooms/:id` : セッションルーム画面
`POST /arkham/rooms/:id/delete` : ルーム完全削除（作成者のみ。参加者・判定ログも一括削除し `roomDeleted` 通知）
`POST /arkham/rooms/:id/leave` : ルーム退出（作成者以外の参加者のみ。自身の参加探索者をすべて外し一覧から非表示にする。ルーム本体・過去ログは保持し `participantRemoved` 通知）
`POST /arkham/rooms/:id/participants` : ルームへの探索者の後から追加（`participantAdded` 通知）
`POST /arkham/rooms/:id/participants/:characterId/delete` : ルームから特定の探索者を外す（本人または作成者のみ。過去ログは探索者名文字列で保持し `participantRemoved` 通知）
3.2 APIルート（JSON返却・Fetch API用）
`POST /api/arkham/rooms/:id/dice` : 技能連動 `CCB` ダイス判定の実行・DB保存・`newDiceLog` 配信
Request Body: `{ characterId?: number, skillName: string, target: number }`
Response: `{ status: 'ok', log: DiceLog }`
`POST /api/arkham/rooms/:id/custom-dice` : 自由ダイス（例: `1d10`, `2d6+3`）の実行・DB保存・`newDiceLog` 配信
Request Body: `{ characterId?: number, expression: string }`
Response: `{ status: 'ok', log: DiceLog }`
`POST /api/arkham/characters/:id/status` : 探索者のHP/MP/SAN更新・`characterStatusUpdated` 配信
Request Body: `{ roomId?: number, hpCurrent: number, mpCurrent: number, sanCurrent: number }`
Response: `{ status: 'ok', character: Character }`
`GET /api/arkham/rooms/:id/logs?afterId=0` : 判定ログの差分取得（3秒間隔ポーリング用）
Response: `{ status: 'ok', logs: DiceLog[] }`
---
4. 処理フロー・各層の責務（`DES-arkham-04`）
4.1 責務分割
Router (`arkhamRouter.ts`): URLルーティング、認証ミドルウェア（`requireAuthPage` / `requireAuthApi`）・CSRF検証（`verifyCsrfToken`）の適用。
Controller (`arkhamController.ts`): リクエストの入力検証、認可チェック、Service/Modelの呼び出し、EJS描画またはJSON返却。
Service (`calcService.ts`): クトゥルフ神話TRPG第6版の派生値（HP, MP, SAN, IDE, 幸運, 知識, DB, 不定の狂気境界値 `SAN * 0.2`）および技能ポイント（職業P `EDU * 20` / 興味P `INT * 10`）の計算。
Service (`diceService.ts`): 6版準拠の `CCB` 判定（`rollCcb`）および自由ダイス式（`rollCustomDice`）の安全なパース・実行。
Service (`roomSocket.ts`): Socket.IO のルーム参加（`joinRoom`）と各リアルタイムイベント配信。
Model (`arkhamModels.ts`): `db.ts` の `pool` を用いたパラメータ化クエリによるDB操作（`deleteRoom`, `removeParticipantFromRoom`, `leaveRoom`, `findRoomsByUser` のキーワード絞り込み等を含む）。
Client JS (`characterForm.js`, `arkham_room.js`): 画面上のリアルタイム計算・色変化、`Socket.IO` 受信によるDOM更新・アラート遷移、切断時の3秒HTTPポーリング自動切替・ログID重複排除。
4.2 Socket.IO リアルタイムイベント一覧
イベント名	方向	主なペイロード	動作
`joinRoom`	Client → Server	`roomId: number`	指定ルームのSocketチャンネルに参加
`newDiceLog`	Server → Client	`log: DiceLog`	判定ログ一覧の先頭に追加（ID重複排除）
`characterStatusUpdated`	Server → Client	`{ characterId, hpCurrent, hpMax, mpCurrent, mpMax, sanCurrent }`	他参加者のHP/MP/SAN表示を即時更新
`participantAdded`	Server → Client	`{ userId, characterId, characterName, displayName, hpCurrent, hpMax, mpCurrent, mpMax, sanCurrent }`	参加探索者カードを追加
`participantRemoved`	Server → Client	`{ characterId }`	参加探索者カードを削除
`roomDeleted`	Server → Client	なし	アラートを表示しダッシュボード（`/arkham`）へ遷移
---
5. DB設計（PostgreSQL / プレフィックス `arkham_`）（`DES-arkham-05`）
※ 既存の7テーブル構成を変更せずに、ルーム削除・探索者削除・ルーム退出・ルーム検索のすべてを実現する。
ルーム退出（`leaveRoom`）: `arkham_room_participants` から対象 `user_id` の参加レコードをすべて削除する（`r.creator_id <> $2` により作成者の退出は防止）。過去の判定ログ（`arkham_dice_logs`）はメッセージ文字列に探索者名が保持されるためそのまま残る。
ルーム削除（`deleteRoom`）: `ON DELETE CASCADE` および作成者一致確認（`creator_id = $2`）により、ルーム本体・参加者・判定ログを一括削除する。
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
6. セキュリティ・認証認可・例外処理（`DES-arkham-SEC-01`）
パスワード保護: `bcryptjs` を用いてハッシュ化して保存。
SQLインジェクション対策: `pg` のパラメータ化クエリ（`$1, $2...`）を徹底。
XSS対策: EJSでは `<%= %>` によるエスケープ、クライアント側JSでは `textContent` を使用。
CSRF対策: セッションに紐付けたCSRFトークンをフォームおよびFetch APIヘッダー（`X-CSRF-Token`）で検証する。
認証・認可:
未ログイン時はログイン画面へリダイレクト（APIは401）。
探索者の編集・削除・ステータス更新は `user_id` 一致確認を必須とし、不一致時は403を返す。
ルーム削除は `creator_id === userId` の作成者のみ許可。
探索者の個別削除は本人またはルーム作成者のみ許可。
ルーム退出は作成者以外の参加者のみ許可（作成者はルーム削除を使用）。
例外処理: 共通エラーハンドラ（404 / 500）を `index.ts` 末尾に追加し、内部エラー詳細やスタックトレースを画面に露出させない。
---
7. 追加・変更するファイル一覧と責務
変更する既存ファイル（最小限）
`package.json` : 追加パッケージ（`socket.io`, `express-session`, `connect-pg-simple`, `bcryptjs` および型定義）の追加
`index.ts` : `express.json()`・セッション・CSRF・`arkhamRouter` マウント・共通エラーハンドラ・Socket.IOサーバー起動および Vercel 用 `export default app` の追加
新規追加するファイル
`src/arkham/constants/skills.ts` : 6版基本59技能プリセット定義
`src/arkham/services/calcService.ts` : 能力値・派生値・DB・不定の狂気境界値の計算ロジック
`src/arkham/services/diceService.ts` : 6版準拠 `CCB` 判定および自由ダイスロジック
`src/arkham/services/roomSocket.ts` : Socket.IO ルーム参加・各イベント配信処理
`src/arkham/models/arkhamModels.ts` : DB操作（`deleteRoom`, `removeParticipantFromRoom`, `leaveRoom`, ルーム検索含む）
`src/arkham/controllers/arkhamController.ts` : 各画面・APIの制御処理
`src/arkham/routes/arkhamRouter.ts` : `/arkham` 配下のルーティング定義
`views/arkham/*.ejs` : 各画面テンプレート（login, register, dashboard, character_form, character_detail, room）
`public/arkham/js/characterForm.js` : 探索者作成画面のリアルタイム計算・UI制御
`public/js/arkham_room.js` : ルーム画面のダイス判定・自由ダイス・ステータス更新・リアルタイム送受信・3秒ポーリング
`public/arkham/css/arkham.css` : アプリ専用スタイル
---
8. 既存機能への影響と回帰テスト方針
既存の `/` および `/api/db-check` ルートはそのまま維持する。
変更後も `/` が `Hello World!` を返すこと、`/api/db-check` が `connected` を返すことを確認する。
---
9. ローカル・Vercelの実行構成と環境変数名
環境変数:
`DATABASE_URL`（既存）：Neon PostgreSQL接続文字列
`SESSION_SECRET`（新規）：セッション署名用のランダム文字列
起動構成（`index.ts`）:
ローカル実行時：`http.createServer(app)` に Socket.IO をアタッチし、`server.listen(port)` で起動。
Vercel環境：`export default app;` を利用し、サーバーレス関数として動作させる。WebSocketが利用できない場合はクライアント側（`arkham_room.js`）が自動で3秒間隔のHTTPポーリングへ切り替える。
---
10. 要件IDと設計IDの対応
要件ID (`02_requirements_md.md`)	設計ID (`03_design_md.md`)	概要
`REQ-arkham-01`	`DES-arkham-SEC-01`	認証・セッション（PostgreSQL保存）
`REQ-arkham-02`〜`04`	`DES-arkham-04`, `DES-arkham-05`	能力値・派生値・59技能・職業Pチェック制
`REQ-arkham-05`〜`06`	`DES-arkham-02`, `DES-arkham-03`	探索者CRUD・ログイン必須共有ビュー
`REQ-arkham-07`, `07a`	`DES-arkham-02`, `DES-arkham-03`, `DES-arkham-05`	ルーム作成・参加・削除・退出・探索者個別削除・ルーム検索
`REQ-arkham-08`, `08a`, `09`	`DES-arkham-03`, `DES-arkham-04`	`CCB` 判定・自由ダイス・HP/MP/SAN更新・ログ永続化
`REQ-arkham-10`, `10a`	`DES-arkham-04`	ハイブリッド通信・Socket.IO各種イベント同期拡張
`REQ-arkham-12`〜`15`	`DES-arkham-01`, `DES-arkham-05`	ファイル分割・`arkham_`プレフィックス・既存維持
`REQ-arkham-SEC-01`〜`07`	`DES-arkham-SEC-01`	ハッシュ化・SQLi/XSS/CSRF対策・認可（削除・退出権限含む）・検証
