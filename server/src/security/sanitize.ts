import {
  AVATAR_OPTIONS,
  MAX_CHAT_BODY_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  ROOM_CODE_LENGTH,
} from '@team-ludo-6/shared';

export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Player';
}

export function sanitizeAvatar(raw: string | undefined): string {
  if (raw && (AVATAR_OPTIONS as readonly string[]).includes(raw)) return raw;
  return AVATAR_OPTIONS[0];
}

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function sanitizeChatBody(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_BODY_LENGTH);
}
