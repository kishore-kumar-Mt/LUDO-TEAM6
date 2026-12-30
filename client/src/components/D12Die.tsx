import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { COLORS, DICE_CONFIG, resolveThayamTotal, THAYAM_CONFIG, type ColorId } from '@team-ludo-6/shared';

interface D12DieProps {
  value: number | null;
  rollSeq: number;
  color: ColorId;
  canRoll: boolean;
  size?: number;
  /** When true (4P Indian Thayam), render 2 traditional Thayakattai long dice (0..3 each, 0+0=12) */
  thayaMode?: boolean;
  thayaDice?: [number, number] | null;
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

function ThayakattaiBar({ value, index }: { value: number; index: 0 | 1 }) {
  return (
    <svg viewBox="0 0 48 92" className="h-full w-auto drop-shadow-[0_7px_14px_rgba(0,0,0,0.52)]">
      <defs>
        <linearGradient id={`tkBody-${index}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#78350f" />
          <stop offset="28%" stopColor="#fef08a" />
          <stop offset="68%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#713f12" />
        </linearGradient>
      </defs>
      {/* Larger brass/sandalwood 4-sided long die body */}
      <rect
        x="3"
        y="3"
        width="42"
        height="86"
        rx="10"
        fill={`url(#tkBody-${index})`}
        stroke="#fffbeb"
        strokeWidth="2.2"
      />
      <rect
        x="7"
        y="7"
        width="34"
        height="78"
        rx="7"
        fill="none"
        stroke="rgba(120,53,15,0.42)"
        strokeWidth="1.2"
      />
      {/* Subtle top/bottom decorative rivets */}
      <circle cx="24" cy="15" r="2.6" fill="#78350f" opacity="0.45" />
      <circle cx="24" cy="77" r="2.6" fill="#78350f" opacity="0.45" />
      {/* BIG, unmistakable number on each Thayakattai die */}
      <text
        x="24"
        y="48"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="40"
        fontWeight="900"
        fill="#3b1600"
        stroke="#fef9c3"
        strokeWidth="1.5"
        paintOrder="stroke"
        style={{ fontFamily: 'Fredoka, sans-serif' }}
      >
        {value}
      </text>
    </svg>
  );
}

export function D12Die({
  value,
  rollSeq,
  color,
  canRoll,
  size = 84,
  thayaMode = false,
  thayaDice = null,
  onRoll,
}: D12DieProps) {
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState<number>(value ?? 12);
  const [tkFaces, setTkFaces] = useState<[number, number]>(thayaDice ?? [0, 1]);
  const palette = COLORS[color];

  useEffect(() => {
    if (rollSeq === 0 || value === null) {
      if (value !== null) setFace(value);
      if (thayaDice) setTkFaces(thayaDice);
      return;
    }
    setRolling(true);
    let ticks = 0;
    const faces = DICE_CONFIG.FACES;
    const tkVals = THAYAM_CONFIG.DIE_VALUES;
    const iv = window.setInterval(() => {
      ticks += 1;
      if (ticks < 8) {
        if (thayaMode) {
          const d1 = tkVals[(ticks * 3 + rollSeq) % 4];
          const d2 = tkVals[(ticks * 5 + rollSeq * 2) % 4];
          setTkFaces([d1, d2]);
          setFace(resolveThayamTotal(d1, d2));
        } else {
          setFace(faces[(ticks * 5 + rollSeq * 2) % faces.length]);
        }
      } else {
        setFace(value);
        if (thayaDice) setTkFaces(thayaDice);
        window.clearInterval(iv);
      }
    }, 52);
    const end = window.setTimeout(() => {
      setFace(value);
      if (thayaDice) setTkFaces(thayaDice);
      setRolling(false);
    }, 460);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(end);
    };
  }, [rollSeq, value, thayaMode, thayaDice]);

  if (thayaMode) {
    const isThayam = face === 1;
    const isTwelve = face === 12;
    const isBonus = isThayam || face === 5 || face === 6 || isTwelve;
    return (
      <motion.button
        type="button"
        onClick={canRoll ? onRoll : undefined}
        disabled={!canRoll}
        whileHover={canRoll ? { scale: 1.06 } : undefined}
        whileTap={canRoll ? { scale: 0.93 } : undefined}
        animate={
          rolling
            ? { rotate: [0, -18, 18, -10, 0], y: [0, -8, 0], scale: [1, 1.09, 1] }
            : canRoll
              ? { scale: [1, 1.04, 1] }
              : { rotate: 0, scale: 1 }
        }
        transition={
          rolling
            ? { duration: 0.46, ease: 'easeOut' }
            : canRoll
              ? { duration: 1.35, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.2 }
        }
        style={{ height: size }}
        aria-label={canRoll ? 'Roll Thayakattai dice' : `Thayakattai shows ${tkFaces[0]} and ${tkFaces[1]} totaling ${face}`}
        title={canRoll ? 'Click or press Space to roll Thayakattai' : `${tkFaces[0]} + ${tkFaces[1]} = ${face}`}
        className={`relative flex shrink-0 select-none items-center gap-2 rounded-2xl border-2 px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          canRoll
            ? 'cursor-pointer border-amber-300 bg-amber-300/18 shadow-[0_0_24px_rgba(251,191,36,0.36)]'
            : 'cursor-default border-amber-300/40 bg-black/30'
        }`}
      >
        <ThayakattaiBar value={tkFaces[0]} index={0} />
        <ThayakattaiBar value={tkFaces[1]} index={1} />
        <div
          className={`flex h-full min-w-[66px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1 shadow-inner ${
            isTwelve
              ? 'border-amber-100 bg-gradient-to-b from-amber-200 to-amber-500 text-amber-950'
              : isThayam
                ? 'border-rose-200 bg-gradient-to-b from-rose-500 to-rose-700 text-white'
                : isBonus
                  ? 'border-emerald-200 bg-emerald-500/35 text-emerald-50'
                  : 'border-white/25 bg-white/12 text-amber-50'
          }`}
        >
          <span className="font-display text-4xl font-black leading-none tracking-tight">{face}</span>
          <span className="mt-1 whitespace-nowrap text-[10px] font-extrabold uppercase tracking-wider opacity-95">
            {isThayam ? 'Thayam' : `${tkFaces[0]}+${tkFaces[1]}`}
          </span>
        </div>
      </motion.button>
    );
  }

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

        {canRoll && (
          <rect
            x="3"
            y="3"
            width="94"
            height="94"
            rx="24"
            fill="none"
            stroke="#fde047"
            strokeWidth="5.5"
            opacity="0.78"
          />
        )}
        <rect
          x="6"
          y="13"
          width="88"
          height="83"
          rx="19"
          fill="url(#ludoDieBase)"
          stroke={canRoll ? palette.bright : 'rgba(15,23,42,0.28)'}
          strokeWidth="2.2"
        />
        <rect
          x="6"
          y="5"
          width="88"
          height="83"
          rx="19"
          fill={isTwelve ? 'url(#ludoDieGold)' : 'url(#ludoDieIvory)'}
          stroke={isTwelve ? '#fef08a' : canRoll ? palette.primary : '#d6c8b2'}
          strokeWidth="2.6"
        />
        <rect
          x="10"
          y="9"
          width="80"
          height="75"
          rx="15"
          fill="none"
          stroke="rgba(255,255,255,0.78)"
          strokeWidth="1.6"
        />
        <path
          d="M 22 9 L 58 9 L 16 54 L 10 36 Q 10 9 22 9 Z"
          fill="rgba(255,255,255,0.38)"
        />

        {isTwelve ? (
          <g>
            <circle cx="22" cy="20" r="3.4" fill="#fffbeb" opacity="0.88" />
            <circle cx="78" cy="20" r="3.4" fill="#fffbeb" opacity="0.88" />
            <circle cx="22" cy="73" r="3.4" fill="#78350f" opacity="0.32" />
            <circle cx="78" cy="73" r="3.4" fill="#78350f" opacity="0.32" />
            <text
              x="50"
              y="48"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="49"
              fontWeight="900"
              fill="#451a03"
              stroke="#fef9c3"
              strokeWidth="1.8"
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
                r="21"
                fill="rgba(220,38,38,0.12)"
                stroke="rgba(220,38,38,0.4)"
                strokeWidth="2"
              />
            )}
            {pips.map(([px, py], i) => (
              <g key={i}>
                <circle
                  cx={px}
                  cy={py}
                  r={isOne ? 13.5 : 10.6}
                  fill={isOne ? 'url(#pipRed)' : 'url(#pipDark)'}
                />
                <ellipse
                  cx={px - (isOne ? 3.2 : 2.5)}
                  cy={py - (isOne ? 3.2 : 2.5)}
                  rx={isOne ? 4 : 3}
                  ry={isOne ? 2.5 : 1.9}
                  transform={`rotate(-28 ${px - 2.5} ${py - 2.5})`}
                  fill="rgba(255,255,255,0.48)"
                />
              </g>
            ))}
          </g>
        ) : (
          <text
            x="50"
            y="48"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="44"
            fontWeight="900"
            fill="#1e293b"
            style={{ fontFamily: 'Fredoka, sans-serif' }}
          >
            {face}
          </text>
        )}
      </svg>

      <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/50 bg-[#0c1a2c] px-2.5 py-0 text-[10px] font-extrabold tracking-wide text-amber-200 shadow">
        1–5 · 12
      </span>
    </motion.button>
  );
}
