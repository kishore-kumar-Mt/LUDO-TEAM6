import { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Crown,
  Lock,
  LogOut,
  Play,
  Share2,
  Trash2,
  Unlock,
  UserX,
} from 'lucide-react';
import {
  COLORS,
  type ChatChannel,
  type ChatMessage,
  type GameMode,
  MODE_CONFIGS,
  type RoomSeat,
  type RoomView,
  type TeamId,
} from '@team-ludo-6/shared';
import { ChatDrawer } from '../components/ChatDrawer';
import { TeamBadge } from '../components/TeamBadge';

interface LobbyPageProps {
  room: RoomView;
  selfPlayerId: string;
  messages: ChatMessage[];
  error: string | null;
  onSetMode: (mode: GameMode) => void;
  onSetSelfSelect: (enabled: boolean) => void;
  onToggleSlot: (seatIndex: number, isOpen: boolean) => void;
  onMovePlayer: (targetPlayerId: string, toSeatIndex: number) => void;
  onSwapPlayers: (seatA: number, seatB: number) => void;
  onRemovePlayer: (targetPlayerId: string) => void;
  onSetReady: (isReady: boolean) => void;
  onStartGame: () => void;
  onCloseRoom: () => void;
  onLeave: () => void;
  onSendMessage: (channel: ChatChannel, body: string) => void;
  onSendReaction: (emoji: string) => void;
}

export function LobbyPage({
  room,
  selfPlayerId,
  messages,
  error,
  onSetMode,
  onSetSelfSelect,
  onToggleSlot,
  onMovePlayer,
  onSwapPlayers,
  onRemovePlayer,
  onSetReady,
  onStartGame,
  onCloseRoom,
  onLeave,
  onSendMessage,
  onSendReaction,
}: LobbyPageProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [swapSource, setSwapSource] = useState<number | null>(null);

  const isHost = room.hostPlayerId === selfPlayerId;
  const selfSeat = room.seats.find((s) => s.player?.playerId === selfPlayerId);
  const cfg = MODE_CONFIGS[room.mode];
  const filledCount = room.seats.filter((s) => s.player !== null).length;
  const allReady = filledCount === cfg.numSeats && room.seats.every((s) => s.player?.isReady);
  const teamIds = [...new Set(cfg.teamOrder)] as TeamId[];

  const inviteUrl = `${window.location.origin}/join/${room.code}`;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const shareInvite = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Join TEAM LUDO 6 — Room ${room.code}`,
          text: `Join my private D12 Team Ludo room (${room.code})!`,
          url: inviteUrl,
        });
      } else {
        await navigator.clipboard.writeText(inviteUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const renderSeat = (seat: RoomSeat) => {
    const pal = COLORS[seat.color];
    const p = seat.player;
    const isMe = p?.playerId === selfPlayerId;
    const isSwapSelected = swapSource === seat.seatIndex;
    const canSelfMoveHere = !isHost && room.selfSelectTeams && !p && seat.isOpen && !!selfSeat;

    return (
      <div
        key={seat.seatIndex}
        className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition ${
          isSwapSelected
            ? 'border-amber-300 bg-amber-400/20'
            : p
              ? isMe
                ? 'border-violet-300/60 bg-violet-500/15'
                : 'border-white/12 bg-white/5'
              : seat.isOpen
                ? 'border-dashed border-white/20 bg-black/25'
                : 'border-rose-400/20 bg-rose-950/20 opacity-65'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold shadow"
            style={{
              background: p
                ? `linear-gradient(145deg, ${pal.bright}, ${pal.dark})`
                : 'rgba(255,255,255,0.06)',
              border: `2px solid ${p ? pal.bright : pal.primary}`,
            }}
          >
            {p ? p.avatar : seat.isOpen ? seat.teamSlot : '✕'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-white">
                {p ? p.displayName : seat.isOpen ? 'Open Slot' : 'Closed Slot'}
              </span>
              {p?.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
              {p?.isReady && (
                <span className="rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  READY
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-300">
              <span className="font-semibold" style={{ color: pal.bright }}>
                {seat.teamId}
                {seat.teamSlot} · {pal.name}
              </span>
              {p && (
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      p.isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {p.isConnected ? (isMe ? 'You' : 'Online') : 'Disconnected'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {canSelfMoveHere && (
            <button
              type="button"
              onClick={() => onMovePlayer(selfPlayerId, seat.seatIndex)}
              className="cursor-pointer rounded-xl bg-violet-500/30 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-violet-500/50"
            >
              Join Slot
            </button>
          )}

          {isHost && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (swapSource === null) setSwapSource(seat.seatIndex);
                  else if (swapSource === seat.seatIndex) setSwapSource(null);
                  else {
                    onSwapPlayers(swapSource, seat.seatIndex);
                    setSwapSource(null);
                  }
                }}
                title={swapSource === null ? 'Select seat to swap/move' : 'Swap with selected seat'}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border text-xs transition ${
                  isSwapSelected
                    ? 'border-amber-300 bg-amber-300 text-black'
                    : 'border-white/15 bg-white/5 text-indigo-100 hover:bg-white/15'
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>

              {!p && (
                <button
                  type="button"
                  onClick={() => onToggleSlot(seat.seatIndex, !seat.isOpen)}
                  title={seat.isOpen ? 'Close empty slot' : 'Open slot'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
                >
                  {seat.isOpen ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
              )}

              {p && !isMe && (
                <button
                  type="button"
                  onClick={() => onRemovePlayer(p.playerId)}
                  title="Remove player"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30"
                >
                  <UserX className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5">
      {/* Top Bar */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            TEAM LUDO <span className="text-amber-300">6</span> Lobby
          </h1>
          <p className="text-xs text-indigo-200/80">{cfg.label} · {filledCount}/{cfg.numSeats} players seated</p>
        </div>
        <div className="flex items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={onCloseRoom}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Close Room
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/15"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave
          </button>
        </div>
      </header>

      {/* Invite Banner */}
      <div className="gaming-card mb-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-4 sm:px-6">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200">
            Room Code
          </span>
          <div className="mt-0.5 font-mono text-3xl font-extrabold tracking-[0.26em] text-amber-300">
            {room.code}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-300/35 bg-violet-500/20 px-4 py-2.5 text-xs font-bold text-white hover:bg-violet-500/35"
          >
            {copiedCode ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
            {copiedCode ? 'Copied!' : 'Copy Code'}
          </button>
          <button
            type="button"
            onClick={shareInvite}
            className="gaming-btn-gold inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition"
          >
            {copiedLink ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
            {copiedLink ? 'Invite Link Copied!' : 'Share Invite'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-2xl border border-rose-400/40 bg-rose-950/65 px-4 py-2.5 text-xs font-semibold text-rose-100">
          {error}
        </div>
      )}

      {swapSource !== null && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-300/40 bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-100">
          <span>Click any other seat’s swap button to swap with Seat {swapSource + 1}.</span>
          <button type="button" onClick={() => setSwapSource(null)} className="cursor-pointer underline">
            Cancel
          </button>
        </div>
      )}

      <div className="grid flex-1 gap-5 lg:grid-cols-[1.5fr_0.95fr]">
        {/* Teams & Host Controls */}
        <section className="gaming-card flex flex-col rounded-3xl p-5">
          {isHost && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex gap-1.5">
                {(['4p', '6p'] as GameMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetMode(m)}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      room.mode === m
                        ? 'border-amber-300 bg-amber-300/20 text-amber-100'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {MODE_CONFIGS[m].shortLabel}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSetSelfSelect(!room.selfSelectTeams)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-indigo-100 hover:bg-white/10"
              >
                <span className={`h-2.5 w-2.5 rounded-full ${room.selfSelectTeams ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                Player Team Select: {room.selfSelectTeams ? 'ON' : 'OFF'}
              </button>
            </div>
          )}

          <div className="space-y-4">
            {teamIds.map((tid) => (
              <div key={tid}>
                <div className="mb-2">
                  <TeamBadge teamId={tid} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {room.seats.filter((s) => s.teamId === tid).map(renderSeat)}
                </div>
              </div>
            ))}
          </div>

          {/* Ready & Start */}
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
            {selfSeat?.player && (
              <button
                type="button"
                onClick={() => onSetReady(!selfSeat.player!.isReady)}
                className={`flex-1 cursor-pointer rounded-2xl px-5 py-3.5 text-sm font-extrabold transition ${
                  selfSeat.player.isReady
                    ? 'border border-emerald-400/50 bg-emerald-500/25 text-emerald-100'
                    : 'gaming-btn-primary text-white'
                }`}
              >
                {selfSeat.player.isReady ? '✓ Ready! (Click to Cancel)' : 'I’m Ready!'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={onStartGame}
                disabled={!allReady}
                className="gaming-btn-gold flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-4 w-4 fill-current" />
                {allReady ? 'Start Match' : `Waiting (${filledCount}/${cfg.numSeats} ready)`}
              </button>
            )}
          </div>
        </section>

        {/* Live Room & Team Chat */}
        <section className="gaming-card h-[440px] rounded-3xl p-4 lg:h-auto lg:min-h-[520px]">
          <ChatDrawer
            messages={messages}
            selfPlayerId={selfPlayerId}
            selfTeamId={selfSeat?.teamId ?? null}
            onSendMessage={onSendMessage}
            onSendReaction={onSendReaction}
          />
        </section>
      </div>
    </div>
  );
}
