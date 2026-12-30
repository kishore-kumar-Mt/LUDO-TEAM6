import type { ColorId, GameMode, TeamId } from '../types.js';

export interface Point {
  x: number;
  y: number;
}

export interface BoardCell {
  id: string;
  kind: 'shared' | 'home';
  x: number;
  y: number;
  size: number;
  /** Rotation in degrees for angled hexagonal arms */
  rotation: number;
  /** Global shared track index (0..sharedLength-1) when kind === 'shared' */
  sharedIndex?: number;
  /** Seat owning this home column cell when kind === 'home' */
  homeSeat?: number;
  /** 0..homeColumnLength-1 (0 closest to outer turn-in, 4 closest to center finish) */
  homeStep?: number;
  armIndex: number;
  isStart: boolean;
  startSeat?: number;
  isStar: boolean;
  isTurnIn: boolean;
  turnInSeat?: number;
  arrowAngle?: number;
}

export interface YardDef {
  seatIndex: number;
  teamId: TeamId;
  teamSlot: 1 | 2;
  color: ColorId;
  center: Point;
  polygon: Point[];
  badgeAnchor: Point;
  slots: Point[];
}

export interface FinishTriangle {
  seatIndex: number;
  teamId: TeamId;
  color: ColorId;
  points: Point[];
  centroid: Point;
  slots: Point[];
}

export interface BoardDef {
  mode: GameMode;
  numSeats: 4 | 6;
  cellSize: number;
  viewBox: { x: number; y: number; width: number; height: number };
  sharedLength: number; // 52 or 78
  sharedEndProgress: number; // 50 or 76
  homeColumnLength: number; // 5
  finishProgress: number; // 56 or 82
  startIndices: number[];
  starIndices: number[];
  safeSharedIndices: Set<number>;
  sharedCells: BoardCell[];
  homeCells: BoardCell[][];
  yards: YardDef[];
  finishTriangles: FinishTriangle[];
  framePolygon: Point[];
  innerPolygon: Point[];
  centerPolygon: Point[];
}
