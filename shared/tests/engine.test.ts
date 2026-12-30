import { describe, expect, it } from 'vitest';
import {
  advanceTurnAfterPass,
  applyMove,
  applyRoll,
  areTeammates,
  computeLegalMoves,
  createInitialGameState,
  DICE_CONFIG,
  GAME_TIMERS,
  getBoard,
  getNextActiveSeat,
  getSharedIndex,
  getTeamForSeat,
  getTokenPoint,
  MODE_CONFIGS,
  pickAutoPlayMove,
  resolveThayamTotal,
  THAYAM_CONFIG,
} from '../src/index.js';

describe('Board coordinates & invariants', () => {
  it('classic4 has 52 shared squares, 5 home cells, +8 safe stars, exact turn-in alignment', () => {
    const b = getBoard('4p');
    expect(b.sharedCells).toHaveLength(52);
    expect(b.homeCells).toHaveLength(4);
    expect(b.yards).toHaveLength(4);
    expect(b.finishTriangles).toHaveLength(4);
    expect(b.sharedEndProgress).toBe(50);
    expect(b.finishProgress).toBe(56);

    for (let s = 0; s < 4; s++) {
      expect(b.homeCells[s]).toHaveLength(5);
      const start = getSharedIndex(b, s, 0)!;
      const oldStar = (start + 8) % 52;
      // Indian Thayam cross board: side star/start squares are NOT safe; only the 4 outer-middle [X] turn-in squares are safe.
      expect(b.safeSharedIndices.has(start)).toBe(false);
      expect(b.safeSharedIndices.has(oldStar)).toBe(false);
      expect(b.sharedCells[oldStar].isStar).toBe(false);

      const turnIn = getSharedIndex(b, s, 50)!;
      expect(b.sharedCells[turnIn].isTurnIn).toBe(true);
      expect(b.safeSharedIndices.has(turnIn)).toBe(true);
      const pTurn = getTokenPoint(b, s, 0, 50);
      const pHome0 = getTokenPoint(b, s, 0, 51);
      expect(Math.hypot(pTurn.x - pHome0.x, pTurn.y - pHome0.y)).toBeCloseTo(b.cellSize, 1);
    }
    expect(b.starIndices).toHaveLength(0);
    expect(b.safeSharedIndices.size).toBe(4);

    // Opposite seats are teammates (A1=0 ↔ A2=2, B1=1 ↔ B2=3)
    expect(areTeammates('4p', 0, 2)).toBe(true);
    expect(areTeammates('4p', 1, 3)).toBe(true);
    expect(areTeammates('4p', 0, 1)).toBe(false);
    expect(MODE_CONFIGS['4p'].teamOrder).toEqual(['A', 'B', 'A', 'B']);
  });

  it('hex6 has 78 shared squares, 5 home cells, +12 safe stars, exact turn-in & non-overlapping slots', () => {
    const b = getBoard('6p');
    expect(b.sharedCells).toHaveLength(78);
    expect(b.homeCells).toHaveLength(6);
    expect(b.yards).toHaveLength(6);
    expect(b.finishTriangles).toHaveLength(6);
    expect(b.sharedEndProgress).toBe(76);
    expect(b.finishProgress).toBe(82);

    for (let s = 0; s < 6; s++) {
      expect(b.homeCells[s]).toHaveLength(5);
      const start = getSharedIndex(b, s, 0)!;
      const star = (start + 12) % 78;
      expect(b.safeSharedIndices.has(start)).toBe(true);
      expect(b.safeSharedIndices.has(star)).toBe(true);
      expect(b.sharedCells[star].isStar).toBe(true);

      const turnIn = getSharedIndex(b, s, 76)!;
      expect(b.sharedCells[turnIn].isTurnIn).toBe(true);
      const pTurn = getTokenPoint(b, s, 0, 76);
      const pHome0 = getTokenPoint(b, s, 0, 77);
      expect(Math.hypot(pTurn.x - pHome0.x, pTurn.y - pHome0.y)).toBeCloseTo(b.cellSize, 1);

      // No yard slot overlaps any shared cell
      for (const slot of b.yards[s].slots) {
        for (const cell of b.sharedCells) {
          expect(Math.hypot(slot.x - cell.x, slot.y - cell.y)).toBeGreaterThan(b.cellSize * 1.1);
        }
      }
    }

    // No two shared cells overlap
    for (let i = 0; i < b.sharedCells.length; i++) {
      for (let j = i + 1; j < b.sharedCells.length; j++) {
        expect(
          Math.hypot(
            b.sharedCells[i].x - b.sharedCells[j].x,
            b.sharedCells[i].y - b.sharedCells[j].y,
          ),
        ).toBeGreaterThan(b.cellSize * 0.72);
      }
    }

    // Alternating team order A1, B1, C1, A2, B2, C2 -> opposite pairs are teammates
    expect(MODE_CONFIGS['6p'].teamOrder).toEqual(['A', 'B', 'C', 'A', 'B', 'C']);
    expect(areTeammates('6p', 0, 3)).toBe(true);
    expect(areTeammates('6p', 1, 4)).toBe(true);
    expect(areTeammates('6p', 2, 5)).toBe(true);
    expect(getTeamForSeat('6p', 0)).toBe('A');
    expect(getTeamForSeat('6p', 1)).toBe('B');
    expect(getTeamForSeat('6p', 2)).toBe('C');
  });
});

describe('Indian Thayam (4P) & Team Ludo 6 (6P) rules engine', () => {
  it('uses authentic 2x Thayakattai dice for 4p (1,2,3,4,5,6,12 with 0+0=12) and custom 1-5,12 for 6p', () => {
    expect([...THAYAM_CONFIG.VALID_TOTALS]).toEqual([1, 2, 3, 4, 5, 6, 12]);
    expect(resolveThayamTotal(0, 1)).toBe(1);
    expect(resolveThayamTotal(1, 1)).toBe(2);
    expect(resolveThayamTotal(0, 2)).toBe(2);
    expect(resolveThayamTotal(0, 3)).toBe(3);
    expect(resolveThayamTotal(1, 2)).toBe(3);
    expect(resolveThayamTotal(1, 3)).toBe(4);
    expect(resolveThayamTotal(2, 2)).toBe(4);
    expect(resolveThayamTotal(2, 3)).toBe(5);
    expect(resolveThayamTotal(3, 3)).toBe(6);
    expect(resolveThayamTotal(0, 0)).toBe(12);

    expect([...DICE_CONFIG.FACES]).toEqual([1, 2, 3, 4, 5, 12]);
    expect(GAME_TIMERS.TURN_SECONDS).toBe(20);
    expect(GAME_TIMERS.TURN_MS).toBe(20_000);

    const s4 = createInitialGameState('4p', 1000);
    for (const invalid of [0, 7, 8, 9, 10, 11, 13]) {
      expect(computeLegalMoves(s4, 0, invalid)).toHaveLength(0);
      expect(() => applyRoll(s4, invalid, 1100)).toThrow();
    }

    const s6 = createInitialGameState('6p', 1000);
    for (const invalid of [0, 6, 7, 8, 9, 10, 11, 13]) {
      expect(computeLegalMoves(s6, 0, invalid)).toHaveLength(0);
      expect(() => applyRoll(s6, invalid, 1100)).toThrow();
    }
  });

  it('Indian Thayam (4p): entry (including first coin) allows 1 (Thayam) or 5', () => {
    const state = createInitialGameState('4p', 1000);
    // 2, 3, 4, 6, 12 cannot enter home coins
    for (const roll of [2, 3, 4, 6, 12]) {
      expect(computeLegalMoves(state, 0, roll)).toHaveLength(0);
    }
    // BOTH 1 and 5 allow entering even on the very first turn!
    const firstFive = computeLegalMoves(state, 0, 5);
    expect(firstFive).toHaveLength(4);
    expect(firstFive.every((m) => m.isExitHome && m.toProgress === 0)).toBe(true);
    const firstOne = computeLegalMoves(state, 0, 1);
    expect(firstOne).toHaveLength(4);
    expect(firstOne.every((m) => m.isExitHome && m.toProgress === 0)).toBe(true);

    // Enter first coin with 5 (also grants extra turn!)
    const r5 = applyRoll(state, 5, 1100, { thayaDice: [2, 3] });
    const m5 = applyMove(r5.state, 's0-t0', 1200);
    expect(m5.state.thayaHasEntered?.[0]).toBe(true);
    expect(m5.extraTurn).toBe(true);
    expect(m5.state.turnSeat).toBe(0);

    // After capture back to home, player can still re-enter on 1 OR 5!
    m5.state.tokens[0].progress = -1;
    expect(computeLegalMoves(m5.state, 0, 5)).toHaveLength(4);
    expect(computeLegalMoves(m5.state, 0, 1)).toHaveLength(4);
    expect(computeLegalMoves(m5.state, 0, 12)).toHaveLength(0);
  });

  it('Indian Thayam (4p): bonus turns on 1, 5, 6, 12 and NO bonus on 2, 3, 4', () => {
    for (const bonus of [1, 5, 6, 12]) {
      const s = createInitialGameState('4p', 1000);
      s.tokens[0].progress = 2;
      s.tokens[1].progress = 4;
      s.thayaHasEntered = [true, false, false, false];
      const r = applyRoll(s, bonus, 1100);
      const m = applyMove(r.state, 's0-t0', 1200);
      expect(m.extraTurn).toBe(true);
      expect(m.state.turnSeat).toBe(0);
    }
    for (const normal of [2, 3, 4]) {
      const s = createInitialGameState('4p', 1000);
      s.tokens[0].progress = 2;
      s.tokens[1].progress = 4;
      s.thayaHasEntered = [true, false, false, false];
      const r = applyRoll(s, normal, 1100);
      const m = applyMove(r.state, 's0-t0', 1200);
      expect(m.extraTurn).toBe(false);
      expect(m.state.turnSeat).toBe(1);
    }
  });

  it('Indian Thayam (4p): strict inner path requires capturing at least 1 opponent coin', () => {
    const s = createInitialGameState('4p', 1000);
    s.thayaHasEntered = [true, false, false, false];
    s.tokens[0].progress = 49;

    // 0 captures -> rolling 4 MUST wrap around outer path (49 + 4 = 53 % 51 = 2), NOT enter home column!
    const wrapped = computeLegalMoves(s, 0, 4);
    expect(wrapped).toHaveLength(1);
    expect(wrapped[0].toProgress).toBe(2);
    expect(wrapped[0].isOuterWrap).toBe(true);

    // Once player captures >= 1 opponent -> enters private home column (49 + 4 = 53)!
    s.seatStats[0].captures = 1;
    const inner = computeLegalMoves(s, 0, 4);
    expect(inner).toHaveLength(1);
    expect(inner[0].toProgress).toBe(53);
    expect(inner[0].isOuterWrap).toBeUndefined();
  });

  it('auto-moves single legal move and passes when 0 legal moves', () => {
    const s = createInitialGameState('4p', 1000);
    // 0 legal moves on 4 when all in yard
    const rPass = applyRoll(s, 4, 1100);
    expect(rPass.needsPassDelay).toBe(true);
    expect(rPass.state.phase).toBe('passing');
    const afterPass = advanceTurnAfterPass(rPass.state, 2200);
    expect(afterPass.phase).toBe('rolling');
    expect(afterPass.turnSeat).toBe(1);

    // Exactly 1 token out -> rolling 3 (non-bonus) gives exactly 1 legal move (auto_moving)
    s.tokens[0].progress = 5;
    const rAuto = applyRoll(s, 3, 1100);
    expect(rAuto.needsAutoMove).toBe(true);
    expect(rAuto.autoMoveTokenId).toBe('s0-t0');
    expect(rAuto.state.phase).toBe('auto_moving');
    const moved = applyMove(rAuto.state, rAuto.autoMoveTokenId!, 1800);
    expect(moved.state.tokens[0].progress).toBe(8);
    expect(moved.state.turnSeat).toBe(1);
  });

  it('requires exact roll to reach finish (56 for 4p, 82 for 6p)', () => {
    const s4 = createInitialGameState('4p', 1000);
    s4.thayaHasEntered = [true, false, false, false];
    s4.seatStats[0].captures = 1; // inner path unlocked
    s4.tokens[0].progress = 53;
    expect(computeLegalMoves(s4, 0, 4)).toHaveLength(0);
    expect(computeLegalMoves(s4, 0, 3)).toHaveLength(1);
    expect(computeLegalMoves(s4, 0, 3)[0].isFinish).toBe(true);

    const s6 = createInitialGameState('6p', 1000);
    s6.tokens[0].progress = 79;
    expect(computeLegalMoves(s6, 0, 4)).toHaveLength(0);
    expect(computeLegalMoves(s6, 0, 3)[0].toProgress).toBe(82);
  });

  it('captures ALL opponent tokens on non-safe squares, grants exactly ONE extra turn, and allows chaining', () => {
    const s = createInitialGameState('4p', 1000);
    const b = getBoard('4p');
    const targetShared = getSharedIndex(b, 0, 10)!; // non-safe
    expect(b.safeSharedIndices.has(targetShared)).toBe(false);

    // Place 2 opponent tokens (seat 1) on targetShared and 1 more opponent (seat 3) 5 steps ahead
    const s1Prog = (targetShared - b.startIndices[1] + 52) % 52;
    const secondShared = getSharedIndex(b, 0, 15)!;
    const s3Prog = (secondShared - b.startIndices[3] + 52) % 52;

    s.tokens.find((t) => t.id === 's0-t0')!.progress = 5;
    s.tokens.find((t) => t.id === 's1-t0')!.progress = s1Prog;
    s.tokens.find((t) => t.id === 's1-t1')!.progress = s1Prog;
    s.tokens.find((t) => t.id === 's3-t0')!.progress = s3Prog;

    // 1st capture grabs TWO tokens -> exactly 1 extra turn!
    const r1 = applyRoll(s, 5, 1100);
    const m1 = applyMove(r1.state, 's0-t0', 1200);
    expect(m1.event.type).toBe('capture');
    expect(m1.event.capturedTokenIds).toHaveLength(2);
    expect(m1.extraTurn).toBe(true);
    expect(m1.state.turnSeat).toBe(0);
    expect(m1.state.tokens.find((t) => t.id === 's1-t0')?.progress).toBe(-1);
    expect(m1.state.tokens.find((t) => t.id === 's1-t1')?.progress).toBe(-1);
    expect(m1.state.seatStats[0].captures).toBe(2);
    expect(m1.state.seatStats[0].extraTurnsEarned).toBe(1);

    // Chain 2nd capture in extra turn -> earns another extra turn!
    const r2 = applyRoll(m1.state, 5, 1300);
    const m2 = applyMove(r2.state, 's0-t0', 1400);
    expect(m2.event.type).toBe('capture');
    expect(m2.extraTurn).toBe(true);
    expect(m2.state.turnSeat).toBe(0);
    expect(m2.state.tokens.find((t) => t.id === 's3-t0')?.progress).toBe(-1);
    expect(m2.state.seatStats[0].captures).toBe(3);
  });

  it('never captures on safe squares or teammates, and has NO blockades', () => {
    const s = createInitialGameState('6p', 1000);
    const b = getBoard('6p');

    // Star safe square (+12 from seat 0 start)
    const starShared = getSharedIndex(b, 0, 12)!;
    expect(b.safeSharedIndices.has(starShared)).toBe(true);
    const oppProgAtStar = (starShared - b.startIndices[1] + 78) % 78;
    s.tokens.find((t) => t.id === 's0-t0')!.progress = 5;
    s.tokens.find((t) => t.id === 's1-t0')!.progress = oppProgAtStar;
    s.tokens.find((t) => t.id === 's1-t1')!.progress = oppProgAtStar;
    const movesStar = computeLegalMoves(s, 0, 12);
    expect(movesStar).toHaveLength(4); // 1 moving s0-t0 to +17 (non-safe) + 3 exiting home
    s.tokens.find((t) => t.id === 's0-t0')!.progress = 0;
    const movesStarHit = computeLegalMoves(s, 0, 12).find((m) => m.tokenId === 's0-t0')!;
    expect(movesStarHit.isCapture).toBe(false);
    expect(movesStarHit.isSafeTarget).toBe(true);

    // No blockades: passing over 2 opponents on non-safe cell is legal and does nothing
    const midShared = getSharedIndex(b, 0, 8)!;
    expect(b.safeSharedIndices.has(midShared)).toBe(false);
    const oppProgAtMid = (midShared - b.startIndices[1] + 78) % 78;
    s.tokens.find((t) => t.id === 's0-t0')!.progress = 5;
    s.tokens.find((t) => t.id === 's1-t2')!.progress = oppProgAtMid;
    s.tokens.find((t) => t.id === 's1-t3')!.progress = oppProgAtMid;
    // Rolling 12 allows BOTH s0-t0 to jump over the 2 opponents (no blockades!) AND tokens in home to exit
    const movesTwelve = computeLegalMoves(s, 0, 12);
    expect(movesTwelve).toHaveLength(4);
    const passMove = movesTwelve.find((m) => m.tokenId === 's0-t0')!;
    expect(passMove.toProgress).toBe(17);
    expect(passMove.isCapture).toBe(false);

    // No friendly fire: teammate on seat 3 (Team A) cannot be captured by seat 0 (Team A)
    const mateProgAtMid = (midShared - b.startIndices[3] + 78) % 78;
    const s2 = createInitialGameState('6p', 1000);
    s2.tokens.find((t) => t.id === 's0-t0')!.progress = 5;
    s2.tokens.find((t) => t.id === 's3-t0')!.progress = mateProgAtMid;
    expect(computeLegalMoves(s2, 0, 3)[0].isCapture).toBe(false);
  });

  it('skips finished seats and ends immediately when a team finishes all 8 tokens', () => {
    const s = createInitialGameState('4p', 1000);
    // Seat 0 (Team A1) has all 4 tokens finished
    for (const t of s.tokens.filter((x) => x.seatIndex === 0)) t.progress = 56;
    // Seat 2 (Team A2) has 3 finished, 1 at progress 52
    const seat2Tokens = s.tokens.filter((x) => x.seatIndex === 2);
    seat2Tokens[0].progress = 56;
    seat2Tokens[1].progress = 56;
    seat2Tokens[2].progress = 56;
    seat2Tokens[3].progress = 52;

    // Next active seat after seat 3 skips finished seat 0 -> lands on seat 1!
    expect(getNextActiveSeat(s, 3)).toBe(1);

    // Seat 2 finishes final 8th token for Team A -> immediate victory!
    s.turnSeat = 2;
    s.thayaHasEntered = [true, true, true, true];
    s.seatStats[2].captures = 1; // inner path unlocked
    const r = applyRoll(s, 4, 1100);
    const m = applyMove(r.state, seat2Tokens[3].id, 1200);
    expect(m.gameWon).toBe(true);
    expect(m.winningTeamId).toBe('A');
    expect(m.state.phase).toBe('finished');
    expect(m.state.standings[0].teamId).toBe('A');
    expect(m.state.standings[0].finishedTokens).toBe(8);
  });

  it('simulates full deterministic 4P Indian Thayam and 6P Team Ludo 6 games to victory with auto-play', () => {
    for (const mode of ['4p', '6p'] as const) {
      let state = createInitialGameState(mode, 0);
      let seed = mode === '4p' ? 123 : 9876;
      const nextRand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed;
      };
      const rollDie = (): { value: number; thayaDice: [number, number] | null } => {
        if (mode === '4p') {
          const d1 = THAYAM_CONFIG.DIE_VALUES[(nextRand() >>> 16) % 4];
          const d2 = THAYAM_CONFIG.DIE_VALUES[(nextRand() >>> 16) % 4];
          return { value: resolveThayamTotal(d1, d2), thayaDice: [d1, d2] };
        }
        return { value: DICE_CONFIG.FACES[(nextRand() >>> 16) % DICE_CONFIG.FACES.length], thayaDice: null };
      };

      let guard = 0;
      while (state.phase !== 'finished' && guard < 25_000) {
        guard++;
        if (state.phase === 'rolling') {
          const r = rollDie();
          state = applyRoll(state, r.value, guard * 10, { thayaDice: r.thayaDice }).state;
        } else if (state.phase === 'moving' || state.phase === 'auto_moving') {
          const mv = pickAutoPlayMove(state);
          state = applyMove(state, mv.tokenId, guard * 10 + 5).state;
        } else if (state.phase === 'passing') {
          state = advanceTurnAfterPass(state, guard * 10 + 8);
        }
      }

      expect(state.phase).toBe('finished');
      expect(['A', 'B', 'C']).toContain(state.winningTeamId);
      expect(state.standings[0].won).toBe(true);
      expect(state.standings[0].finishedTokens).toBe(8);
    }
  });
});
