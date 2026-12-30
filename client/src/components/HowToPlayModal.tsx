import { Dices, Lock, Shield, Swords, Trophy, Users, X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

const THAYAM_DICE_TABLE: [number, number, string][] = [
  [0, 1, '1 – Thayam'],
  [1, 1, '2'],
  [0, 2, '2'],
  [0, 3, '3'],
  [1, 2, '3'],
  [1, 3, '4'],
  [2, 2, '4'],
  [2, 3, '5'],
  [3, 3, '6'],
  [0, 0, '12'],
];

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="gaming-card max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">
            Indian Thayam (4P) &amp; Team Ludo 6 (6P)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-200">
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3">
            <div className="flex items-center gap-2">
              <Dices className="h-5 w-5 shrink-0 text-amber-300" />
              <p className="text-sm font-bold text-amber-100">
                Indian Thayam (4P Cross Board) — 2× Thayakattai Dice
              </p>
            </div>
            <p className="mt-1 text-slate-200">
              Traditional Tamil Nadu board game! Roll two <strong>Thayakattai</strong> dice (0–3 each) and add them. Double zero (<strong>0 + 0</strong>) counts as <strong>12</strong>.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-5">
              {THAYAM_DICE_TABLE.map(([d1, d2, label]) => (
                <div
                  key={`${d1}-${d2}`}
                  className={`rounded-lg border px-2 py-1 text-center font-mono text-[10px] font-bold ${
                    label.includes('Thayam') || label === '5' || label === '6' || label === '12'
                      ? 'border-amber-300/50 bg-amber-300/15 text-amber-100'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {d1}+{d2} = {label}
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-cyan-300" />
            <div>
              <p className="text-sm font-bold text-white">Coin Entry Rules (Indian Thayam)</p>
              <p className="mt-0.5 text-slate-300">
                Your <strong>first coin</strong> can enter only on <strong>1 (Thayam)</strong>. After you’ve entered once (even if captured back home later), rolling <strong>1 or 5</strong> lets you enter coins onto the board.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Swords className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
            <div>
              <p className="text-sm font-bold text-white">Bonus Turns &amp; Capturing</p>
              <p className="mt-0.5 text-slate-300">
                In <strong>Indian Thayam (4P)</strong>, rolling <strong>1, 5, 6, or 12</strong> OR capturing an opponent grants <strong>1 extra turn</strong>! Captured coins return Home. (In 6P Team Ludo 6: custom die 1, 2, 3, 4, 5, 12 — enter on 1 or 12, extra turn on 1 or capture.)
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-bold text-white">Strict Inner Path (Indian Thayam)</p>
              <p className="mt-0.5 text-slate-300">
                A player must <strong>capture at least 1 opponent coin</strong> before entering their inner Home path. Until then (🔒), coins continue looping along the outer track. Once unlocked (🔓), coins enter the inner path and need an <strong>exact roll</strong> to finish Home.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
            <div>
              <p className="text-sm font-bold text-white">X Safe Places</p>
              <p className="mt-0.5 text-slate-300">
                Squares marked with an <strong>X</strong> (or star) are safe — coins standing there cannot be captured. No blockades; teammates never capture each other.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-yellow-300" />
            <div>
              <p className="text-sm font-bold text-white">Winning &amp; 20s Auto-Roll</p>
              <p className="mt-0.5 text-slate-300">
                The first team to bring all <strong>8 coins</strong> safely Home wins immediately! If a player fails to roll or move within <strong>20 seconds</strong>, the server automatically rolls/moves.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
