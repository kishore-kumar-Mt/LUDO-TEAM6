import type { ColorId, GameMode, PlayerMatchStats, TeamId } from './types.js';

export const GAME_TIMERS = {
  /** Server-enforced 30s timer for each roll and each move */
  TURN_SECONDS: 30,
  TURN_MS: 30_000,
  /** Delay before auto-applying a single legal move */
  AUTO_MOVE_DELAY_MS: 700,
  /** Delay when a roll yields 0 legal moves before passing the turn */
  NO_MOVES_PASS_DELAY_MS: 1_100,
  /** Disconnect grace window before auto-play / host transfer */
  DISCONNECT_GRACE_MS: 60_000,
  /** Empty room auto-abandon timeout */
  EMPTY_ABANDON_MS: 10 * 60 * 1_000,
  /** Auto-play bot action delay */
  AUTO_PLAY_STEP_MS: 650,
} as const;

export const DICE_CONFIG = {
  MIN: 1,
  MAX: 12,
  EXIT_HOME_VALUES: [1, 6] as const,
} as const;

export const TOKENS_PER_PLAYER = 4;

export interface ModeConfig {
  mode: GameMode;
  label: string;
  shortLabel: string;
  numSeats: 4 | 6;
  numTeams: 2 | 3;
  tokensPerTeam: 8;
  sharedLength: number; // 52 or 78
  sharedEndProgress: number; // 50 or 76
  homeColumnLength: 5;
  finishProgress: number; // 56 or 82
  /** Star safe square offset ahead of each player's start square */
  starOffsetAhead: number; // 8 or 12
  /** Alternating turn order seats -> teammates sit opposite */
  teamOrder: TeamId[];
  teamSlots: (1 | 2)[];
  colors: ColorId[];
}

export const MODE_CONFIGS: Record<GameMode, ModeConfig> = {
  '4p': {
    mode: '4p',
    label: '4 Players · 2 Teams of 2',
    shortLabel: '4P · 2v2',
    numSeats: 4,
    numTeams: 2,
    tokensPerTeam: 8,
    sharedLength: 52,
    sharedEndProgress: 50,
    homeColumnLength: 5,
    finishProgress: 56,
    starOffsetAhead: 8,
    // A1, B1, A2, B2 — teammates opposite (0↔2, 1↔3)
    teamOrder: ['A', 'B', 'A', 'B'],
    teamSlots: [1, 1, 2, 2],
    colors: ['coral', 'emerald', 'sun', 'sky'],
  },
  '6p': {
    mode: '6p',
    label: '6 Players · 3 Teams of 2',
    shortLabel: '6P · 2v2v2',
    numSeats: 6,
    numTeams: 3,
    tokensPerTeam: 8,
    sharedLength: 78,
    sharedEndProgress: 76,
    homeColumnLength: 5,
    finishProgress: 82,
    starOffsetAhead: 12,
    // A1, B1, C1, A2, B2, C2 — teammates opposite (0↔3, 1↔4, 2↔5)
    teamOrder: ['A', 'B', 'C', 'A', 'B', 'C'],
    teamSlots: [1, 1, 1, 2, 2, 2],
    colors: ['coral', 'emerald', 'sun', 'sky', 'violet', 'teal'],
  },
};

export interface ColorPalette {
  id: ColorId;
  name: string;
  primary: string;
  bright: string;
  dark: string;
  soft: string;
  tint: string;
  textOnPrimary: string;
  glow: string;
}

export const COLORS: Record<ColorId, ColorPalette> = {
  coral: {
    id: 'coral',
    name: 'Coral Red',
    primary: '#f0434e',
    bright: '#ff6b74',
    dark: '#be1f2c',
    soft: '#ffe4e6',
    tint: '#fecdd3',
    textOnPrimary: '#ffffff',
    glow: 'rgba(240, 67, 78, 0.5)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    primary: '#16a34a',
    bright: '#34d399',
    dark: '#166534',
    soft: '#dcfce7',
    tint: '#bbf7d0',
    textOnPrimary: '#ffffff',
    glow: 'rgba(22, 163, 74, 0.5)',
  },
  sun: {
    id: 'sun',
    name: 'Sunny Gold',
    primary: '#f59e0b',
    bright: '#fbbf24',
    dark: '#b45309',
    soft: '#fef3c7',
    tint: '#fde68a',
    textOnPrimary: '#2f1a00',
    glow: 'rgba(245, 158, 11, 0.5)',
  },
  sky: {
    id: 'sky',
    name: 'Electric Blue',
    primary: '#2563eb',
    bright: '#60a5fa',
    dark: '#1d4ed8',
    soft: '#dbeafe',
    tint: '#bfdbfe',
    textOnPrimary: '#ffffff',
    glow: 'rgba(37, 99, 235, 0.5)',
  },
  violet: {
    id: 'violet',
    name: 'Royal Violet',
    primary: '#8b5cf6',
    bright: '#a78bfa',
    dark: '#6d28d9',
    soft: '#ede9fe',
    tint: '#ddd6fe',
    textOnPrimary: '#ffffff',
    glow: 'rgba(139, 92, 246, 0.5)',
  },
  teal: {
    id: 'teal',
    name: 'Lagoon Teal',
    primary: '#0d9488',
    bright: '#2dd4bf',
    dark: '#115e59',
    soft: '#ccfbf1',
    tint: '#99f6e4',
    textOnPrimary: '#ffffff',
    glow: 'rgba(13, 148, 136, 0.5)',
  },
};

export interface TeamMeta {
  id: TeamId;
  label: string;
  shortLabel: string;
  /** Accessible geometric shape identifier so teams are distinguishable without color */
  shape: 'circle' | 'diamond' | 'triangle';
  symbol: string;
  badgeBg: string;
  badgeText: string;
  border: string;
}

export const TEAMS: Record<TeamId, TeamMeta> = {
  A: {
    id: 'A',
    label: 'Team A',
    shortLabel: 'A',
    shape: 'circle',
    symbol: '●',
    badgeBg: '#fff1f2',
    badgeText: '#9f1239',
    border: '#fb7185',
  },
  B: {
    id: 'B',
    label: 'Team B',
    shortLabel: 'B',
    shape: 'diamond',
    symbol: '◆',
    badgeBg: '#ecfdf5',
    badgeText: '#065f46',
    border: '#34d399',
  },
  C: {
    id: 'C',
    label: 'Team C',
    shortLabel: 'C',
    shape: 'triangle',
    symbol: '▲',
    badgeBg: '#fefce8',
    badgeText: '#854d0e',
    border: '#facc15',
  },
};

export const AVATAR_OPTIONS = [
  '🎲',
  '🦊',
  '🐯',
  '🦁',
  '🐼',
  '🐸',
  '🦉',
  '🦄',
  '🚀',
  '⚡',
  '🌟',
  '💎',
  '🍀',
  '🔥',
  '🎯',
  '👑',
] as const;

export const REACTION_PRESETS = ['🔥', '😂', '👏', '😮', '😭', '🤝', '🎯', '🚀'] as const;

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const MAX_CHAT_BODY_LENGTH = 280;
export const MAX_DISPLAY_NAME_LENGTH = 24;

export function emptyPlayerStats(): PlayerMatchStats {
  return {
    captures: 0,
    timesCaptured: 0,
    tokensFinished: 0,
    rolls: 0,
    extraTurnsEarned: 0,
  };
}
