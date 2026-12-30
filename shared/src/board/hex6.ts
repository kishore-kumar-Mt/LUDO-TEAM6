import { MODE_CONFIGS } from '../constants.js';
import type { BoardCell, BoardDef, FinishTriangle, Point, YardDef } from './types.js';

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function roundPt(p: Point): Point {
  return { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(v: Point, s: number): Point {
  return { x: v.x * s, y: v.y * s };
}

/**
 * Generates the exact 6-player hexagonal Ludo board.
 * - Arm length = 6 rows × 3 lanes (flush against each flat side of the central regular hexagon).
 * - Shared track: 78 squares (6 sections of 13: 6 incoming + 1 tip turn-in + 6 outgoing). Progress 0..76.
 * - Home column: 5 private colored squares per player (rows 5..1 middle). Progress 77..81.
 * - Finish: Progress 82 (central hexagon triangle).
 * - Alternating seats (teammates opposite): A1 (0), B1 (1), C1 (2), A2 (3), B2 (4), C2 (5).
 * - Start square for seat k: row 5 on outgoing lane => shared index k*13 + 8.
 * - Star safe square (+12 steps ahead of start): (k*13 + 20) % 78 = ((k+1)*13 + 7) % 78.
 * - Turn-in square for seat k (+76 steps ahead of start): k*13 + 6 (tip middle cell).
 */
export function buildHex6Board(): BoardDef {
  const cfg = MODE_CONFIGS['6p'];
  const W = 40;
  const armLen = 6;
  const cellsPerArm = armLen * 2 + 1; // 13
  const R = 3 * W; // central hexagon circumradius
  const apothem = R * Math.cos(degToRad(30)); // 1.5 * sqrt(3) * W

  const armAngleDeg = (k: number) => 90 + k * 60;

  const armVectors = (k: number) => {
    const theta = degToRad(armAngleDeg(k));
    const uOut: Point = { x: Math.cos(theta), y: Math.sin(theta) };
    // Clockwise perimeter walk: incoming from arm k-1 is on uPrev, outgoing toward k+1 is on uNext
    const uPrev: Point = { x: Math.sin(theta), y: -Math.cos(theta) };
    const uNext: Point = { x: -Math.sin(theta), y: Math.cos(theta) };
    return { uOut, uPrev, uNext };
  };

  const cellCenter = (k: number, row: number, lane: -1 | 0 | 1): Point => {
    const { uOut, uPrev } = armVectors(k);
    const dist = apothem + (row - 0.5) * W;
    return roundPt(add(scale(uOut, dist), scale(uPrev, lane * W)));
  };

  const startIndices: number[] = [];
  for (let k = 0; k < cfg.numSeats; k++) {
    startIndices.push(k * cellsPerArm + 8); // [8, 21, 34, 47, 60, 73]
  }
  const starIndices = startIndices.map((s) => (s + cfg.starOffsetAhead) % cfg.sharedLength);
  const turnInIndices = startIndices.map((s) => (s + cfg.sharedEndProgress) % cfg.sharedLength);
  const safeSharedIndices = new Set<number>([...startIndices, ...starIndices]);

  const sharedCells: BoardCell[] = [];
  const homeCells: BoardCell[][] = Array.from({ length: cfg.numSeats }, () => []);

  let sharedIdx = 0;
  for (let k = 0; k < cfg.numSeats; k++) {
    const thetaDeg = armAngleDeg(k);
    const rotation = thetaDeg - 90;

    // 1. Incoming lane: row 1..6 (6 cells)
    for (let row = 1; row <= armLen; row++) {
      const pt = cellCenter(k, row, 1);
      sharedCells.push({
        id: `s-${sharedIdx}`,
        kind: 'shared',
        x: pt.x,
        y: pt.y,
        size: W,
        rotation,
        sharedIndex: sharedIdx,
        armIndex: k,
        isStart: false,
        isStar: starIndices.includes(sharedIdx),
        isTurnIn: false,
      });
      sharedIdx++;
    }

    // 2. Tip middle cell: row 6 (1 cell — turn-in for seat k)
    {
      const pt = cellCenter(k, armLen, 0);
      sharedCells.push({
        id: `s-${sharedIdx}`,
        kind: 'shared',
        x: pt.x,
        y: pt.y,
        size: W,
        rotation,
        sharedIndex: sharedIdx,
        armIndex: k,
        isStart: false,
        isStar: starIndices.includes(sharedIdx),
        isTurnIn: turnInIndices[k] === sharedIdx,
        turnInSeat: k,
        arrowAngle: thetaDeg + 180,
      });
      sharedIdx++;
    }

    // 3. Outgoing lane: row 6..1 (6 cells)
    for (let row = armLen; row >= 1; row--) {
      const pt = cellCenter(k, row, -1);
      const isStart = sharedIdx === startIndices[k];
      sharedCells.push({
        id: `s-${sharedIdx}`,
        kind: 'shared',
        x: pt.x,
        y: pt.y,
        size: W,
        rotation,
        sharedIndex: sharedIdx,
        armIndex: k,
        isStart,
        startSeat: isStart ? k : undefined,
        isStar: starIndices.includes(sharedIdx),
        isTurnIn: false,
      });
      sharedIdx++;
    }

    // 4. Home column: 5 cells from row 5 inward to row 1
    for (let step = 0; step < cfg.homeColumnLength; step++) {
      const row = armLen - 1 - step;
      const pt = cellCenter(k, row, 0);
      homeCells[k].push({
        id: `h-${k}-${step}`,
        kind: 'home',
        x: pt.x,
        y: pt.y,
        size: W,
        rotation,
        homeSeat: k,
        homeStep: step,
        armIndex: k,
        isStart: false,
        isStar: false,
        isTurnIn: false,
      });
    }
  }

  // Central regular hexagon + 6 finish triangles
  const centerPolygon: Point[] = [];
  const finishTriangles: FinishTriangle[] = [];
  for (let k = 0; k < cfg.numSeats; k++) {
    const thetaDeg = armAngleDeg(k);
    const v1 = roundPt({
      x: Math.cos(degToRad(thetaDeg - 30)) * R,
      y: Math.sin(degToRad(thetaDeg - 30)) * R,
    });
    const v2 = roundPt({
      x: Math.cos(degToRad(thetaDeg + 30)) * R,
      y: Math.sin(degToRad(thetaDeg + 30)) * R,
    });
    centerPolygon.push(v1);

    const { uOut, uPrev } = armVectors(k);
    finishTriangles.push({
      seatIndex: k,
      teamId: cfg.teamOrder[k],
      color: cfg.colors[k],
      points: [{ x: 0, y: 0 }, v1, v2],
      centroid: roundPt(scale(uOut, apothem * 0.62)),
      slots: [
        roundPt(add(scale(uOut, apothem * 0.72), scale(uPrev, -W * 0.4))),
        roundPt(add(scale(uOut, apothem * 0.72), scale(uPrev, W * 0.4))),
        roundPt(add(scale(uOut, apothem * 0.42), scale(uPrev, -W * 0.18))),
        roundPt(add(scale(uOut, apothem * 0.42), scale(uPrev, W * 0.18))),
      ],
    });
  }

  // 6 spacious wedge yards between arm k and arm k+1
  const yards: YardDef[] = [];
  for (let k = 0; k < cfg.numSeats; k++) {
    const bisectorDeg = armAngleDeg(k) + 30;
    const phi = degToRad(bisectorDeg);
    const bOut: Point = { x: Math.cos(phi), y: Math.sin(phi) };
    const bTan: Point = { x: -Math.sin(phi), y: Math.cos(phi) };

    const gap = W * 0.3;
    const dIn = 4.65 * W;
    const dOut = 8.15 * W;
    const hwIn = Math.max(0.5 * W, 0.5 * dIn - 1.5 * W - gap);
    const hwOut = 0.5 * dOut - 1.5 * W - gap;

    const pInL = roundPt(add(scale(bOut, dIn), scale(bTan, -hwIn)));
    const pInR = roundPt(add(scale(bOut, dIn), scale(bTan, hwIn)));
    const pOutR = roundPt(add(scale(bOut, dOut), scale(bTan, hwOut)));
    const pOutL = roundPt(add(scale(bOut, dOut), scale(bTan, -hwOut)));

    yards.push({
      seatIndex: k,
      teamId: cfg.teamOrder[k],
      teamSlot: cfg.teamSlots[k],
      color: cfg.colors[k],
      center: roundPt(scale(bOut, (dIn + dOut) / 2 + 0.15 * W)),
      polygon: [pInL, pInR, pOutR, pOutL],
      badgeAnchor: roundPt(scale(bOut, 8.62 * W)),
      slots: [
        roundPt(add(scale(bOut, 6.0 * W), scale(bTan, -0.56 * W))),
        roundPt(add(scale(bOut, 6.0 * W), scale(bTan, 0.56 * W))),
        roundPt(add(scale(bOut, 7.25 * W), scale(bTan, -0.84 * W))),
        roundPt(add(scale(bOut, 7.25 * W), scale(bTan, 0.84 * W))),
      ],
    });
  }

  const innerApothem = apothem + armLen * W + W * 0.55;
  const outerApothem = innerApothem + W * 0.65;
  const hexFromApothem = (ap: number): Point[] => {
    const rad = ap / Math.cos(degToRad(30));
    return Array.from({ length: 6 }, (_, k) => {
      const a = degToRad(armAngleDeg(k) - 30);
      return roundPt({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
    });
  };

  const bound = Math.ceil(outerApothem / Math.cos(degToRad(30))) + 16;

  return {
    mode: '6p',
    numSeats: 6,
    cellSize: W,
    viewBox: { x: -bound, y: -bound, width: bound * 2, height: bound * 2 },
    sharedLength: cfg.sharedLength,
    sharedEndProgress: cfg.sharedEndProgress,
    homeColumnLength: cfg.homeColumnLength,
    finishProgress: cfg.finishProgress,
    startIndices,
    starIndices,
    safeSharedIndices,
    sharedCells,
    homeCells,
    yards,
    finishTriangles,
    framePolygon: hexFromApothem(outerApothem),
    innerPolygon: hexFromApothem(innerApothem),
    centerPolygon,
  };
}
