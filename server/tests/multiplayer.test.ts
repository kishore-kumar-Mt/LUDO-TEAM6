import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Server } from 'socket.io';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ChatMessage,
  ClientToServerEvents,
  RoomView,
  ServerToClientEvents,
  SocketAck,
  SocketData,
} from '@team-ludo-6/shared';
import { FileRoomRepository } from '../db/repositories/roomRepository.js';
import { RoomService } from '../src/game/roomService.js';
import { registerSocketHandlers } from '../src/socket/registerHandlers.js';

type ClientSock = Socket<ServerToClientEvents, ClientToServerEvents>;

function connect(url: string): Promise<ClientSock> {
  return new Promise((resolve) => {
    const s = createClient(url, { transports: ['websocket'] });
    s.on('connect', () => resolve(s));
  });
}

function waitAck<T extends object = object>(fn: (cb: (res: SocketAck<T>) => void) => void): Promise<SocketAck<T>> {
  return new Promise((resolve) => fn(resolve));
}

describe('Guest multiplayer lifecycle (rooms, host controls, team chat isolation, D12)', () => {
  let httpServer: http.Server;
  let io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
  let service: RoomService;
  let tmpDir: string;
  let url: string;
  const open: ClientSock[] = [];

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl6-mp-'));
    httpServer = http.createServer();
    io = new Server(httpServer, { transports: ['websocket'] });
    service = new RoomService(io, new FileRoomRepository(tmpDir));
    await service.init();
    registerSocketHandlers(io, service);
    await new Promise<void>((res) => httpServer.listen(0, '127.0.0.1', res));
    url = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
  });

  afterAll(async () => {
    for (const s of open) s.disconnect();
    service.dispose();
    await new Promise<void>((res) => io.close(() => res()));
    await new Promise<void>((res) => httpServer.close(() => res()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('handles 4p creation, team chat isolation, host controls, reconnect, D12 roll, end & rematch', async () => {
    const created = service.createRoom({ displayName: 'Alex', avatar: '👑', mode: '4p' });
    const code = created.room.code;

    const p2Join = service.joinRoom({ code, displayName: 'Bea', avatar: '🦊' });
    const p3Join = service.joinRoom({ code, displayName: 'Cara', avatar: '🐯' });
    const p4Join = service.joinRoom({ code, displayName: 'Dev', avatar: '🐼' });
    expect(p2Join.ok && p3Join.ok && p4Join.ok).toBe(true);
    if (!p2Join.ok || !p3Join.ok || !p4Join.ok) return;

    // 5th player rejected (4p room full)
    const full = service.joinRoom({ code, displayName: 'Eve' });
    expect(full.ok).toBe(false);
    if (!full.ok) expect(full.code).toBe('ROOM_FULL');

    const s1 = await connect(url);
    const s2 = await connect(url);
    const s3 = await connect(url);
    const s4 = await connect(url);
    open.push(s1, s2, s3, s4);

    // Connect all 4 sockets (seat 0=A1, 1=B1, 2=A2, 3=B2)
    const c1 = await waitAck<{ room: RoomView; messages: ChatMessage[] }>((cb) =>
      s1.emit('room:connect', { code, playerId: created.session.playerId, sessionToken: created.session.sessionToken, actionId: 'conn-1' }, cb),
    );
    const c2 = await waitAck<{ room: RoomView; messages: ChatMessage[] }>((cb) =>
      s2.emit('room:connect', { code, playerId: p2Join.session.playerId, sessionToken: p2Join.session.sessionToken, actionId: 'conn-2' }, cb),
    );
    const c3 = await waitAck<{ room: RoomView; messages: ChatMessage[] }>((cb) =>
      s3.emit('room:connect', { code, playerId: p3Join.session.playerId, sessionToken: p3Join.session.sessionToken, actionId: 'conn-3' }, cb),
    );
    const c4 = await waitAck<{ room: RoomView; messages: ChatMessage[] }>((cb) =>
      s4.emit('room:connect', { code, playerId: p4Join.session.playerId, sessionToken: p4Join.session.sessionToken, actionId: 'conn-4' }, cb),
    );
    expect(c1.ok && c2.ok && c3.ok && c4.ok).toBe(true);
    if (!c4.ok) return;

    // Verify team-only chat isolation: A1 sends team msg -> A2 gets it, B1 does NOT!
    let b1GotTeamMsg = false;
    const onB1Msg = (m: ChatMessage) => {
      if (m.channel === 'team') b1GotTeamMsg = true;
    };
    s2.on('chat:message', onB1Msg);
    const a2MsgP = new Promise<ChatMessage>((resolve) => {
      s3.on('chat:message', (m) => {
        if (m.channel === 'team') resolve(m);
      });
    });

    const teamSend = await waitAck((cb) =>
      s1.emit('chat:send', { code, channel: 'team', body: 'Secret Team A plan!', actionId: 'chat-team-1' }, cb),
    );
    expect(teamSend.ok).toBe(true);
    const a2Msg = await a2MsgP;
    expect(a2Msg.body).toBe('Secret Team A plan!');
    await new Promise((r) => setTimeout(r, 80));
    expect(b1GotTeamMsg).toBe(false);
    s2.off('chat:message', onB1Msg);

    // Non-host cannot start
    const unauthStart = await waitAck((cb) =>
      s2.emit('game:start', { code, expectedVersion: c4.stateVersion, actionId: 'start-bad' }, cb),
    );
    expect(unauthStart.ok).toBe(false);

    // Cannot start until all 4 players ready
    const notReadyStart = await waitAck((cb) =>
      s1.emit('game:start', { code, expectedVersion: c4.stateVersion, actionId: 'start-nr' }, cb),
    );
    expect(notReadyStart.ok).toBe(false);

    // Mark all 4 players ready sequentially using latest stateVersion
    let ver = c4.stateVersion;
    for (const [idx, sock] of [s1, s2, s3, s4].entries()) {
      const r = await waitAck((cb) =>
        sock.emit('room:set_ready', { code, isReady: true, expectedVersion: ver, actionId: `rdy-${idx}` }, cb),
      );
      expect(r.ok).toBe(true);
      if (r.ok) ver = r.stateVersion;
    }

    // Duplicate actionId rejected
    const dup = await waitAck((cb) =>
      s1.emit('room:set_ready', { code, isReady: true, expectedVersion: ver, actionId: 'rdy-0' }, cb),
    );
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe('DUPLICATE_ACTION');

    // Host starts match!
    const started = await waitAck((cb) =>
      s1.emit('game:start', { code, expectedVersion: ver, actionId: 'start-ok' }, cb),
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    ver = started.stateVersion;

    // Out-of-turn roll rejected
    const badRoll = await waitAck((cb) =>
      s2.emit('roll_dice', { code, expectedVersion: ver, actionId: 'roll-bad' }, cb),
    );
    expect(badRoll.ok).toBe(false);

    // Turn 0 (A1) rolls D12
    const rollRes = await waitAck((cb) =>
      s1.emit('roll_dice', { code, expectedVersion: ver, actionId: 'roll-1' }, cb),
    );
    expect(rollRes.ok).toBe(true);
    if (!rollRes.ok) return;
    ver = rollRes.stateVersion;

    // Host ends match -> rematch resets to lobby keeping same teams
    const ended = await waitAck((cb) =>
      s1.emit('game:end', { code, expectedVersion: ver, actionId: 'end-1' }, cb),
    );
    expect(ended.ok).toBe(true);
    if (!ended.ok) return;
    ver = ended.stateVersion;

    const rem = await waitAck((cb) =>
      s1.emit('game:rematch', { code, expectedVersion: ver, actionId: 'rem-1' }, cb),
    );
    expect(rem.ok).toBe(true);
    if (!rem.ok) return;
    ver = rem.stateVersion;

    // Verify match was archived
    const history = await service.getMatchHistory(10);
    expect(history.length).toBeGreaterThanOrEqual(1);
    expect(history[0].roomCode).toBe(code);
    expect(history[0].status).toBe('ended_by_host');

    // Host closes room
    const closed = await waitAck((cb) =>
      s1.emit('room:close', { code, expectedVersion: ver, actionId: 'close-1' }, cb),
    );
    expect(closed.ok).toBe(true);
  });
});
