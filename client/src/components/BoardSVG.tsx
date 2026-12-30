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

/** Classic royal crown icon for center finish medallion */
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

export function BoardSVG({ game, seats, selfPlayerId, reactions, onTokenClick }: BoardSVGProps) {
  const board = useMemo(() => getBoard(game.mode), [game.mode]);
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

  // Animate square-by-square pawn hopping + capture shockwaves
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
        const stepMs = pts.length <= 2 ? 150 : Math.max(68, Math.min(115, 620 / pts.length));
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
          }, pts.length * stepMs + 85),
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
          window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== bid)), 640),
        );
      }
      if (ev.type === 'finish' || ev.type === 'victory') {
        const land = getTokenPoint(board, ev.seatIndex, tokenIdx, ev.toProgress);
        const fid = `fin-${ev.seq}`;
        setBursts((prev) => [...prev, { id: fid, x: land.x, y: land.y, color: '#fde047' }]);
        timersRef.current.push(
          window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== fid)), 660),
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

  // Smart horizontal-biased stack offsets so upright 3D pawn heads remain distinct & tappable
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

  // Compute render position for every token so we can depth-sort by Y for natural 3D overlap
  const positionedTokens = useMemo(() => {
    return game.tokens.map((t) => {
      const anim = animMap[t.id];
      let pt: Point;
      let scale = 1;
      let hopY = 0;

      if (anim) {
        pt = anim.points[anim.stepIndex] ?? getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
        hopY = anim.stepIndex % 2 === 0 ? -9 : -3;
        scale = 1.15;
      } else if (t.progress < 0 || t.progress === board.finishProgress) {
        pt = getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
        scale = t.progress === board.finishProgress ? 0.62 : 1.06;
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
    }).sort((a, b) => a.sortKey - b.sortKey);
  }, [game.tokens, animMap, hoveredTokenId, legalMap, board, stackedPositions]);

  // Add subtle top headroom to viewBox so upright 3D pawns on the top edge never clip
  const topPad = board.cellSize * 0.65;
  const sidePad = board.cellSize * 0.14;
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

  const pawnD = useMemo(() => pawnBodyPath(board.cellSize), [board.cellSize]);
  const s = board.cellSize;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(80vh,760px)] select-none">
      <svg
        viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
        className="h-full w-full drop-shadow-[0_26px_52px_rgba(2,6,18,0.78)]"
        role="img"
        aria-label={`TEAM LUDO 6 ${game.mode === '6p' ? '6-player hexagonal' : '4-player classic'} board`}
      >
        <defs>
          {/* Luxury walnut wood frame */}
          <linearGradient id="woodFrameGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6c3f21" />
            <stop offset="45%" stopColor="#432411" />
            <stop offset="100%" stopColor="#261308" />
          </linearGradient>
          {/* Antique brushed gold bezel */}
          <linearGradient id="goldBezelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="35%" stopColor="#d97706" />
            <stop offset="70%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
          {/* Warm ivory porcelain playing field */}
          <radialGradient id="ivoryFieldGrad" cx="50%" cy="46%" r="60%">
            <stop offset="0%" stopColor="#fffef9" />
            <stop offset="75%" stopColor="#f8f1e4" />
            <stop offset="100%" stopColor="#ebe0cc" />
          </radialGradient>
          {/* Gold medallion gradient */}
          <linearGradient id="crownGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="50%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          {/* Safe star gold */}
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
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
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
            <feDropShadow dx="0" dy="3.2" stdDeviation="2.4" floodColor="#070d1a" floodOpacity="0.48" />
          </filter>
          <filter id="innerTrayShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#1c1008" floodOpacity="0.28" />
          </filter>
        </defs>

        {/* Outer wooden frame with antique gold bezel */}
        <polygon
          points={pointsToSvgAttr(board.framePolygon)}
          fill="url(#woodFrameGrad)"
          stroke="url(#goldBezelGrad)"
          strokeWidth="6.5"
          strokeLinejoin="round"
        />
        {/* Recessed gold inner hairline */}
        <polygon
          points={pointsToSvgAttr(board.innerPolygon)}
          fill="url(#ivoryFieldGrad)"
          stroke="#c8a45c"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Home Yards (classic rich jewel frame + velvet cream tray + 3D pedestals) */}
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
              {/* Glossy top-edge sheen inside yard border */}
              <polygon
                points={pointsToSvgAttr(
                  yard.polygon.map((p) => ({
                    x: yard.center.x + (p.x - yard.center.x) * 0.94,
                    y: yard.center.y + (p.y - yard.center.y) * 0.94,
                  })),
                )}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Cream recessed tray */}
              <polygon
                points={pointsToSvgAttr(innerPoly)}
                fill="#fffaf0"
                stroke={pal.dark}
                strokeWidth="2"
                strokeLinejoin="round"
                filter="url(#innerTrayShadow)"
              />

              {/* Sculpted circular pawn pedestal sockets */}
              {yard.slots.map((slot, sIdx) => (
                <g key={sIdx}>
                  <circle
                    cx={slot.x}
                    cy={slot.y + 1.8}
                    r={s * 0.45}
                    fill={pal.tint}
                    opacity="0.75"
                  />
                  <circle
                    cx={slot.x}
                    cy={slot.y}
                    r={s * 0.43}
                    fill={pal.soft}
                    stroke={pal.primary}
                    strokeWidth="2.4"
                  />
                  <circle
                    cx={slot.x}
                    cy={slot.y}
                    r={s * 0.31}
                    fill="#fffdf8"
                    stroke={pal.primary}
                    strokeWidth="1.2"
                    strokeDasharray="3 2.5"
                    opacity="0.75"
                  />
                </g>
              ))}

              {/* Royal nameplate pill */}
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

        {/* Shared Track Squares (warm carved ivory tiles + classic 5-point stars) */}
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
              {/* Subtle top specular bevel for carved board feel */}
              <rect
                x={-half + 2.4}
                y={-half + 2.2}
                width={cell.size - 4.8}
                height={cell.size - 4.8}
                rx={3.2}
                fill="none"
                stroke={cell.isStart ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.8)'}
                strokeWidth="1.1"
              />
              {/* Start square classic white 5-point star */}
              {cell.isStart && (
                <path
                  d={classicStarPath(0, 0, cell.size * 0.31, cell.size * 0.135)}
                  fill="rgba(255,255,255,0.95)"
                  stroke={startPal?.dark ?? '#1e293b'}
                  strokeWidth="1"
                />
              )}
              {/* Safe star square classic gold 5-point star */}
              {cell.isStar && !cell.isStart && (
                <g>
                  <circle r={cell.size * 0.35} fill="none" stroke="#eab308" strokeWidth="1.3" opacity="0.45" />
                  <path
                    d={classicStarPath(0, 0, cell.size * 0.31, cell.size * 0.135)}
                    fill="url(#safeStarGrad)"
                    stroke="#92400e"
                    strokeWidth="1.1"
                  />
                </g>
              )}
              {/* Turn-in entry chevron arrow */}
              {cell.isTurnIn && turnPal && (
                <polygon
                  transform={
                    cell.rotation === 0 && cell.arrowAngle !== undefined
                      ? `rotate(${cell.arrowAngle + 90})`
                      : undefined
                  }
                  points={`0,${-cell.size * 0.28} ${cell.size * 0.24},${cell.size * 0.14} 0,${cell.size * 0.02} ${-cell.size * 0.24},${cell.size * 0.14}`}
                  fill={turnPal.primary}
                  stroke={turnPal.dark}
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
              )}
            </g>
          );
        })}

        {/* Private Home Columns (glossy jewel path with pearl diamond accents) */}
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
                  x={-half + 2.4}
                  y={-half + 2.2}
                  width={cell.size - 4.8}
                  height={cell.size - 4.8}
                  rx={3.2}
                  fill="none"
                  stroke="rgba(255,255,255,0.34)"
                  strokeWidth="1.1"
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

        {/* Jeweled Center Finish Area + 3D Royal Crown Medallion */}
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
          <circle cx={0} cy={0} r={s * 0.42} fill="#17283f" stroke="rgba(254,240,138,0.4)" strokeWidth="1.2" />
          <path
            d={crownPath(s * 0.34)}
            fill="url(#crownGoldGrad)"
            stroke="#78350f"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>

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
                  ? 'transform 0.085s ease-out'
                  : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              role={clickable ? 'button' : undefined}
              aria-label={clickable ? `Move pawn ${t.tokenIndex + 1}` : undefined}
            >
              {/* Generous invisible hit area covering full pawn height */}
              {clickable && (
                <ellipse cx={0} cy={-s * 0.34} rx={s * 0.56} ry={s * 0.72} fill="transparent" />
              )}

              {/* Pulsing target ring under pawn base when clickable */}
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

              {/* Ground contact shadow */}
              <ellipse
                cx={0}
                cy={s * 0.1}
                rx={s * 0.41}
                ry={s * 0.19}
                fill="rgba(7, 11, 22, 0.38)"
              />

              <g className={clickable ? 'svg-pawn-bob' : undefined} filter="url(#pawnShadow)">
                {/* Wide glossy 3D pedestal base rim */}
                <ellipse
                  cx={0}
                  cy={s * 0.06}
                  rx={s * 0.355}
                  ry={s * 0.165}
                  fill={pal.dark}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 3.2 : 2.3}
                />
                {/* Sculpted flared pawn body */}
                <path
                  d={pawnD}
                  fill={`url(#pawnBody-${seat.color})`}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 2.6 : 1.9}
                  strokeLinejoin="round"
                />
                {/* Glossy neck collar ring */}
                <ellipse
                  cx={0}
                  cy={-s * 0.47}
                  rx={s * 0.175}
                  ry={s * 0.07}
                  fill={pal.soft}
                  stroke={pal.dark}
                  strokeWidth="1.2"
                />
                {/* Large spherical crown head */}
                <circle
                  cx={0}
                  cy={-s * 0.69}
                  r={s * 0.295}
                  fill={`url(#pawnHead-${seat.color})`}
                  stroke={clickable ? '#fef08a' : '#ffffff'}
                  strokeWidth={clickable ? 3.2 : 2.4}
                />
                {/* Inner specular gloss crescent */}
                <ellipse
                  cx={-s * 0.105}
                  cy={-s * 0.805}
                  rx={s * 0.115}
                  ry={s * 0.065}
                  transform={`rotate(-32 ${(-s * 0.105).toFixed(2)} ${(-s * 0.805).toFixed(2)})`}
                  fill="rgba(255,255,255,0.62)"
                />
                {/* Crisp badge inside pawn head */}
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
