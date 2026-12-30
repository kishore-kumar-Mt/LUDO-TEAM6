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

  const secLeft =
    game.turnDeadlineAt !== null ? Math.max(0, Math.ceil((game.turnDeadlineAt - nowMs) / 1000)) : null;

  const unread = drawerOpen ? 0 : Math.max(0, messages.length - readCount);

  let statusLine = '';
  if (canRoll) statusLine = 'Your turn! Roll the D12 (Space).';
  else if (canMove) statusLine = `Tap a glowing token to move (${game.legalMoves.length} options).`;
  else if (game.phase === 'auto_moving') statusLine = 'Auto-moving only legal token…';
  else if (game.phase === 'passing') statusLine = game.lastEvent?.message ?? 'No legal moves — passing turn…';
  else statusLine = `${activeSeat?.player?.displayName ?? 'Player'} is playing…`;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-violet-300/15 bg-[#0b0e23]/90 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-lg font-bold text-white">
            TEAM LUDO <span className="text-amber-300">6</span>
          </span>
          <span className="rounded-lg border border-violet-300/25 bg-violet-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
            {room.code}
          </span>
          <span className="hidden text-[11px] font-semibold text-indigo-200/80 sm:inline">
            {MODE_CONFIGS[room.mode].shortLabel} · Turn #{game.turnNumber}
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

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-3 px-2 py-2.5 sm:px-4 lg:grid-cols-[270px_minmax(0,1fr)_290px]">
        {/* Left: Team Standings & Player Panel */}
        <aside className="order-2 flex flex-col gap-2.5 lg:order-1">
          <div className="gaming-card rounded-2xl p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-violet-200">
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
                      className="h-full rounded-full bg-gradient-to-r from-violet-400 via-cyan-400 to-amber-300 transition-all duration-500"
                      style={{ width: `${Math.max(4, st.progressPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="gaming-card rounded-2xl p-2.5">
            <div className="mb-2 hidden px-1 text-[10px] font-bold uppercase tracking-widest text-violet-200 lg:block">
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
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                      isTurn
                        ? 'border-amber-300 bg-amber-300/15 shadow-[0_0_18px_rgba(251,191,36,0.2)]'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm shadow"
                        style={{ background: `linear-gradient(145deg, ${pal.bright}, ${pal.dark})` }}
                      >
                        {p?.avatar ?? '•'}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#141033] ${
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
                          secLeft <= 7 ? 'bg-rose-500/35 text-rose-100' : 'bg-amber-300/25 text-amber-100'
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
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center: Live Event Banner + Board + D12 Control Dock */}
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
                      : 'border-violet-300/25 bg-[#181340]/90 text-indigo-50'
                }`}
              >
                {game.lastEvent.message}
              </div>
            ) : (
              <span className="text-xs text-indigo-200/80">Roll 1 or 6 on the D12 to leave home!</span>
            )}
          </div>

          <BoardSVG
            game={game}
            seats={room.seats}
            selfPlayerId={selfPlayerId}
            reactions={reactions}
            onTokenClick={onMoveToken}
          />

          {/* D12 Dice & Controls Dock */}
          <div className="gaming-card flex w-full max-w-[720px] flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3.5">
              <D12Die
                value={game.diceValue}
                rollSeq={game.rollSeq}
                color={activeSeat?.color ?? 'coral'}
                canRoll={canRoll}
                size={74}
                onRoll={onRoll}
              />
              <div>
                <div className="flex items-center gap-2">
                  <TeamBadge teamId={activeSeat?.teamId ?? 'A'} compact />
                  <span className="text-sm font-extrabold text-white">
                    {isMyTurn ? 'Your Turn' : `${activeSeat?.player?.displayName ?? 'Player'}’s Turn`}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-indigo-100/85">{statusLine}</p>
                {canRoll && (
                  <button
                    type="button"
                    onClick={onRoll}
                    className="gaming-btn-gold mt-1.5 cursor-pointer rounded-xl px-4 py-1 text-xs font-extrabold transition"
                  >
                    Roll D12
                  </button>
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
