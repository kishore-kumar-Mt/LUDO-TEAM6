import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COLORS,
  getBoard,
  getSharedIndex,
  getStepPoints,
  getTokenPoint,
  type GameState,
  type Point,
  pointsToSvgAttr,
  type ReactionEvent,
  type RoomSeat,
  TEAMS,
} from '@team-ludo-6/shared';

interface BoardSVGProps {
  game: GameState;
  seats: RoomSeat[];
  selfPlayerId: string | null;
  reactions: ReactionEvent[];
  onTokenClick: (tokenId: string) => void;
}

interface BurstEffect {
  id: string;
  x: number;
  y: number;
  color: string;
}

interface AnimToken {
  tokenId: string;
  points: Point[];
  stepIndex: number;
}

/** Classic crisp 5-point Ludo star emblem */
function classicStarPath(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M ${pts.join(' L ')} Z`;
}

/** Sculpted 3D Ludo pawn body path anchored at base center (0, 0) */
function pawnBodyPath(s: number): string {
  const bw = s * 0.31;
  const bh = s * 0.145;
  const neckW = s * 0.125;
  const neckY = -s * 0.48;
  return [
    `M ${(-bw).toFixed(2)} ${(s * 0.02).toFixed(2)}`,
    `C ${(-bw * 0.9).toFixed(2)} ${(-s * 0.18).toFixed(2)}, ${(-neckW * 1.15).toFixed(2)} ${(-s * 0.34).toFixed(2)}, ${(-neckW).toFixed(2)} ${neckY.toFixed(2)}`,
    `L ${neckW.toFixed(2)} ${neckY.toFixed(2)}`,
    `C ${(neckW * 1.15).toFixed(2)} ${(-s * 0.34).toFixed(2)}, ${(bw * 0.9).toFixed(2)} ${(-s * 0.18).toFixed(2)}, ${bw.toFixed(2)} ${(s * 0.02).toFixed(2)}`,
    `A ${bw.toFixed(2)} ${bh.toFixed(2)} 0 0 1 ${(-bw).toFixed(2)} ${(s * 0.02).toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Classic royal crown icon for 6P center finish medallion */
function crownPath(r: number): string {
  return [
    `M ${(-r * 0.72).toFixed(2)} ${(r * 0.44).toFixed(2)}`,
    `L ${(-r * 0.86).toFixed(2)} ${(-r * 0.28).toFixed(2)}`,
    `L ${(-r * 0.32).toFixed(2)} ${(r * 0.02).toFixed(2)}`,
    `L 0 ${(-r * 0.56).toFixed(2)}`,
    `L ${(r * 0.32).toFixed(2)} ${(r * 0.02).toFixed(2)}`,
    `L ${(r * 0.86).toFixed(2)} ${(-r * 0.28).toFixed(2)}`,
    `L ${(r * 0.72).toFixed(2)} ${(r * 0.44).toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Traditional crossed X mark inside a cell centered at (0,0) */
function CellCrossX({ size, stroke = '#23170d', strokeWidth = 2 }: { size: number; stroke?: string; strokeWidth?: number }) {
  const h = size / 2;
  return (
    <g pointerEvents="none">
      <line x1={-h} y1={-h} x2={h} y2={h} stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={h} y1={-h} x2={-h} y2={h} stroke={stroke} strokeWidth={strokeWidth} />
    </g>
  );
}

export function BoardSVG({ game, seats, selfPlayerId, reactions, onTokenClick }: BoardSVGProps) {
  const board = useMemo(() => getBoard(game.mode), [game.mode]);
  const isClassicCross = game.mode === '4p';
  const lastSeqRef = useRef<number>(game.lastEvent?.seq ?? 0);
  const [animMap, setAnimMap] = useState<Record<string, AnimToken>>({});
  const [bursts, setBursts] = useState<BurstEffect[]>([]);
  const [hoveredTokenId, setHoveredTokenId] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  // Slow, clearly readable square-by-square pawn hopping + capture shockwaves
  useEffect(() => {
    const ev = game.lastEvent;
    if (!ev || ev.seq === lastSeqRef.current) return;
    lastSeqRef.current = ev.seq;

    if (
      (ev.type === 'move' ||
        ev.type === 'capture' ||
        ev.type === 'finish' ||
        ev.type === 'auto_move' ||
        ev.type === 'victory') &&
      ev.tokenId &&
      ev.fromProgress !== undefined &&
      ev.toProgress !== undefined
    ) {
      const tokenId = ev.tokenId;
      const tokenIdx = Number(tokenId.split('-t')[1] ?? 0);
      const pts = getStepPoints(board, ev.seatIndex, tokenIdx, ev.fromProgress, ev.toProgress);
      if (pts.length > 0) {
        const stepMs = pts.length <= 2 ? 320 : pts.length <= 5 ? 270 : 220;
        setAnimMap((prev) => ({ ...prev, [tokenId]: { tokenId, points: pts, stepIndex: 0 } }));

        pts.forEach((_, idx) => {
          if (idx === 0) return;
          timersRef.current.push(
            window.setTimeout(() => {
              setAnimMap((prev) => {
                const cur = prev[tokenId];
                if (!cur) return prev;
                return { ...prev, [tokenId]: { ...cur, stepIndex: idx } };
              });
            }, idx * stepMs),
          );
        });
        timersRef.current.push(
          window.setTimeout(() => {
            setAnimMap((prev) => {
              const next = { ...prev };
              delete next[tokenId];
              return next;
            });
          }, pts.length * stepMs + 140),
        );
      }

      if (ev.type === 'capture' || (ev.capturedTokenIds?.length ?? 0) > 0) {
        const land = getTokenPoint(board, ev.seatIndex, tokenIdx, ev.toProgress);
        const bid = `cap-${ev.seq}`;
        setBursts((prev) => [
          ...prev,
          { id: bid, x: land.x, y: land.y, color: COLORS[seats[ev.seatIndex].color].bright },
        ]);
        timersRef.current.push(
          window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== bid)), 700),
        );
      }
      if (ev.type === 'finish' || ev.type === 'victory') {
        const land = getTokenPoint(board, ev.seatIndex, tokenIdx, ev.toProgress);
        const fid = `fin-${ev.seq}`;
        setBursts((prev) => [...prev, { id: fid, x: land.x, y: land.y, color: '#fde047' }]);
        timersRef.current.push(
          window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== fid)), 720),
        );
      }
    }
  }, [game.lastEvent, board, seats]);

  const selfSeatIndex = seats.findIndex((s) => s.player?.playerId === selfPlayerId);
  const canMoveNow =
    game.phase === 'moving' && selfSeatIndex !== -1 && game.turnSeat === selfSeatIndex;

  const legalMap = useMemo(() => {
    const map = new Map<string, (typeof game.legalMoves)[number]>();
    if (canMoveNow) {
      for (const m of game.legalMoves) map.set(m.tokenId, m);
    }
    return map;
  }, [game.legalMoves, canMoveNow]);

  const previewPoint = useMemo(() => {
    if (!hoveredTokenId) return null;
    const mv = legalMap.get(hoveredTokenId);
    if (!mv) return null;
    return {
      pt: getTokenPoint(board, mv.seatIndex, mv.tokenIndex, mv.toProgress),
      isCapture: mv.isCapture,
      isFinish: mv.isFinish,
    };
  }, [hoveredTokenId, legalMap, board]);

  const stackedPositions = useMemo(() => {
    const groups = new Map<string, typeof game.tokens>();
    for (const t of game.tokens) {
      if (animMap[t.id] || t.progress < 0 || t.progress === board.finishProgress) continue;
      const sharedIdx = getSharedIndex(board, t.seatIndex, t.progress);
      const key = sharedIdx !== null ? `s-${sharedIdx}` : `h-${t.seatIndex}-${t.progress}`;
      const list = groups.get(key) ?? [];
      list.push(t);
      groups.set(key, list);
    }

    const pos = new Map<string, { x: number; y: number; scale: number }>();
    for (const list of groups.values()) {
      const first = list[0];
      const base = getTokenPoint(board, first.seatIndex, first.tokenIndex, first.progress);
      if (list.length === 1) {
        pos.set(first.id, { x: base.x, y: base.y, scale: 1 });
      } else {
        const n = list.length;
        const spreadX = board.cellSize * (n === 2 ? 0.25 : 0.29);
        const spreadY = board.cellSize * (n === 2 ? 0.08 : 0.16);
        const scale = n === 2 ? 0.85 : n <= 4 ? 0.74 : 0.64;
        list.forEach((t, i) => {
          const angle = (i / n) * Math.PI * 2 + Math.PI * 0.15;
          pos.set(t.id, {
            x: base.x + Math.cos(angle) * spreadX,
            y: base.y + Math.sin(angle) * spreadY,
            scale,
          });
        });
      }
    }
    return pos;
  }, [game.tokens, animMap, board]);

  const positionedTokens = useMemo(() => {
    return game.tokens
      .map((t) => {
        const anim = animMap[t.id];
        let pt: Point;
        let scale = 1;
        let hopY = 0;

        if (anim) {
          pt = anim.points[anim.stepIndex] ?? getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
          hopY = anim.stepIndex % 2 === 0 ? -12 : -4;
          scale = 1.18;
        } else if (t.progress < 0 || t.progress === board.finishProgress) {
          pt = getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
          scale = t.progress === board.finishProgress ? 0.64 : 1.06;
        } else {
          const sp = stackedPositions.get(t.id);
          pt = sp ? { x: sp.x, y: sp.y } : getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
          scale = sp?.scale ?? 1;
        }

        const priority =
          (anim ? 10_000 : 0) +
          (hoveredTokenId === t.id ? 6_000 : 0) +
          (legalMap.has(t.id) ? 4_000 : 0) +
          (t.progress === board.finishProgress ? -5_000 : 0);

        return { token: t, pt, scale, hopY, sortKey: priority + pt.y };
      })
      .sort((a, b) => a.sortKey - b.sortKey);
  }, [game.tokens, animMap, hoveredTokenId, legalMap, board, stackedPositions]);

  // Tighten viewBox closely around the board so the playable area fills maximum space!
  const s = board.cellSize;
  const topPad = isClassicCross ? s * 0.45 : s * 0.55;
  const sidePad = isClassicCross ? -s * 0.15 : s * 0.08;
  const vb = {
    x: board.viewBox.x - sidePad,
    y: board.viewBox.y - topPad,
    width: board.viewBox.width + sidePad * 2,
    height: board.viewBox.height + topPad + sidePad,
  };

  const toPercent = (pt: Point) => ({
    left: `${((pt.x - vb.x) / vb.width) * 100}%`,
    top: `${((pt.y - vb.y) / vb.height) * 100}%`,
  });

  const pawnD = useMemo(() => pawnBodyPath(s), [s]);

  // Classic 4P corner [X] notch squares matching the user's uploaded traditional cross diagram
  const classicCornerNotches = isClassicCross
    ? [
        { id: 'cn-tl', x: -2 * s, y: -2 * s },
        { id: 'cn-tr', x: 2 * s, y: -2 * s },
        { id: 'cn-br', x: 2 * s, y: 2 * s },
        { id: 'cn-bl', x: -2 * s, y: 2 * s },
      ]
    : [];

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(78vh,840px)] select-none">
      <svg
        viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
        className="h-full w-full drop-shadow-[0_24px_48px_rgba(2,6,18,0.72)]"
        role="img"
        aria-label={`TEAM LUDO 6 ${game.mode === '6p' ? '6-player hexagonal' : '4-player traditional cross'} board`}
      >
        <defs>
          {/* Luxury walnut wood frame (6P & traditional border accents) */}
          <linearGradient id="woodFrameGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6c3f21" />
            <stop offset="45%" stopColor="#432411" />
            <stop offset="100%" stopColor="#261308" />
          </linearGradient>
          <linearGradient id="goldBezelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="35%" stopColor="#d97706" />
            <stop offset="70%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
          <radialGradient id="ivoryFieldGrad" cx="50%" cy="46%" r="60%">
            <stop offset="0%" stopColor="#fffef9" />
            <stop offset="75%" stopColor="#f8f1e4" />
            <stop offset="100%" stopColor="#ebe0cc" />
          </radialGradient>
          <linearGradient id="parchmentMatGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fdf8ec" />
            <stop offset="100%" stopColor="#efe2c6" />
          </linearGradient>
          <linearGradient id="crownGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="50%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="safeStarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>

          {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((cId) => {
            const p = COLORS[cId];
            return (
              <g key={`grads-${cId}`}>
                <radialGradient id={`pawnHead-${cId}`} cx="32%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.48" />
                  <stop offset="22%" stopColor={p.bright} />
                  <stop offset="68%" stopColor={p.primary} />
                  <stop offset="100%" stopColor={p.dark} />
                </radialGradient>
                <linearGradient id={`pawnBody-${cId}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={p.dark} />
                  <stop offset="32%" stopColor={p.bright} />
                  <stop offset="65%" stopColor={p.primary} />
                  <stop offset="100%" stopColor={p.dark} />
                </linearGradient>
                <linearGradient id={`yardJewel-${cId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={p.bright} />
                  <stop offset="45%" stopColor={p.primary} />
                  <stop offset="100%" stopColor={p.dark} />
                </linearGradient>
                <linearGradient id={`tileJewel-${cId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={p.bright} />
                  <stop offset="100%" stopColor={p.primary} />
                </linearGradient>
              </g>
            );
          })}

          <filter id="pawnShadow" x="-50%" y="-35%" width="200%" height="190%">
            <feDropShadow dx="0" dy="3.2" stdDeviation="2.4" floodColor="#070d1a" floodOpacity="0.5" />
          </filter>
          <filter id="innerTrayShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#1c1008" floodOpacity="0.28" />
          </filter>
          <filter id="crossDrop" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#020814" floodOpacity="0.55" />
          </filter>
        </defs>

        {isClassicCross ? (
          /* ================= TRADITIONAL OLD-STYLE 4P CROSS BOARD ================= */
          <g>
            {/* Cross silhouette backing with bold vintage outer edge */}
            <g filter="url(#crossDrop)">
              {/* Vertical cross arm */}
              <rect
                x={-1.5 * s - 5}
                y={-7.5 * s - 5}
                width={3 * s + 10}
                height={15 * s + 10}
                rx={6}
                fill="#2b180c"
                stroke="#d6b46c"
                strokeWidth="3"
              />
              {/* Horizontal cross arm */}
              <rect
                x={-7.5 * s - 5}
                y={-1.5 * s - 5}
                width={15 * s + 10}
                height={3 * s + 10}
                rx={6}
                fill="#2b180c"
                stroke="#d6b46c"
                strokeWidth="3"
              />
              {/* 4 Corner [X] notch frames around center square */}
              <rect
                x={-2.5 * s - 4}
                y={-2.5 * s - 4}
                width={5 * s + 8}
                height={5 * s + 8}
                rx={5}
                fill="#2b180c"
                stroke="#d6b46c"
                strokeWidth="3"
              />
            </g>

            {/* Open minimalist vintage home pawn trays in the 4 outer corners */}
            {board.yards.map((yard) => {
              const seat = seats[yard.seatIndex];
              const pal = COLORS[yard.color];
              const tMeta = TEAMS[yard.teamId];
              const isTurn = game.turnSeat === yard.seatIndex && game.phase !== 'finished';
              const shortName = seat?.player?.displayName
                ? seat.player.displayName.length > 9
                  ? `${seat.player.displayName.slice(0, 8)}…`
                  : seat.player.displayName
                : `${yard.teamId}${yard.teamSlot}`;

              const padX = yard.polygon[0].x + 10;
              const padY = yard.polygon[0].y + 10;
              const padW = yard.polygon[1].x - yard.polygon[0].x - 20;
              const padH = yard.polygon[2].y - yard.polygon[0].y - 20;

              return (
                <g key={`classic-yard-${yard.seatIndex}`}>
                  <rect
                    x={padX}
                    y={padY}
                    width={padW}
                    height={padH}
                    rx={26}
                    fill={isTurn ? 'rgba(253, 224, 71, 0.14)' : 'rgba(255, 248, 232, 0.06)'}
                    stroke={isTurn ? '#fde047' : 'rgba(214, 180, 108, 0.42)'}
                    strokeWidth={isTurn ? 3.5 : 2}
                    strokeDasharray={isTurn ? undefined : '8 6'}
                  />
                  {/* 4 circular pawn resting spots */}
                  {yard.slots.map((slot, sIdx) => (
                    <g key={sIdx}>
                      <circle
                        cx={slot.x}
                        cy={slot.y + 1.5}
                        r={s * 0.45}
                        fill="rgba(0,0,0,0.22)"
                      />
                      <circle
                        cx={slot.x}
                        cy={slot.y}
                        r={s * 0.43}
                        fill={pal.soft}
                        stroke={pal.primary}
                        strokeWidth="2.8"
                      />
                      <circle
                        cx={slot.x}
                        cy={slot.y}
                        r={s * 0.28}
                        fill="#fffdf8"
                        stroke={pal.primary}
                        strokeWidth="1.2"
                        strokeDasharray="3 2.5"
                        opacity="0.8"
                      />
                    </g>
                  ))}

                  {/* Compact player nameplate pill */}
                  <g transform={`translate(${yard.badgeAnchor.x}, ${yard.badgeAnchor.y})`}>
                    <rect
                      x={-60}
                      y={-13}
                      width={120}
                      height={26}
                      rx={13}
                      fill={isTurn ? '#fef08a' : '#121d2d'}
                      stroke={isTurn ? '#92400e' : pal.bright}
                      strokeWidth={isTurn ? 2.4 : 2}
                    />
                    <text
                      x={0}
                      y={4.2}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="800"
                      fill={isTurn ? '#451a03' : '#fff7ed'}
                      style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                    >
                      {tMeta.symbol} {yard.teamId}{yard.teamSlot} · {shortName}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* 4 Corner [X] Notch Squares (exact match to uploaded traditional board) */}
            {classicCornerNotches.map((cn) => (
              <g key={cn.id} transform={`translate(${cn.x}, ${cn.y})`}>
                <rect
                  x={-s / 2}
                  y={-s / 2}
                  width={s}
                  height={s}
                  fill="#fdf4de"
                  stroke="#23170d"
                  strokeWidth="2.2"
                />
                <CellCrossX size={s} stroke="#23170d" strokeWidth={2} />
              </g>
            ))}

            {/* 52 Shared Track Cells in Old-Style Traditional Ink & Parchment Grid */}
            {board.sharedCells.map((cell) => {
              const half = cell.size / 2;
              const startPal =
                cell.startSeat !== undefined ? COLORS[seats[cell.startSeat]?.color ?? 'coral'] : null;
              const turnPal =
                cell.turnInSeat !== undefined ? COLORS[seats[cell.turnInSeat]?.color ?? 'coral'] : null;

              const fill =
                cell.isStart && startPal
                  ? startPal.tint
                  : cell.isTurnIn && turnPal
                    ? '#fef3c7'
                    : cell.isStar
                      ? '#fef3c7'
                      : '#fffaf0';

              return (
                <g key={cell.id} transform={`translate(${cell.x}, ${cell.y})`}>
                  <rect
                    x={-half}
                    y={-half}
                    width={cell.size}
                    height={cell.size}
                    fill={fill}
                    stroke="#23170d"
                    strokeWidth="2.2"
                  />
                  {/* Exact X mark on the 4 outer middle tip squares (matches uploaded photo!) */}
                  {cell.isTurnIn && (
                    <g>
                      <CellCrossX size={cell.size} stroke="#23170d" strokeWidth={2} />
                      {turnPal && (
                        <polygon
                          transform={`rotate(${(cell.arrowAngle ?? 0) + 90})`}
                          points={`0,${-cell.size * 0.25} ${cell.size * 0.19},${cell.size * 0.1} 0,0 ${-cell.size * 0.19},${cell.size * 0.1}`}
                          fill={turnPal.primary}
                          stroke="#23170d"
                          strokeWidth="1"
                        />
                      )}
                    </g>
                  )}
                  {/* Start safe house: colored X + star badge */}
                  {cell.isStart && startPal && (
                    <g>
                      <CellCrossX size={cell.size} stroke={startPal.dark} strokeWidth={2.1} />
                      <path
                        d={classicStarPath(0, 0, cell.size * 0.25, cell.size * 0.11)}
                        fill={startPal.primary}
                        stroke="#23170d"
                        strokeWidth="1"
                      />
                    </g>
                  )}
                  {/* Star safe house (+8 ahead): subtle X + gold star */}
                  {cell.isStar && !cell.isStart && (
                    <g>
                      <CellCrossX size={cell.size} stroke="#92400e" strokeWidth={1.6} />
                      <path
                        d={classicStarPath(0, 0, cell.size * 0.27, cell.size * 0.12)}
                        fill="url(#safeStarGrad)"
                        stroke="#23170d"
                        strokeWidth="1"
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Private Home Columns (middle row/col leading to center; innermost cell has X like photo!) */}
            {board.homeCells.map((lane, seatIdx) => {
              const pal = COLORS[seats[seatIdx]?.color ?? 'coral'];
              return lane.map((cell) => {
                const half = cell.size / 2;
                const isInnerX = cell.homeStep === 4;
                return (
                  <g key={cell.id} transform={`translate(${cell.x}, ${cell.y})`}>
                    <rect
                      x={-half}
                      y={-half}
                      width={cell.size}
                      height={cell.size}
                      fill={pal.soft}
                      stroke="#23170d"
                      strokeWidth="2.2"
                    />
                    <rect
                      x={-half + 4}
                      y={-half + 4}
                      width={cell.size - 8}
                      height={cell.size - 8}
                      fill={pal.tint}
                      opacity="0.65"
                    />
                    {isInnerX && <CellCrossX size={cell.size} stroke="#23170d" strokeWidth={2.1} />}
                  </g>
                );
              });
            })}

            {/* Classic 3×3 Center Square with diagonal X lines (exact match to photo!) */}
            <g>
              <polygon
                points={pointsToSvgAttr(board.centerPolygon)}
                fill="#fffaf0"
                stroke="#23170d"
                strokeWidth="2.8"
                strokeLinejoin="miter"
              />
              {board.finishTriangles.map((tri) => (
                <polygon
                  key={`tri-${tri.seatIndex}`}
                  points={pointsToSvgAttr(tri.points)}
                  fill={COLORS[tri.color].tint}
                  stroke="#23170d"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              ))}
              {/* Subtle center dot */}
              <circle cx={0} cy={0} r={s * 0.16} fill="#23170d" />
              <circle cx={0} cy={0} r={s * 0.08} fill="#fde047" />
            </g>
          </g>
        ) : (
          /* ================= 6-PLAYER LUXURY HEXAGONAL BOARD ================= */
          <g>
            <polygon
              points={pointsToSvgAttr(board.framePolygon)}
              fill="url(#woodFrameGrad)"
              stroke="url(#goldBezelGrad)"
              strokeWidth="6.5"
              strokeLinejoin="round"
            />
            <polygon
              points={pointsToSvgAttr(board.innerPolygon)}
              fill="url(#ivoryFieldGrad)"
              stroke="#c8a45c"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />

            {board.yards.map((yard) => {
              const seat = seats[yard.seatIndex];
              const pal = COLORS[yard.color];
              const tMeta = TEAMS[yard.teamId];
              const isTurn = game.turnSeat === yard.seatIndex && game.phase !== 'finished';
              const shortName = seat?.player?.displayName
                ? seat.player.displayName.length > 9
                  ? `${seat.player.displayName.slice(0, 8)}…`
                  : seat.player.displayName
                : `${yard.teamId}${yard.teamSlot}`;

              const innerPoly = yard.polygon.map((p) => ({
                x: yard.center.x + (p.x - yard.center.x) * 0.78,
                y: yard.center.y + (p.y - yard.center.y) * 0.78,
              }));

              return (
                <g key={`yard-${yard.seatIndex}`}>
                  {isTurn && (
                    <polygon
                      points={pointsToSvgAttr(yard.polygon)}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth="12"
                      strokeLinejoin="round"
                      opacity="0.72"
                    />
                  )}
                  <polygon
                    points={pointsToSvgAttr(yard.polygon)}
                    fill={`url(#yardJewel-${yard.color})`}
                    stroke={isTurn ? '#fef08a' : '#8b5e20'}
                    strokeWidth={isTurn ? 4.5 : 2.6}
                    strokeLinejoin="round"
                  />
                  <polygon
                    points={pointsToSvgAttr(innerPoly)}
                    fill="#fffaf0"
                    stroke={pal.dark}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    filter="url(#innerTrayShadow)"
                  />
                  {yard.slots.map((slot, sIdx) => (
                    <g key={sIdx}>
                      <circle cx={slot.x} cy={slot.y + 1.8} r={s * 0.45} fill={pal.tint} opacity="0.75" />
                      <circle
                        cx={slot.x}
                        cy={slot.y}
                        r={s * 0.43}
                        fill={pal.soft}
                        stroke={pal.primary}
                        strokeWidth="2.4"
                      />
                    </g>
                  ))}
                  <g transform={`translate(${yard.badgeAnchor.x}, ${yard.badgeAnchor.y})`}>
                    <rect
                      x={-58}
                      y={-13}
                      width={116}
                      height={26}
                      rx={13}
                      fill={isTurn ? '#fef08a' : '#121d2d'}
                      stroke={isTurn ? '#92400e' : '#eab308'}
                      strokeWidth={isTurn ? 2.2 : 1.7}
                    />
                    <text
                      x={0}
                      y={4.2}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill={isTurn ? '#451a03' : '#fff7ed'}
                      style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                    >
                      {tMeta.symbol} {yard.teamId}{yard.teamSlot} · {shortName}
                    </text>
                  </g>
                </g>
              );
            })}

            {board.sharedCells.map((cell) => {
              const half = cell.size / 2;
              const startPal = cell.startSeat !== undefined ? COLORS[seats[cell.startSeat]?.color ?? 'coral'] : null;
              const turnPal = cell.turnInSeat !== undefined ? COLORS[seats[cell.turnInSeat]?.color ?? 'coral'] : null;
              const fill =
                cell.isStart && startPal
                  ? `url(#tileJewel-${seats[cell.startSeat!]?.color ?? 'coral'})`
                  : cell.isTurnIn && turnPal
                    ? turnPal.soft
                    : cell.isStar
                      ? '#fef8e7'
                      : '#fffdf7';
              const stroke =
                cell.isStart && startPal
                  ? startPal.dark
                  : cell.isTurnIn && turnPal
                    ? turnPal.primary
                    : cell.isStar
                      ? '#e5b84c'
                      : '#d7c7b0';

              return (
                <g key={cell.id} transform={`translate(${cell.x}, ${cell.y}) rotate(${cell.rotation})`}>
                  <rect
                    x={-half + 0.9}
                    y={-half + 0.9}
                    width={cell.size - 1.8}
                    height={cell.size - 1.8}
                    rx={4.5}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth="1.5"
                  />
                  {cell.isStart && (
                    <path
                      d={classicStarPath(0, 0, cell.size * 0.31, cell.size * 0.135)}
                      fill="rgba(255,255,255,0.95)"
                      stroke={startPal?.dark ?? '#1e293b'}
                      strokeWidth="1"
                    />
                  )}
                  {cell.isStar && !cell.isStart && (
                    <path
                      d={classicStarPath(0, 0, cell.size * 0.31, cell.size * 0.135)}
                      fill="url(#safeStarGrad)"
                      stroke="#92400e"
                      strokeWidth="1.1"
                    />
                  )}
                  {cell.isTurnIn && turnPal && (
                    <polygon
                      transform={
                        cell.rotation === 0 && cell.arrowAngle !== undefined
                          ? `rotate(${cell.arrowAngle + 90})`
                          : undefined
                      }
                      points={`0,${-cell.size * 0.28} ${cell.size * 0.24},${cell.size * 0.14} 0,${cell.size * 0.02} ${-cell.size * 0.24},${cell.size * 0.14}`}
                      fill={turnPal.primary}
                    />
                  )}
                </g>
              );
            })}

            {board.homeCells.map((lane, seatIdx) => {
              const colorKey = seats[seatIdx]?.color ?? 'coral';
              const pal = COLORS[colorKey];
              return lane.map((cell) => {
                const half = cell.size / 2;
                return (
                  <g key={cell.id} transform={`translate(${cell.x}, ${cell.y}) rotate(${cell.rotation})`}>
                    <rect
                      x={-half + 0.9}
                      y={-half + 0.9}
                      width={cell.size - 1.8}
                      height={cell.size - 1.8}
                      rx={4.5}
                      fill={`url(#tileJewel-${colorKey})`}
                      stroke={pal.dark}
                      strokeWidth="1.5"
                    />
                    <rect
                      x={-cell.size * 0.11}
                      y={-cell.size * 0.11}
                      width={cell.size * 0.22}
                      height={cell.size * 0.22}
                      rx={1.5}
                      transform="rotate(45)"
                      fill="rgba(255,255,255,0.34)"
                    />
                  </g>
                );
              });
            })}

            <g>
              <polygon
                points={pointsToSvgAttr(board.centerPolygon)}
                fill="#1e1b18"
                stroke="#eab308"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {board.finishTriangles.map((tri) => (
                <polygon
                  key={`tri-${tri.seatIndex}`}
                  points={pointsToSvgAttr(tri.points)}
                  fill={`url(#tileJewel-${tri.color})`}
                  stroke="#fef08a"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              ))}
              <circle cx={0} cy={0} r={s * 0.52} fill="#101d2f" stroke="url(#goldBezelGrad)" strokeWidth="3.8" />
              <path
                d={crownPath(s * 0.34)}
                fill="url(#crownGoldGrad)"
                stroke="#78350f"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </g>
          </g>
        )}

        {/* Destination Preview Marker */}
        {previewPoint && (
          <g transform={`translate(${previewPoint.pt.x}, ${previewPoint.pt.y})`}>
            <circle
              r={s * 0.47}
              fill={previewPoint.isCapture ? 'rgba(244,63,94,0.32)' : 'rgba(250,204,21,0.34)'}
              stroke={previewPoint.isCapture ? '#f43f5e' : '#eab308'}
              strokeWidth="3.4"
              strokeDasharray="6 3.5"
            />
          </g>
        )}

        {/* Capture / Finish Bursts */}
        {bursts.map((b) => (
          <circle
            key={b.id}
            cx={b.x}
            cy={b.y}
            r={s * 0.48}
            fill="none"
            stroke={b.color}
            className="svg-capture-ring"
          />
        ))}

        {/* BIG, Unmistakable 3D Upright Ludo Pawns (depth-sorted by Y) */}
        {positionedTokens.map(({ token: t, pt, scale, hopY }) => {
          const seat = seats[t.seatIndex];
          if (!seat) return null;
          const pal = COLORS[seat.color];
          const legal = legalMap.get(t.id);
          const clickable = Boolean(legal);
          const anim = animMap[t.id];
          const isFinished = t.progress === board.finishProgress;

          return (
            <g
              key={t.id}
              transform={`translate(${pt.x.toFixed(2)}, ${(pt.y + hopY).toFixed(2)}) scale(${scale})`}
              onClick={clickable ? () => onTokenClick(t.id) : undefined}
              onMouseEnter={clickable ? () => setHoveredTokenId(t.id) : undefined}
              onMouseLeave={clickable ? () => setHoveredTokenId(null) : undefined}
              className={clickable ? 'cursor-pointer' : ''}
              style={{
                transition: anim
                  ? 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              role={clickable ? 'button' : undefined}
              aria-label={clickable ? `Move pawn ${t.tokenIndex + 1}` : undefined}
            >
              {clickable && (
                <ellipse cx={0} cy={-s * 0.34} rx={s * 0.56} ry={s * 0.72} fill="transparent" />
              )}

              {clickable && (
                <ellipse
                  cx={0}
                  cy={s * 0.06}
                  rx={s * 0.48}
                  ry={s * 0.27}
                  fill={legal?.isCapture ? 'rgba(244,63,94,0.25)' : 'rgba(253,224,71,0.25)'}
                  stroke={legal?.isCapture ? '#fb7185' : '#fde047'}
                  strokeWidth="3.8"
                  className="svg-token-pulse"
                />
              )}

              <ellipse cx={0} cy={s * 0.1} rx={s * 0.41} ry={s * 0.19} fill="rgba(7, 11, 22, 0.38)" />

              <g className={clickable ? 'svg-pawn-bob' : undefined} filter="url(#pawnShadow)">
                <ellipse
                  cx={0}
                  cy={s * 0.06}
                  rx={s * 0.355}
                  ry={s * 0.165}
                  fill={pal.dark}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 3.2 : 2.3}
                />
                <path
                  d={pawnD}
                  fill={`url(#pawnBody-${seat.color})`}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 2.6 : 1.9}
                  strokeLinejoin="round"
                />
                <ellipse
                  cx={0}
                  cy={-s * 0.47}
                  rx={s * 0.175}
                  ry={s * 0.07}
                  fill={pal.soft}
                  stroke={pal.dark}
                  strokeWidth="1.2"
                />
                <circle
                  cx={0}
                  cy={-s * 0.69}
                  r={s * 0.295}
                  fill={`url(#pawnHead-${seat.color})`}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 3.2 : 2.4}
                />
                <ellipse
                  cx={-s * 0.105}
                  cy={-s * 0.805}
                  rx={s * 0.115}
                  ry={s * 0.065}
                  transform={`rotate(-32 ${(-s * 0.105).toFixed(2)} ${(-s * 0.805).toFixed(2)})`}
                  fill="rgba(255,255,255,0.62)"
                />
                {isFinished ? (
                  <text
                    x={0}
                    y={-s * 0.665}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={s * 0.3}
                    fontWeight="900"
                    fill="#fef08a"
                  >
                    ★
                  </text>
                ) : clickable ? (
                  <text
                    x={0}
                    y={-s * 0.675}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={s * 0.27}
                    fontWeight="900"
                    fill={pal.textOnPrimary}
                    style={{ fontFamily: 'Fredoka, sans-serif' }}
                  >
                    {legal?.isCapture ? '⚔' : t.tokenIndex + 1}
                  </text>
                ) : (
                  <text
                    x={0}
                    y={-s * 0.68}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={s * 0.235}
                    fontWeight="900"
                    fill={pal.textOnPrimary}
                    style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                  >
                    {TEAMS[seat.teamId].shortLabel}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>

      {/* Floating emoji reactions above sender yard */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {reactions.map((rx) => {
          const anchor = board.yards[rx.seatIndex]?.center ?? { x: 0, y: 0 };
          const pos = toPercent(anchor);
          return (
            <div
              key={rx.id}
              style={{ left: pos.left, top: pos.top }}
              className="animate-reaction-rise absolute flex items-center gap-1 rounded-full border border-amber-300/60 bg-[#0d1c2e]/95 px-2.5 py-1 text-lg shadow-xl"
            >
              <span>{rx.emoji}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
