import { pool } from '../../../db';
import { BaseStats, DerivedStats } from '../services/calcService';
// ------------------------------
// 型定義
// ------------------------------
export interface ArkhamUser {
  id: number;
  email: string;
  password_hash: string;
  display_name: string;
  created_at: Date;
}

export interface CharacterSkillInput {
  category: string;
  skillName: string;
  baseValue: number;
  isJobSkill: boolean;
  jobPoints: number;
  interestPoints: number;
  otherPoints: number;
  isCustom: boolean;
}

export interface CharacterCreateInput {
  userId: number;
  name: string;
  furigana?: string | null;
  occupation?: string | null;
  age?: number | null;
  gender?: string | null;
  height?: string | null;
  weight?: string | null;
  imageUrl?: string | null;
  baseStats: BaseStats;
  derivedStats: DerivedStats;
  hpCurrent: number;
  mpCurrent: number;
  sanCurrent: number;
  skills: CharacterSkillInput[];
}

export interface ArkhamDiceLog {
  id: number;
  room_id: number;
  character_id: number | null;
  user_id: number;
  command: string;
  roll_value: number;
  target_value: number;
  result_label: string;
  message: string;
  created_at: Date;
}

// ------------------------------
// 1. ユーザー操作（arkham_users）
// ------------------------------
export async function findUserByEmail(email: string): Promise<ArkhamUser | null> {
  const result = await pool.query<ArkhamUser>(
    'SELECT id, email, password_hash, display_name, created_at FROM arkham_users WHERE email = $1',
    [email]
  );
  return result.rows[0] ?? null;
}

export async function findUserById(id: number): Promise<Omit<ArkhamUser, 'password_hash'> | null> {
  const result = await pool.query<Omit<ArkhamUser, 'password_hash'>>(
    'SELECT id, email, display_name, created_at FROM arkham_users WHERE id = $1',
    [id]
  );
  return result.rows[0] ?? null;
}

export async function createUser(
  email: string,
  passwordHash: string,
  displayName: string
): Promise<Omit<ArkhamUser, 'password_hash'>> {
  const result = await pool.query<Omit<ArkhamUser, 'password_hash'>>(
    `INSERT INTO arkham_users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id, email, display_name, created_at`,
    [email, passwordHash, displayName]
  );
  return result.rows[0];
}

// ------------------------------
// 2. 探索者シート操作（arkham_characters / arkham_character_skills）
// ------------------------------
export async function findCharactersByUser(userId: number, keyword?: string) {
  if (keyword && keyword.trim() !== '') {
    const like = `%${keyword.trim()}%`;
    const result = await pool.query(
      `SELECT id, user_id, name, occupation, hp_max, hp_current, mp_max, mp_current, san_init, san_current, image_url, updated_at
       FROM arkham_characters
       WHERE user_id = $1 AND (name ILIKE $2 OR COALESCE(occupation, '') ILIKE $2)
       ORDER BY updated_at DESC`,
      [userId, like]
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT id, user_id, name, occupation, hp_max, hp_current, mp_max, mp_current, san_init, san_current, image_url, updated_at
     FROM arkham_characters
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function findCharacterById(characterId: number) {
  const charRes = await pool.query(
    'SELECT * FROM arkham_characters WHERE id = $1',
    [characterId]
  );
  const character = charRes.rows[0];
  if (!character) return null;

  const skillsRes = await pool.query(
    `SELECT * FROM arkham_character_skills
     WHERE character_id = $1
     ORDER BY id ASC`,
    [characterId]
  );

  return {
    ...character,
    skills: skillsRes.rows,
  };
}

export async function createCharacter(input: CharacterCreateInput): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { baseStats: b, derivedStats: d } = input;
    const charRes = await client.query<{ id: number }>(
      `INSERT INTO arkham_characters (
        user_id, name, furigana, occupation, age, gender, height, weight, image_url,
        str, con, pow, dex, app, siz, int_val, edu,
        hp_max, hp_current, mp_max, mp_current, san_init, san_current,
        ide, luck, know, db, indefinite_insanity, job_points_max, interest_points_max
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9,
        $10, $11, $12, $13, $14, $15, $16, $17,
        $18, $19, $20, $21, $22, $23,
        $24, $25, $26, $27, $28, $29, $30
      ) RETURNING id`,
      [
        input.userId,
        input.name,
        input.furigana ?? null,
        input.occupation ?? null,
        input.age ?? null,
        input.gender ?? null,
        input.height ?? null,
        input.weight ?? null,
        input.imageUrl ?? null,
        b.str,
        b.con,
        b.pow,
        b.dex,
        b.app,
        b.siz,
        b.intVal,
        b.edu,
        d.hpMax,
        input.hpCurrent,
        d.mpMax,
        input.mpCurrent,
        d.sanInit,
        input.sanCurrent,
        d.ide,
        d.luck,
        d.know,
        d.db,
        d.indefiniteInsanity,
        d.jobPointsMax,
        d.interestPointsMax,
      ]
    );

    const characterId = charRes.rows[0].id;

    for (const s of input.skills) {
      await client.query(
        `INSERT INTO arkham_character_skills (
          character_id, category, skill_name, base_value, is_job_skill,
          job_points, interest_points, other_points, is_custom
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          characterId,
          s.category,
          s.skillName,
          s.baseValue,
          s.isJobSkill,
          s.jobPoints,
          s.interestPoints,
          s.otherPoints,
          s.isCustom,
        ]
      );
    }

    await client.query('COMMIT');
    return characterId;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateCharacter(
  characterId: number,
  userId: number,
  input: Omit<CharacterCreateInput, 'userId'>
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { baseStats: b, derivedStats: d } = input;
    const updateRes = await client.query(
      `UPDATE arkham_characters SET
        name = $1, furigana = $2, occupation = $3, age = $4, gender = $5,
        height = $6, weight = $7, image_url = $8,
        str = $9, con = $10, pow = $11, dex = $12, app = $13, siz = $14, int_val = $15, edu = $16,
        hp_max = $17, hp_current = $18, mp_max = $19, mp_current = $20,
        san_init = $21, san_current = $22, ide = $23, luck = $24, know = $25,
        db = $26, indefinite_insanity = $27, job_points_max = $28, interest_points_max = $29,
        updated_at = NOW()
       WHERE id = $30 AND user_id = $31`,
      [
        input.name,
        input.furigana ?? null,
        input.occupation ?? null,
        input.age ?? null,
        input.gender ?? null,
        input.height ?? null,
        input.weight ?? null,
        input.imageUrl ?? null,
        b.str,
        b.con,
        b.pow,
        b.dex,
        b.app,
        b.siz,
        b.intVal,
        b.edu,
        d.hpMax,
        input.hpCurrent,
        d.mpMax,
        input.mpCurrent,
        d.sanInit,
        input.sanCurrent,
        d.ide,
        d.luck,
        d.know,
        d.db,
        d.indefiniteInsanity,
        d.jobPointsMax,
        d.interestPointsMax,
        characterId,
        userId,
      ]
    );

    if (updateRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    await client.query('DELETE FROM arkham_character_skills WHERE character_id = $1', [characterId]);

    for (const s of input.skills) {
      await client.query(
        `INSERT INTO arkham_character_skills (
          character_id, category, skill_name, base_value, is_job_skill,
          job_points, interest_points, other_points, is_custom
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          characterId,
          s.category,
          s.skillName,
          s.baseValue,
          s.isJobSkill,
          s.jobPoints,
          s.interestPoints,
          s.otherPoints,
          s.isCustom,
        ]
      );
    }

    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteCharacter(characterId: number, userId: number): Promise<boolean> {
  const result = await pool.query(
    'DELETE FROM arkham_characters WHERE id = $1 AND user_id = $2',
    [characterId, userId]
  );
  return (result.rowCount ?? 0) > 0;
}

// ------------------------------
// 3. セッションルーム操作（arkham_rooms / arkham_room_participants）
// ------------------------------
export async function findRoomsByUser(userId: number, keyword?: string) {
  if (keyword && keyword.trim() !== '') {
    const like = `%${keyword.trim()}%`;
    const result = await pool.query(
      `SELECT DISTINCT r.id, r.name, r.creator_id, r.invite_code, r.created_at
       FROM arkham_rooms r
       LEFT JOIN arkham_room_participants p ON r.id = p.room_id
       WHERE (r.creator_id = $1 OR p.user_id = $1)
         AND (r.name ILIKE $2 OR r.invite_code ILIKE $2)
       ORDER BY r.created_at DESC`,
      [userId, like]
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT DISTINCT r.id, r.name, r.creator_id, r.invite_code, r.created_at
     FROM arkham_rooms r
     LEFT JOIN arkham_room_participants p ON r.id = p.room_id
     WHERE r.creator_id = $1 OR p.user_id = $1
     ORDER BY r.created_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function createRoom(name: string, creatorId: number, inviteCode: string) {
  const result = await pool.query(
    `INSERT INTO arkham_rooms (name, creator_id, invite_code)
     VALUES ($1, $2, $3)
     RETURNING id, name, creator_id, invite_code, created_at`,
    [name, creatorId, inviteCode]
  );
  return result.rows[0];
}

export async function findRoomByInviteCode(inviteCode: string) {
  const result = await pool.query(
    'SELECT id, name, creator_id, invite_code, created_at FROM arkham_rooms WHERE invite_code = $1',
    [inviteCode]
  );
  return result.rows[0] ?? null;
}

export async function findRoomById(roomId: number) {
  const result = await pool.query(
    'SELECT id, name, creator_id, invite_code, created_at FROM arkham_rooms WHERE id = $1',
    [roomId]
  );
  return result.rows[0] ?? null;
}

export async function joinRoom(roomId: number, userId: number, characterId: number) {
  const existing = await pool.query(
    'SELECT id FROM arkham_room_participants WHERE room_id = $1 AND character_id = $2',
    [roomId, characterId]
  );
  if (existing.rows.length > 0) return;

  await pool.query(
    `INSERT INTO arkham_room_participants (room_id, user_id, character_id)
     VALUES ($1, $2, $3)`,
    [roomId, userId, characterId]
  );
}

export async function findRoomParticipants(roomId: number) {
  const result = await pool.query(
    `SELECT p.id, p.user_id, p.character_id, u.display_name,
            c.name AS character_name, c.hp_max, c.hp_current, c.mp_max, c.mp_current,
            c.san_init, c.san_current, c.indefinite_insanity
     FROM arkham_room_participants p
     JOIN arkham_users u ON p.user_id = u.id
     JOIN arkham_characters c ON p.character_id = c.id
     WHERE p.room_id = $1
     ORDER BY p.joined_at ASC`,
    [roomId]
  );
  return result.rows;
}

// ------------------------------
// 4. 判定ログ操作（arkham_dice_logs）
// ------------------------------
export async function createDiceLog(params: {
  roomId: number;
  characterId?: number | null;
  userId: number;
  command: string;
  rollValue: number;
  targetValue: number;
  resultLabel: string;
  message: string;
}): Promise<ArkhamDiceLog> {
  const result = await pool.query<ArkhamDiceLog>(
    `INSERT INTO arkham_dice_logs (
      room_id, character_id, user_id, command, roll_value, target_value, result_label, message
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *`,
    [
      params.roomId,
      params.characterId ?? null,
      params.userId,
      params.command,
      params.rollValue,
      params.targetValue,
      params.resultLabel,
      params.message,
    ]
  );
  return result.rows[0];
}

export async function findDiceLogsAfterId(roomId: number, afterId: number): Promise<ArkhamDiceLog[]> {
  const result = await pool.query<ArkhamDiceLog>(
    `SELECT * FROM arkham_dice_logs
     WHERE room_id = $1 AND id > $2
     ORDER BY id ASC
     LIMIT 100`,
    [roomId, afterId]
  );
  return result.rows;
}

/**
 * 探索者のHP・MP・SANを更新（所有者のみ）
 */
export async function updateCharacterStatus(
  characterId: number,
  userId: number,
  hpCurrent: number,
  mpCurrent: number,
  sanCurrent: number
) {
  const result = await pool.query(
    `UPDATE arkham_characters
     SET hp_current = $1, mp_current = $2, san_current = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5
     RETURNING id, hp_current, mp_current, san_current, hp_max, mp_max, san_init`,
    [hpCurrent, mpCurrent, sanCurrent, characterId, userId]
  );
  return result.rows[0] || null;
}

/**
 * 参加済みルームに探索者を追加（KP・PL共通）
 */
export async function addParticipantToRoom(
  roomId: number,
  userId: number,
  characterId: number
) {
  // 既に参加済みか確認
  const existing = await pool.query(
    `SELECT * FROM arkham_room_participants
     WHERE room_id = $1 AND character_id = $2`,
    [roomId, characterId]
  );
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }

  // 未参加なら追加
  const result = await pool.query(
    `INSERT INTO arkham_room_participants (room_id, user_id, character_id)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [roomId, userId, characterId]
  );
  return result.rows[0] || null;
}
/**
 * ルームを削除（作成者のみ。関連する参加者・ログも削除）
 */
export async function deleteRoom(roomId: number, userId: number): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 作成者チェック
    const roomRes = await client.query(
      'SELECT id FROM arkham_rooms WHERE id = $1 AND creator_id = $2',
      [roomId, userId]
    );
    if (roomRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    await client.query('DELETE FROM arkham_dice_logs WHERE room_id = $1', [roomId]);
    await client.query('DELETE FROM arkham_room_participants WHERE room_id = $1', [roomId]);
    await client.query('DELETE FROM arkham_rooms WHERE id = $1 AND creator_id = $2', [roomId, userId]);

    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * ルームから探索者を外す（本人またはルーム作成者）
 * ※ arkham_dice_logs の message には探索者名が文字列で入っているためログ表示はそのまま残る
 */
export async function removeParticipantFromRoom(
  roomId: number,
  characterId: number,
  requestUserId: number
): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM arkham_room_participants p
     USING arkham_rooms r
     WHERE p.room_id = r.id
       AND p.room_id = $1
       AND p.character_id = $2
       AND (p.user_id = $3 OR r.creator_id = $3)`,
    [roomId, characterId, requestUserId]
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * 参加者がルームから退出する（そのユーザーがルームに参加させている全探索者を外す）
 * ※ ルーム本体と過去の判定ログは残る。作成者は退出不可（削除を使う）
 */
export async function leaveRoom(roomId: number, userId: number): Promise<number[]> {
  const result = await pool.query(
    `DELETE FROM arkham_room_participants p
     USING arkham_rooms r
     WHERE p.room_id = r.id
       AND p.room_id = $1
       AND p.user_id = $2
       AND r.creator_id <> $2
     RETURNING p.character_id`,
    [roomId, userId]
  );

  return result.rows.map((row) => Number(row.character_id));
}