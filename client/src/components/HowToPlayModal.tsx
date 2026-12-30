import { Dices, Shield, Swords, Trophy, Users, X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="gaming-card w-full max-w-lg rounded-3xl p-6 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">How to Play TEAM LUDO 6</h2>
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
          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Dices className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-bold text-white">Custom 6-Face Die (1, 2, 3, 4, 5, 12)</p>
              <p className="mt-0.5 text-slate-300">
                Every turn rolls a server-verified die with faces <strong>1, 2, 3, 4, 5, and 12</strong> (no 6). Roll <strong>1 or 12</strong> to bring a pawn out of home onto your start square (uses the full roll). Any roll moves a pawn already on the board that exact number of steps.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
            <div>
              <p className="text-sm font-bold text-white">2 Teams (4P) or 3 Teams (6P)</p>
              <p className="mt-0.5 text-slate-300">
                Every team has 2 players sitting opposite each other (4 tokens each, <strong>8 tokens per team</strong>). Turn order alternates teams. Teammates can share squares and never capture each other.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Swords className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
            <div>
              <p className="text-sm font-bold text-white">Captures & Extra Turns</p>
              <p className="mt-0.5 text-slate-300">
                Landing on a non-safe square sends <strong>all opponent pawns</strong> there back home and grants <strong>one extra turn</strong>! Nothing else grants an extra turn (not 1, 12, or finishing). No blockades!
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
            <div>
              <p className="text-sm font-bold text-white">Safe Squares & Home Column</p>
              <p className="mt-0.5 text-slate-300">
                Each Start square and Star square (+8 ahead in 4P, +12 ahead in 6P) is safe from captures. Private home columns are owner-only. Exact roll required to finish!
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-yellow-300" />
            <div>
              <p className="text-sm font-bold text-white">Winning</p>
              <p className="mt-0.5 text-slate-300">
                The first team to finish all <strong>8 pawns</strong> wins immediately! If a player fails to roll or move within <strong>20 seconds</strong>, the server rolls/moves automatically. Single legal moves also auto-play after a brief pause.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
