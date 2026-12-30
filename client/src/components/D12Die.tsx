import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { COLORS, type ColorId } from '@team-ludo-6/shared';

interface D12DieProps {
  value: number | null;
  rollSeq: number;
  color: ColorId;
  canRoll: boolean;
  size?: number;
  onRoll: () => void;
}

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
    const iv = window.setInterval(() => {
      ticks += 1;
      if (ticks < 7) {
        setFace(((ticks * 7 + rollSeq * 3) % 12) + 1);
      } else {
        setFace(value);
        window.clearInterval(iv);
      }
    }, 55);
    const end = window.setTimeout(() => {
      setFace(value);
      setRolling(false);
    }, 450);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(end);
    };
  }, [rollSeq, value]);

  const isExitFace = !rolling && (value === 1 || value === 6);
  const isTwelve = !rolling && value === 12;

  // Regular decagon outer vertices + inner pentagon facet lines for authentic D12 look
  const outerPts = Array.from({ length: 10 }, (_, i) => {
    const a = ((i * 36 - 90) * Math.PI) / 180;
    return `${(50 + Math.cos(a) * 44).toFixed(1)},${(50 + Math.sin(a) * 44).toFixed(1)}`;
  }).join(' ');

  const innerPts = Array.from({ length: 5 }, (_, i) => {
    const a = ((i * 72 - 90) * Math.PI) / 180;
    return [50 + Math.cos(a) * 28, 50 + Math.sin(a) * 28] as const;
  });

  const innerPoly = innerPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <motion.button
      type="button"
      onClick={canRoll ? onRoll : undefined}
      disabled={!canRoll}
      whileHover={canRoll ? { scale: 1.07 } : undefined}
      whileTap={canRoll ? { scale: 0.93 } : undefined}
      animate={
        rolling
          ? { rotate: [0, -140, 210, 360], scale: [1, 1.16, 1.1, 1] }
          : canRoll
            ? { scale: [1, 1.04, 1] }
            : { rotate: 0, scale: 1 }
      }
      transition={
        rolling
          ? { duration: 0.45, ease: 'easeOut' }
          : canRoll
            ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.2 }
      }
      style={{ width: size, height: size }}
      aria-label={canRoll ? 'Roll D12 dice' : `D12 shows ${face}`}
      title={canRoll ? 'Roll D12 (Space)' : `Last roll: ${face}`}
      className={`relative shrink-0 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
        canRoll ? 'cursor-pointer' : 'cursor-default opacity-90'
      }`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]">
        <defs>
          <linearGradient id={`d12-${color}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={canRoll ? palette.bright : '#5b4b9c'} />
            <stop offset="100%" stopColor={canRoll ? palette.dark : '#2a2159'} />
          </linearGradient>
          <linearGradient id="d12-core" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isTwelve ? '#fef08a' : isExitFace ? '#bbf7d0' : '#ffffff'} />
            <stop offset="100%" stopColor={isTwelve ? '#f59e0b' : isExitFace ? '#4ade80' : '#e0e7ff'} />
          </linearGradient>
        </defs>

        {/* Glowing halo when ready to roll */}
        {canRoll && (
          <polygon points={outerPts} fill="none" stroke="#fde047" strokeWidth="6" opacity="0.5" />
        )}

        {/* Outer D12 shell */}
        <polygon
          points={outerPts}
          fill={`url(#d12-${color})`}
          stroke={canRoll ? '#fde047' : '#a78bfa'}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Facet ridge lines from inner pentagon to outer decagon */}
        {innerPts.map(([ix, iy], i) => {
          const oa = (((i * 2) * 36 - 90) * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={ix}
              y1={iy}
              x2={50 + Math.cos(oa) * 44}
              y2={50 + Math.sin(oa) * 44}
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="1.4"
            />
          );
        })}

        {/* Inner front pentagon face */}
        <polygon
          points={innerPoly}
          fill="url(#d12-core)"
          stroke="rgba(30,27,75,0.28)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* D12 number */}
        <text
          x="50"
          y="53"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={face >= 10 ? '25' : '29'}
          fontWeight="800"
          fill={isTwelve ? '#78350f' : isExitFace ? '#14532d' : '#1e1b4b'}
          style={{ fontFamily: 'Fredoka, sans-serif' }}
        >
          {face}
        </text>
      </svg>

      {/* D12 corner label */}
      <span className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-violet-300/40 bg-[#141033] px-1.5 py-0 text-[9px] font-extrabold tracking-wider text-violet-200">
        D12
      </span>
    </motion.button>
  );
}
