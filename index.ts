import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { Server as SocketIOServer } from 'socket.io';
import { pool } from './db';
import { arkhamRouter } from './src/arkham/routes/arkhamRouter';
import { initRoomSocket } from './src/arkham/services/roomSocket';

const app = express(); // Expressアプリケーションを作成
const port: number = Number(process.env.PORT) || 3000; // ローカルで使用するポート番号

const PgSession = connectPgSimple(session);
const isProduction = process.env.NODE_ENV === 'production';

// ------------------------------
// Expressの基本設定
// ------------------------------
app.use(express.urlencoded({ extended: true })); // フォームから送信されたデータを受け取れるようにする
app.use(express.json()); // Fetch API等のJSONボディを受け取れるようにする
app.use(express.static(path.join(process.cwd(), 'public'))); // CSSや画像などの静的ファイルを公開する
app.set('view engine', 'ejs'); // テンプレートエンジンにEJSを設定
app.set('views', path.join(process.cwd(), 'views')); // EJSファイルを保存するフォルダーを指定

// Vercel等のリバースプロキシ配下でSecure Cookieを正しく扱うための設定
if (isProduction) {
  app.set('trust proxy', 1);
}

// セッション設定（PostgreSQL: arkham_sessions に保存）
app.use(
  session({
    store: new PgSession({
      pool,
      tableName: 'arkham_sessions',
    }),
    secret: process.env.SESSION_SECRET || 'dev-only-change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7日間
    },
  })
);

// ------------------------------
// ルーティング（既存）
// ------------------------------

// 「/」にアクセスされたときの処理
// app.get('/', (req: Request, res: Response): void => {
//   res.send('Hello World!');
// });

app.get('/api/db-check', async (_req, res) => {
  try {
    const result = await pool.query('SELECT 1 AS connection_test');
    res.json({
      status: 'ok',
      database: result.rows[0].connection_test === 1 ? 'connected' : 'error',
    });
  } catch (error) {
    console.error('DB接続確認に失敗しました', error);
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

// ------------------------------
// ルーティング（Arkham Roller）
// ------------------------------
app.use(arkhamRouter);

// ------------------------------
// 共通エラーハンドラ（404 / 500）
// ------------------------------
app.use((_req: Request, res: Response): void => {
  res.status(404).send('ページが見つかりません');
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction): void => {
  console.error('サーバーエラーが発生しました:', err);
  res.status(500).send('サーバーエラーが発生しました');
});

// ------------------------------
// サーバー起動（ローカル実行時のみ listen ＋ Socket.IO）
// ------------------------------
if (!process.env.VERCEL) {
  const server = http.createServer(app);
  const io = new SocketIOServer(server);
  initRoomSocket(io);

  server.listen(port, (): void => {
    console.log(`Server started: http://localhost:${port}`);
  });
}

// Vercel サーバーレス環境用 export
export default app;