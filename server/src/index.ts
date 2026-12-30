import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@team-ludo-6/shared';
import { createRoomRepository } from '../db/repositories/roomRepository.js';
import { config } from './config.js';
import { RoomService } from './game/roomService.js';
import { createApiRouter } from './http/routes.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const allowedOrigins = config.corsOrigins.length > 0 ? config.corsOrigins : true;
app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'OPTIONS'],
    credentials: true,
  }),
);
app.use(express.json({ limit: '16kb' }));

const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(
  server,
  {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 10_000,
    pingTimeout: 20_000,
  },
);

async function bootstrap() {
  const repo = await createRoomRepository();
  const roomService = new RoomService(io, repo);
  await roomService.init();

  app.use('/api', createApiRouter(roomService));
  registerSocketHandlers(io, roomService);

  // Serve built client bundle whether started from repo root or server workspace
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(thisDir, '../../../client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ];
  const clientDist = candidates.find((p) => fs.existsSync(p));
  if (clientDist) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const shutdown = () => {
    roomService.dispose();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(config.port, config.host, () => {
    console.log(
      `TEAM LUDO 6 server listening on http://localhost:${config.port} (persistence: ${repo.mode})`,
    );
  });
}

bootstrap().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
