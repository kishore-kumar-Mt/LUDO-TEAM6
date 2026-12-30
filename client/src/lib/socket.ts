import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@team-ludo-6/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.replace(/\/$/, '') || undefined;

let instance: TypedClientSocket | null = null;

export function getSocket(): TypedClientSocket {
  if (!instance) {
    instance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
  }
  return instance;
}
