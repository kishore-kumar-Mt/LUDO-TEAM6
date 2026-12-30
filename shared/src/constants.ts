import type { ColorId, GameMode, PlayerMatchStats, TeamId } from './types.js';

export const GAME_TIMERS = {
  /** Server-enforced 20s timer for each roll and each move (auto-rolls/auto-moves on timeout) */
  TURN_SECONDS: 20,
  TURN_MS: 20_000,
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
  /** Custom 6-face die for 6P mode: 1, 2, 3, 4, 5, and 12 (no 6, 7–11) */
  FACES: [1, 2, 3, 4, 5, 12] as const,
  /** Exit home on 1 or 12 in 6P mode */
  EXIT_HOME_VALUES: [1, 12] as const,
} as const;

export const THAYAM_CONFIG = {
  /** Each traditional Thayakattai die rolls 0, 1, 2, or 3 */
  DIE_VALUES: [0, 1, 2, 3] as const,
  /** Combined sums: 0+0 = 12, else d1 + d2 -> 1, 2, 3, 4, 5, 6, 12 */
  VALID_TOTALS: [1, 2, 3, 4, 5, 6, 12] as const,
  /** First coin ever entering must roll Thayam (1) */
  FIRST_ENTRY_VALUES: [1] as const,
  /** Subsequent entries (including re-entering after capture) allow 1 or 5 */
  SUBSEQUENT_ENTRY_VALUES: [1, 5] as const,
  /** Bonus turn numbers in Indian Thayam (+ captures) */
  BONUS_TURN_VALUES: [1, 5, 6, 12] as const,
} as const;

export function resolveThayamTotal(d1: number, d2: number): number {
  return d1 === 0 && d2 === 0 ? 12 : d1 + d2;
}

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
    label: 'Indian Thayam · 4 Players (2v2)',
    shortLabel: 'Indian Thayam · 4P',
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
    name: 'Ruby Red',
    primary: '#e52b38',
    bright: '#ff5d67',
    dark: '#9b111e',
    soft: '#ffe4e6',
    tint: '#fecdd3',
    textOnPrimary: '#ffffff',
    glow: 'rgba(229, 43, 56, 0.55)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    primary: '#169c46',
    bright: '#34d36a',
    dark: '#0f5c2b',
    soft: '#dcfce7',
    tint: '#bbf7d0',
    textOnPrimary: '#ffffff',
    glow: 'rgba(22, 156, 70, 0.55)',
  },
  sun: {
    id: 'sun',
    name: 'Royal Gold',
    primary: '#eab308',
    bright: '#fde047',
    dark: '#a16207',
    soft: '#fef9c3',
    tint: '#fef08a',
    textOnPrimary: '#2f1a00',
    glow: 'rgba(234, 179, 8, 0.55)',
  },
  sky: {
    id: 'sky',
    name: 'Sapphire',
    primary: '#1d6ce5',
    bright: '#54a0ff',
    dark: '#104096',
    soft: '#dbeafe',
    tint: '#bfdbfe',
    textOnPrimary: '#ffffff',
    glow: 'rgba(29, 108, 229, 0.55)',
  },
  violet: {
    id: 'violet',
    name: 'Amethyst',
    primary: '#8247e5',
    bright: '#b084f5',
    dark: '#521cb0',
    soft: '#ede9fe',
    tint: '#ddd6fe',
    textOnPrimary: '#ffffff',
    glow: 'rgba(130, 71, 229, 0.55)',
  },
  teal: {
    id: 'teal',
    name: 'Teal',
    primary: '#0c9a92',
    bright: '#2dd4c8',
    dark: '#075e5a',
    soft: '#ccfbf1',
    tint: '#99f6e4',
    textOnPrimary: '#ffffff',
    glow: 'rgba(12, 154, 146, 0.55)',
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
