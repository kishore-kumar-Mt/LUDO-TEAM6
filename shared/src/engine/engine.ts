import { getBoard, getSharedIndex, isSharedSquareSafe } from '../board/index.js';
import {
  DICE_CONFIG,
  emptyPlayerStats,
  GAME_TIMERS,
  MODE_CONFIGS,
  TEAMS,
  THAYAM_CONFIG,
  TOKENS_PER_PLAYER,
} from '../constants.js';
import type {
  GameEvent,
  GameMode,
  GameState,
  LegalMove,
  PlayerMatchStats,
  TeamId,
  TeamStanding,
  TokenState,
} from '../types.js';

export function getTeamForSeat(mode: GameMode, seatIndex: number): TeamId {
  return MODE_CONFIGS[mode].teamOrder[seatIndex];
}

export function areTeammates(mode: GameMode, seatA: number, seatB: number): boolean {
  if (seatA === seatB) return true;
  return getTeamForSeat(mode, seatA) === getTeamForSeat(mode, seatB);
}

export function isValidDiceValue(diceValue: number, mode: GameMode = '6p'): boolean {
  const valid: readonly number[] =
    mode === '4p' ? THAYAM_CONFIG.VALID_TOTALS : DICE_CONFIG.FACES;
  return valid.includes(diceValue);
}

export function canExitHome(diceValue: number, mode: GameMode = '6p', hasEnteredBefore = false): boolean {
  if (mode === '4p') {
    const allowed: readonly number[] = hasEnteredBefore
      ? THAYAM_CONFIG.SUBSEQUENT_ENTRY_VALUES
      : THAYAM_CONFIG.FIRST_ENTRY_VALUES;
    return allowed.includes(diceValue);
  }
  return (DICE_CONFIG.EXIT_HOME_VALUES as readonly number[]).includes(diceValue);
}

export function isBonusRollValue(diceValue: number, mode: GameMode): boolean {
  if (mode === '4p') {
    return (THAYAM_CONFIG.BONUS_TURN_VALUES as readonly number[]).includes(diceValue);
  }
  return diceValue === 1;
}

export function isSeatFinished(state: GameState, seatIndex: number): boolean {
  const board = getBoard(state.mode);
  const tokens = state.tokens.filter((t) => t.seatIndex === seatIndex);
  return tokens.length === TOKENS_PER_PLAYER && tokens.every((t) => t.progress === board.finishProgress);
}

export function getTeamStandings(state: GameState): TeamStanding[] {
  const cfg = MODE_CONFIGS[state.mode];
  const board = getBoard(state.mode);
  const uniqueTeams = [...new Set(cfg.teamOrder)];

  const standings: TeamStanding[] = uniqueTeams.map((teamId) => {
    const seats = cfg.teamOrder
      .map((t, idx) => (t === teamId ? idx : -1))
      .filter((idx) => idx !== -1);
    const seatSet = new Set(seats);
    const teamTokens = state.tokens.filter((t) => seatSet.has(t.seatIndex));
    const finishedTokens = teamTokens.filter((t) => t.progress === board.finishProgress).length;
    const totalTokens = teamTokens.length;
    const doneSteps = teamTokens.reduce((sum, t) => sum + Math.max(0, t.progress), 0);
    const maxSteps = totalTokens * board.finishProgress;
    return {
      teamId,
      label: TEAMS[teamId].label,
      seats,
      finishedTokens,
      totalTokens,
      progressPct: maxSteps > 0 ? Math.round((doneSteps / maxSteps) * 100) : 0,
      rank: 0,
      won: finishedTokens === totalTokens && totalTokens === cfg.tokensPerTeam,
    };
  });

  standings.sort((a, b) => {
    if (a.won !== b.won) return a.won ? -1 : 1;
    if (b.finishedTokens !== a.finishedTokens) return b.finishedTokens - a.finishedTokens;
    return b.progressPct - a.progressPct;
  });

  return standings.map((s, idx) => ({ ...s, rank: idx + 1 }));
}

export function createInitialGameState(mode: GameMode, now: number): GameState {
  const cfg = MODE_CONFIGS[mode];
  const tokens: TokenState[] = [];
  const seatStats: PlayerMatchStats[] = [];

  for (let seat = 0; seat < cfg.numSeats; seat++) {
    seatStats.push(emptyPlayerStats());
    for (let t = 0; t < TOKENS_PER_PLAYER; t++) {
      tokens.push({
        id: `s${seat}-t${t}`,
        seatIndex: seat,
        tokenIndex: t,
        progress: -1,
      });
    }
  }

  const state: GameState = {
    mode,
    phase: 'rolling',
    turnSeat: 0,
    diceValue: null,
    thayaDice: null,
    thayaHasEntered: mode === '4p' ? Array(cfg.numSeats).fill(false) : undefined,
    rollSeq: 0,
    legalMoves: [],
    tokens,
    turnNumber: 1,
    turnStartedAt: now,
    turnDeadlineAt: now + GAME_TIMERS.TURN_MS,
    autoMoveTokenId: null,
    winningTeamId: null,
    standings: [],
    lastEvent: null,
    startedAt: now,
    finishedAt: null,
    seatStats,
  };
  state.standings = getTeamStandings(state);
  return state;
}

/**
 * Pure legal move calculator:
 * - 4p (Indian Thayam):
 *   - 2× Thayakattai dice (0..3 each, 0+0=12 -> 1,2,3,4,5,6,12).
 *   - First coin entry requires Thayam (1); subsequent entries allow 1 or 5.
 *   - Strict classic inner path: must capture >= 1 opponent coin before entering home column;
 *     until then, coins continue looping along the outer shared path.
 *   - Bonus turn on 1, 5, 6, 12 or capture.
 * - 6p (Team Ludo 6):
 *   - Custom 6-face die (1, 2, 3, 4, 5, 12). Exit home on 1 or 12. Bonus turn on 1 or capture.
 * - Exact roll required to reach finishProgress (56 for 4p, 82 for 6p).
 * - No blockades; landing on a non-safe shared square captures ALL opponent tokens (never teammates).
 */
export function computeLegalMoves(
  state: GameState,
  seatIndex: number,
  diceValue: number,
): LegalMove[] {
  if (!isValidDiceValue(diceValue, state.mode)) return [];
  const board = getBoard(state.mode);
  const ownedTokens = state.tokens.filter((t) => t.seatIndex === seatIndex);
  const moves: LegalMove[] = [];
  const hasEnteredBefore =
    state.thayaHasEntered?.[seatIndex] ??
    ownedTokens.some((t) => t.progress >= 0);
  const hasCaptured = (state.seatStats[seatIndex]?.captures ?? 0) >= 1;
  const outerCycle = board.sharedEndProgress + 1;

  for (const token of ownedTokens) {
    if (token.progress === board.finishProgress) continue;

    let toProgress: number;
    let isExitHome = false;
    let isOuterWrap = false;

    if (token.progress === -1) {
      if (!canExitHome(diceValue, state.mode, hasEnteredBefore)) continue;
      toProgress = 0;
      isExitHome = true;
    } else {
      toProgress = token.progress + diceValue;
      if (state.mode === '4p' && token.progress <= board.sharedEndProgress && !hasCaptured && toProgress > board.sharedEndProgress) {
        // Strict classic Indian Thayam: wrap around outer shared path until at least 1 capture!
        toProgress = toProgress % outerCycle;
        isOuterWrap = true;
      } else if (toProgress > board.finishProgress) {
        continue;
      }
    }

    const targetSharedIdx = getSharedIndex(board, seatIndex, toProgress);
    const isSafeTarget =
      toProgress > board.sharedEndProgress ||
      (targetSharedIdx !== null && isSharedSquareSafe(board, targetSharedIdx));

    let capturedTokenIds: string[] = [];
    if (targetSharedIdx !== null && !isSafeTarget) {
      capturedTokenIds = state.tokens
        .filter((other) => {
          if (other.id === token.id) return false;
          if (areTeammates(state.mode, seatIndex, other.seatIndex)) return false;
          const otherIdx = getSharedIndex(board, other.seatIndex, other.progress);
          return otherIdx === targetSharedIdx;
        })
        .map((other) => other.id);
    }

    moves.push({
      tokenId: token.id,
      seatIndex,
      tokenIndex: token.tokenIndex,
      fromProgress: token.progress,
      toProgress,
      isExitHome,
      isFinish: toProgress === board.finishProgress,
      isCapture: capturedTokenIds.length > 0,
      capturedTokenIds,
      isSafeTarget,
      isOuterWrap: isOuterWrap || undefined,
    });
  }

  return moves;
}

/**
 * Returns the next seat clockwise whose 4 tokens are NOT all finished.
 * Follows alternating team order: A1 -> B1 -> A2 -> B2 (4p) or A1 -> B1 -> C1 -> A2 -> B2 -> C2 (6p).
 */
export function getNextActiveSeat(state: GameState, currentSeat: number): number {
  const numSeats = MODE_CONFIGS[state.mode].numSeats;
  for (let offset = 1; offset <= numSeats; offset++) {
    const candidate = (currentSeat + offset) % numSeats;
    if (!isSeatFinished(state, candidate)) {
      return candidate;
    }
  }
  return currentSeat;
}

export interface RollResult {
  state: GameState;
  event: GameEvent;
  /** True when 0 legal moves -> server waits NO_MOVES_PASS_DELAY_MS then calls advanceTurnAfterPass */
  needsPassDelay: boolean;
  /** True when exactly 1 legal move -> server waits AUTO_MOVE_DELAY_MS then applies move automatically */
  needsAutoMove: boolean;
  autoMoveTokenId: string | null;
}

export function applyRoll(
  state: GameState,
  diceValue: number,
  now: number,
  options: { isAuto?: boolean; actorName?: string; thayaDice?: [number, number] | null } = {},
): RollResult {
  if (state.phase !== 'rolling') {
    throw new Error(`Cannot roll during phase "${state.phase}".`);
  }
  if (!Number.isInteger(diceValue) || !isValidDiceValue(diceValue, state.mode)) {
    const allowed = state.mode === '4p' ? THAYAM_CONFIG.VALID_TOTALS : DICE_CONFIG.FACES;
    throw new Error(`Invalid dice value: ${diceValue}. Allowed values: ${allowed.join(', ')}`);
  }

  const nextSeatStats = state.seatStats.map((s) => ({ ...s }));
  nextSeatStats[state.turnSeat].rolls += 1;

  const legalMoves = computeLegalMoves(state, state.turnSeat, diceValue);
  const seq = (state.lastEvent?.seq ?? 0) + 1;
  const rollSeq = state.rollSeq + 1;
  const actor = options.actorName ?? `Seat ${state.turnSeat + 1}`;
  const thayaDice = state.mode === '4p' ? (options.thayaDice ?? null) : null;
  const rollLabel =
    thayaDice !== null
      ? diceValue === 1
        ? `${thayaDice[0]}+${thayaDice[1]} = 1 (Thayam!)`
        : `${thayaDice[0]}+${thayaDice[1]} = ${diceValue}`
      : `${diceValue}`;

  if (legalMoves.length === 0) {
    const event: GameEvent = {
      seq,
      type: 'no_moves',
      seatIndex: state.turnSeat,
      diceValue,
      thayaDice,
      timestamp: now,
      message: `${actor} rolled ${rollLabel} — no legal moves.`,
    };
    return {
      state: {
        ...state,
        phase: 'passing',
        diceValue,
        thayaDice,
        rollSeq,
        legalMoves: [],
        autoMoveTokenId: null,
        turnDeadlineAt: null,
        lastEvent: event,
        seatStats: nextSeatStats,
      },
      event,
      needsPassDelay: true,
      needsAutoMove: false,
      autoMoveTokenId: null,
    };
  }

  if (legalMoves.length === 1) {
    const only = legalMoves[0];
    const event: GameEvent = {
      seq,
      type: options.isAuto ? 'auto_roll' : 'roll',
      seatIndex: state.turnSeat,
      diceValue,
      thayaDice,
      tokenId: only.tokenId,
      timestamp: now,
      message: `${actor} rolled ${rollLabel} — auto-moving only legal coin.`,
    };
    return {
      state: {
        ...state,
        phase: 'auto_moving',
        diceValue,
        thayaDice,
        rollSeq,
        legalMoves,
        autoMoveTokenId: only.tokenId,
        turnDeadlineAt: null,
        lastEvent: event,
        seatStats: nextSeatStats,
      },
      event,
      needsPassDelay: false,
      needsAutoMove: true,
      autoMoveTokenId: only.tokenId,
    };
  }

  const event: GameEvent = {
    seq,
    type: options.isAuto ? 'auto_roll' : 'roll',
    seatIndex: state.turnSeat,
    diceValue,
    thayaDice,
    timestamp: now,
    message: options.isAuto
      ? `Auto-rolled ${rollLabel} for ${actor}.`
      : `${actor} rolled ${rollLabel}!`,
  };

  return {
    state: {
      ...state,
      phase: 'moving',
      diceValue,
      thayaDice,
      rollSeq,
      legalMoves,
      autoMoveTokenId: null,
      turnStartedAt: now,
      turnDeadlineAt: now + GAME_TIMERS.TURN_MS,
      lastEvent: event,
      seatStats: nextSeatStats,
    },
    event,
    needsPassDelay: false,
    needsAutoMove: false,
    autoMoveTokenId: null,
  };
}

export interface MoveResult {
  state: GameState;
  event: GameEvent;
  extraTurn: boolean;
  gameWon: boolean;
  winningTeamId: TeamId | null;
}

export function applyMove(
  state: GameState,
  tokenId: string,
  now: number,
  options: { isAuto?: boolean; actorName?: string } = {},
): MoveResult {
  if (state.phase !== 'moving' && state.phase !== 'auto_moving') {
    throw new Error(`Cannot move token during phase "${state.phase}".`);
  }
  const move = state.legalMoves.find((m) => m.tokenId === tokenId);
  if (!move) {
    throw new Error(`Illegal move for token "${tokenId}".`);
  }

  const nextSeatStats = state.seatStats.map((s) => ({ ...s }));
  const capturedSet = new Set(move.capturedTokenIds);
  const capturedSeats: number[] = [];

  const nextTokens = state.tokens.map((t) => {
    if (t.id === move.tokenId) {
      return { ...t, progress: move.toProgress };
    }
    if (capturedSet.has(t.id)) {
      capturedSeats.push(t.seatIndex);
      return { ...t, progress: -1 };
    }
    return t;
  });

  if (move.isCapture) {
    nextSeatStats[move.seatIndex].captures += move.capturedTokenIds.length;
    for (const victimSeat of capturedSeats) {
      nextSeatStats[victimSeat].timesCaptured += 1;
    }
  }
  if (move.isFinish) {
    nextSeatStats[move.seatIndex].tokensFinished += 1;
  }

  const nextThayaHasEntered =
    state.mode === '4p'
      ? [...(state.thayaHasEntered ?? Array(MODE_CONFIGS['4p'].numSeats).fill(false))]
      : state.thayaHasEntered;
  if (move.isExitHome && nextThayaHasEntered) {
    nextThayaHasEntered[move.seatIndex] = true;
  }

  const tempState: GameState = {
    ...state,
    tokens: nextTokens,
    seatStats: nextSeatStats,
    thayaHasEntered: nextThayaHasEntered,
  };
  const standings = getTeamStandings(tempState);
  const winner = standings.find((s) => s.won) ?? null;
  const seq = (state.lastEvent?.seq ?? 0) + 1;
  const actor = options.actorName ?? `Seat ${move.seatIndex + 1}`;

  if (winner) {
    const event: GameEvent = {
      seq,
      type: 'victory',
      seatIndex: move.seatIndex,
      diceValue: state.diceValue ?? undefined,
      tokenId: move.tokenId,
      fromProgress: move.fromProgress,
      toProgress: move.toProgress,
      capturedTokenIds: move.capturedTokenIds,
      capturedSeats,
      extraTurn: false,
      timestamp: now,
      message: `${winner.label} wins the match!`,
    };
    return {
      state: {
        ...tempState,
        phase: 'finished',
        legalMoves: [],
        autoMoveTokenId: null,
        turnDeadlineAt: null,
        winningTeamId: winner.teamId,
        standings,
        lastEvent: event,
        finishedAt: now,
      },
      event,
      extraTurn: false,
      gameWon: true,
      winningTeamId: winner.teamId,
    };
  }

  // Bonus turn rules:
  // - Indian Thayam (4p): capture OR rolling 1, 5, 6, 12 grants ONE extra turn.
  // - Team Ludo 6 (6p): capture OR rolling 1 grants ONE extra turn.
  // If the mover's 4th token just finished, skip to the next active seat.
  const dv = state.diceValue ?? 0;
  const isBonusRoll = isBonusRollValue(dv, state.mode);
  const earnedExtraTurn = (move.isCapture || isBonusRoll) && !isSeatFinished(tempState, move.seatIndex);
  if (earnedExtraTurn) {
    nextSeatStats[move.seatIndex].extraTurnsEarned += 1;
  }

  const nextTurnSeat = earnedExtraTurn
    ? move.seatIndex
    : getNextActiveSeat(tempState, move.seatIndex);

  const bonusLabel = dv === 1 && state.mode === '4p' ? 'Thayam (1)' : `Rolled ${dv}`;

  let message: string;
  if (move.isCapture) {
    message =
      move.capturedTokenIds.length > 1
        ? `${actor} captured ${move.capturedTokenIds.length} coins! Extra turn!`
        : `${actor} captured an opponent! Extra turn!`;
  } else if (move.isFinish) {
    message = earnedExtraTurn
      ? `${actor} finished a coin with ${bonusLabel}! Extra turn!`
      : `${actor} finished a coin!`;
  } else if (move.isExitHome) {
    message = earnedExtraTurn
      ? `${actor} entered a coin with ${bonusLabel}! Extra turn!`
      : `${actor} brought a coin onto the board!`;
  } else if (move.isOuterWrap) {
    message = earnedExtraTurn
      ? `${actor} looped outer path (${bonusLabel} — capture 1 for inner path! Extra turn!)`
      : `${actor} looped outer path — capture 1 to unlock inner path!`;
  } else if (options.isAuto) {
    message = earnedExtraTurn
      ? `Auto-moved coin ${move.tokenIndex + 1} for ${actor} (${bonusLabel} — extra turn!).`
      : `Auto-moved coin ${move.tokenIndex + 1} for ${actor}.`;
  } else {
    message = earnedExtraTurn
      ? `${actor}: ${bonusLabel}! Extra turn!`
      : `${actor} moved ${state.diceValue} squares.`;
  }

  const event: GameEvent = {
    seq,
    type: move.isCapture
      ? 'capture'
      : move.isFinish
        ? 'finish'
        : options.isAuto
          ? 'auto_move'
          : 'move',
    seatIndex: move.seatIndex,
    diceValue: state.diceValue ?? undefined,
    tokenId: move.tokenId,
    fromProgress: move.fromProgress,
    toProgress: move.toProgress,
    capturedTokenIds: move.capturedTokenIds,
    capturedSeats,
    extraTurn: earnedExtraTurn,
    timestamp: now,
    message,
  };

  return {
    state: {
      ...tempState,
      phase: 'rolling',
      turnSeat: nextTurnSeat,
      legalMoves: [],
      autoMoveTokenId: null,
      turnNumber: earnedExtraTurn ? state.turnNumber : state.turnNumber + 1,
      turnStartedAt: now,
      turnDeadlineAt: now + GAME_TIMERS.TURN_MS,
      standings,
      lastEvent: event,
      seatStats: nextSeatStats,
    },
    event,
    extraTurn: earnedExtraTurn,
    gameWon: false,
    winningTeamId: null,
  };
}

export function advanceTurnAfterPass(state: GameState, now: number): GameState {
  if (state.phase !== 'passing') return state;
  const nextTurnSeat = getNextActiveSeat(state, state.turnSeat);
  return {
    ...state,
    phase: 'rolling',
    turnSeat: nextTurnSeat,
    legalMoves: [],
    autoMoveTokenId: null,
    turnNumber: state.turnNumber + 1,
    turnStartedAt: now,
    turnDeadlineAt: now + GAME_TIMERS.TURN_MS,
  };
}
