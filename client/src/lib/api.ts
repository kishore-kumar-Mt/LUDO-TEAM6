import type { GameMode, MatchHistoryRecord, RoomPreview, RoomView, SessionInfo } from '@team-ludo-6/shared';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const restApi = {
  createRoom(displayName: string, avatar: string, mode: GameMode) {
    return request<{ ok: true; room: RoomView; session: SessionInfo }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ displayName, avatar, mode }),
    });
  },

  joinRoom(code: string, displayName: string, avatar: string) {
    return request<{ ok: true; room: RoomView; session: SessionInfo }>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ code, displayName, avatar }),
    });
  },

  previewRoom(code: string) {
    return request<{ ok: true; room: RoomPreview }>(`/api/rooms/${encodeURIComponent(code)}/preview`);
  },

  getMatches(limit = 20) {
    return request<{ ok: true; matches: MatchHistoryRecord[] }>(`/api/matches?limit=${limit}`);
  },
};
