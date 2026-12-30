import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { COLORS, DICE_CONFIG, type ColorId } from '@team-ludo-6/shared';

interface D12DieProps {
  value: number | null;
  rollSeq: number;
  color: ColorId;
  canRoll: boolean;
  size?: number;
  onRoll: () => void;
}

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[50, 47]],
  2: [
    [32, 31],
    [68, 63],
  ],
  3: [
    [31, 30],
    [50, 47],
    [69, 64],
  ],
  4: [
    [32, 30],
    [68, 30],
    [32, 64],
    [68, 64],
  ],
  5: [
    [32, 30],
    [68, 30],
    [50, 47],
    [32, 64],
    [68, 64],
  ],
};

export function D12Die({ value, rollSeq, color, canRoll, size = 84, onRoll }: D12DieProps) {
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState<number>(value ?? 12);
  const palette = COLORS[color];

  useEffect(() => {
    if (rollSeq === 0 || value === null) {
      if (value !== null) setFace(value);
      return;
    }
    setRolling(true);
    let ticks = 0;
    const faces = DICE_CONFIG.FACES;
    const iv = window.setInterval(() => {
      ticks += 1;
      if (ticks < 8) {
        setFace(faces[(ticks * 5 + rollSeq * 2) % faces.length]);
      } else {
        setFace(value);
        window.clearInterval(iv);
      }
    }, 52);
    const end = window.setTimeout(() => {
      setFace(value);
      setRolling(false);
    }, 460);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(end);
    };
  }, [rollSeq, value]);

  const isTwelve = face === 12;
  const isOne = face === 1;
  const pips = PIP_LAYOUTS[face];

  return (
    <motion.button
      type="button"
      onClick={canRoll ? onRoll : undefined}
      disabled={!canRoll}
      whileHover={canRoll ? { scale: 1.07, rotate: -3 } : undefined}
      whileTap={canRoll ? { scale: 0.92 } : undefined}
      animate={
        rolling
          ? { rotate: [0, -145, 200, 360], scale: [1, 1.18, 1.08, 1], y: [0, -10, 0] }
          : canRoll
            ? { scale: [1, 1.05, 1] }
            : { rotate: 0, scale: 1 }
      }
      transition={
        rolling
          ? { duration: 0.46, ease: 'easeOut' }
          : canRoll
            ? { duration: 1.35, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.2 }
      }
      style={{ width: size, height: size }}
      aria-label={canRoll ? 'Roll dice (faces 1, 2, 3, 4, 5, 12)' : `Dice shows ${face}`}
      title={canRoll ? 'Click or press Space to roll' : `Last roll: ${face}`}
      className={`relative shrink-0 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
        canRoll ? 'cursor-pointer' : 'cursor-default opacity-95'
      }`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.5)]">
        <defs>
          <linearGradient id="ludoDieIvory" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffdf9" />
            <stop offset="65%" stopColor="#f8f1e2" />
            <stop offset="100%" stopColor="#e5d9c3" />
          </linearGradient>
          <linearGradient id="ludoDieGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="ludoDieBase" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={isTwelve ? '#b45309' : '#c9bca6'} />
            <stop offset="100%" stopColor={isTwelve ? '#78350f' : '#9c8d76'} />
          </linearGradient>
          <radialGradient id="pipRed" cx="35%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#ff6b74" />
            <stop offset="55%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
          <radialGradient id="pipDark" cx="35%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="55%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090d16" />
          </radialGradient>
        </defs>

        {/* Active turn glow ring */}
        {canRoll && (
          <rect
            x="6"
            y="6"
            width="88"
            height="88"
            rx="22"
            fill="none"
            stroke="#fde047"
            strokeWidth="5"
            opacity="0.7"
          />
        )}

        {/* 3D extruded bottom cube lip */}
        <rect
          x="10"
          y="16"
          width="80"
          height="78"
          rx="18"
          fill="url(#ludoDieBase)"
          stroke={canRoll ? palette.bright : 'rgba(15,23,42,0.28)'}
          strokeWidth="2"
        />

        {/* Top playable cube face */}
        <rect
          x="10"
          y="8"
          width="80"
          height="78"
          rx="18"
          fill={isTwelve ? 'url(#ludoDieGold)' : 'url(#ludoDieIvory)'}
          stroke={isTwelve ? '#fef08a' : canRoll ? palette.primary : '#d6c8b2'}
          strokeWidth="2.4"
        />

        {/* Subtle inner bevel highlight */}
        <rect
          x="14"
          y="12"
          width="72"
          height="70"
          rx="14"
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.6"
        />

        {/* Diagonal gloss sheen */}
        <path
          d="M 24 12 L 56 12 L 18 52 L 14 38 Q 14 12 24 12 Z"
          fill="rgba(255,255,255,0.38)"
        />

        {isTwelve ? (
          <g>
            {/* Tiny golden corner studs */}
            <circle cx="24" cy="22" r="3" fill="#fffbeb" opacity="0.85" />
            <circle cx="76" cy="22" r="3" fill="#fffbeb" opacity="0.85" />
            <circle cx="24" cy="72" r="3" fill="#78350f" opacity="0.3" />
            <circle cx="76" cy="72" r="3" fill="#78350f" opacity="0.3" />
            {/* Bold royal 12 numeral */}
            <text
              x="50"
              y="50"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="38"
              fontWeight="900"
              fill="#451a03"
              stroke="#fef9c3"
              strokeWidth="1.4"
              paintOrder="stroke"
              style={{ fontFamily: 'Fredoka, sans-serif' }}
            >
              12
            </text>
          </g>
        ) : pips ? (
          <g>
            {isOne && (
              <circle
                cx="50"
                cy="47"
                r="17"
                fill="rgba(220,38,38,0.1)"
                stroke="rgba(220,38,38,0.35)"
                strokeWidth="1.6"
              />
            )}
            {pips.map(([px, py], i) => (
              <g key={i}>
                <circle
                  cx={px}
                  cy={py}
                  r={isOne ? 10.5 : 8.2}
                  fill={isOne ? 'url(#pipRed)' : 'url(#pipDark)'}
                />
                <ellipse
                  cx={px - (isOne ? 2.6 : 2)}
                  cy={py - (isOne ? 2.6 : 2)}
                  rx={isOne ? 3.2 : 2.3}
                  ry={isOne ? 2 : 1.5}
                  transform={`rotate(-28 ${px - 2} ${py - 2})`}
                  fill="rgba(255,255,255,0.45)"
                />
              </g>
            ))}
          </g>
        ) : (
          <text
            x="50"
            y="49"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="34"
            fontWeight="800"
            fill="#1e293b"
            style={{ fontFamily: 'Fredoka, sans-serif' }}
          >
            {face}
          </text>
        )}
      </svg>

      {/* Faces legend pill */}
      <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/45 bg-[#0c1a2c] px-2 py-0 text-[9px] font-extrabold tracking-wide text-amber-200 shadow">
        1–5 · 12
      </span>
    </motion.button>
  );
}
