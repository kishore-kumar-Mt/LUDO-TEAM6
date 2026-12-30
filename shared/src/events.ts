import type {
  ChatChannel,
  ChatMessage,
  ErrorCode,
  GameEvent,
  GameMode,
  GameState,
  RoomView,
  SocketAck,
} from './types.js';

export interface ReactionEvent {
  id: string;
  roomCode: string;
  playerId: string;
  seatIndex: number;
  senderName: string;
  emoji: string;
  timestamp: number;
}

export interface ClientToServerEvents {
  'room:connect': (
    payload: { code: string; playerId: string; sessionToken: string; actionId: string },
    ack: (res: SocketAck<{ room: RoomView; messages: ChatMessage[] }>) => void,
  ) => void;
  'room:leave': (
    payload: { code: string; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:set_mode': (
    payload: { code: string; mode: GameMode; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:set_self_select': (
    payload: { code: string; enabled: boolean; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:toggle_slot': (
    payload: { code: string; seatIndex: number; isOpen: boolean; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:move_player': (
    payload: { code: string; targetPlayerId: string; toSeatIndex: number; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:swap_players': (
    payload: { code: string; seatA: number; seatB: number; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:remove_player': (
    payload: { code: string; targetPlayerId: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:set_ready': (
    payload: { code: string; isReady: boolean; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'game:start': (
    payload: { code: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'game:end': (
    payload: { code: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'game:rematch': (
    payload: { code: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'room:close': (
    payload: { code: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  roll_dice: (
    payload: { code: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  move_token: (
    payload: { code: string; tokenId: string; expectedVersion: number; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'chat:send': (
    payload: { code: string; channel: ChatChannel; body: string; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
  'reaction:send': (
    payload: { code: string; emoji: string; actionId: string },
    ack: (res: SocketAck) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'room:snapshot': (room: RoomView) => void;
  'game:action': (payload: {
    code: string;
    stateVersion: number;
    actionId: string | null;
    event: GameEvent;
    game: GameState;
  }) => void;
  'chat:message': (message: ChatMessage) => void;
  'reaction:event': (reaction: ReactionEvent) => void;
  'room:removed': (payload: { code: string; reason: string }) => void;
  'room:closed': (payload: { code: string; reason: string }) => void;
  'error:friendly': (payload: { code: ErrorCode; message: string }) => void;
}

export interface SocketData {
  roomCode?: string;
  playerId?: string;
}
