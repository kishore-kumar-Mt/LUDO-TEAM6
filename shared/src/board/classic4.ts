import { MODE_CONFIGS } from '../constants.js';
import type { BoardCell, BoardDef, FinishTriangle, Point, YardDef } from './types.js';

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
 * Generates the exact 4-player classic 15×15 cross Ludo board.
 * - Shared track: 52 squares (4 sections of 13). Progress 0..50.
 * - Home column: 5 private squares per player. Progress 51..55.
 * - Finish: Progress 56.
 * - Start indices: [1, 14, 27, 40].
 * - Star safe squares (+8 steps ahead of each start): [9, 22, 35, 48].
 * - Alternating seats (teammates opposite): A1 (0 bottom), B1 (1 left), A2 (2 top), B2 (3 right).
 */
export function buildClassic4Board(): BoardDef {
  const cfg = MODE_CONFIGS['4p'];
  const W = 48;

  const gridPt = (col: number, row: number): Point =>
    roundPt({ x: (col - 7) * W, y: (row - 7) * W });

  // 52 clockwise shared-track cells
  const trackCoords: [number, number][] = [
    // Arm 0 (bottom, entering clockwise from left lane going UP)
    [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
    // Arm 1 (left)
    [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    [0, 7], // Turn-in for Seat 1 (idx 12)
    [0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
    // Arm 2 (top)
    [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
    [7, 0], // Turn-in for Seat 2 (idx 25)
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
    // Arm 3 (right)
    [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
    [14, 7], // Turn-in for Seat 3 (idx 38)
    [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
    // Arm 0 tip
    [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
    [7, 14], // Turn-in for Seat 0 (idx 51)
  ];

  const startIndices = [1, 14, 27, 40];
  // Indian Thayam cross board: no side star safe squares; ONLY the 4 outer-middle [X] tip squares
  // (turnInIndices) are safe on the shared path (plus inner home column & its inner [X] square).
  const starIndices: number[] = [];
  const turnInIndices = startIndices.map((s) => (s + cfg.sharedEndProgress) % cfg.sharedLength); // [51, 12, 25, 38]
  const safeSharedIndices = new Set<number>(turnInIndices);
  const arrowAngles = [270, 0, 90, 180];

  const sharedCells: BoardCell[] = trackCoords.map(([col, row], idx) => {
    const pt = gridPt(col, row);
    const startSeatIdx = startIndices.indexOf(idx);
    const turnInSeatIdx = turnInIndices.indexOf(idx);
    const isStart = startSeatIdx !== -1;
    const isTurnIn = turnInSeatIdx !== -1;
    const isStar = false;

    return {
      id: `s-${idx}`,
      kind: 'shared',
      x: pt.x,
      y: pt.y,
      size: W,
      rotation: 0,
      sharedIndex: idx,
      armIndex: Math.floor(((idx + 1) % cfg.sharedLength) / 13),
      isStart,
      startSeat: isStart ? startSeatIdx : undefined,
      isStar,
      isTurnIn,
      turnInSeat: isTurnIn ? turnInSeatIdx : undefined,
      arrowAngle: isTurnIn ? arrowAngles[turnInSeatIdx] : undefined,
    };
  });

  const homeTracks: [number, number][][] = [
    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  ];

  const homeCells: BoardCell[][] = homeTracks.map((coords, seatIdx) =>
    coords.map(([col, row], step) => {
      const pt = gridPt(col, row);
      return {
        id: `h-${seatIdx}-${step}`,
        kind: 'home',
        x: pt.x,
        y: pt.y,
        size: W,
        rotation: 0,
        homeSeat: seatIdx,
        homeStep: step,
        armIndex: seatIdx,
        isStart: false,
        isStar: false,
        isTurnIn: false,
      };
    }),
  );

  const h = 1.5 * W;
  const cTL = { x: -h, y: -h };
  const cTR = { x: h, y: -h };
  const cBR = { x: h, y: h };
  const cBL = { x: -h, y: h };
  const centerPolygon = [cTL, cTR, cBR, cBL];

  const triDefs: { pts: Point[]; out: Point; tan: Point }[] = [
    { pts: [{ x: 0, y: 0 }, cBR, cBL], out: { x: 0, y: 1 }, tan: { x: -1, y: 0 } },
    { pts: [{ x: 0, y: 0 }, cBL, cTL], out: { x: -1, y: 0 }, tan: { x: 0, y: -1 } },
    { pts: [{ x: 0, y: 0 }, cTL, cTR], out: { x: 0, y: -1 }, tan: { x: 1, y: 0 } },
    { pts: [{ x: 0, y: 0 }, cTR, cBR], out: { x: 1, y: 0 }, tan: { x: 0, y: 1 } },
  ];

  const finishTriangles: FinishTriangle[] = triDefs.map((t, k) => ({
    seatIndex: k,
    teamId: cfg.teamOrder[k],
    color: cfg.colors[k],
    points: t.pts,
    centroid: roundPt(scale(t.out, W * 0.92)),
    slots: [
      roundPt(add(scale(t.out, W * 1.05), scale(t.tan, -W * 0.48))),
      roundPt(add(scale(t.out, W * 1.05), scale(t.tan, W * 0.48))),
      roundPt(add(scale(t.out, W * 0.56), scale(t.tan, -W * 0.24))),
      roundPt(add(scale(t.out, W * 0.56), scale(t.tan, W * 0.24))),
    ],
  }));

  const yardSpecs = [
    { col0: 0, row0: 9 },  // Seat 0 (A1): bottom-left
    { col0: 0, row0: 0 },  // Seat 1 (B1): top-left
    { col0: 9, row0: 0 },  // Seat 2 (A2): top-right
    { col0: 9, row0: 9 },  // Seat 3 (B2): bottom-right
  ];

  const yards: YardDef[] = yardSpecs.map(({ col0, row0 }, k) => {
    const pad = 0.22 * W;
    const x0 = (col0 - 7.5) * W + pad;
    const y0 = (row0 - 7.5) * W + pad;
    const x1 = (col0 + 6 - 7.5) * W - pad;
    const y1 = (row0 + 6 - 7.5) * W - pad;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const off = 1.06 * W;

    return {
      seatIndex: k,
      teamId: cfg.teamOrder[k],
      teamSlot: cfg.teamSlots[k],
      color: cfg.colors[k],
      center: { x: cx, y: cy },
      polygon: [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ],
      badgeAnchor: { x: cx, y: k === 1 || k === 2 ? y0 - 12 : y1 + 12 },
      slots: [
        { x: cx - off, y: cy - off },
        { x: cx + off, y: cy - off },
        { x: cx - off, y: cy + off },
        { x: cx + off, y: cy + off },
      ],
    };
  });

  const innerHalf = 7.5 * W + 18;
  const frameHalf = innerHalf + 26;
  const bound = frameHalf + 18;

  const sq = (s: number): Point[] => [
    { x: -s, y: -s },
    { x: s, y: -s },
    { x: s, y: s },
    { x: -s, y: s },
  ];

  return {
    mode: '4p',
    numSeats: 4,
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
    framePolygon: sq(frameHalf),
    innerPolygon: sq(innerHalf),
    centerPolygon,
  };
}
