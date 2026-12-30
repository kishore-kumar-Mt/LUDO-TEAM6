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

function starPath(cx: number, cy: number, outerR: number, innerR: number, spikes = 8): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M ${pts.join(' L ')} Z`;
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

  // Animate square-by-square token movement + capture shockwaves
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
        const stepMs = pts.length <= 2 ? 150 : Math.max(65, Math.min(110, 620 / pts.length));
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
          }, pts.length * stepMs + 80),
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

  // Preview destination marker when hovering a legal token (or auto-show when 1 hovered)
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

  // Stack offsets so multiple tokens sharing a square are easy to see & tap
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
        const spread = board.cellSize * (n === 2 ? 0.21 : 0.26);
        const scale = n === 2 ? 0.8 : n <= 4 ? 0.68 : 0.56;
        list.forEach((t, i) => {
          const angle = (i / n) * Math.PI * 2 - Math.PI / 4;
          pos.set(t.id, {
            x: base.x + Math.cos(angle) * spread,
            y: base.y + Math.sin(angle) * spread,
            scale,
          });
        });
      }
    }
    return pos;
  }, [game.tokens, animMap, board]);

  const sortedTokens = useMemo(() => {
    return [...game.tokens].sort((a, b) => {
      const score = (id: string, prog: number) =>
        (animMap[id] ? 10 : 0) +
        (hoveredTokenId === id ? 6 : 0) +
        (legalMap.has(id) ? 4 : 0) +
        (prog === board.finishProgress ? -2 : 0);
      return score(a.id, a.progress) - score(b.id, b.progress);
    });
  }, [game.tokens, animMap, hoveredTokenId, legalMap, board.finishProgress]);

  const vb = board.viewBox;
  const toPercent = (pt: Point) => ({
    left: `${((pt.x - vb.x) / vb.width) * 100}%`,
    top: `${((pt.y - vb.y) / vb.height) * 100}%`,
  });

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(80vh,720px)] select-none">
      <svg
        viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
        className="h-full w-full drop-shadow-[0_24px_46px_rgba(6,3,26,0.72)]"
        role="img"
        aria-label={`TEAM LUDO 6 ${game.mode === '6p' ? '6-player hexagonal' : '4-player classic'} board`}
      >
        <defs>
          <linearGradient id="boardFrameGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4c1d95" />
            <stop offset="50%" stopColor="#24174c" />
            <stop offset="100%" stopColor="#17153b" />
          </linearGradient>
          <linearGradient id="boardRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#c4b5fd" />
            <stop offset="50%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <radialGradient id="boardCanvasGrad" cx="50%" cy="48%" r="58%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f5f3ff" />
            <stop offset="100%" stopColor="#e5e7fb" />
          </radialGradient>

          {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((cId) => {
            const p = COLORS[cId];
            return (
              <radialGradient key={cId} id={`tok-${cId}`} cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor={p.bright} />
                <stop offset="55%" stopColor={p.primary} />
                <stop offset="100%" stopColor={p.dark} />
              </radialGradient>
            );
          })}

          {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((cId) => {
            const p = COLORS[cId];
            return (
              <linearGradient key={cId} id={`yard-${cId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={p.bright} />
                <stop offset="100%" stopColor={p.dark} />
              </linearGradient>
            );
          })}

          <filter id="tokDrop" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2.8" stdDeviation="2.2" floodColor="#0f0a2b" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Outer board frame */}
        <polygon
          points={pointsToSvgAttr(board.framePolygon)}
          fill="url(#boardFrameGrad)"
          stroke="url(#boardRimGrad)"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* Crisp bright playing field */}
        <polygon
          points={pointsToSvgAttr(board.innerPolygon)}
          fill="url(#boardCanvasGrad)"
          stroke="#c4b5fd"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Home Yards with non-color Team Badges */}
        {board.yards.map((yard) => {
          const seat = seats[yard.seatIndex];
          const pal = COLORS[yard.color];
          const tMeta = TEAMS[yard.teamId];
          const isTurn = game.turnSeat === yard.seatIndex && game.phase !== 'finished';
          const shortName = seat?.player?.displayName
            ? seat.player.displayName.length > 8
              ? `${seat.player.displayName.slice(0, 7)}…`
              : seat.player.displayName
            : `${yard.teamId}${yard.teamSlot}`;

          return (
            <g key={`yard-${yard.seatIndex}`}>
              {isTurn && (
                <polygon
                  points={pointsToSvgAttr(yard.polygon)}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="10"
                  strokeLinejoin="round"
                  opacity="0.7"
                />
              )}
              <polygon
                points={pointsToSvgAttr(yard.polygon)}
                fill={`url(#yard-${yard.color})`}
                stroke={isTurn ? '#fde047' : pal.dark}
                strokeWidth={isTurn ? 4 : 2.5}
                strokeLinejoin="round"
              />
              <polygon
                points={pointsToSvgAttr(
                  yard.polygon.map((p) => ({
                    x: yard.center.x + (p.x - yard.center.x) * 0.8,
                    y: yard.center.y + (p.y - yard.center.y) * 0.8,
                  })),
                )}
                fill="rgba(255,255,255,0.92)"
                stroke={pal.primary}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />

              {yard.slots.map((slot, sIdx) => (
                <circle
                  key={sIdx}
                  cx={slot.x}
                  cy={slot.y}
                  r={board.cellSize * 0.37}
                  fill={pal.soft}
                  stroke={pal.primary}
                  strokeWidth="1.6"
                />
              ))}

              {/* Accessible Team + Name pill */}
              <g transform={`translate(${yard.badgeAnchor.x}, ${yard.badgeAnchor.y})`}>
                <rect
                  x={-54}
                  y={-12}
                  width={108}
                  height={24}
                  rx={12}
                  fill={isTurn ? '#fde047' : '#16113a'}
                  stroke={isTurn ? '#16113a' : tMeta.border}
                  strokeWidth={isTurn ? 2 : 1.6}
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill={isTurn ? '#1e1b4b' : '#f8f7ff'}
                  style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                >
                  {tMeta.symbol} {yard.teamId}{yard.teamSlot} · {shortName}
                </text>
              </g>
            </g>
          );
        })}

        {/* Shared Track Squares */}
        {board.sharedCells.map((cell) => {
          const half = cell.size / 2;
          const startPal = cell.startSeat !== undefined ? COLORS[seats[cell.startSeat]?.color ?? 'coral'] : null;
          const turnPal = cell.turnInSeat !== undefined ? COLORS[seats[cell.turnInSeat]?.color ?? 'coral'] : null;
          const fill =
            cell.isStart && startPal
              ? startPal.primary
              : cell.isTurnIn && turnPal
                ? turnPal.tint
                : cell.isStar
                  ? '#fef3c7'
                  : '#ffffff';
          const stroke =
            cell.isStart && startPal
              ? startPal.dark
              : cell.isTurnIn && turnPal
                ? turnPal.primary
                : '#cbd5e1';

          return (
            <g key={cell.id} transform={`translate(${cell.x}, ${cell.y}) rotate(${cell.rotation})`}>
              <rect
                x={-half + 1.1}
                y={-half + 1.1}
                width={cell.size - 2.2}
                height={cell.size - 2.2}
                rx={5}
                fill={fill}
                stroke={stroke}
                strokeWidth="1.5"
              />
              {cell.isStart && (
                <path
                  d={starPath(0, 0, cell.size * 0.28, cell.size * 0.13, 8)}
                  fill="rgba(255,255,255,0.92)"
                />
              )}
              {cell.isStar && !cell.isStart && (
                <path
                  d={starPath(0, 0, cell.size * 0.29, cell.size * 0.13, 8)}
                  fill="#f59e0b"
                  stroke="#b45309"
                  strokeWidth="1"
                />
              )}
              {cell.isTurnIn && turnPal && (
                <polygon
                  transform={
                    cell.rotation === 0 && cell.arrowAngle !== undefined
                      ? `rotate(${cell.arrowAngle + 90})`
                      : undefined
                  }
                  points={`0,${-cell.size * 0.23} ${cell.size * 0.2},${cell.size * 0.15} 0,${cell.size * 0.04} ${-cell.size * 0.2},${cell.size * 0.15}`}
                  fill={turnPal.primary}
                />
              )}
            </g>
          );
        })}

        {/* Private Home Columns */}
        {board.homeCells.map((lane, seatIdx) => {
          const pal = COLORS[seats[seatIdx]?.color ?? 'coral'];
          return lane.map((cell) => {
            const half = cell.size / 2;
            return (
              <g key={cell.id} transform={`translate(${cell.x}, ${cell.y}) rotate(${cell.rotation})`}>
                <rect
                  x={-half + 1.1}
                  y={-half + 1.1}
                  width={cell.size - 2.2}
                  height={cell.size - 2.2}
                  rx={5}
                  fill={pal.primary}
                  stroke={pal.dark}
                  strokeWidth="1.5"
                />
                <circle r={cell.size * 0.13} fill="rgba(255,255,255,0.32)" />
              </g>
            );
          });
        })}

        {/* Center Finish Area */}
        <g>
          <polygon
            points={pointsToSvgAttr(board.centerPolygon)}
            fill="#1e1b4b"
            stroke="#c4b5fd"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {board.finishTriangles.map((tri) => (
            <polygon
              key={`tri-${tri.seatIndex}`}
              points={pointsToSvgAttr(tri.points)}
              fill={COLORS[tri.color].primary}
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          ))}
          <circle cx={0} cy={0} r={board.cellSize * 0.44} fill="#16113a" stroke="#fde047" strokeWidth="2.8" />
          <text
            x={0}
            y={2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={board.cellSize * 0.34}
            fontWeight="800"
            fill="#fde047"
            style={{ fontFamily: 'Fredoka, sans-serif' }}
          >
            D12
          </text>
        </g>

        {/* Destination Preview Marker */}
        {previewPoint && (
          <g transform={`translate(${previewPoint.pt.x}, ${previewPoint.pt.y})`}>
            <circle
              r={board.cellSize * 0.43}
              fill={previewPoint.isCapture ? 'rgba(244,63,94,0.28)' : 'rgba(250,204,21,0.3)'}
              stroke={previewPoint.isCapture ? '#f43f5e' : '#eab308'}
              strokeWidth="3.2"
              strokeDasharray="5 3"
            />
          </g>
        )}

        {/* Capture / Finish Bursts */}
        {bursts.map((b) => (
          <circle
            key={b.id}
            cx={b.x}
            cy={b.y}
            r={board.cellSize * 0.44}
            fill="none"
            stroke={b.color}
            className="svg-capture-ring"
          />
        ))}

        {/* Tokens */}
        {sortedTokens.map((t) => {
          const seat = seats[t.seatIndex];
          if (!seat) return null;
          const pal = COLORS[seat.color];
          const legal = legalMap.get(t.id);
          const clickable = Boolean(legal);
          const anim = animMap[t.id];

          let pt: Point;
          let scale = 1;
          let hopY = 0;

          if (anim) {
            pt = anim.points[anim.stepIndex] ?? getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
            hopY = anim.stepIndex % 2 === 0 ? -5.5 : -2;
            scale = 1.14;
          } else if (t.progress < 0 || t.progress === board.finishProgress) {
            pt = getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
            scale = t.progress === board.finishProgress ? 0.66 : 0.94;
          } else {
            const sp = stackedPositions.get(t.id);
            pt = sp ? { x: sp.x, y: sp.y } : getTokenPoint(board, t.seatIndex, t.tokenIndex, t.progress);
            scale = sp?.scale ?? 1;
          }

          const r = board.cellSize * 0.34;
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
                  : 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              role={clickable ? 'button' : undefined}
              aria-label={clickable ? `Move token ${t.tokenIndex + 1}` : undefined}
            >
              {clickable && <circle r={r * 1.75} fill="transparent" />}
              {clickable && (
                <circle
                  r={r * 1.32}
                  fill="none"
                  stroke={legal?.isCapture ? '#fb7185' : '#fde047'}
                  strokeWidth="4.2"
                  className="svg-token-pulse"
                />
              )}
              <ellipse cx={0} cy={r * 0.44} rx={r * 0.85} ry={r * 0.4} fill="rgba(12,8,38,0.34)" />
              <circle
                r={r}
                fill={`url(#tok-${seat.color})`}
                stroke={clickable ? '#fef08a' : '#ffffff'}
                strokeWidth={clickable ? 3.2 : 2.2}
                filter="url(#tokDrop)"
              />
              <circle r={r * 0.6} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" />
              <ellipse
                cx={-r * 0.26}
                cy={-r * 0.28}
                rx={r * 0.3}
                ry={r * 0.18}
                transform={`rotate(-32 ${-r * 0.26} ${-r * 0.28})`}
                fill="rgba(255,255,255,0.56)"
              />
              {isFinished ? (
                <text x={0} y={4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">
                  ★
                </text>
              ) : clickable ? (
                <text x={0} y={4.5} textAnchor="middle" fontSize="12" fontWeight="800" fill={pal.textOnPrimary}>
                  {legal?.isCapture ? '⚔' : t.tokenIndex + 1}
                </text>
              ) : (
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill="rgba(255,255,255,0.92)"
                >
                  {TEAMS[seat.teamId].shortLabel}
                </text>
              )}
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
              className="animate-reaction-rise absolute flex items-center gap-1 rounded-full border border-violet-300/60 bg-[#16113a]/95 px-2.5 py-1 text-lg shadow-xl"
            >
              <span>{rx.emoji}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
