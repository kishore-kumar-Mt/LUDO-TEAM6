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
      {/* Slim Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-amber-300/15 bg-[#081322]/92 px-3 py-1.5 backdrop-blur-md sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-base font-bold text-amber-50 sm:text-lg">
            {room.mode === '4p' ? (
              <>
                INDIAN <span className="text-amber-300">THAYAM</span>
              </>
            ) : (
              <>
                TEAM LUDO <span className="text-amber-300">6</span>
              </>
            )}
          </span>
          <span className="rounded-lg border border-amber-300/30 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
            {room.code}
          </span>
          <span className="hidden text-[11px] font-semibold text-slate-300 sm:inline">
            {MODE_CONFIGS[room.mode].shortLabel} · Turn #{game.turnNumber} ·{' '}
            {room.mode === '4p' ? '2× Thayakattai · Bonus: 1,5,6,12' : 'Die: 1–5, 12 · 1 = Extra Turn'}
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
            className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-amber-100 hover:bg-white/15"
            aria-label="Open chat"
            title="Chat"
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

      {/* Full-Width Maximized Board Layout (NO Team Progress & NO Room Chat sidebar!) */}
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col items-center justify-between gap-2 px-2 py-2 sm:px-4">
        {/* Compact Horizontal Players Strip */}
        <div className="flex w-full flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {room.seats.map((seat) => {
            const p = seat.player;
            const pal = COLORS[seat.color];
            const isTurn = game.turnSeat === seat.seatIndex;
            const isRollingTurn = isTurn && game.phase === 'rolling';
            const finished = isSeatFinished(game, seat.seatIndex);
            const stats = game.seatStats[seat.seatIndex];

            return (
              <div
                key={seat.seatIndex}
                style={
                  isTurn
                    ? ({
                        borderColor: pal.bright,
                        '--blink-color': pal.bright,
                        '--blink-glow': pal.bright,
                        '--blink-bg': `${pal.primary}66`,
                      } as React.CSSProperties)
                    : undefined
                }
                className={`overflow-hidden rounded-xl border transition ${
                  isRollingTurn
                    ? 'player-roll-blink'
                    : isTurn
                      ? 'bg-white/10 shadow-[0_0_14px_rgba(255,255,255,0.16)]'
                      : 'border-white/12 bg-[#0d1c2e]/85'
                }`}
              >
                <div className="flex items-center gap-2 px-2.5 py-1">
                  <div
                    className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/25 text-xs shadow"
                    style={{ background: `linear-gradient(145deg, ${pal.bright}, ${pal.dark})` }}
                  >
                    {p?.avatar ?? '•'}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#0b1829] ${
                        p?.isConnected ? 'bg-emerald-400' : p?.isAutoPlay ? 'bg-sky-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="max-w-[92px] truncate text-xs font-bold text-white sm:max-w-[120px]">
                      {p?.displayName ?? `${seat.teamId}${seat.teamSlot}`}
                      {p?.playerId === selfPlayerId ? ' (You)' : ''}
                    </span>
                    {p?.isHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                    <span className="text-[10px] font-semibold text-slate-300">
                      {finished ? 'Done' : `${stats?.tokensFinished ?? 0}/4`}
                    </span>
                    {room.mode === '4p' && !finished && (
                      <span
                        title={
                          (stats?.captures ?? 0) >= 1
                            ? 'Inner path unlocked (1+ capture)'
                            : 'Capture 1 opponent to unlock inner path'
                        }
                        className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                          (stats?.captures ?? 0) >= 1
                            ? 'bg-emerald-500/25 text-emerald-200'
                            : 'bg-slate-600/40 text-slate-300'
                        }`}
                      >
                        {(stats?.captures ?? 0) >= 1 ? '🔓' : '🔒'}
                      </span>
                    )}
                    {isTurn && secLeft !== null && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                          secLeft <= 5
                            ? 'animate-pulse bg-rose-500/45 text-rose-100'
                            : secLeft <= 10
                              ? 'bg-amber-400/35 text-amber-100'
                              : 'bg-emerald-500/30 text-emerald-100'
                        }`}
                      >
                        {secLeft}s
                      </span>
                    )}
                  </div>
                </div>
                {isTurn && secLeft !== null && (
                  <div className="h-0.5 w-full bg-black/35">
                    <div
                      className={`h-full transition-[width] duration-200 ease-linear ${
                        secLeft <= 5 ? 'bg-rose-400' : secLeft <= 10 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Error / Live Action Pill */}
        {error ? (
          <div className="rounded-xl border border-rose-400/40 bg-rose-950/75 px-3 py-1 text-xs font-semibold text-rose-100">
            {error}
          </div>
        ) : game.lastEvent ? (
          <div
            key={game.lastEvent.seq}
            className={`rounded-full border px-3.5 py-0.5 text-[11px] font-bold shadow ${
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
          <span className="text-center text-[11px] font-medium text-amber-100/85">
            {room.mode === '4p' ? (
              <>
                Enter coins with <strong>1 (Thayam) or 5</strong> · Bonus:{' '}
                <strong>1, 5, 6, 12</strong> &amp; capture · Capture 1 to enter inner path!
              </>
            ) : (
              <>
                Roll <strong>1</strong> or <strong>12</strong> to leave home · Rolling <strong>1</strong> gives an extra turn!
              </>
            )}
          </span>
        )}

        {/* HUGE Centered Board */}
        <div className="flex w-full flex-1 items-center justify-center">
          <BoardSVG
            game={game}
            seats={room.seats}
            selfPlayerId={selfPlayerId}
            reactions={reactions}
            onTokenClick={onMoveToken}
          />
        </div>

        {/* Sleek Compact Dice & Controls Dock */}
        <div className="gaming-card w-full max-w-[820px] overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex items-center gap-3.5">
              <D12Die
                value={game.diceValue}
                rollSeq={game.rollSeq}
                color={activeSeat?.color ?? 'coral'}
                canRoll={canRoll}
                size={96}
                thayaMode={game.mode === '4p'}
                thayaDice={game.thayaDice ?? null}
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
                    className="gaming-btn-gold mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-1 text-xs font-extrabold tracking-wide transition"
                  >
                    ROLL DICE <span className="opacity-70">(Space)</span>
                  </button>
                )}

                {canMove && game.legalMoves.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {game.legalMoves.map((mv) => (
                      <button
                        key={mv.tokenId}
                        type="button"
                        onClick={() => onMoveToken(mv.tokenId)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold transition hover:scale-105 ${
                          mv.isCapture
                            ? 'border-rose-300 bg-rose-500/30 text-rose-100'
                            : mv.isFinish
                              ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
                              : 'border-amber-300/60 bg-amber-400/20 text-amber-100'
                        }`}
                      >
                        {mv.isCapture ? '⚔ ' : mv.isFinish ? '★ ' : mv.isOuterWrap ? '↺ ' : ''}
                        Pawn {mv.tokenIndex + 1}
                        {mv.isOuterWrap ? ' (outer)' : ''}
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
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-base transition hover:scale-110 hover:bg-white/15"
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
      </main>

      {/* Optional Slide-Over Chat Drawer (only shown when player clicks the header chat icon) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end bg-black/65 backdrop-blur-sm sm:items-stretch"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="gaming-card flex h-[70vh] w-full flex-col rounded-t-3xl p-4 sm:h-full sm:max-w-sm sm:rounded-none sm:rounded-l-3xl"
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
