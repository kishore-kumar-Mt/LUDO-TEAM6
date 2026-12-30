import type { SessionInfo } from '@team-ludo-6/shared';

const PROFILE_KEY = 'tl6_guest_profile';
const SESSION_KEY = 'tl6_guest_session';

export interface GuestProfile {
  displayName: string;
  avatar: string;
}

export function loadGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as GuestProfile;
      if (p && typeof p.displayName === 'string' && typeof p.avatar === 'string') return p;
    }
  } catch {
    // ignore
  }
  return { displayName: '', avatar: '🎲' };
}

export function saveGuestProfile(profile: GuestProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadSession(): SessionInfo | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SessionInfo;
    if (s && s.roomCode && s.playerId && s.sessionToken) return s;
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: SessionInfo | null): void {
  try {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function newActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
