import { useEffect, useState } from 'react';
import { History, Trophy, X } from 'lucide-react';
import type { MatchHistoryRecord } from '@team-ludo-6/shared';
import { restApi } from '../lib/api';
import { TeamBadge } from './TeamBadge';

interface MatchHistoryModalProps {
  onClose: () => void;
}

export function MatchHistoryModal({ onClose }: MatchHistoryModalProps) {
  const [matches, setMatches] = useState<MatchHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    restApi
      .getMatches(25)
      .then((res) => setMatches(res.matches))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="gaming-card flex max-h-[82vh] w-full max-w-2xl flex-col rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
            <History className="h-5 w-5 text-violet-300" />
            Recent Matches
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

        <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
          {loading ? (
            <p className="py-10 text-center text-slate-400">Loading match history…</p>
          ) : matches.length === 0 ? (
            <p className="py-10 text-center text-slate-400">No completed matches yet. Start one with friends!</p>
          ) : (
            matches.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border border-white/10 bg-white/5 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-violet-500/25 px-2 py-0.5 font-mono font-bold text-violet-200">
                      {m.roomCode}
                    </span>
                    <span className="font-bold uppercase text-slate-200">{m.mode}</span>
                    {m.winningTeamId ? (
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="h-3.5 w-3.5 text-amber-300" />
                        <TeamBadge teamId={m.winningTeamId} compact />
                      </span>
                    ) : (
                      <span className="text-slate-400">{m.status.replace(/_/g, ' ')}</span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {m.turnCount} turns · {Math.floor(m.durationSeconds / 60)}m {m.durationSeconds % 60}s ·{' '}
                    {new Date(m.endedAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.players.map((p) => (
                    <span
                      key={p.playerId}
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${
                        p.won
                          ? 'border-amber-300/40 bg-amber-400/15 text-amber-100'
                          : 'border-white/10 bg-black/20 text-slate-300'
                      }`}
                    >
                      {p.avatar} {p.displayName} (Team {p.teamId}) · ⚔{p.captures}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
