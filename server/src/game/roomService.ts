import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  type AckErr,
  advanceTurnAfterPass,
  applyMove,
  applyRoll,
  type ChatChannel,
  type ChatMessage,
  type ClientToServerEvents,
  createInitialGameState,
  DICE_CONFIG,
  emptyPlayerStats,
  type ErrorCode,
  GAME_TIMERS,
  type GameMode,
  type GameState,
  type MatchHistoryRecord,
  MODE_CONFIGS,
  pickAutoPlayMove,
  type ReactionEvent,
  resolveThayamTotal,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type RoomPreview,
  type RoomSeat,
  type RoomView,
  type ServerToClientEvents,
  type SessionInfo,
  type SocketAck,
  type SocketData,
  type TeamId,
  THAYAM_CONFIG,
} from '@team-ludo-6/shared';
import type { RoomRecord, RoomRepository } from '../../db/repositories/roomRepository.js';
import { RoomActionQueue } from './actionQueue.js';
import { RateLimiter } from '../security/rateLimit.js';
import { sanitizeAvatar, sanitizeChatBody, sanitizeDisplayName, sanitizeRoomCode } from '../security/sanitize.js';
import { generateSessionToken, hashSessionToken, verifySessionToken } from '../security/tokens.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const MAX_CHAT_HISTORY = 120;
const MAX_PROCESSED_ACTIONS = 80;

function err(code: ErrorCode, error: string, stateVersion?: number): AckErr {
  return { ok: false, code, error, stateVersion };
}

function teamRoomKey(code: string, teamId: TeamId): string {
  return `${code}:team:${teamId}`;
}

function buildEmptySeats(mode: GameMode): RoomSeat[] {
  const cfg = MODE_CONFIGS[mode];
  return Array.from({ length: cfg.numSeats }, (_, idx) => ({
    seatIndex: idx,
    teamId: cfg.teamOrder[idx],
    teamSlot: cfg.teamSlots[idx],
    color: cfg.colors[idx],
    isOpen: true,
    player: null,
  }));
}

export class RoomService {
  private io: TypedIO;
  private repo: RoomRepository;
  private rooms = new Map<string, RoomRecord>();
  private processedActions = new Map<string, string[]>();
  private queue = new RoomActionQueue();
  private turnTimers = new Map<string, NodeJS.Timeout>();
  private disconnectTimers = new Map<string, NodeJS.Timeout>();
  private hostTransferTimers = new Map<string, NodeJS.Timeout>();
  private abandonTimers = new Map<string, NodeJS.Timeout>();
  private saveTimers = new Map<string, NodeJS.Timeout>();

  public readonly chatLimiter = new RateLimiter(8, 5_000);
  public readonly reactionLimiter = new RateLimiter(6, 4_000);
  public readonly actionLimiter = new RateLimiter(25, 4_000);
  public readonly joinLimiter = new RateLimiter(20, 10_000);

  private pruneTimer: NodeJS.Timeout;

  constructor(io: TypedIO, repo: RoomRepository) {
    this.io = io;
    this.repo = repo;
    this.pruneTimer = setInterval(() => {
      this.chatLimiter.prune();
      this.reactionLimiter.prune();
      this.actionLimiter.prune();
      this.joinLimiter.prune();
    }, 60_000);
  }

  public async init(): Promise<void> {
    const loaded = await this.repo.loadRooms();
    for (const room of loaded) {
      this.rooms.set(room.code, room);
      if (room.status === 'playing' && room.game) {
        this.scheduleTurnAutomation(room);
      }
    }
    console.log(`[rooms] Loaded ${loaded.length} room(s) via ${this.repo.mode} repository.`);
  }

  public getPersistenceInfo() {
    return {
      mode: this.repo.mode,
      fallbackReason: this.repo.fallbackReason ?? null,
    };
  }

  public getActiveRoomCount(): number {
    return [...this.rooms.values()].filter((r) => r.status !== 'closed').length;
  }

  public async getMatchHistory(limit = 20): Promise<MatchHistoryRecord[]> {
    return this.repo.listMatches(limit);
  }

  public dispose(): void {
    clearInterval(this.pruneTimer);
    for (const t of this.turnTimers.values()) clearTimeout(t);
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    for (const t of this.hostTransferTimers.values()) clearTimeout(t);
    for (const t of this.abandonTimers.values()) clearTimeout(t);
    for (const t of this.saveTimers.values()) clearTimeout(t);
    this.turnTimers.clear();
    this.disconnectTimers.clear();
    this.hostTransferTimers.clear();
    this.abandonTimers.clear();
    this.saveTimers.clear();
  }

  private generateCode(): string {
    for (let i = 0; i < 60; i++) {
      let code = '';
      for (let j = 0; j < ROOM_CODE_LENGTH; j++) {
        code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private checkDuplicateAction(roomCode: string, actionId: string): boolean {
    const list = this.processedActions.get(roomCode) ?? [];
    return list.includes(actionId);
  }

  private recordAction(roomCode: string, actionId: string): void {
    const list = this.processedActions.get(roomCode) ?? [];
    list.push(actionId);
    if (list.length > MAX_PROCESSED_ACTIONS) {
      list.splice(0, list.length - MAX_PROCESSED_ACTIONS);
    }
    this.processedActions.set(roomCode, list);
  }

  private toRoomView(room: RoomRecord): RoomView {
    return {
      code: room.code,
      status: room.status,
      mode: room.mode,
      hostPlayerId: room.hostPlayerId,
      selfSelectTeams: room.selfSelectTeams,
      stateVersion: room.stateVersion,
      seats: room.seats.map((s) => ({
        ...s,
        player: s.player ? { ...s.player, stats: { ...s.player.stats } } : null,
      })),
      game: room.game
        ? {
            ...room.game,
            thayaDice: room.game.thayaDice ? [room.game.thayaDice[0], room.game.thayaDice[1]] : null,
            thayaHasEntered: room.game.thayaHasEntered ? [...room.game.thayaHasEntered] : undefined,
            legalMoves: room.game.legalMoves.map((m) => ({ ...m, capturedTokenIds: [...m.capturedTokenIds] })),
            tokens: room.game.tokens.map((t) => ({ ...t })),
            standings: room.game.standings.map((st) => ({ ...st, seats: [...st.seats] })),
            seatStats: room.game.seatStats.map((st) => ({ ...st })),
            lastEvent: room.game.lastEvent ? { ...room.game.lastEvent } : null,
          }
        : null,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  }

  private persistNow(room: RoomRecord): void {
    room.updatedAt = Date.now();
    const prev = this.saveTimers.get(room.code);
    if (prev) {
      clearTimeout(prev);
      this.saveTimers.delete(room.code);
    }
    void this.repo.saveRoom(room);
  }

  private persistDebounced(room: RoomRecord): void {
    room.updatedAt = Date.now();
    if (this.saveTimers.has(room.code)) return;
    this.saveTimers.set(
      room.code,
      setTimeout(() => {
        this.saveTimers.delete(room.code);
        void this.repo.saveRoom(room);
      }, 200),
    );
  }

  private broadcastSnapshot(room: RoomRecord): void {
    this.io.to(room.code).emit('room:snapshot', this.toRoomView(room));
  }

  private pushSystemChat(room: RoomRecord, body: string): ChatMessage {
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      roomCode: room.code,
      channel: 'room',
      teamId: null,
      kind: 'system',
      senderId: null,
      senderName: 'System',
      senderColor: null,
      senderAvatar: null,
      body,
      createdAt: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }
    void this.repo.appendMessage(room.code, msg);
    this.io.to(room.code).emit('chat:message', msg);
    return msg;
  }

  private clearTurnTimer(code: string): void {
    const t = this.turnTimers.get(code);
    if (t) {
      clearTimeout(t);
      this.turnTimers.delete(code);
    }
  }

  private clearDisconnectTimer(code: string, playerId: string): void {
    const key = `${code}:${playerId}`;
    const t = this.disconnectTimers.get(key);
    if (t) {
      clearTimeout(t);
      this.disconnectTimers.delete(key);
    }
  }

  private clearHostTransferTimer(code: string): void {
    const t = this.hostTransferTimers.get(code);
    if (t) {
      clearTimeout(t);
      this.hostTransferTimers.delete(code);
    }
  }

  private clearAbandonTimer(code: string): void {
    const t = this.abandonTimers.get(code);
    if (t) {
      clearTimeout(t);
      this.abandonTimers.delete(code);
    }
  }

  private syncHostFlag(room: RoomRecord): void {
    for (const s of room.seats) {
      if (s.player) {
        s.player.isHost = s.player.playerId === room.hostPlayerId;
      }
    }
  }

  private resetAllReady(room: RoomRecord): void {
    for (const s of room.seats) {
      if (s.player) s.player.isReady = false;
    }
  }

  private syncSocketTeamRooms(room: RoomRecord, playerId: string, newTeamId: TeamId | null): void {
    const roomSockets = this.io.sockets.adapter.rooms.get(room.code);
    if (!roomSockets) return;
    for (const sid of roomSockets) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock || sock.data.playerId !== playerId) continue;
      for (const tid of ['A', 'B', 'C'] as const) {
        sock.leave(teamRoomKey(room.code, tid));
      }
      if (newTeamId) {
        sock.join(teamRoomKey(room.code, newTeamId));
      }
    }
  }

  public getRoomPreview(rawCode: string): RoomPreview | null {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room || room.status === 'closed') return null;
    const playerCount = room.seats.filter((s) => s.player !== null).length;
    const openSlotCount = room.seats.filter((s) => s.isOpen && s.player === null).length;
    return {
      code: room.code,
      mode: room.mode,
      status: room.status,
      playerCount,
      maxPlayers: room.seats.length,
      openSlotCount,
    };
  }

  /** REST: Create a new private room for a guest player */
  public createRoom(params: {
    displayName: string;
    avatar?: string;
    mode: GameMode;
  }): { room: RoomView; session: SessionInfo } {
    const code = this.generateCode();
    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const displayName = sanitizeDisplayName(params.displayName);
    const avatar = sanitizeAvatar(params.avatar);
    const now = Date.now();

    const seats = buildEmptySeats(params.mode);
    seats[0].player = {
      playerId,
      displayName,
      avatar,
      isReady: false,
      isConnected: false, // becomes true once socket connects
      isAutoPlay: false,
      isHost: true,
      connectedAt: now,
      disconnectedAt: null,
      stats: emptyPlayerStats(),
    };

    const room: RoomRecord = {
      code,
      status: 'lobby',
      mode: params.mode,
      hostPlayerId: playerId,
      selfSelectTeams: true,
      stateVersion: 1,
      seats,
      game: null,
      chat: [],
      auth: {
        [playerId]: {
          playerId,
          sessionTokenHash: hashSessionToken(sessionToken),
          displayName,
          avatar,
        },
      },
      bannedPlayerIds: [],
      createdAt: now,
      updatedAt: now,
      emptySince: null,
    };

    this.rooms.set(code, room);
    this.pushSystemChat(room, `${displayName} created room ${code}. Share the code to invite friends!`);
    this.persistNow(room);

    return {
      room: this.toRoomView(room),
      session: { playerId, sessionToken, roomCode: code, displayName, avatar },
    };
  }

  /** REST: Join an existing private room as a guest player */
  public joinRoom(params: {
    code: string;
    displayName: string;
    avatar?: string;
  }): { ok: true; room: RoomView; session: SessionInfo } | { ok: false; code: ErrorCode; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: `Room "${code}" was not found.` };
    }
    if (room.status === 'closed') {
      return { ok: false, code: 'ROOM_CLOSED', error: 'This room has been closed by the host.' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, code: 'ROOM_LOCKED', error: 'This match has already started.' };
    }

    const openSeat = room.seats.find((s) => s.isOpen && s.player === null);
    if (!openSeat) {
      return { ok: false, code: 'ROOM_FULL', error: 'This room is full.' };
    }

    const playerId = crypto.randomUUID();
    const sessionToken = generateSessionToken();
    const displayName = sanitizeDisplayName(params.displayName);
    const avatar = sanitizeAvatar(params.avatar);
    const now = Date.now();

    openSeat.player = {
      playerId,
      displayName,
      avatar,
      isReady: false,
      isConnected: false,
      isAutoPlay: false,
      isHost: false,
      connectedAt: now,
      disconnectedAt: null,
      stats: emptyPlayerStats(),
    };
    room.auth[playerId] = {
      playerId,
      sessionTokenHash: hashSessionToken(sessionToken),
      displayName,
      avatar,
    };
    room.stateVersion += 1;

    this.pushSystemChat(room, `${displayName} joined Team ${openSeat.teamId}!`);
    this.persistNow(room);
    this.broadcastSnapshot(room);

    return {
      ok: true,
      room: this.toRoomView(room),
      session: { playerId, sessionToken, roomCode: code, displayName, avatar },
    };
  }

  /** Socket: Bind & authenticate a guest socket to their room seat (supports reconnection) */
  public async connectSocket(
    socket: TypedSocket,
    code: string,
    playerId: string,
    sessionToken: string,
  ): Promise<SocketAck<{ room: RoomView; messages: ChatMessage[] }>> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', `Room "${cleanCode}" no longer exists.`);
      if (room.status === 'closed') return err('ROOM_CLOSED', 'This room was closed by the host.');
      if (room.bannedPlayerIds.includes(playerId)) {
        return err('BANNED', 'You were removed from this room and cannot rejoin.');
      }

      const auth = room.auth[playerId];
      if (!auth || !verifySessionToken(sessionToken, auth.sessionTokenHash)) {
        return err('UNAUTHORIZED', 'Your room session expired or is invalid.');
      }

      const seat = room.seats.find((s) => s.player?.playerId === playerId);
      if (!seat || !seat.player) {
        return err('NOT_MEMBER', 'You are no longer seated in this room.');
      }

      // Detach from any previous room
      if (socket.data.roomCode && socket.data.roomCode !== cleanCode) {
        socket.leave(socket.data.roomCode);
        for (const tid of ['A', 'B', 'C'] as const) {
          socket.leave(teamRoomKey(socket.data.roomCode, tid));
        }
      }

      socket.data.roomCode = cleanCode;
      socket.data.playerId = playerId;
      socket.join(cleanCode);
      socket.join(teamRoomKey(cleanCode, seat.teamId));

      const wasDisconnected = !seat.player.isConnected && seat.player.disconnectedAt !== null;
      seat.player.isConnected = true;
      seat.player.disconnectedAt = null;
      seat.player.isAutoPlay = false;

      this.clearDisconnectTimer(cleanCode, playerId);
      this.clearAbandonTimer(cleanCode);
      if (room.hostPlayerId === playerId) {
        this.clearHostTransferTimer(cleanCode);
      }

      if (wasDisconnected) {
        this.pushSystemChat(room, `${seat.player.displayName} reconnected!`);
      }

      room.emptySince = null;
      room.stateVersion += 1;
      this.persistDebounced(room);
      this.broadcastSnapshot(room);

      // Filter chat so player only receives room chat + their OWN team chat
      const visibleMessages = room.chat.filter(
        (m) => m.channel === 'room' || m.teamId === seat.teamId,
      );

      return {
        ok: true,
        stateVersion: room.stateVersion,
        data: { room: this.toRoomView(room), messages: visibleMessages },
      };
    });
  }

  public async handleDisconnect(socket: TypedSocket): Promise<void> {
    const code = socket.data.roomCode;
    const playerId = socket.data.playerId;
    if (!code || !playerId) return;

    await this.queue.enqueue(code, () => {
      const room = this.rooms.get(code);
      if (!room || room.status === 'closed') return;

      // Check if another active socket belongs to the same playerId
      const roomSockets = this.io.sockets.adapter.rooms.get(code);
      if (roomSockets) {
        for (const sid of roomSockets) {
          const other = this.io.sockets.sockets.get(sid);
          if (other && other.id !== socket.id && other.data.playerId === playerId) {
            return;
          }
        }
      }

      const seat = room.seats.find((s) => s.player?.playerId === playerId);
      if (!seat || !seat.player) return;

      seat.player.isConnected = false;
      seat.player.disconnectedAt = Date.now();
      room.stateVersion += 1;
      this.pushSystemChat(room, `${seat.player.displayName} disconnected (60s to reconnect).`);
      this.persistDebounced(room);
      this.broadcastSnapshot(room);

      // 60s grace window before auto-play during a live match
      this.clearDisconnectTimer(code, playerId);
      this.disconnectTimers.set(
        `${code}:${playerId}`,
        setTimeout(() => {
          void this.queue.enqueue(code, () => {
            const cur = this.rooms.get(code);
            if (!cur || cur.status !== 'playing') return;
            const s = cur.seats.find((x) => x.player?.playerId === playerId);
            if (!s?.player || s.player.isConnected) return;
            s.player.isAutoPlay = true;
            cur.stateVersion += 1;
            this.pushSystemChat(cur, `Server is now auto-playing for ${s.player.displayName}.`);
            this.broadcastSnapshot(cur);
            this.scheduleTurnAutomation(cur);
          });
        }, GAME_TIMERS.DISCONNECT_GRACE_MS),
      );

      // 60s host reassignment if host stays disconnected
      if (room.hostPlayerId === playerId) {
        this.clearHostTransferTimer(code);
        this.hostTransferTimers.set(
          code,
          setTimeout(() => {
            void this.queue.enqueue(code, () => {
              const cur = this.rooms.get(code);
              if (!cur || cur.status === 'closed' || cur.hostPlayerId !== playerId) return;
              const nextHost = cur.seats
                .filter((x) => x.player && x.player.isConnected)
                .sort((a, b) => a.player!.connectedAt - b.player!.connectedAt)[0];
              if (!nextHost?.player) return;
              cur.hostPlayerId = nextHost.player.playerId;
              this.syncHostFlag(cur);
              cur.stateVersion += 1;
              this.pushSystemChat(cur, `${nextHost.player.displayName} is now the Host.`);
              this.persistNow(cur);
              this.broadcastSnapshot(cur);
            });
          }, GAME_TIMERS.DISCONNECT_GRACE_MS),
        );
      }

      // If all players are disconnected, schedule abandoned close after 10 minutes
      const anyConnected = room.seats.some((s) => s.player?.isConnected);
      if (!anyConnected) {
        room.emptySince = Date.now();
        this.clearAbandonTimer(code);
        this.abandonTimers.set(
          code,
          setTimeout(() => {
            void this.queue.enqueue(code, async () => {
              const cur = this.rooms.get(code);
              if (!cur || cur.status === 'closed') return;
              if (cur.seats.some((s) => s.player?.isConnected)) return;
              if (cur.status === 'playing' && cur.game) {
                cur.game.finishedAt = Date.now();
                await this.repo.archiveMatch(cur, 'abandoned');
              }
              cur.status = 'closed';
              this.clearTurnTimer(code);
              this.rooms.delete(code);
              await this.repo.deleteRoom(code);
            });
          }, GAME_TIMERS.EMPTY_ABANDON_MS),
        );
      }
    });
  }

  public async leaveRoom(socket: TypedSocket, code: string): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    const playerId = socket.data.playerId;
    if (!playerId) return err('UNAUTHORIZED', 'Not authenticated in room.');

    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return { ok: true, stateVersion: 0 };

      socket.leave(cleanCode);
      for (const tid of ['A', 'B', 'C'] as const) {
        socket.leave(teamRoomKey(cleanCode, tid));
      }
      socket.data.roomCode = undefined;

      const seat = room.seats.find((s) => s.player?.playerId === playerId);
      if (!seat || !seat.player) return { ok: true, stateVersion: room.stateVersion };

      const name = seat.player.displayName;
      this.clearDisconnectTimer(cleanCode, playerId);

      if (room.status === 'lobby' || room.status === 'finished') {
        seat.player = null;
        delete room.auth[playerId];
        this.pushSystemChat(room, `${name} left the room.`);
        if (room.hostPlayerId === playerId) {
          const next = room.seats
            .filter((s) => s.player !== null)
            .sort((a, b) => a.player!.connectedAt - b.player!.connectedAt)[0];
          room.hostPlayerId = next?.player?.playerId ?? null;
          this.syncHostFlag(room);
          if (next?.player) {
            this.pushSystemChat(room, `${next.player.displayName} is now the Host.`);
          }
        }
        const remaining = room.seats.filter((s) => s.player !== null).length;
        if (remaining === 0) {
          room.status = 'closed';
          this.rooms.delete(cleanCode);
          void this.repo.deleteRoom(cleanCode);
          return { ok: true, stateVersion: room.stateVersion };
        }
      } else {
        // Playing: keep seat & team locked, server auto-plays their turns
        seat.player.isConnected = false;
        seat.player.isAutoPlay = true;
        seat.player.disconnectedAt = Date.now();
        this.pushSystemChat(room, `${name} left — server is auto-playing their turns.`);
        this.scheduleTurnAutomation(room);
      }

      room.stateVersion += 1;
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  private validateVersionAndAction(
    room: RoomRecord,
    expectedVersion: number | undefined,
    actionId: string,
  ): SocketAck | null {
    if (this.checkDuplicateAction(room.code, actionId)) {
      return err('DUPLICATE_ACTION', 'Action already processed.', room.stateVersion);
    }
    if (expectedVersion !== undefined && expectedVersion !== room.stateVersion) {
      return err('STALE_STATE', 'Room state changed — syncing latest state.', room.stateVersion);
    }
    return null;
  }

  public async setMode(
    socket: TypedSocket,
    code: string,
    mode: GameMode,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can change game mode.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Mode is locked once the match starts.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      if (room.mode === mode) return { ok: true, stateVersion: room.stateVersion };

      const occupied = room.seats.filter((s) => s.player !== null).map((s) => s.player!);
      if (mode === '4p' && occupied.length > 4) {
        return err(
          'CANNOT_DOWNGRADE',
          `Cannot switch to 4-player mode while ${occupied.length} players are in the lobby.`,
          room.stateVersion,
        );
      }

      const nextSeats = buildEmptySeats(mode);
      occupied.forEach((p, idx) => {
        nextSeats[idx].player = { ...p, isReady: false };
        this.syncSocketTeamRooms(room, p.playerId, nextSeats[idx].teamId);
      });

      room.mode = mode;
      room.seats = nextSeats;
      this.syncHostFlag(room);
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, `Host switched to ${MODE_CONFIGS[mode].label}. Ready status reset.`);
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async setSelfSelect(
    socket: TypedSocket,
    code: string,
    enabled: boolean,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can change team selection settings.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Cannot change settings after match start.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      room.selfSelectTeams = enabled;
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, enabled ? 'Players may now pick their own team slots.' : 'Team selection is now Host-only.');
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async toggleSlot(
    socket: TypedSocket,
    code: string,
    seatIndex: number,
    isOpen: boolean,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can open or close slots.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Slots are locked during a match.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const seat = room.seats[seatIndex];
      if (!seat) return err('SLOT_UNAVAILABLE', 'Invalid seat slot.');
      if (seat.player) return err('SLOT_UNAVAILABLE', 'Remove the player before closing that slot.');

      seat.isOpen = isOpen;
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async movePlayer(
    socket: TypedSocket,
    code: string,
    targetPlayerId: string,
    toSeatIndex: number,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Teams are locked once the match starts.');

      const actorId = socket.data.playerId;
      const isHost = actorId === room.hostPlayerId;
      const isSelf = actorId === targetPlayerId;
      if (!isHost && !(isSelf && room.selfSelectTeams)) {
        return err('NOT_HOST', 'Team selection is managed by the host.');
      }

      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const fromSeat = room.seats.find((s) => s.player?.playerId === targetPlayerId);
      const toSeat = room.seats[toSeatIndex];
      if (!fromSeat || !fromSeat.player) return err('NOT_MEMBER', 'Player not found in lobby.');
      if (!toSeat || !toSeat.isOpen || toSeat.player !== null) {
        return err('SLOT_UNAVAILABLE', 'That seat is unavailable.');
      }

      toSeat.player = fromSeat.player;
      fromSeat.player = null;
      this.syncSocketTeamRooms(room, targetPlayerId, toSeat.teamId);
      this.resetAllReady(room);
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, `${toSeat.player.displayName} moved to Team ${toSeat.teamId}. Ready status reset.`);
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async swapPlayers(
    socket: TypedSocket,
    code: string,
    seatAIdx: number,
    seatBIdx: number,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can swap players.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Teams are locked once the match starts.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const seatA = room.seats[seatAIdx];
      const seatB = room.seats[seatBIdx];
      if (!seatA || !seatB || seatAIdx === seatBIdx) {
        return err('SLOT_UNAVAILABLE', 'Choose two different seats to swap.');
      }

      const temp = seatA.player;
      seatA.player = seatB.player;
      seatB.player = temp;
      if (seatA.player) this.syncSocketTeamRooms(room, seatA.player.playerId, seatA.teamId);
      if (seatB.player) this.syncSocketTeamRooms(room, seatB.player.playerId, seatB.teamId);

      this.resetAllReady(room);
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, 'Host swapped player positions. Ready status reset.');
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async removePlayer(
    socket: TypedSocket,
    code: string,
    targetPlayerId: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can remove players.');
      if (targetPlayerId === room.hostPlayerId) return err('VALIDATION_ERROR', 'Host cannot remove themselves.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const seat = room.seats.find((s) => s.player?.playerId === targetPlayerId);
      if (!seat || !seat.player) return err('NOT_MEMBER', 'Player not found.');

      const removedName = seat.player.displayName;
      room.bannedPlayerIds.push(targetPlayerId);
      this.clearDisconnectTimer(cleanCode, targetPlayerId);

      // Kick active socket(s) belonging to target player
      const roomSockets = this.io.sockets.adapter.rooms.get(cleanCode);
      if (roomSockets) {
        for (const sid of roomSockets) {
          const s = this.io.sockets.sockets.get(sid);
          if (s && s.data.playerId === targetPlayerId) {
            s.emit('room:removed', { code: cleanCode, reason: 'You were removed from this room by the host.' });
            s.leave(cleanCode);
            for (const tid of ['A', 'B', 'C'] as const) s.leave(teamRoomKey(cleanCode, tid));
            s.data.roomCode = undefined;
          }
        }
      }

      if (room.status === 'playing') {
        seat.player.isConnected = false;
        seat.player.isAutoPlay = true;
        seat.player.disconnectedAt = Date.now();
        this.pushSystemChat(room, `${removedName} was removed — server will auto-play their seat.`);
        this.scheduleTurnAutomation(room);
      } else {
        seat.player = null;
        delete room.auth[targetPlayerId];
        this.pushSystemChat(room, `${removedName} was removed from the room.`);
      }

      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async setReady(
    socket: TypedSocket,
    code: string,
    isReady: boolean,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Cannot toggle ready during a match.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const seat = room.seats.find((s) => s.player?.playerId === socket.data.playerId);
      if (!seat || !seat.player) return err('NOT_MEMBER', 'You are not seated in this room.');

      seat.player.isReady = isReady;
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async startGame(
    socket: TypedSocket,
    code: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can start the match.');
      if (room.status !== 'lobby') return err('ROOM_LOCKED', 'Match already started.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const cfg = MODE_CONFIGS[room.mode];
      const filledCount = room.seats.filter((s) => s.player !== null).length;
      if (filledCount !== cfg.numSeats) {
        return err('NOT_READY', `All ${cfg.numSeats} player slots must be filled before starting.`, room.stateVersion);
      }

      // Server re-verifies each team has exactly 2 players
      const counts = new Map<TeamId, number>();
      for (const s of room.seats) {
        counts.set(s.teamId, (counts.get(s.teamId) ?? 0) + 1);
      }
      for (const c of counts.values()) {
        if (c !== 2) return err('NOT_READY', 'Each team must have exactly 2 players.', room.stateVersion);
      }

      const unready = room.seats.filter((s) => !s.player?.isReady);
      if (unready.length > 0) {
        return err('NOT_READY', 'All players must be ready before starting.', room.stateVersion);
      }

      this.clearTurnTimer(cleanCode);
      room.status = 'playing';
      room.game = createInitialGameState(room.mode, Date.now());
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(
        room,
        room.mode === '4p'
          ? `Indian Thayam started! Roll 2 Thayakattai dice (1–6, 12). First entry: 1 (Thayam), then 1 or 5. Bonus turn: 1, 5, 6, 12 & capture. Capture 1 opponent to unlock inner path! (Auto-rolls after ${GAME_TIMERS.TURN_SECONDS}s.)`
          : `Match started! Dice faces: 1, 2, 3, 4, 5, 12 — roll 1 or 12 to leave home (auto-rolls after ${GAME_TIMERS.TURN_SECONDS}s).`,
      );
      this.persistNow(room);
      this.broadcastSnapshot(room);
      this.scheduleTurnAutomation(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async endMatch(
    socket: TypedSocket,
    code: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, async () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can end the match.');
      if (room.status !== 'playing' || !room.game) return err('INVALID_PHASE', 'No active match to end.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      this.clearTurnTimer(cleanCode);
      room.game.phase = 'finished';
      room.game.turnDeadlineAt = null;
      room.game.finishedAt = Date.now();
      room.status = 'finished';
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, 'Host ended the match.');
      await this.repo.archiveMatch(room, 'ended_by_host');
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async rematch(
    socket: TypedSocket,
    code: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can start a rematch.');
      if (room.status !== 'finished') return err('INVALID_PHASE', 'Match is not finished yet.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      this.clearTurnTimer(cleanCode);
      room.status = 'lobby';
      room.game = null;
      for (const s of room.seats) {
        if (s.player) {
          s.player.isReady = false;
          s.player.isAutoPlay = false;
          s.player.stats = emptyPlayerStats();
        }
      }
      this.recordAction(cleanCode, actionId);
      room.stateVersion += 1;
      this.pushSystemChat(room, 'Rematch ready! Everyone ready up to play again.');
      this.persistNow(room);
      this.broadcastSnapshot(room);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async closeRoom(
    socket: TypedSocket,
    code: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, async () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (socket.data.playerId !== room.hostPlayerId) return err('NOT_HOST', 'Only the host can close the room.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      this.clearTurnTimer(cleanCode);
      this.clearHostTransferTimer(cleanCode);
      this.clearAbandonTimer(cleanCode);
      room.status = 'closed';
      this.recordAction(cleanCode, actionId);
      this.io.to(cleanCode).emit('room:closed', { code: cleanCode, reason: 'The host closed this room.' });
      this.rooms.delete(cleanCode);
      await this.repo.deleteRoom(cleanCode);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async rollDice(
    socket: TypedSocket,
    code: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (room.status !== 'playing' || !room.game) return err('INVALID_PHASE', 'Game is not running.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const activeSeat = room.seats[room.game.turnSeat];
      if (!activeSeat?.player || activeSeat.player.playerId !== socket.data.playerId) {
        return err('NOT_YOUR_TURN', 'It is not your turn to roll.', room.stateVersion);
      }
      if (room.game.phase !== 'rolling') {
        return err('INVALID_PHASE', 'Move a token before rolling again.', room.stateVersion);
      }

      this.executeRoll(room, false, actionId);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async moveToken(
    socket: TypedSocket,
    code: string,
    tokenId: string,
    expectedVersion: number,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (room.status !== 'playing' || !room.game) return err('INVALID_PHASE', 'Game is not running.');
      const guard = this.validateVersionAndAction(room, expectedVersion, actionId);
      if (guard) return guard;

      const activeSeat = room.seats[room.game.turnSeat];
      if (!activeSeat?.player || activeSeat.player.playerId !== socket.data.playerId) {
        return err('NOT_YOUR_TURN', 'It is not your turn to move.', room.stateVersion);
      }
      if (room.game.phase !== 'moving') {
        return err('INVALID_PHASE', 'Roll the dice first.', room.stateVersion);
      }
      if (!room.game.legalMoves.some((m) => m.tokenId === tokenId)) {
        return err('ILLEGAL_MOVE', 'That token cannot legally move with this roll.', room.stateVersion);
      }

      this.executeMove(room, tokenId, false, actionId);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  private executeRoll(room: RoomRecord, isAuto: boolean, actionId: string | null): void {
    if (!room.game || room.game.phase !== 'rolling') return;
    this.clearTurnTimer(room.code);
    const actorName = room.seats[room.game.turnSeat]?.player?.displayName ?? 'Player';
    let diceValue: number;
    let thayaDice: [number, number] | null = null;
    if (room.game.mode === '4p') {
      const d1 = THAYAM_CONFIG.DIE_VALUES[crypto.randomInt(0, THAYAM_CONFIG.DIE_VALUES.length)];
      const d2 = THAYAM_CONFIG.DIE_VALUES[crypto.randomInt(0, THAYAM_CONFIG.DIE_VALUES.length)];
      thayaDice = [d1, d2];
      diceValue = resolveThayamTotal(d1, d2);
    } else {
      diceValue = DICE_CONFIG.FACES[crypto.randomInt(0, DICE_CONFIG.FACES.length)];
    }
    const outcome = applyRoll(room.game, diceValue, Date.now(), { isAuto, actorName, thayaDice });

    room.game = outcome.state;
    this.syncSeatStatsFromGame(room, outcome.state);
    if (actionId) this.recordAction(room.code, actionId);
    room.stateVersion += 1;

    if (outcome.event.type === 'no_moves') {
      this.pushSystemChat(room, outcome.event.message);
    }

    this.persistNow(room);
    this.io.to(room.code).emit('game:action', {
      code: room.code,
      stateVersion: room.stateVersion,
      actionId,
      event: outcome.event,
      game: room.game,
    });
    this.broadcastSnapshot(room);
    this.scheduleTurnAutomation(room);
  }

  private executeMove(
    room: RoomRecord,
    tokenId: string,
    isAuto: boolean,
    actionId: string | null,
  ): void {
    if (!room.game || (room.game.phase !== 'moving' && room.game.phase !== 'auto_moving')) return;
    this.clearTurnTimer(room.code);
    const actorName = room.seats[room.game.turnSeat]?.player?.displayName ?? 'Player';
    const outcome = applyMove(room.game, tokenId, Date.now(), { isAuto, actorName });

    room.game = outcome.state;
    this.syncSeatStatsFromGame(room, outcome.state);
    if (actionId) this.recordAction(room.code, actionId);
    room.stateVersion += 1;

    if (
      outcome.event.type === 'capture' ||
      outcome.event.type === 'finish' ||
      outcome.event.type === 'victory'
    ) {
      this.pushSystemChat(room, outcome.event.message);
    }

    if (outcome.gameWon) {
      room.status = 'finished';
      void this.repo.archiveMatch(room, 'finished');
    }

    this.persistNow(room);
    this.io.to(room.code).emit('game:action', {
      code: room.code,
      stateVersion: room.stateVersion,
      actionId,
      event: outcome.event,
      game: room.game,
    });
    this.broadcastSnapshot(room);
    this.scheduleTurnAutomation(room);
  }

  private syncSeatStatsFromGame(room: RoomRecord, game: GameState): void {
    for (const s of room.seats) {
      if (s.player && game.seatStats[s.seatIndex]) {
        s.player.stats = { ...game.seatStats[s.seatIndex] };
      }
    }
  }

  private scheduleTurnAutomation(room: RoomRecord): void {
    this.clearTurnTimer(room.code);
    if (room.status !== 'playing' || !room.game) return;
    const game = room.game;

    if (game.phase === 'passing') {
      this.turnTimers.set(
        room.code,
        setTimeout(() => {
          void this.queue.enqueue(room.code, () => {
            const cur = this.rooms.get(room.code);
            if (!cur || !cur.game || cur.game.phase !== 'passing') return;
            cur.game = advanceTurnAfterPass(cur.game, Date.now());
            cur.stateVersion += 1;
            this.persistDebounced(cur);
            this.broadcastSnapshot(cur);
            this.scheduleTurnAutomation(cur);
          });
        }, GAME_TIMERS.NO_MOVES_PASS_DELAY_MS),
      );
      return;
    }

    if (game.phase === 'auto_moving' && game.autoMoveTokenId) {
      const tokenId = game.autoMoveTokenId;
      this.turnTimers.set(
        room.code,
        setTimeout(() => {
          void this.queue.enqueue(room.code, () => {
            const cur = this.rooms.get(room.code);
            if (!cur || !cur.game || cur.game.phase !== 'auto_moving') return;
            this.executeMove(cur, tokenId, true, null);
          });
        }, GAME_TIMERS.AUTO_MOVE_DELAY_MS),
      );
      return;
    }

    const activeSeat = room.seats[game.turnSeat];
    if (activeSeat?.player?.isAutoPlay) {
      this.turnTimers.set(
        room.code,
        setTimeout(() => {
          void this.queue.enqueue(room.code, () => {
            const cur = this.rooms.get(room.code);
            if (!cur || cur.status !== 'playing' || !cur.game) return;
            if (cur.game.phase === 'rolling') {
              this.executeRoll(cur, true, null);
            } else if (cur.game.phase === 'moving' && cur.game.legalMoves.length > 0) {
              const best = pickAutoPlayMove(cur.game);
              this.executeMove(cur, best.tokenId, true, null);
            }
          });
        }, GAME_TIMERS.AUTO_PLAY_STEP_MS),
      );
      return;
    }

    if (game.turnDeadlineAt !== null) {
      const waitMs = Math.max(200, game.turnDeadlineAt - Date.now());
      this.turnTimers.set(
        room.code,
        setTimeout(() => {
          void this.queue.enqueue(room.code, () => {
            const cur = this.rooms.get(room.code);
            if (!cur || cur.status !== 'playing' || !cur.game) return;
            if (cur.game.phase === 'rolling') {
              this.executeRoll(cur, true, null);
            } else if (cur.game.phase === 'moving' && cur.game.legalMoves.length > 0) {
              const best = pickAutoPlayMove(cur.game);
              this.executeMove(cur, best.tokenId, true, null);
            }
          });
        }, waitMs),
      );
    }
  }

  public async sendChat(
    socket: TypedSocket,
    code: string,
    channel: ChatChannel,
    rawBody: string,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    const playerId = socket.data.playerId;
    if (!playerId) return err('UNAUTHORIZED', 'Connect to the room first.');
    if (!this.chatLimiter.allow(playerId)) {
      return err('RATE_LIMITED', 'Sending messages too fast. Slow down a moment.');
    }

    return this.queue.enqueue(cleanCode, () => {
      const room = this.rooms.get(cleanCode);
      if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
      if (this.checkDuplicateAction(cleanCode, actionId)) {
        return err('DUPLICATE_ACTION', 'Duplicate message.', room.stateVersion);
      }
      const seat = room.seats.find((s) => s.player?.playerId === playerId);
      if (!seat || !seat.player) return err('NOT_MEMBER', 'You are not in this room.');

      const body = sanitizeChatBody(rawBody);
      if (!body) return err('VALIDATION_ERROR', 'Message cannot be empty.');

      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        roomCode: cleanCode,
        channel,
        teamId: channel === 'team' ? seat.teamId : null,
        kind: 'chat',
        senderId: playerId,
        senderName: seat.player.displayName,
        senderColor: seat.color,
        senderAvatar: seat.player.avatar,
        body,
        createdAt: Date.now(),
      };

      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT_HISTORY) {
        room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
      }
      this.recordAction(cleanCode, actionId);
      void this.repo.appendMessage(cleanCode, msg);
      this.persistDebounced(room);

      // Server-side channel enforcement: team chat goes ONLY to teammates!
      const target = channel === 'team' ? teamRoomKey(cleanCode, seat.teamId) : cleanCode;
      this.io.to(target).emit('chat:message', msg);
      return { ok: true, stateVersion: room.stateVersion };
    });
  }

  public async sendReaction(
    socket: TypedSocket,
    code: string,
    emoji: string,
    actionId: string,
  ): Promise<SocketAck> {
    const cleanCode = sanitizeRoomCode(code);
    const playerId = socket.data.playerId;
    if (!playerId) return err('UNAUTHORIZED', 'Connect to the room first.');
    if (!this.reactionLimiter.allow(playerId)) {
      return err('RATE_LIMITED', 'Wait a moment before reacting again.');
    }

    const room = this.rooms.get(cleanCode);
    if (!room) return err('ROOM_NOT_FOUND', 'Room not found.');
    if (this.checkDuplicateAction(cleanCode, actionId)) {
      return err('DUPLICATE_ACTION', 'Duplicate reaction.', room.stateVersion);
    }
    const seat = room.seats.find((s) => s.player?.playerId === playerId);
    if (!seat || !seat.player) return err('NOT_MEMBER', 'You are not in this room.');

    this.recordAction(cleanCode, actionId);
    const reaction: ReactionEvent = {
      id: crypto.randomUUID(),
      roomCode: cleanCode,
      playerId,
      seatIndex: seat.seatIndex,
      senderName: seat.player.displayName,
      emoji,
      timestamp: Date.now(),
    };
    this.io.to(cleanCode).emit('reaction:event', reaction);
    return { ok: true, stateVersion: room.stateVersion };
  }
}
