import type { GameMode } from '../types.js';
import { buildClassic4Board } from './classic4.js';
import { buildHex6Board } from './hex6.js';
import type { BoardDef, Point } from './types.js';

export type { BoardCell, BoardDef, FinishTriangle, Point, YardDef } from './types.js';

const CACHE: Partial<Record<GameMode, BoardDef>> = {};

export function getBoard(mode: GameMode): BoardDef {
  if (!CACHE[mode]) {
    CACHE[mode] = mode === '4p' ? buildClassic4Board() : buildHex6Board();
  }
  return CACHE[mode]!;
}

/**
 * Converts a token's (seatIndex, progress) to a global shared track index,
 * or null if in home base (-1), private home column, or finished.
 */
export function getSharedIndex(board: BoardDef, seatIndex: number, progress: number): number | null {
  if (progress < 0 || progress > board.sharedEndProgress) return null;
  return (board.startIndices[seatIndex] + progress) % board.sharedLength;
}

export function isSharedSquareSafe(board: BoardDef, sharedIndex: number): boolean {
  return board.safeSharedIndices.has(sharedIndex);
}

export function getTokenPoint(
  board: BoardDef,
  seatIndex: number,
  tokenIndex: number,
  progress: number,
): Point {
  if (progress < 0) {
    return board.yards[seatIndex].slots[tokenIndex % 4];
  }
  if (progress <= board.sharedEndProgress) {
    const idx = (board.startIndices[seatIndex] + progress) % board.sharedLength;
    const c = board.sharedCells[idx];
    return { x: c.x, y: c.y };
  }
  if (progress < board.finishProgress) {
    const step = progress - board.sharedEndProgress - 1;
    const c = board.homeCells[seatIndex][step];
    return { x: c.x, y: c.y };
  }
  return board.finishTriangles[seatIndex].slots[tokenIndex % 4];
}

export function getStepPoints(
  board: BoardDef,
  seatIndex: number,
  tokenIndex: number,
  fromProgress: number,
  toProgress: number,
): Point[] {
  if (fromProgress < 0 && toProgress >= 0) {
    return [getTokenPoint(board, seatIndex, tokenIndex, 0)];
  }
  if (toProgress < 0) {
    return [getTokenPoint(board, seatIndex, tokenIndex, -1)];
  }
  const pts: Point[] = [];
  if (toProgress < fromProgress && fromProgress <= board.sharedEndProgress && toProgress <= board.sharedEndProgress) {
    // Indian Thayam outer-path wrap: walk clockwise past sharedEndProgress back to 0..toProgress
    for (let p = fromProgress + 1; p <= board.sharedEndProgress; p++) {
      pts.push(getTokenPoint(board, seatIndex, tokenIndex, p));
    }
    for (let p = 0; p <= toProgress; p++) {
      pts.push(getTokenPoint(board, seatIndex, tokenIndex, p));
    }
    return pts;
  }
  for (let p = fromProgress + 1; p <= toProgress; p++) {
    pts.push(getTokenPoint(board, seatIndex, tokenIndex, p));
  }
  return pts;
}

export function pointsToSvgAttr(pts: Point[]): string {
  return pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}
