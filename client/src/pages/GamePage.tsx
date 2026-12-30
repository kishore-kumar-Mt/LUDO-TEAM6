import { useEffect, useState } from 'react';
import {
  BookOpen,
  Crown,
  LogOut,
  MessageSquare,
  StopCircle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  COLORS,
  type ChatChannel,
  type ChatMessage,
  GAME_TIMERS,
  isSeatFinished,
  MODE_CONFIGS,
  type ReactionEvent,
  REACTION_PRESETS,
  type RoomView,
} from '@team-ludo-6/shared';
import { BoardSVG } from '../components/BoardSVG';
import { ChatDrawer } from '../components/ChatDrawer';
import { D12Die } from '../components/D12Die';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { TeamBadge } from '../components/TeamBadge';

interface GamePageProps {
  room: RoomView;
  selfPlayerId: string;
  connected: boolean;
  muted: boolean;
  messages: ChatMessage[];
  reactions: ReactionEvent[];
  error: string | null;
  onToggleMute: () => void;
  onRoll: () => void;
  onMoveToken: (tokenId: string) => void;
  onSendMessage: (channel: ChatChannel, body: string) => void;
  onSendReaction: (emoji: string) => void;
  onEndMatch: () => void;
  onLeave: () => void;
}

export function GamePage({
  room,
  selfPlayerId,
  connected,
  muted,
  messages,
  reactions,
  error,
  onToggleMute,
  onRoll,
  onMoveToken,
  onSendMessage,
  onSendReaction,
  onEndMatch,
  onLeave,
}: GamePageProps) {
  const game = room.game!;
  const isHost = room.hostPlayerId === selfPlayerId;
  const selfSeat = room.seats.find((s) => s.player?.playerId === selfPlayerId);
  const activeSeat = room.seats[game.turnSeat];
  const isMyTurn = !!selfSeat && selfSeat.seatIndex === game.turnSeat;
  const canRoll = isMyTurn && game.phase === 'rolling';
  const canMove = isMyTurn && game.phase === 'moving';

  const [showRules, setShowRules] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [readCount, setReadCount] = useState(messages.length);

  useEffect(() => {
    if (!game.turnDeadlineAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [game.turnDeadlineAt]);

  useEffect(() => {
    if (drawerOpen) setReadCount(messages.length);
  }, [drawerOpen, messages.length]);

  // Keyboard shortcuts: Space to roll, 1-4 to move legal token
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' && canRoll) {
        e.preventDefault();
        onRoll();
      } else if (canMove && ['1', '2', '3', '4'].includes(e.key)) {
        const mv = game.legalMoves.find((m) => m.tokenIndex === Number(e.key) - 1);
        if (mv) {
          e.preventDefault();
          onMoveToken(mv.tokenId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canRoll, canMove, game.legalMoves, onRoll, onMoveToken]);

  const msLeft = game.turnDeadlineAt !== null ? Math.max(0, game.turnDeadlineAt - nowMs) : null;
  const secLeft = msLeft !== null ? Math.ceil(msLeft / 1000) : null;
  const timerPct = msLeft !== null ? Math.min(100, Math.max(0, (msLeft / GAME_TIMERS.TURN_MS) * 100)) : 0;

  const unread = drawerOpen ? 0 : Math.max(0, messages.length - readCount);

  let statusLine = '';
  if (canRoll) statusLine = `Your turn! Roll now (auto-rolls in ${secLeft ?? GAME_TIMERS.TURN_SECONDS}s).`;
  else if (canMove) statusLine = `Tap a glowing pawn to move (${game.legalMoves.length} options).`;
  else if (game.phase === 'auto_moving') statusLine = 'Auto-moving only legal pawn…';
  else if (game.phase === 'passing') statusLine = game.lastEvent?.message ?? 'No legal moves — passing turn…';
  else
    statusLine = `${activeSeat?.player?.displayName ?? 'Player'} is playing${secLeft !== null ? ` · auto-roll in ${secLeft}s` : '…'}`;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-amber-300/15 bg-[#081322]/90 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-lg font-bold text-amber-50">
            TEAM LUDO <span className="text-amber-300">6</span>
          </span>
          <span className="rounded-lg border border-amber-300/30 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
            {room.code}
          </span>
          <span className="hidden text-[11px] font-semibold text-slate-300 sm:inline">
            {MODE_CONFIGS[room.mode].shortLabel} · Turn #{game.turnNumber} · Die: 1–5, 12
          </span>
          {!connected && (
            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              Reconnecting…
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white lg:hidden"
            aria-label="Open chat"
          >
            <MessageSquare className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                {unread}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-indigo-100 hover:bg-white/15"
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-indigo-100 hover:bg-white/15"
            aria-label="How to play"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onEndMatch}
              title="End match"
              className="hidden cursor-pointer items-center gap-1 rounded-xl border border-amber-300/30 bg-amber-400/15 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25 sm:inline-flex"
            >
              <StopCircle className="h-3.5 w-3.5" />
              End
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            aria-label="Leave room"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1480px] flex-1 gap-3 px-2 py-2.5 sm:px-4 lg:grid-cols-[265px_minmax(0,1fr)_285px]">
        {/* Left: Team Standings & Player Panel */}
        <aside className="order-2 flex flex-col gap-2.5 lg:order-1">
          <div className="gaming-card rounded-2xl p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber-200/90">
              Team Progress
            </div>
            <div className="space-y-2.5">
              {game.standings.map((st) => (
                <div key={st.teamId}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <TeamBadge teamId={st.teamId} compact />
                    <span className="font-mono text-[11px] font-bold text-amber-200">
                      {st.finishedTokens}/{st.totalTokens} home · {st.progressPct}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-500 transition-all duration-500"
                      style={{ width: `${Math.max(4, st.progressPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="gaming-card rounded-2xl p-2.5">
            <div className="mb-2 hidden px-1 text-[10px] font-bold uppercase tracking-widest text-amber-200/90 lg:block">
              Players
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
              {room.seats.map((seat) => {
                const p = seat.player;
                const pal = COLORS[seat.color];
                const isTurn = game.turnSeat === seat.seatIndex;
                const finished = isSeatFinished(game, seat.seatIndex);
                const stats = game.seatStats[seat.seatIndex];

                return (
                  <div
                    key={seat.seatIndex}
                    className={`overflow-hidden rounded-xl border transition ${
                      isTurn
                        ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/25 text-sm shadow"
                          style={{ background: `linear-gradient(145deg, ${pal.bright}, ${pal.dark})` }}
                        >
                          {p?.avatar ?? '•'}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#0b1829] ${
                              p?.isConnected ? 'bg-emerald-400' : p?.isAutoPlay ? 'bg-sky-400' : 'bg-amber-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-xs font-bold text-white">
                              {p?.displayName ?? `${seat.teamId}${seat.teamSlot}`}
                              {p?.playerId === selfPlayerId ? ' (You)' : ''}
                            </span>
                            {p?.isHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                          </div>
                          <div className="text-[10px] text-slate-300">
                            {seat.teamId}{seat.teamSlot} ·{' '}
                            {finished
                              ? 'Finished'
                              : p?.isAutoPlay
                                ? 'Auto-play'
                                : `${stats?.tokensFinished ?? 0}/4 home`}
                          </div>
                        </div>
                      </div>
                      {isTurn && secLeft !== null ? (
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${
                            secLeft <= 5
                              ? 'animate-pulse bg-rose-500/45 text-rose-100'
                              : secLeft <= 10
                                ? 'bg-amber-400/35 text-amber-100'
                                : 'bg-emerald-500/30 text-emerald-100'
                          }`}
                        >
                          {secLeft}s
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-rose-200">
                          {stats?.captures ? `⚔${stats.captures}` : ''}
                        </span>
                      )}
                    </div>
                    {isTurn && secLeft !== null && (
                      <div className="h-1 w-full bg-black/30">
                        <div
                          className={`h-full transition-[width] duration-200 ease-linear ${
                            secLeft <= 5
                              ? 'bg-rose-400'
                              : secLeft <= 10
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                          }`}
                          style={{ width: `${timerPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center: Live Event Banner + Board + Die Control Dock */}
        <section className="order-1 flex flex-col items-center justify-center gap-2 lg:order-2">
          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-3 py-1.5 text-xs font-semibold text-rose-100">
              {error}
            </div>
          )}

          <div className="flex min-h-[32px] items-center justify-center px-2">
            {game.lastEvent ? (
              <div
                key={game.lastEvent.seq}
                className={`rounded-full border px-4 py-1 text-xs font-bold shadow ${
                  game.lastEvent.type === 'capture'
                    ? 'border-rose-400/60 bg-rose-950/90 text-rose-100'
                    : game.lastEvent.type === 'finish'
                      ? 'border-emerald-400/60 bg-emerald-950/90 text-emerald-100'
                      : 'border-amber-300/30 bg-[#0d1f32]/92 text-amber-50'
                }`}
              >
                {game.lastEvent.message}
              </div>
            ) : (
              <span className="text-xs font-medium text-amber-100/85">
                Roll <strong>1</strong> or <strong>12</strong> to bring a pawn out! (Auto-rolls after 20s)
              </span>
            )}
          </div>

          <BoardSVG
            game={game}
            seats={room.seats}
            selfPlayerId={selfPlayerId}
            reactions={reactions}
            onTokenClick={onMoveToken}
          />

          {/* Dice & Controls Dock */}
          <div className="gaming-card w-full max-w-[760px] overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-4">
                <D12Die
                  value={game.diceValue}
                  rollSeq={game.rollSeq}
                  color={activeSeat?.color ?? 'coral'}
                  canRoll={canRoll}
                  size={76}
                  onRoll={onRoll}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <TeamBadge teamId={activeSeat?.teamId ?? 'A'} compact />
                    <span className="text-sm font-extrabold text-white">
                      {isMyTurn ? 'Your Turn' : `${activeSeat?.player?.displayName ?? 'Player'}’s Turn`}
                    </span>
                    {secLeft !== null && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                          secLeft <= 5
                            ? 'animate-pulse bg-rose-500/40 text-rose-100'
                            : 'bg-white/10 text-amber-200'
                        }`}
                      >
                        {secLeft}s
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-200/85">{statusLine}</p>

                  {canRoll && (
                    <button
                      type="button"
                      onClick={onRoll}
                      className="gaming-btn-gold mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-1.5 text-xs font-extrabold tracking-wide transition"
                    >
                      ROLL DICE <span className="opacity-70">(Space)</span>
                    </button>
                  )}

                  {canMove && game.legalMoves.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {game.legalMoves.map((mv) => (
                        <button
                          key={mv.tokenId}
                          type="button"
                          onClick={() => onMoveToken(mv.tokenId)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition hover:scale-105 ${
                            mv.isCapture
                              ? 'border-rose-300 bg-rose-500/30 text-rose-100'
                              : mv.isFinish
                                ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
                                : 'border-amber-300/60 bg-amber-400/20 text-amber-100'
                          }`}
                        >
                          {mv.isCapture ? '⚔ ' : mv.isFinish ? '★ ' : ''}Pawn {mv.tokenIndex + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {REACTION_PRESETS.slice(0, 6).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onSendReaction(em)}
                    aria-label={`React ${em}`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-lg transition hover:scale-110 hover:bg-white/15"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {secLeft !== null && (
              <div className="h-1.5 w-full bg-black/35">
                <div
                  className={`h-full transition-[width] duration-200 ease-linear ${
                    secLeft <= 5
                      ? 'bg-gradient-to-r from-rose-500 to-rose-300'
                      : secLeft <= 10
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-300'
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            )}
          </div>
        </section>

        {/* Right: Desktop Room + Team Chat */}
        <aside className="gaming-card order-3 hidden h-[calc(100vh-80px)] min-h-[480px] flex-col rounded-2xl p-3.5 lg:flex">
          <ChatDrawer
            messages={messages}
            selfPlayerId={selfPlayerId}
            selfTeamId={selfSeat?.teamId ?? null}
            onSendMessage={onSendMessage}
          />
        </aside>
      </main>

      {/* Mobile Chat Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="gaming-card flex h-[70vh] w-full flex-col rounded-t-3xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-base font-bold text-white">Room &amp; Team Chat</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <ChatDrawer
                messages={messages}
                selfPlayerId={selfPlayerId}
                selfTeamId={selfSeat?.teamId ?? null}
                onSendMessage={onSendMessage}
                onSendReaction={onSendReaction}
              />
            </div>
          </div>
        </div>
      )}

      {showRules && <HowToPlayModal onClose={() => setShowRules(false)} />}
    </div>
  );
}
