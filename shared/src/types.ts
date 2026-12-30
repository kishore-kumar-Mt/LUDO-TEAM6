export type GameMode = '4p' | '6p';

export type TeamId = 'A' | 'B' | 'C';

export type ColorId = 'coral' | 'sky' | 'sun' | 'emerald' | 'violet' | 'teal';

export type RoomStatus = 'lobby' | 'playing' | 'finished' | 'closed';

export type GamePhase = 'rolling' | 'moving' | 'passing' | 'auto_moving' | 'finished';

export type ChatChannel = 'room' | 'team';

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'VALIDATION_ERROR'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_LOCKED'
  | 'ROOM_CLOSED'
  | 'BANNED'
  | 'NOT_MEMBER'
  | 'NOT_HOST'
  | 'NOT_YOUR_TURN'
  | 'INVALID_PHASE'
  | 'ILLEGAL_MOVE'
  | 'CANNOT_DOWNGRADE'
  | 'NOT_READY'
  | 'SLOT_UNAVAILABLE'
  | 'STALE_STATE'
  | 'DUPLICATE_ACTION'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface PlayerMatchStats {
  captures: number;
  timesCaptured: number;
  tokensFinished: number;
  rolls: number;
  extraTurnsEarned: number;
}

export interface RoomSeat {
  seatIndex: number; // 0..3 (4p) or 0..5 (6p)
  teamId: TeamId;
  /** Position within team: 1 or 2 (A1, B1, C1, A2, B2, C2) */
  teamSlot: 1 | 2;
  color: ColorId;
  isOpen: boolean;
  player: {
    playerId: string;
    displayName: string;
    avatar: string;
    isReady: boolean;
    isConnected: boolean;
    isAutoPlay: boolean;
    isHost: boolean;
    connectedAt: number;
    disconnectedAt: number | null;
    stats: PlayerMatchStats;
  } | null;
}

export interface TokenState {
  id: string; // e.g. "s0-t0"
  seatIndex: number;
  tokenIndex: number; // 0..3
  /**
   * -1 = in home base
   * 0..sharedEnd = on shared track
   * sharedEnd+1..finish-1 = private home column
   * finish = finished in center
   */
  progress: number;
}

export interface LegalMove {
  tokenId: string;
  seatIndex: number;
  tokenIndex: number;
  fromProgress: number;
  toProgress: number;
  isExitHome: boolean;
  isFinish: boolean;
  isCapture: boolean;
  capturedTokenIds: string[];
  isSafeTarget: boolean;
  /** True when an Indian Thayam coin wraps along the outer track because inner path is still locked */
  isOuterWrap?: boolean;
}

export interface GameEvent {
  seq: number;
  type:
    | 'roll'
    | 'move'
    | 'capture'
    | 'finish'
    | 'no_moves'
    | 'auto_roll'
    | 'auto_move'
    | 'victory';
  seatIndex: number;
  diceValue?: number;
  /** Individual 0..3 Thayakattai die values in Indian Thayam (4p) */
  thayaDice?: [number, number] | null;
  tokenId?: string;
  fromProgress?: number;
  toProgress?: number;
  capturedTokenIds?: string[];
  capturedSeats?: number[];
  extraTurn?: boolean;
  timestamp: number;
  message: string;
}

export interface TeamStanding {
  teamId: TeamId;
  label: string;
  seats: number[];
  finishedTokens: number;
  totalTokens: number;
  progressPct: number;
  rank: number;
  won: boolean;
}

export interface GameState {
  mode: GameMode;
  phase: GamePhase;
  turnSeat: number;
  diceValue: number | null;
  /** Individual 0..3 Thayakattai die values in Indian Thayam (4p) */
  thayaDice?: [number, number] | null;
  /** Per-seat flag: has entered at least 1 coin once in Indian Thayam (unlocks 1 or 5 entry) */
  thayaHasEntered?: boolean[];
  rollSeq: number;
  legalMoves: LegalMove[];
  tokens: TokenState[];
  turnNumber: number;
  turnStartedAt: number;
  turnDeadlineAt: number | null;
  autoMoveTokenId: string | null;
  winningTeamId: TeamId | null;
  standings: TeamStanding[];
  lastEvent: GameEvent | null;
  startedAt: number;
  finishedAt: number | null;
  seatStats: PlayerMatchStats[];
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  mode: GameMode;
  hostPlayerId: string | null;
  selfSelectTeams: boolean;
  stateVersion: number;
  seats: RoomSeat[];
  game: GameState | null;
  createdAt: number;
  updatedAt: number;
}

export interface SessionInfo {
  playerId: string;
  sessionToken: string;
  roomCode: string;
  displayName: string;
  avatar: string;
}

export interface ChatMessage {
  id: string;
  roomCode: string;
  channel: ChatChannel;
  teamId: TeamId | null;
  kind: 'chat' | 'system' | 'reaction';
  senderId: string | null;
  senderName: string;
  senderColor: ColorId | null;
  senderAvatar: string | null;
  body: string;
  createdAt: number;
}

export interface RoomPreview {
  code: string;
  mode: GameMode;
  status: RoomStatus;
  playerCount: number;
  maxPlayers: number;
  openSlotCount: number;
}

export interface MatchResultRow {
  playerId: string;
  displayName: string;
  avatar: string;
  seatIndex: number;
  teamId: TeamId;
  color: ColorId;
  won: boolean;
  captures: number;
  timesCaptured: number;
  tokensFinished: number;
}

export interface MatchHistoryRecord {
  id: string;
  roomCode: string;
  mode: GameMode;
  status: 'finished' | 'ended_by_host' | 'abandoned';
  winningTeamId: TeamId | null;
  turnCount: number;
  durationSeconds: number;
  startedAt: number;
  endedAt: number;
  players: MatchResultRow[];
}

export interface AckOk<T extends object = object> {
  ok: true;
  stateVersion: number;
  data?: T;
}

export interface AckErr {
  ok: false;
  code: ErrorCode;
  error: string;
  stateVersion?: number;
}

export type SocketAck<T extends object = object> = AckOk<T> | AckErr;
