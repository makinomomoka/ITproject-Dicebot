-- ============================================================================
-- Arkham Roller テーブル作成SQL（PostgreSQL / Neon用）
-- すべて専用プレフィックス arkham_ を付与し、既存テーブルには影響を与えません
-- ============================================================================

-- 1. セッション保存用（connect-pg-simple）
CREATE TABLE IF NOT EXISTS arkham_sessions (
  sid varchar NOT NULL PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_arkham_sessions_expire
  ON arkham_sessions (expire);

-- 2. ユーザー情報
CREATE TABLE IF NOT EXISTS arkham_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 探索者シート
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

-- 4. 探索者の技能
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

-- 5. セッションルーム
CREATE TABLE IF NOT EXISTS arkham_rooms (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  invite_code VARCHAR(32) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. ルーム参加情報
CREATE TABLE IF NOT EXISTS arkham_room_participants (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES arkham_rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES arkham_users(id) ON DELETE CASCADE,
  character_id INTEGER NOT NULL REFERENCES arkham_characters(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. 判定ログ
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

CREATE INDEX IF NOT EXISTS idx_arkham_dice_logs_room_id
  ON arkham_dice_logs (room_id, id);