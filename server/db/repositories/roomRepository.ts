import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type ChatMessage,
  type ColorId,
  emptyPlayerStats,
  type GameMode,
  type GameState,
  type MatchHistoryRecord,
  MODE_CONFIGS,
  type RoomSeat,
  type RoomStatus,
  type TeamId,
} from '@team-ludo-6/shared';
import { getSupabaseClient, probeSupabaseGuestSchema } from '../client.js';
import { config } from '../../src/config.js';
import { hashSessionToken } from '../../src/security/tokens.js';

export interface StoredPlayerAuth {
  playerId: string;
  sessionTokenHash: string;
  displayName: string;
  avatar: string;
}

export interface RoomRecord {
  code: string;
  status: RoomStatus;
  mode: GameMode;
  hostPlayerId: string | null;
  selfSelectTeams: boolean;
  stateVersion: number;
  seats: RoomSeat[];
  game: GameState | null;
  chat: ChatMessage[];
  auth: Record<string, StoredPlayerAuth>;
  bannedPlayerIds: string[];
  createdAt: number;
  updatedAt: number;
  emptySince: number | null;
}

export interface RoomRepository {
  readonly mode: 'supabase' | 'file';
  readonly fallbackReason?: string;
  loadRooms(): Promise<RoomRecord[]>;
  saveRoom(room: RoomRecord): Promise<void>;
  deleteRoom(code: string): Promise<void>;
  appendMessage(roomCode: string, message: ChatMessage): Promise<void>;
  archiveMatch(room: RoomRecord, status: 'finished' | 'ended_by_host' | 'abandoned'): Promise<void>;
  listMatches(limit?: number): Promise<MatchHistoryRecord[]>;
}

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export class FileRoomRepository implements RoomRepository {
  public readonly mode = 'file' as const;
  public readonly fallbackReason?: string;
  private readonly dir: string;
  private readonly roomsPath: string;
  private readonly matchesPath: string;
  private cache = new Map<string, RoomRecord>();

  constructor(dir = path.resolve(process.cwd(), 'data'), fallbackReason?: string) {
    this.dir = dir;
    this.roomsPath = path.join(dir, 'rooms.json');
    this.matchesPath = path.join(dir, 'matches.json');
    this.fallbackReason = fallbackReason;
  }

  private ensureDir() {
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  private atomicWrite(file: string, data: unknown) {
    this.ensureDir();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, file);
  }

  public async loadRooms(): Promise<RoomRecord[]> {
    try {
      if (!fs.existsSync(this.roomsPath)) return [];
      const raw = JSON.parse(fs.readFileSync(this.roomsPath, 'utf8')) as unknown;
      if (!Array.isArray(raw)) return [];
      const now = Date.now();
      const valid = (raw as RoomRecord[])
        .filter((r) => r && r.status !== 'closed' && now - (r.updatedAt ?? 0) < ROOM_TTL_MS)
        .map((r) => {
          const auth: Record<string, StoredPlayerAuth> = {};
          for (const [id, rec] of Object.entries(r.auth ?? {})) {
            auth[id] = {
              playerId: rec.playerId,
              sessionTokenHash:
                rec.sessionTokenHash ||
                ((rec as unknown as { sessionToken?: string }).sessionToken
                  ? hashSessionToken((rec as unknown as { sessionToken: string }).sessionToken)
                  : ''),
              displayName: rec.displayName,
              avatar: rec.avatar,
            };
          }
          return {
            ...r,
            auth,
            bannedPlayerIds: Array.isArray(r.bannedPlayerIds) ? r.bannedPlayerIds : [],
            seats: r.seats.map((s) => ({
              ...s,
              player: s.player ? { ...s.player, isConnected: false } : null,
            })),
          };
        });
      this.cache = new Map(valid.map((r) => [r.code, r]));
      return valid;
    } catch (err) {
      console.error('[repo:file] Failed to load rooms:', err);
      return [];
    }
  }

  public async saveRoom(room: RoomRecord): Promise<void> {
    if (room.status === 'closed') {
      this.cache.delete(room.code);
    } else {
      this.cache.set(room.code, room);
    }
    try {
      this.atomicWrite(this.roomsPath, [...this.cache.values()]);
    } catch (err) {
      console.error('[repo:file] Failed to save room:', err);
    }
  }

  public async deleteRoom(code: string): Promise<void> {
    this.cache.delete(code);
    try {
      this.atomicWrite(this.roomsPath, [...this.cache.values()]);
    } catch (err) {
      console.error('[repo:file] Failed to delete room:', err);
    }
  }

  public async appendMessage(_roomCode: string, _message: ChatMessage): Promise<void> {
    // Messages are saved inside the room snapshot for file repository.
  }

  public async archiveMatch(
    room: RoomRecord,
    status: 'finished' | 'ended_by_host' | 'abandoned',
  ): Promise<void> {
    if (!room.game) return;
    const endedAt = room.game.finishedAt ?? Date.now();
    const winTeam = status === 'finished' ? room.game.winningTeamId : null;
    const players = room.seats
      .filter((s) => s.player !== null)
      .map((s) => ({
        playerId: s.player!.playerId,
        displayName: s.player!.displayName,
        avatar: s.player!.avatar,
        seatIndex: s.seatIndex,
        teamId: s.teamId,
        color: s.color,
        won: winTeam !== null && s.teamId === winTeam,
        captures: room.game!.seatStats[s.seatIndex]?.captures ?? 0,
        timesCaptured: room.game!.seatStats[s.seatIndex]?.timesCaptured ?? 0,
        tokensFinished: room.game!.seatStats[s.seatIndex]?.tokensFinished ?? 0,
      }));

    const record: MatchHistoryRecord = {
      id: `${room.code}-${endedAt}`,
      roomCode: room.code,
      mode: room.mode,
      status,
      winningTeamId: winTeam,
      turnCount: room.game.turnNumber,
      durationSeconds: Math.max(0, Math.round((endedAt - room.game.startedAt) / 1000)),
      startedAt: room.game.startedAt,
      endedAt,
      players,
    };

    try {
      const prev = await this.listMatches(100);
      this.atomicWrite(this.matchesPath, [record, ...prev].slice(0, 100));
    } catch (err) {
      console.error('[repo:file] Failed to archive match:', err);
    }
  }

  public async listMatches(limit = 20): Promise<MatchHistoryRecord[]> {
    try {
      if (!fs.existsSync(this.matchesPath)) return [];
      const raw = JSON.parse(fs.readFileSync(this.matchesPath, 'utf8')) as unknown;
      if (!Array.isArray(raw)) return [];
      return (raw as MatchHistoryRecord[]).slice(0, limit);
    } catch {
      return [];
    }
  }
}

export class SupabaseRoomRepository implements RoomRepository {
  public readonly mode = 'supabase' as const;
  private readonly sb: SupabaseClient;

  constructor(sb: SupabaseClient) {
    this.sb = sb;
  }

  public async loadRooms(): Promise<RoomRecord[]> {
    const nowIso = new Date().toISOString();
    const { data: roomRows, error } = await this.sb
      .from('rooms')
      .select('*')
      .neq('status', 'closed')
      .gt('expires_at', nowIso);

    if (error || !roomRows || roomRows.length === 0) {
      if (error) console.error('[repo:supabase] Failed to load rooms:', error.message);
      return [];
    }

    const codes = roomRows.map((r) => r.code as string);
    const [{ data: playerRows }, { data: msgRows }] = await Promise.all([
      this.sb.from('room_players').select('*').in('room_code', codes),
      this.sb
        .from('chat_messages')
        .select('*')
        .in('room_code', codes)
        .order('created_at', { ascending: true }),
    ]);

    const playersByRoom = new Map<string, typeof playerRows>();
    for (const p of playerRows ?? []) {
      const list = playersByRoom.get(p.room_code) ?? [];
      list.push(p);
      playersByRoom.set(p.room_code, list);
    }

    const msgsByRoom = new Map<string, ChatMessage[]>();
    for (const m of msgRows ?? []) {
      const list = msgsByRoom.get(m.room_code) ?? [];
      list.push({
        id: m.id,
        roomCode: m.room_code,
        channel: m.channel,
        teamId: m.team_id ?? null,
        kind: m.kind,
        senderId: m.sender_id ?? null,
        senderName: m.sender_name,
        senderColor: (m.sender_color as ColorId | null) ?? null,
        senderAvatar: m.sender_avatar ?? null,
        body: m.body,
        createdAt: new Date(m.created_at).getTime(),
      });
      msgsByRoom.set(m.room_code, list);
    }

    return roomRows.map((r) => {
      const mode = (r.mode as GameMode) ?? '6p';
      const cfg = MODE_CONFIGS[mode];
      const openSlots = Array.isArray(r.open_slots)
        ? (r.open_slots as boolean[])
        : Array.from({ length: cfg.numSeats }, () => true);

      const seats: RoomSeat[] = Array.from({ length: cfg.numSeats }, (_, idx) => ({
        seatIndex: idx,
        teamId: cfg.teamOrder[idx],
        teamSlot: cfg.teamSlots[idx],
        color: cfg.colors[idx],
        isOpen: openSlots[idx] ?? true,
        player: null,
      }));

      const auth: Record<string, StoredPlayerAuth> = {};
      const game = (r.game_state as GameState | null) ?? null;

      for (const p of playersByRoom.get(r.code) ?? []) {
        auth[p.player_id] = {
          playerId: p.player_id,
          sessionTokenHash: p.session_token_hash,
          displayName: p.display_name,
          avatar: p.avatar,
        };
        if (typeof p.seat_index === 'number' && seats[p.seat_index]) {
          seats[p.seat_index].player = {
            playerId: p.player_id,
            displayName: p.display_name,
            avatar: p.avatar,
            isReady: Boolean(p.is_ready),
            isConnected: false,
            isAutoPlay: false,
            isHost: Boolean(p.is_host),
            connectedAt: new Date(p.joined_at).getTime(),
            disconnectedAt: p.disconnected_at ? new Date(p.disconnected_at).getTime() : null,
            stats: game?.seatStats[p.seat_index] ?? emptyPlayerStats(),
          };
        }
      }

      return {
        code: r.code,
        status: r.status,
        mode,
        hostPlayerId: r.host_player_id,
        selfSelectTeams: Boolean(r.self_select_teams),
        stateVersion: Number(r.state_version ?? 0),
        seats,
        game,
        chat: (msgsByRoom.get(r.code) ?? []).slice(-120),
        auth,
        bannedPlayerIds: [],
        createdAt: new Date(r.created_at).getTime(),
        updatedAt: new Date(r.updated_at).getTime(),
        emptySince: null,
      };
    });
  }

  public async saveRoom(room: RoomRecord): Promise<void> {
    const expiresAt = new Date(room.updatedAt + ROOM_TTL_MS).toISOString();
    const { error: rErr } = await this.sb.from('rooms').upsert({
      code: room.code,
      status: room.status,
      mode: room.mode,
      host_player_id: room.hostPlayerId,
      self_select_teams: room.selfSelectTeams,
      state_version: room.stateVersion,
      open_slots: room.seats.map((s) => s.isOpen),
      game_state: room.game,
      created_at: new Date(room.createdAt).toISOString(),
      updated_at: new Date(room.updatedAt).toISOString(),
      expires_at: expiresAt,
    });
    if (rErr) {
      console.error(`[repo:supabase] saveRoom(${room.code}) failed:`, rErr.message);
      return;
    }

    const playerRows = room.seats
      .filter((s) => s.player !== null)
      .map((s) => ({
        room_code: room.code,
        player_id: s.player!.playerId,
        display_name: s.player!.displayName,
        avatar: s.player!.avatar,
        seat_index: s.seatIndex,
        team_id: s.teamId,
        color: s.color,
        is_host: s.player!.isHost,
        is_ready: s.player!.isReady,
        is_connected: s.player!.isConnected,
        session_token_hash: room.auth[s.player!.playerId]?.sessionTokenHash ?? '',
        joined_at: new Date(s.player!.connectedAt).toISOString(),
        disconnected_at: s.player!.disconnectedAt
          ? new Date(s.player!.disconnectedAt).toISOString()
          : null,
      }));

    await this.sb.from('room_players').delete().eq('room_code', room.code);
    if (playerRows.length > 0) {
      const { error: pErr } = await this.sb.from('room_players').upsert(playerRows);
      if (pErr) console.error(`[repo:supabase] room_players sync failed:`, pErr.message);
    }
  }

  public async deleteRoom(code: string): Promise<void> {
    const { error } = await this.sb.from('rooms').delete().eq('code', code);
    if (error) console.error(`[repo:supabase] deleteRoom(${code}) failed:`, error.message);
  }

  public async appendMessage(roomCode: string, message: ChatMessage): Promise<void> {
    const { error } = await this.sb.from('chat_messages').insert({
      id: message.id,
      room_code: roomCode,
      channel: message.channel,
      team_id: message.teamId,
      kind: message.kind,
      sender_id: message.senderId,
      sender_name: message.senderName,
      sender_color: message.senderColor,
      sender_avatar: message.senderAvatar,
      body: message.body,
      created_at: new Date(message.createdAt).toISOString(),
    });
    if (error) console.error(`[repo:supabase] appendMessage failed:`, error.message);
  }

  public async archiveMatch(
    room: RoomRecord,
    status: 'finished' | 'ended_by_host' | 'abandoned',
  ): Promise<void> {
    if (!room.game) return;
    const endedAt = room.game.finishedAt ?? Date.now();
    const winTeam = status === 'finished' ? room.game.winningTeamId : null;

    const { data, error } = await this.sb
      .from('matches')
      .insert({
        room_code: room.code,
        mode: room.mode,
        status,
        winning_team_id: winTeam,
        turn_count: room.game.turnNumber,
        duration_seconds: Math.max(0, Math.round((endedAt - room.game.startedAt) / 1000)),
        started_at: new Date(room.game.startedAt).toISOString(),
        ended_at: new Date(endedAt).toISOString(),
      })
      .select('id')
      .single();

    if (error || !data) {
      console.error('[repo:supabase] archiveMatch failed:', error?.message);
      return;
    }

    const resultRows = room.seats
      .filter((s) => s.player !== null)
      .map((s) => ({
        match_id: data.id,
        player_id: s.player!.playerId,
        display_name: s.player!.displayName,
        avatar: s.player!.avatar,
        seat_index: s.seatIndex,
        team_id: s.teamId,
        color: s.color,
        won: winTeam !== null && s.teamId === winTeam,
        captures: room.game!.seatStats[s.seatIndex]?.captures ?? 0,
        times_captured: room.game!.seatStats[s.seatIndex]?.timesCaptured ?? 0,
        tokens_finished: room.game!.seatStats[s.seatIndex]?.tokensFinished ?? 0,
      }));

    if (resultRows.length > 0) {
      const { error: resErr } = await this.sb.from('match_results').insert(resultRows);
      if (resErr) console.error('[repo:supabase] match_results insert failed:', resErr.message);
    }
  }

  public async listMatches(limit = 20): Promise<MatchHistoryRecord[]> {
    const { data: matchRows, error } = await this.sb
      .from('matches')
      .select('*')
      .order('ended_at', { ascending: false })
      .limit(limit);

    if (error || !matchRows || matchRows.length === 0) return [];
    const ids = matchRows.map((m) => m.id as string);
    const { data: resultRows } = await this.sb
      .from('match_results')
      .select('*')
      .in('match_id', ids);

    const byMatch = new Map<string, typeof resultRows>();
    for (const r of resultRows ?? []) {
      const list = byMatch.get(r.match_id) ?? [];
      list.push(r);
      byMatch.set(r.match_id, list);
    }

    return matchRows.map((m) => ({
      id: m.id,
      roomCode: m.room_code,
      mode: m.mode as GameMode,
      status: m.status,
      winningTeamId: (m.winning_team_id as TeamId | null) ?? null,
      turnCount: m.turn_count,
      durationSeconds: m.duration_seconds,
      startedAt: new Date(m.started_at).getTime(),
      endedAt: new Date(m.ended_at).getTime(),
      players: (byMatch.get(m.id) ?? []).map((p) => ({
        playerId: p.player_id,
        displayName: p.display_name,
        avatar: p.avatar,
        seatIndex: p.seat_index,
        teamId: p.team_id as TeamId,
        color: p.color as ColorId,
        won: Boolean(p.won),
        captures: p.captures,
        timesCaptured: p.times_captured,
        tokensFinished: p.tokens_finished,
      })),
    }));
  }
}

export async function createRoomRepository(): Promise<RoomRepository> {
  if (config.requestedPersistence === 'supabase') {
    const sb = getSupabaseClient();
    if (sb) {
      const probe = await probeSupabaseGuestSchema(sb);
      if (probe.ok) {
        console.log('[repo] Connected to Supabase PostgreSQL guest schema.');
        return new SupabaseRoomRepository(sb);
      }
      console.warn(
        `[repo] Supabase schema not ready (${probe.reason}). Run server/db/migrations/001_guest_schema.sql in Supabase SQL Editor. Using local file persistence fallback until ready.`,
      );
      return new FileRoomRepository(undefined, probe.reason);
    }
  }
  return new FileRoomRepository();
}
