import { Server as SocketIOServer, Socket } from 'socket.io';
import { ArkhamDiceLog } from '../models/arkhamModels';

let ioInstance: SocketIOServer | null = null;

/**
 * Socket.IO サーバーを初期化し、ルーム参加イベントを登録する
 */
export function initRoomSocket(io: SocketIOServer): void {
  ioInstance = io;

  io.on('connection', (socket: Socket) => {
    socket.on('joinRoom', (roomId: unknown) => {
      const parsedId = Number(roomId);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        socket.join(`arkham-room-${parsedId}`);
      }
    });
  });
}

/**
 * 判定ログを該当ルームのクライアントへ即時配信する
 */
export function emitNewDiceLog(roomId: number, log: ArkhamDiceLog): void {
  if (!ioInstance) return;
  ioInstance.to(`arkham-room-${roomId}`).emit('newDiceLog', log);
}

/**
 * 探索者のステータス更新（HP/MP/SAN）を該当ルームのクライアントへ即時配信する
 */
export function emitCharacterStatusUpdated(
  roomId: number,
  payload: {
    characterId: number;
    hpCurrent: number;
    mpCurrent: number;
    sanCurrent: number;
    hpMax: number;
    mpMax: number;
  }
): void {
  if (!ioInstance) return;
  ioInstance.to(`arkham-room-${roomId}`).emit('characterStatusUpdated', payload);
}

/**
 * 新しくルームに追加された探索者を該当ルームのクライアントへ即時配信する
 */
export function emitParticipantAdded(
  roomId: number,
  payload: {
    userId: number;
    characterId: number;
    characterName: string;
    displayName: string;
    hpCurrent: number;
    hpMax: number;
    mpCurrent: number;
    mpMax: number;
    sanCurrent: number;
  }
): void {
  if (!ioInstance) return;
  ioInstance.to(`arkham-room-${roomId}`).emit('participantAdded', payload);
}

/**
 * ルームから外された探索者を該当ルームのクライアントへ即時配信する
 */
export function emitParticipantRemoved(
  roomId: number,
  payload: { characterId: number }
): void {
  if (!ioInstance) return;
  ioInstance.to(`arkham-room-${roomId}`).emit('participantRemoved', payload);
}

/**
 * ルーム削除を該当ルームのクライアントへ即時配信する
 */
export function emitRoomDeleted(roomId: number): void {
  if (!ioInstance) return;
  ioInstance.to(`arkham-room-${roomId}`).emit('roomDeleted', { roomId });
}