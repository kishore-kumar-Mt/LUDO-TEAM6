import { getBoard, getSharedIndex, isSharedSquareSafe } from '../board/index.js';
import type { GameState, LegalMove } from '../types.js';
import { areTeammates } from './engine.js';

function isInDanger(state: GameState, seatIndex: number, sharedIdx: number): boolean {
  const board = getBoard(state.mode);
  if (isSharedSquareSafe(board, sharedIdx)) return false;

  for (const t of state.tokens) {
    if (areTeammates(state.mode, seatIndex, t.seatIndex)) continue;
    const enemyIdx = getSharedIndex(board, t.seatIndex, t.progress);
    if (enemyIdx === null) continue;
    const dist = (sharedIdx - enemyIdx + board.sharedLength) % board.sharedLength;
    if (dist >= 1 && dist <= 12) return true;
  }
  return false;
}

/**
 * Picks a sensible legal move for server-side timeouts, disconnected seats, or removed players.
 */
export function pickAutoPlayMove(state: GameState): LegalMove {
  const moves = state.legalMoves;
  if (moves.length === 0) {
    throw new Error('No legal moves available for auto-play.');
  }
  if (moves.length === 1) return moves[0];

  const board = getBoard(state.mode);
  let best = moves[0];
  let bestScore = -Infinity;

  for (const m of moves) {
    let score = 0;

    // Captures grant an extra turn in D12 Team Ludo — highest priority after winning!
    if (m.isFinish) {
      score += 180;
      const remaining = state.tokens.filter(
        (t) => t.seatIndex === m.seatIndex && t.progress < board.finishProgress,
      ).length;
      if (remaining === 1) score += 800;
    }

    if (m.isCapture) {
      score += 150 + m.capturedTokenIds.length * 40;
      for (const cid of m.capturedTokenIds) {
        const victim = state.tokens.find((t) => t.id === cid);
        if (victim) score += victim.progress * 0.9;
      }
    }

    // Enter private home column (permanent safety!)
    if (m.fromProgress <= board.sharedEndProgress && m.toProgress > board.sharedEndProgress) {
      score += 65;
    }

    if (m.isExitHome) {
      const outCount = state.tokens.filter(
        (t) => t.seatIndex === m.seatIndex && t.progress >= 0 && t.progress < board.finishProgress,
      ).length;
      score += outCount === 0 ? 115 : outCount === 1 ? 60 : 35;
    }

    const fromShared = getSharedIndex(board, m.seatIndex, m.fromProgress);
    const toShared = getSharedIndex(board, m.seatIndex, m.toProgress);
    const wasDanger = fromShared !== null && isInDanger(state, m.seatIndex, fromShared);
    const nowDanger = toShared !== null && isInDanger(state, m.seatIndex, toShared);

    if (wasDanger && !nowDanger) score += 45;
    if (!wasDanger && nowDanger) score -= Math.min(40, 10 + m.fromProgress * 0.45);
    if (m.isSafeTarget) score += 22;

    score += m.toProgress * 0.35;

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  return best;
}
