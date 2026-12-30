import type { Server, Socket } from 'socket.io';
import {
  ChatSendPayloadSchema,
  type ClientToServerEvents,
  MoveTokenPayloadSchema,
  ReactionSendPayloadSchema,
  RoomLeavePayloadSchema,
  RoomMovePlayerPayloadSchema,
  RoomRemovePlayerPayloadSchema,
  RoomSetModePayloadSchema,
  RoomSetReadyPayloadSchema,
  RoomSetSelfSelectPayloadSchema,
  RoomSwapPlayersPayloadSchema,
  RoomToggleSlotPayloadSchema,
  RoomVersionActionSchema,
  type ServerToClientEvents,
  type SocketAck,
  type SocketData,
  SocketRoomAuthSchema,
} from '@team-ludo-6/shared';
import type { RoomService } from '../game/roomService.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

function validationErr(message: string): SocketAck {
  return { ok: false, code: 'VALIDATION_ERROR', error: message };
}

export function registerSocketHandlers(io: TypedIO, service: RoomService): void {
  io.on('connection', (socket: TypedSocket) => {
    const checkActionRate = () => service.actionLimiter.allow(socket.data.playerId ?? socket.id);

    socket.on('room:connect', async (payload, ack) => {
      const parsed = SocketRoomAuthSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid session.') as never);
        return;
      }
      const res = await service.connectSocket(
        socket,
        parsed.data.code,
        parsed.data.playerId,
        parsed.data.sessionToken,
      );
      ack?.(res as never);
    });

    socket.on('room:leave', async (payload, ack) => {
      const parsed = RoomLeavePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
        return;
      }
      const res = await service.leaveRoom(socket, parsed.data.code);
      ack?.(res);
    });

    socket.on('room:set_mode', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomSetModePayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid mode.'));
      ack?.(
        await service.setMode(
          socket,
          parsed.data.code,
          parsed.data.mode,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:set_self_select', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomSetSelfSelectPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
      ack?.(
        await service.setSelfSelect(
          socket,
          parsed.data.code,
          parsed.data.enabled,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:toggle_slot', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomToggleSlotPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid slot.'));
      ack?.(
        await service.toggleSlot(
          socket,
          parsed.data.code,
          parsed.data.seatIndex,
          parsed.data.isOpen,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:move_player', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomMovePlayerPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid move.'));
      ack?.(
        await service.movePlayer(
          socket,
          parsed.data.code,
          parsed.data.targetPlayerId,
          parsed.data.toSeatIndex,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:swap_players', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomSwapPlayersPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid swap.'));
      ack?.(
        await service.swapPlayers(
          socket,
          parsed.data.code,
          parsed.data.seatA,
          parsed.data.seatB,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:remove_player', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomRemovePlayerPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
      ack?.(
        await service.removePlayer(
          socket,
          parsed.data.code,
          parsed.data.targetPlayerId,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('room:set_ready', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomSetReadyPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid ready state.'));
      ack?.(
        await service.setReady(
          socket,
          parsed.data.code,
          parsed.data.isReady,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('game:start', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomVersionActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid start request.'));
      ack?.(await service.startGame(socket, parsed.data.code, parsed.data.expectedVersion, parsed.data.actionId));
    });

    socket.on('game:end', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomVersionActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
      ack?.(await service.endMatch(socket, parsed.data.code, parsed.data.expectedVersion, parsed.data.actionId));
    });

    socket.on('game:rematch', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomVersionActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
      ack?.(await service.rematch(socket, parsed.data.code, parsed.data.expectedVersion, parsed.data.actionId));
    });

    socket.on('room:close', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomVersionActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid request.'));
      ack?.(await service.closeRoom(socket, parsed.data.code, parsed.data.expectedVersion, parsed.data.actionId));
    });

    socket.on('roll_dice', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = RoomVersionActionSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid roll request.'));
      ack?.(await service.rollDice(socket, parsed.data.code, parsed.data.expectedVersion, parsed.data.actionId));
    });

    socket.on('move_token', async (payload, ack) => {
      if (!checkActionRate()) return ack?.({ ok: false, code: 'RATE_LIMITED', error: 'Too many actions.' });
      const parsed = MoveTokenPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid move request.'));
      ack?.(
        await service.moveToken(
          socket,
          parsed.data.code,
          parsed.data.tokenId,
          parsed.data.expectedVersion,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('chat:send', async (payload, ack) => {
      const parsed = ChatSendPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid message.'));
      ack?.(
        await service.sendChat(
          socket,
          parsed.data.code,
          parsed.data.channel,
          parsed.data.body,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('reaction:send', async (payload, ack) => {
      const parsed = ReactionSendPayloadSchema.safeParse(payload);
      if (!parsed.success) return ack?.(validationErr(parsed.error.issues[0]?.message ?? 'Invalid reaction.'));
      ack?.(
        await service.sendReaction(
          socket,
          parsed.data.code,
          parsed.data.emoji,
          parsed.data.actionId,
        ),
      );
    });

    socket.on('disconnect', () => {
      void service.handleDisconnect(socket);
    });
  });
}
