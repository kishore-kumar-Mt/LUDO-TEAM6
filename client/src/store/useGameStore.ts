import { create } from 'zustand';
import type { ChatMessage, ReactionEvent, RoomView, SessionInfo } from '@team-ludo-6/shared';
import { loadGuestProfile, loadSession, saveGuestProfile, saveSession } from '../lib/storage';
import { sound } from '../lib/sound';

interface GameStore {
  displayName: string;
  avatar: string;
  session: SessionInfo | null;
  room: RoomView | null;
  messages: ChatMessage[];
  reactions: ReactionEvent[];
  connected: boolean;
  muted: boolean;
  error: string | null;
  toast: string | null;

  setProfile: (displayName: string, avatar: string) => void;
  setSession: (session: SessionInfo | null) => void;
  setRoom: (room: RoomView | null) => void;
  setMessages: (messages: ChatMessage[]) => void;
  addMessage: (msg: ChatMessage) => void;
  addReaction: (r: ReactionEvent) => void;
  removeReaction: (id: string) => void;
  setConnected: (connected: boolean) => void;
  toggleMute: () => void;
  setError: (error: string | null) => void;
  setToast: (toast: string | null) => void;
  clearRoom: () => void;
}

const initialProfile = loadGuestProfile();

export const useGameStore = create<GameStore>((set) => ({
  displayName: initialProfile.displayName,
  avatar: initialProfile.avatar,
  session: loadSession(),
  room: null,
  messages: [],
  reactions: [],
  connected: false,
  muted: sound.isMuted(),
  error: null,
  toast: null,

  setProfile: (displayName, avatar) => {
    saveGuestProfile({ displayName, avatar });
    set({ displayName, avatar });
  },
  setSession: (session) => {
    saveSession(session);
    set({ session });
  },
  setRoom: (room) => set({ room }),
  setMessages: (messages) => set({ messages }),
  addMessage: (msg) =>
    set((s) => (s.messages.some((m) => m.id === msg.id) ? s : { messages: [...s.messages, msg] })),
  addReaction: (r) => set((s) => ({ reactions: [...s.reactions, r] })),
  removeReaction: (id) => set((s) => ({ reactions: s.reactions.filter((r) => r.id !== id) })),
  setConnected: (connected) => set({ connected }),
  toggleMute: () => set({ muted: sound.toggleMute() }),
  setError: (error) => set({ error }),
  setToast: (toast) => set({ toast }),
  clearRoom: () => {
    saveSession(null);
    set({ session: null, room: null, messages: [], reactions: [] });
  },
}));
