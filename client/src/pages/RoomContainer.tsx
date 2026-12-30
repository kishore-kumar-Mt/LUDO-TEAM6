import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ChatChannel, GameMode, SocketAck } from '@team-ludo-6/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { newActionId } from '../lib/storage';
import { useGameStore } from '../store/useGameStore';
import { GamePage } from './GamePage';
import { LobbyPage } from './LobbyPage';
import { WinnerPage } from './WinnerPage';

export function RoomContainer() {
  const { code: routeCode } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const {
    session,
    room,
    messages,
    reactions,
    connected,
    muted,
    error,
    setRoom,
    setMessages,
    addMessage,
    addReaction,
    removeReaction,
    setConnected,
    toggleMute,
    setError,
    clearRoom,
  } = useGameStore();

  const [connecting, setConnecting] = useState(true);
  const lastRollRef = useRef(0);
  const lastEventSeqRef = useRef(0);
  const lastTurnRef = useRef<number | null>(null);

  const code = (routeCode ?? session?.roomCode ?? '').toUpperCase();

  // Connect & automatically reconnect using guest sessionToken
  useEffect(() => {
    if (!session || session.roomCode !== code) {
      navigate(`/join/${code}`, { replace: true });
      return;
    }

    const socket = getSocket();

    const doConnect = () => {
      socket.emit(
        'room:connect',
        {
          code: session.roomCode,
          playerId: session.playerId,
          sessionToken: session.sessionToken,
          actionId: newActionId(),
        },
        (res) => {
          setConnecting(false);
          if (res.ok && res.data) {
            setRoom(res.data.room);
            setMessages(res.data.messages);
            setError(null);
          } else if (!res.ok) {
            setError(res.error);
            if (res.code === 'ROOM_NOT_FOUND' || res.code === 'ROOM_CLOSED' || res.code === 'BANNED' || res.code === 'UNAUTHORIZED') {
              clearRoom();
              navigate('/', { replace: true });
            }
          }
        },
      );
    };

    const onConnect = () => {
      setConnected(true);
      doConnect();
    };
    const onDisconnect = () => setConnected(false);
    const onSnapshot = (snap: typeof room) => {
      if (snap) {
        setRoom(snap);
        setError(null);
      }
    };
    const onChat = (msg: (typeof messages)[number]) => {
      addMessage(msg);
      if (msg.kind === 'chat' && msg.senderId !== session.playerId) sound.playChat();
    };
    const onReaction = (rx: (typeof reactions)[number]) => {
      addReaction(rx);
      window.setTimeout(() => removeReaction(rx.id), 2300);
    };
    const onRemoved = (p: { reason: string }) => {
      clearRoom();
      setError(p.reason);
      navigate('/', { replace: true });
    };
    const onClosed = (p: { reason: string }) => {
      clearRoom();
      setError(p.reason);
      navigate('/', { replace: true });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:snapshot', onSnapshot);
    socket.on('chat:message', onChat);
    socket.on('reaction:event', onReaction);
    socket.on('room:removed', onRemoved);
    socket.on('room:closed', onClosed);

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:snapshot', onSnapshot);
      socket.off('chat:message', onChat);
      socket.off('reaction:event', onReaction);
      socket.off('room:removed', onRemoved);
      socket.off('room:closed', onClosed);
    };
  }, [
    code,
    session,
    navigate,
    setRoom,
    setMessages,
    addMessage,
    addReaction,
    removeReaction,
    setConnected,
    setError,
    clearRoom,
  ]);

  // Tactile Web Audio cues synced to authoritative game events
  useEffect(() => {
    const game = room?.game;
    if (!game || !session) {
      lastRollRef.current = 0;
      lastEventSeqRef.current = 0;
      lastTurnRef.current = null;
      return;
    }

    if (game.rollSeq > lastRollRef.current) {
      lastRollRef.current = game.rollSeq;
      sound.playRoll();
    }

    const ev = game.lastEvent;
    if (ev && ev.seq > lastEventSeqRef.current) {
      lastEventSeqRef.current = ev.seq;
      if (ev.type === 'capture') sound.playCapture();
      else if (ev.type === 'finish') sound.playFinish();
      else if (ev.type === 'victory') sound.playWin();
      else if (ev.type === 'move' || ev.type === 'auto_move') {
        if ((ev.fromProgress ?? -1) < 0) sound.playExit();
        else {
          const steps = Math.max(1, Math.min(12, (ev.toProgress ?? 0) - (ev.fromProgress ?? 0)));
          for (let i = 0; i < Math.min(steps, 6); i++) {
            window.setTimeout(() => sound.playHop(i), i * 80);
          }
        }
      }
    }

    const mySeat = room.seats.findIndex((s) => s.player?.playerId === session.playerId);
    if (mySeat !== -1 && game.turnSeat === mySeat && game.phase === 'rolling' && lastTurnRef.current !== game.turnSeat) {
      window.setTimeout(() => sound.playYourTurn(), 160);
    }
    lastTurnRef.current = game.turnSeat;
  }, [room, session]);

  const handleAck = useCallback(
    (res: SocketAck) => {
      if (!res.ok) {
        if (res.code !== 'DUPLICATE_ACTION') setError(res.error);
      } else {
        setError(null);
      }
    },
    [setError],
  );

  const ver = room?.stateVersion ?? 0;

  const actions = {
    setMode: (mode: GameMode) =>
      getSocket().emit('room:set_mode', { code, mode, expectedVersion: ver, actionId: newActionId() }, handleAck),
    setSelfSelect: (enabled: boolean) =>
      getSocket().emit('room:set_self_select', { code, enabled, expectedVersion: ver, actionId: newActionId() }, handleAck),
    toggleSlot: (seatIndex: number, isOpen: boolean) =>
      getSocket().emit('room:toggle_slot', { code, seatIndex, isOpen, expectedVersion: ver, actionId: newActionId() }, handleAck),
    movePlayer: (targetPlayerId: string, toSeatIndex: number) =>
      getSocket().emit('room:move_player', { code, targetPlayerId, toSeatIndex, expectedVersion: ver, actionId: newActionId() }, handleAck),
    swapPlayers: (seatA: number, seatB: number) =>
      getSocket().emit('room:swap_players', { code, seatA, seatB, expectedVersion: ver, actionId: newActionId() }, handleAck),
    removePlayer: (targetPlayerId: string) =>
      getSocket().emit('room:remove_player', { code, targetPlayerId, expectedVersion: ver, actionId: newActionId() }, handleAck),
    setReady: (isReady: boolean) =>
      getSocket().emit('room:set_ready', { code, isReady, expectedVersion: ver, actionId: newActionId() }, handleAck),
    startGame: () =>
      getSocket().emit('game:start', { code, expectedVersion: ver, actionId: newActionId() }, handleAck),
    endMatch: () =>
      getSocket().emit('game:end', { code, expectedVersion: ver, actionId: newActionId() }, handleAck),
    rematch: () =>
      getSocket().emit('game:rematch', { code, expectedVersion: ver, actionId: newActionId() }, handleAck),
    closeRoom: () =>
      getSocket().emit('room:close', { code, expectedVersion: ver, actionId: newActionId() }, handleAck),
    roll: () =>
      getSocket().emit('roll_dice', { code, expectedVersion: ver, actionId: newActionId() }, handleAck),
    moveToken: (tokenId: string) =>
      getSocket().emit('move_token', { code, tokenId, expectedVersion: ver, actionId: newActionId() }, handleAck),
    sendMessage: (channel: ChatChannel, body: string) =>
      getSocket().emit('chat:send', { code, channel, body, actionId: newActionId() }, handleAck),
    sendReaction: (emoji: string) =>
      getSocket().emit('reaction:send', { code, emoji, actionId: newActionId() }, handleAck),
    leave: () => {
      getSocket().emit('room:leave', { code, actionId: newActionId() }, () => {
        clearRoom();
        navigate('/');
      });
    },
  };

  if (connecting || !room || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="gaming-card rounded-3xl px-8 py-6">
          <p className="font-display text-xl font-bold text-white">Connecting to Room {code}…</p>
          <p className="mt-1 text-xs text-indigo-200/80">Restoring your seat and live game state.</p>
        </div>
      </div>
    );
  }

  if (room.status === 'finished') {
    return (
      <WinnerPage
        room={room}
        selfPlayerId={session.playerId}
        onRematch={actions.rematch}
        onCloseRoom={actions.closeRoom}
        onHome={actions.leave}
      />
    );
  }

  if (room.status === 'playing' && room.game) {
    return (
      <GamePage
        room={room}
        selfPlayerId={session.playerId}
        connected={connected}
        muted={muted}
        messages={messages}
        reactions={reactions}
        error={error}
        onToggleMute={toggleMute}
        onRoll={actions.roll}
        onMoveToken={actions.moveToken}
        onSendMessage={actions.sendMessage}
        onSendReaction={actions.sendReaction}
        onEndMatch={actions.endMatch}
        onLeave={actions.leave}
      />
    );
  }

  return (
    <LobbyPage
      room={room}
      selfPlayerId={session.playerId}
      messages={messages}
      error={error}
      onSetMode={actions.setMode}
      onSetSelfSelect={actions.setSelfSelect}
      onToggleSlot={actions.toggleSlot}
      onMovePlayer={actions.movePlayer}
      onSwapPlayers={actions.swapPlayers}
      onRemovePlayer={actions.removePlayer}
      onSetReady={actions.setReady}
      onStartGame={actions.startGame}
      onCloseRoom={actions.closeRoom}
      onLeave={actions.leave}
      onSendMessage={actions.sendMessage}
      onSendReaction={actions.sendReaction}
    />
  );
}
