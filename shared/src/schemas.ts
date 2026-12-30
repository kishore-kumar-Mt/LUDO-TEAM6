import { z } from 'zod';
import { MAX_CHAT_BODY_LENGTH, MAX_DISPLAY_NAME_LENGTH } from './constants.js';

export const GameModeSchema = z.enum(['4p', '6p']);

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/, { error: 'Room code must be 6 letters or numbers.' });

export const ActionIdSchema = z
  .string()
  .min(4, { error: 'Invalid action ID.' })
  .max(64, { error: 'Invalid action ID.' });

export const ExpectedVersionSchema = z.number().int().min(0);
export const SeatIndexSchema = z.number().int().min(0).max(5);
export const TokenIdSchema = z
  .string()
  .regex(/^s[0-5]-t[0-3]$/, { error: 'Invalid token ID.' });

export const ChatChannelSchema = z.enum(['room', 'team']);

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Please enter your player name.' })
  .max(MAX_DISPLAY_NAME_LENGTH, { error: `Name must be at most ${MAX_DISPLAY_NAME_LENGTH} characters.` });

export const AvatarSchema = z.string().trim().min(1).max(12);

// Guest Room REST Schemas
export const CreateRoomSchema = z.object({
  displayName: DisplayNameSchema,
  avatar: AvatarSchema.optional().default('🎲'),
  mode: GameModeSchema.default('6p'),
});

export const JoinRoomSchema = z.object({
  code: RoomCodeSchema,
  displayName: DisplayNameSchema,
  avatar: AvatarSchema.optional().default('🎲'),
});

// Socket.IO Event Schemas (Pure Guest Session Auth)
export const SocketRoomAuthSchema = z.object({
  code: RoomCodeSchema,
  playerId: z.string().min(1).max(128),
  sessionToken: z.string().min(8).max(128),
  actionId: ActionIdSchema,
});

export const RoomLeavePayloadSchema = z.object({
  code: RoomCodeSchema,
  actionId: ActionIdSchema,
});

export const RoomSetModePayloadSchema = z.object({
  code: RoomCodeSchema,
  mode: GameModeSchema,
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomSetSelfSelectPayloadSchema = z.object({
  code: RoomCodeSchema,
  enabled: z.boolean(),
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomToggleSlotPayloadSchema = z.object({
  code: RoomCodeSchema,
  seatIndex: SeatIndexSchema,
  isOpen: z.boolean(),
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomMovePlayerPayloadSchema = z.object({
  code: RoomCodeSchema,
  targetPlayerId: z.string().min(1).max(128),
  toSeatIndex: SeatIndexSchema,
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomSwapPlayersPayloadSchema = z.object({
  code: RoomCodeSchema,
  seatA: SeatIndexSchema,
  seatB: SeatIndexSchema,
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomRemovePlayerPayloadSchema = z.object({
  code: RoomCodeSchema,
  targetPlayerId: z.string().min(1).max(128),
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomSetReadyPayloadSchema = z.object({
  code: RoomCodeSchema,
  isReady: z.boolean(),
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const RoomVersionActionSchema = z.object({
  code: RoomCodeSchema,
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const MoveTokenPayloadSchema = z.object({
  code: RoomCodeSchema,
  tokenId: TokenIdSchema,
  expectedVersion: ExpectedVersionSchema,
  actionId: ActionIdSchema,
});

export const ChatSendPayloadSchema = z.object({
  code: RoomCodeSchema,
  channel: ChatChannelSchema.default('room'),
  body: z
    .string()
    .trim()
    .min(1, { error: 'Message cannot be empty.' })
    .max(MAX_CHAT_BODY_LENGTH, { error: `Message must be at most ${MAX_CHAT_BODY_LENGTH} characters.` }),
  actionId: ActionIdSchema,
});

export const ReactionSendPayloadSchema = z.object({
  code: RoomCodeSchema,
  emoji: z.string().trim().min(1).max(8),
  actionId: ActionIdSchema,
});
