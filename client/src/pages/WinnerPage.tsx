import { Home, RotateCcw, Trash2, Trophy } from 'lucide-react';
import { COLORS, type RoomView, TEAMS } from '@team-ludo-6/shared';
import { Confetti } from '../components/Confetti';
import { TeamBadge } from '../components/TeamBadge';

interface WinnerPageProps {
  room: RoomView;
  selfPlayerId: string;
  onRematch: () => void;
  onCloseRoom: () => void;
  onHome: () => void;
}

export function WinnerPage({ room, selfPlayerId, onRematch, onCloseRoom, onHome }: WinnerPageProps) {
  const game = room.game;
  const isHost = room.hostPlayerId === selfPlayerId;
  const winTeam = game?.winningTeamId ?? null;
  const durationSec = game?.finishedAt
    ? Math.max(0, Math.round((game.finishedAt - game.startedAt) / 1000))
    : 0;

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      {winTeam && <Confetti />}

      <div className="gaming-card relative z-10 w-full max-w-2xl rounded-3xl p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-500 text-[#261600] shadow-[0_14px_38px_rgba(251,191,36,0.45)]">
          <Trophy className="h-10 w-10" />
        </div>

        <h1 className="font-display text-3xl font-bold text-white sm:text-5xl">
          {winTeam ? `${TEAMS[winTeam].label} Wins!` : 'Match Ended'}
        </h1>
        <p className="mt-1.5 text-xs text-indigo-200">
          Room {room.code} · {game?.turnNumber ?? 0} turns · {Math.floor(durationSec / 60)}m {durationSec % 60}s
        </p>

        {/* Team Standings */}
        {game && (
          <div className="mt-6 space-y-2 text-left">
            {game.standings.map((st) => (
              <div
                key={st.teamId}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                  st.won
                    ? 'border-amber-300/60 bg-amber-300/15'
                    : 'border-white/10 bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-lg font-extrabold text-amber-200">
                    {st.rank === 1 ? '🥇' : st.rank === 2 ? '🥈' : '🥉'}
                  </span>
                  <TeamBadge teamId={st.teamId} />
                </div>
                <span className="font-mono text-xs font-bold text-indigo-100">
                  {st.finishedTokens}/{st.totalTokens} tokens finished
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Per-player Stats */}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {room.seats
            .filter((s) => s.player !== null)
            .map((seat) => {
              const p = seat.player!;
              const stats = game?.seatStats[seat.seatIndex] ?? p.stats;
              const pal = COLORS[seat.color];
              return (
                <div
                  key={seat.seatIndex}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-left text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-sm"
                      style={{ background: pal.primary }}
                    >
                      {p.avatar}
                    </span>
                    <div>
                      <div className="font-bold text-white">{p.displayName}</div>
                      <div className="text-[10px] text-slate-300">
                        Team {seat.teamId} · {stats.tokensFinished}/4 home
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-indigo-100">
                    <div>⚔ {stats.captures} cap</div>
                    <div className="text-slate-400">↺ {stats.extraTurnsEarned} bonus</div>
                  </div>
                </div>
              );
            })}
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onRematch}
                className="gaming-btn-gold inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold transition"
              >
                <RotateCcw className="h-4 w-4" />
                Rematch (Same Teams)
              </button>
              <button
                type="button"
                onClick={onCloseRoom}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-5 py-3 text-sm font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <Trash2 className="h-4 w-4" />
                Close Room
              </button>
            </>
          ) : (
            <div className="rounded-2xl border border-violet-300/20 bg-white/5 px-5 py-3 text-xs text-indigo-200">
              Waiting for the host to start a rematch…
            </div>
          )}
          <button
            type="button"
            onClick={onHome}
            className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20"
          >
            <Home className="h-4 w-4" />
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
