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