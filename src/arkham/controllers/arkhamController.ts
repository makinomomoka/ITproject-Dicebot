import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { SKILL_PRESETS } from '../constants/skills';
import { calculateDerivedStats, clampStat } from '../services/calcService';
import { rollCcb, rollCustomDice } from '../services/diceService';
import {
  emitNewDiceLog,
  emitCharacterStatusUpdated,
  emitParticipantAdded,
  emitParticipantRemoved,
  emitRoomDeleted,
} from '../services/roomSocket';
import 'express-session';
import {
  findUserByEmail,
  createUser,
  findCharactersByUser,
  findCharacterById,
  createCharacter,
  updateCharacter,
  deleteCharacter,
  findRoomsByUser,
  createRoom,
  findRoomByInviteCode,
  findRoomById,
  joinRoom,
  findRoomParticipants,
  createDiceLog,
  findDiceLogsAfterId,
  updateCharacterStatus,
  addParticipantToRoom,
  deleteRoom,
  removeParticipantFromRoom,
  leaveRoom,
  CharacterSkillInput,
} from '../models/arkhamModels';

// ------------------------------
// セッション型拡張
// ------------------------------
declare module 'express-session' {
  interface SessionData {
    arkhamUserId?: number;
    arkhamDisplayName?: string;
    csrfToken?: string;
  }
}

// ------------------------------
// ミドルウェア（認証・CSRF）
// ------------------------------
export function ensureCsrfToken(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(24).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;
  res.locals.currentUser = req.session.arkhamUserId
    ? {
        id: req.session.arkhamUserId,
        displayName: req.session.arkhamDisplayName ?? '探索者',
      }
    : null;
  next();
}

export function verifyCsrfToken(req: Request, res: Response, next: NextFunction): void {
  const token = (req.body?._csrf as string) || req.get('X-CSRF-Token');
  if (!req.session.csrfToken || !token || token !== req.session.csrfToken) {
    if (req.path.startsWith('/api/')) {
      res.status(403).json({ status: 'error', message: 'CSRFトークンが無効です' });
      return;
    }
    res.status(403).send('不正なリクエストです（CSRFトークン不一致）');
    return;
  }
  next();
}

export function requireAuthPage(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.arkhamUserId) {
    res.redirect('/arkham/login');
    return;
  }
  next();
}

export function requireAuthApi(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.arkhamUserId) {
    res.status(401).json({ status: 'error', message: 'ログインが必要です' });
    return;
  }
  next();
}

// ------------------------------
// 技能フォームデータの安全なパース
// ------------------------------
function parseSkillsFromBody(body: Record<string, unknown>): CharacterSkillInput[] {
  const skills: CharacterSkillInput[] = [];
  const rawSkills = body.skills;
  if (!Array.isArray(rawSkills)) return skills;

  for (const item of rawSkills) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const skillName = String(s.skillName ?? '').trim().slice(0, 100);
    if (!skillName) continue;

    const category = String(s.category ?? '知識技能').trim().slice(0, 50);
    const baseValue = Math.max(0, Math.min(100, Math.trunc(Number(s.baseValue) || 0)));
    const isJobSkill = s.isJobSkill === 'on' || s.isJobSkill === 'true' || s.isJobSkill === true;
    const jobPoints = isJobSkill ? Math.max(0, Math.min(99, Math.trunc(Number(s.jobPoints) || 0))) : 0;
    const interestPoints = Math.max(0, Math.min(99, Math.trunc(Number(s.interestPoints) || 0)));
    const otherPoints = Math.max(-99, Math.min(99, Math.trunc(Number(s.otherPoints) || 0)));
    const isCustom = s.isCustom === 'true' || s.isCustom === true;

    skills.push({
      category,
      skillName,
      baseValue,
      isJobSkill,
      jobPoints,
      interestPoints,
      otherPoints,
      isCustom,
    });
  }
  return skills;
}

// ------------------------------
// 1. 認証画面・処理
// ------------------------------
export function showLogin(req: Request, res: Response): void {
  res.render('arkham/login', { error: null });
}

export async function handleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');

    if (!email || !password) {
      res.status(400).render('arkham/login', { error: 'メールアドレスとパスワードを入力してください' });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user) {
      res.status(401).render('arkham/login', { error: 'メールアドレスまたはパスワードが正しくありません' });
      return;
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      res.status(401).render('arkham/login', { error: 'メールアドレスまたはパスワードが正しくありません' });
      return;
    }

    req.session.arkhamUserId = user.id;
    req.session.arkhamDisplayName = user.display_name;
    res.redirect('/arkham');
  } catch (error) {
    next(error);
  }
}

export function showRegister(req: Request, res: Response): void {
  res.render('arkham/register', { error: null });
}

export async function handleRegister(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');
    const displayName = String(req.body.displayName ?? '').trim().slice(0, 100);

    if (!email || !password || !displayName) {
      res.status(400).render('arkham/register', { error: 'すべての項目を入力してください' });
      return;
    }
    if (password.length < 6) {
      res.status(400).render('arkham/register', { error: 'パスワードは6文字以上にしてください' });
      return;
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      res.status(400).render('arkham/register', { error: 'このメールアドレスは既に登録されています' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await createUser(email, passwordHash, displayName);

    req.session.arkhamUserId = user.id;
    req.session.arkhamDisplayName = user.display_name;
    res.redirect('/arkham');
  } catch (error) {
    next(error);
  }
}

export function handleLogout(req: Request, res: Response): void {
  req.session.destroy(() => {
    res.redirect('/arkham/login');
  });
}

// ------------------------------
// 2. ダッシュボード
// ------------------------------
export async function showDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const keyword = String(req.query.q ?? '').trim();
    const roomKeyword = String(req.query.roomQ ?? '').trim();

    const [characters, rooms] = await Promise.all([
      findCharactersByUser(userId, keyword),
      findRoomsByUser(userId, roomKeyword),
    ]);

    res.render('arkham/dashboard', { characters, rooms, keyword, roomKeyword });
  } catch (error) {
    next(error);
  }
}

// ------------------------------
// 3. 探索者シート CRUD・共有ビュー
// ------------------------------
export function showNewCharacter(_req: Request, res: Response): void {
  const defaultSkills = SKILL_PRESETS.map((p) => ({
    category: p.category,
    skill_name: p.name,
    base_value: p.baseValue,
    is_job_skill: false,
    job_points: 0,
    interest_points: 0,
    other_points: 0,
    is_custom: false,
  }));

  res.render('arkham/character_form', {
    mode: 'new',
    character: null,
    skills: defaultSkills,
    error: null,
  });
}

export async function handleCreateCharacter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const name = String(req.body.name ?? '').trim().slice(0, 100);
    if (!name) {
      res.status(400).send('探索者の名前は必須です');
      return;
    }

    const baseStats = {
      str: clampStat(Number(req.body.str)),
      con: clampStat(Number(req.body.con)),
      pow: clampStat(Number(req.body.pow)),
      dex: clampStat(Number(req.body.dex)),
      app: clampStat(Number(req.body.app)),
      siz: clampStat(Number(req.body.siz)),
      intVal: clampStat(Number(req.body.int_val)),
      edu: clampStat(Number(req.body.edu)),
    };
    const derivedStats = calculateDerivedStats(baseStats);

    const hpCurrent = Math.max(0, Math.trunc(Number(req.body.hp_current ?? derivedStats.hpMax)));
    const mpCurrent = Math.max(0, Math.trunc(Number(req.body.mp_current ?? derivedStats.mpMax)));
    const sanCurrent = Math.max(0, Math.trunc(Number(req.body.san_current ?? derivedStats.sanInit)));

    const ageRaw = req.body.age ? Math.trunc(Number(req.body.age)) : null;
    const skills = parseSkillsFromBody(req.body);

    const characterId = await createCharacter({
      userId,
      name,
      furigana: String(req.body.furigana ?? '').trim().slice(0, 100) || null,
      occupation: String(req.body.occupation ?? '').trim().slice(0, 100) || null,
      age: Number.isFinite(ageRaw) ? ageRaw : null,
      gender: String(req.body.gender ?? '').trim().slice(0, 20) || null,
      height: String(req.body.height ?? '').trim().slice(0, 50) || null,
      weight: String(req.body.weight ?? '').trim().slice(0, 50) || null,
      imageUrl: String(req.body.image_url ?? '').trim() || null,
      baseStats,
      derivedStats,
      hpCurrent,
      mpCurrent,
      sanCurrent,
      skills,
    });

    res.redirect(`/arkham/characters/${characterId}`);
  } catch (error) {
    next(error);
  }
}

export async function showCharacterDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const characterId = Number(req.params.id);
    if (!Number.isInteger(characterId) || characterId <= 0) {
      res.status(404).send('探索者が見つかりません');
      return;
    }

    const character = await findCharacterById(characterId);
    if (!character) {
      res.status(404).send('探索者が見つかりません');
      return;
    }

    const isOwner = character.user_id === req.session.arkhamUserId;
    res.render('arkham/character_detail', { character, isOwner });
  } catch (error) {
    next(error);
  }
}

export async function showEditCharacter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const characterId = Number(req.params.id);
    const character = await findCharacterById(characterId);
    if (!character) {
      res.status(404).send('探索者が見つかりません');
      return;
    }
    if (character.user_id !== req.session.arkhamUserId) {
      res.status(403).send('この探索者を編集する権限がありません');
      return;
    }

    res.render('arkham/character_form', {
      mode: 'edit',
      character,
      skills: character.skills,
      error: null,
    });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateCharacter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const characterId = Number(req.params.id);
    const name = String(req.body.name ?? '').trim().slice(0, 100);
    if (!name) {
      res.status(400).send('探索者の名前は必須です');
      return;
    }

    const baseStats = {
      str: clampStat(Number(req.body.str)),
      con: clampStat(Number(req.body.con)),
      pow: clampStat(Number(req.body.pow)),
      dex: clampStat(Number(req.body.dex)),
      app: clampStat(Number(req.body.app)),
      siz: clampStat(Number(req.body.siz)),
      intVal: clampStat(Number(req.body.int_val)),
      edu: clampStat(Number(req.body.edu)),
    };
    const derivedStats = calculateDerivedStats(baseStats);

    const hpCurrent = Math.max(0, Math.trunc(Number(req.body.hp_current ?? derivedStats.hpMax)));
    const mpCurrent = Math.max(0, Math.trunc(Number(req.body.mp_current ?? derivedStats.mpMax)));
    const sanCurrent = Math.max(0, Math.trunc(Number(req.body.san_current ?? derivedStats.sanInit)));
    const ageRaw = req.body.age ? Math.trunc(Number(req.body.age)) : null;
    const skills = parseSkillsFromBody(req.body);

    const updated = await updateCharacter(characterId, userId, {
      name,
      furigana: String(req.body.furigana ?? '').trim().slice(0, 100) || null,
      occupation: String(req.body.occupation ?? '').trim().slice(0, 100) || null,
      age: Number.isFinite(ageRaw) ? ageRaw : null,
      gender: String(req.body.gender ?? '').trim().slice(0, 20) || null,
      height: String(req.body.height ?? '').trim().slice(0, 50) || null,
      weight: String(req.body.weight ?? '').trim().slice(0, 50) || null,
      imageUrl: String(req.body.image_url ?? '').trim() || null,
      baseStats,
      derivedStats,
      hpCurrent,
      mpCurrent,
      sanCurrent,
      skills,
    });

    if (!updated) {
      res.status(403).send('探索者が見つからないか、編集権限がありません');
      return;
    }

    res.redirect(`/arkham/characters/${characterId}`);
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteCharacter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const characterId = Number(req.params.id);
    const deleted = await deleteCharacter(characterId, userId);
    if (!deleted) {
      res.status(403).send('探索者が見つからないか、削除権限がありません');
      return;
    }
    res.redirect('/arkham');
  } catch (error) {
    next(error);
  }
}

// ------------------------------
// 4. セッションルーム
// ------------------------------
export async function handleCreateRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const name = String(req.body.name ?? '').trim().slice(0, 100);
    if (!name) {
      res.status(400).send('ルーム名は必須です');
      return;
    }
    const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const room = await createRoom(name, userId, inviteCode);
    res.redirect(`/arkham/rooms/${room.id}`);
  } catch (error) {
    next(error);
  }
}

export async function handleJoinRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session.arkhamUserId!;
    const inviteCode = String(req.body.inviteCode ?? '').trim().toUpperCase();
    const characterId = Number(req.body.characterId);

    const room = await findRoomByInviteCode(inviteCode);
    if (!room) {
      res.status(404).send('該当する招待コードのルームが見つかりません');
      return;
    }

    const character = await findCharacterById(characterId);
    if (!character || character.user_id !== userId) {
      res.status(403).send('自身の探索者を選択してください');
      return;
    }

    await joinRoom(room.id, userId, characterId);

    emitParticipantAdded(room.id, {
      userId,
      characterId: character.id,
      characterName: character.name,
      displayName: req.session.arkhamDisplayName ?? '探索者',
      hpCurrent: character.hp_current,
      hpMax: character.hp_max,
      mpCurrent: character.mp_current,
      mpMax: character.mp_max,
      sanCurrent: character.san_current,
    });

    res.redirect(`/arkham/rooms/${room.id}`);
  } catch (error) {
    next(error);
  }
}

export async function showRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const room = await findRoomById(roomId);
    if (!room) {
      res.status(404).send('ルームが見つかりません');
      return;
    }

    const userId = req.session.arkhamUserId!;
    const [participants, myCharacters, logs] = await Promise.all([
      findRoomParticipants(roomId),
      findCharactersByUser(userId),
      findDiceLogsAfterId(roomId, 0),
    ]);

    // ルームに参加している自分の探索者をすべて技能付きで取得
    const myParticipantRows = participants.filter((p) => p.user_id === userId);
    const myRoomCharacters = [];
    for (const p of myParticipantRows) {
      const charWithSkills = await findCharacterById(p.character_id);
      if (charWithSkills) {
        myRoomCharacters.push(charWithSkills);
      }
    }

    res.render('arkham/room', {
      room,
      participants,
      myCharacters,
      myRoomCharacters,
      activeCharacter: myRoomCharacters[0] || null,
      logs,
    });
  } catch (error) {
    next(error);
  }
}

export async function handleAddRoomParticipant(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;
    const characterId = Number(req.body.characterId);

    if (Number.isInteger(characterId) && characterId > 0) {
      const character = await findCharacterById(characterId);
      if (!character || character.user_id !== userId) {
        res.status(403).send('自身の探索者を選択してください');
        return;
      }
      await addParticipantToRoom(roomId, userId, characterId);

      emitParticipantAdded(roomId, {
        userId,
        characterId: character.id,
        characterName: character.name,
        displayName: req.session.arkhamDisplayName ?? '探索者',
        hpCurrent: character.hp_current,
        hpMax: character.hp_max,
        mpCurrent: character.mp_current,
        mpMax: character.mp_max,
        sanCurrent: character.san_current,
      });
    }

    res.redirect(`/arkham/rooms/${roomId}`);
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;

    if (!Number.isInteger(roomId) || roomId <= 0) {
      res.status(400).send('不正なルームIDです');
      return;
    }

    const deleted = await deleteRoom(roomId, userId);
    if (!deleted) {
      res.status(403).send('ルームが見つからないか、削除権限がありません');
      return;
    }

    emitRoomDeleted(roomId);
    res.redirect('/arkham');
  } catch (error) {
    next(error);
  }
}

export async function handleRemoveRoomParticipant(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const characterId = Number(req.params.characterId);
    const userId = req.session.arkhamUserId!;

    if (
      !Number.isInteger(roomId) ||
      roomId <= 0 ||
      !Number.isInteger(characterId) ||
      characterId <= 0
    ) {
      res.status(400).send('不正なパラメータです');
      return;
    }

    const removed = await removeParticipantFromRoom(roomId, characterId, userId);
    if (!removed) {
      res.status(403).send('この探索者をルームから外す権限がありません');
      return;
    }

    emitParticipantRemoved(roomId, { characterId });
    res.redirect(`/arkham/rooms/${roomId}`);
  } catch (error) {
    next(error);
  }
}

export async function handleLeaveRoom(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;

    if (!Number.isInteger(roomId) || roomId <= 0) {
      res.status(400).send('不正なルームIDです');
      return;
    }

    const removedCharacterIds = await leaveRoom(roomId, userId);

    // リアルタイムで他ユーザーの画面からも外した探索者カードを消す
    removedCharacterIds.forEach((characterId) => {
      emitParticipantRemoved(roomId, { characterId });
    });

    res.redirect('/arkham');
  } catch (error) {
    next(error);
  }
}

// ------------------------------
// 5. API（ダイス判定・自由ダイス・ステータス更新・ポーリング差分取得）
// ------------------------------
export async function apiRollDice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;
    const skillName = String(req.body.skillName ?? '').trim().slice(0, 100);
    const target = Number(req.body.target);
    const characterId = req.body.characterId ? Number(req.body.characterId) : null;

    if (!Number.isInteger(roomId) || roomId <= 0 || !skillName || !Number.isFinite(target)) {
      res.status(400).json({ status: 'error', message: '不正なパラメータです' });
      return;
    }

    let characterName: string | null = null;
    if (characterId && Number.isInteger(characterId)) {
      const character = await findCharacterById(characterId);
      if (character) characterName = character.name;
    }

    const result = rollCcb(skillName, target, characterName);
    const log = await createDiceLog({
      roomId,
      characterId: characterId && Number.isInteger(characterId) ? characterId : null,
      userId,
      command: result.expression,
      rollValue: result.rolled,
      targetValue: result.target,
      resultLabel: result.resultLabel,
      message: result.message,
    });

    emitNewDiceLog(roomId, log);

    res.json({ status: 'ok', log });
  } catch (error) {
    next(error);
  }
}

export async function apiRollCustomDice(req: Request, res: Response): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;
    const expression = String(req.body.expression ?? '');
    const characterId = req.body.characterId ? Number(req.body.characterId) : null;

    let characterName: string | null = null;
    if (characterId && Number.isInteger(characterId)) {
      const character = await findCharacterById(characterId);
      if (character) characterName = character.name;
    }

    const result = rollCustomDice(expression, characterName);
    const log = await createDiceLog({
      roomId,
      characterId: characterId && Number.isInteger(characterId) ? characterId : null,
      userId,
      command: result.expression,
      rollValue: result.rolled,
      targetValue: 0,
      resultLabel: '通常',
      message: result.message,
    });

    emitNewDiceLog(roomId, log);

    res.json({ status: 'ok', log });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'ダイス判定に失敗しました' });
  }
}

export async function apiUpdateCharacterStatus(req: Request, res: Response): Promise<void> {
  try {
    const characterId = Number(req.params.id);
    const userId = req.session.arkhamUserId!;
    const hpCurrent = Number(req.body.hpCurrent);
    const mpCurrent = Number(req.body.mpCurrent);
    const sanCurrent = Number(req.body.sanCurrent);
    const roomId = req.body.roomId ? Number(req.body.roomId) : null;

    if (![hpCurrent, mpCurrent, sanCurrent].every(Number.isFinite)) {
      res.status(400).json({ status: 'error', message: '数値を入力してください' });
      return;
    }

    const updated = await updateCharacterStatus(
      characterId,
      userId,
      hpCurrent,
      mpCurrent,
      sanCurrent
    );
    if (!updated) {
      res.status(403).json({ status: 'error', message: 'この探索者を更新する権限がありません' });
      return;
    }

    if (roomId && Number.isInteger(roomId)) {
      emitCharacterStatusUpdated(roomId, {
        characterId: updated.id,
        hpCurrent: updated.hp_current,
        mpCurrent: updated.mp_current,
        sanCurrent: updated.san_current,
        hpMax: updated.hp_max,
        mpMax: updated.mp_max,
      });
    }

    res.json({ status: 'ok', character: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: 'error', message: 'ステータスの更新に失敗しました' });
  }
}

export async function apiGetLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = Number(req.params.id);
    const afterId = Math.max(0, Math.trunc(Number(req.query.afterId) || 0));

    if (!Number.isInteger(roomId) || roomId <= 0) {
      res.status(400).json({ status: 'error', message: '不正なルームIDです' });
      return;
    }

    const logs = await findDiceLogsAfterId(roomId, afterId);
    res.json({ status: 'ok', logs });
  } catch (error) {
    next(error);
  }
}

// ------------------------------
// 0. トップページ（LP）
// ------------------------------
export function showLp(req: Request, res: Response): void {
  res.render('arkham/lp');
}