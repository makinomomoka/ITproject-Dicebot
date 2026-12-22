import { Router } from 'express';
import {
  ensureCsrfToken,
  verifyCsrfToken,
  requireAuthPage,
  requireAuthApi,
  showLogin,
  handleLogin,
  showRegister,
  handleRegister,
  handleLogout,
  showDashboard,
  showNewCharacter,
  handleCreateCharacter,
  showCharacterDetail,
  showEditCharacter,
  handleUpdateCharacter,
  handleDeleteCharacter,
  handleCreateRoom,
  handleJoinRoom,
  showRoom,
  apiRollDice,
  apiGetLogs,
} from '../controllers/arkhamController';

export const arkhamRouter = Router();

arkhamRouter.use(ensureCsrfToken);

// 認証（ログイン不要）
arkhamRouter.get('/arkham/login', showLogin);
arkhamRouter.post('/arkham/login', verifyCsrfToken, handleLogin);
arkhamRouter.get('/arkham/register', showRegister);
arkhamRouter.post('/arkham/register', verifyCsrfToken, handleRegister);
arkhamRouter.post('/arkham/logout', verifyCsrfToken, handleLogout);

// ダッシュボード
arkhamRouter.get('/arkham', requireAuthPage, showDashboard);

// 探索者シート CRUD・共有ビュー
arkhamRouter.get('/arkham/characters/new', requireAuthPage, showNewCharacter);
arkhamRouter.post('/arkham/characters', requireAuthPage, verifyCsrfToken, handleCreateCharacter);
arkhamRouter.get('/arkham/characters/:id', requireAuthPage, showCharacterDetail);
arkhamRouter.get('/arkham/characters/:id/edit', requireAuthPage, showEditCharacter);
arkhamRouter.post('/arkham/characters/:id', requireAuthPage, verifyCsrfToken, handleUpdateCharacter);
arkhamRouter.post('/arkham/characters/:id/delete', requireAuthPage, verifyCsrfToken, handleDeleteCharacter);

// ルーム管理
arkhamRouter.post('/arkham/rooms', requireAuthPage, verifyCsrfToken, handleCreateRoom);
arkhamRouter.post('/arkham/rooms/join', requireAuthPage, verifyCsrfToken, handleJoinRoom);
arkhamRouter.get('/arkham/rooms/:id', requireAuthPage, showRoom);

// API（ダイス判定・3秒ポーリング用）
arkhamRouter.post('/api/arkham/rooms/:id/dice', requireAuthApi, verifyCsrfToken, apiRollDice);
arkhamRouter.get('/api/arkham/rooms/:id/logs', requireAuthApi, apiGetLogs);
