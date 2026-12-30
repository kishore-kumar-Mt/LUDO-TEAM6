import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { MODE_CONFIGS, type RoomPreview } from '@team-ludo-6/shared';
import { restApi } from '../lib/api';
import { useGameStore } from '../store/useGameStore';

export function JoinRoomPage() {
  const { code: paramCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const { displayName, avatar, setProfile, setSession, setRoom } = useGameStore();

  const [name, setName] = useState(displayName);
  const [code, setCode] = useState((paramCode ?? '').toUpperCase().slice(0, 6));
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 6) {
      setPreview(null);
      setNotFound(false);
      return;
    }
    let cancelled = false;
    restApi
      .previewRoom(clean)
      .then((res) => {
        if (!cancelled) {
          setPreview(res.room);
          setNotFound(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null);
          setNotFound(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanName) {
      setErr('Please enter your player name.');
      return;
    }
    if (cleanCode.length !== 6) {
      setErr('Enter a valid 6-character room code.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      setProfile(cleanName, avatar);
      const res = await restApi.joinRoom(cleanCode, cleanName, avatar);
      setSession(res.session);
      setRoom(res.room);
      navigate(`/room/${res.room.code}`);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form onSubmit={handleJoin} className="gaming-card w-full max-w-lg rounded-3xl p-6 sm:p-8">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-indigo-200 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <h1 className="font-display text-3xl font-bold text-white">Join Private Room</h1>
        <p className="mt-1 text-xs text-indigo-200/80">
          Enter your name and the 6-character room code shared by your host.
        </p>

        <div className="mt-5">
          <label htmlFor="join-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-violet-200">
            Your Name
          </label>
          <input
            id="join-name"
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            className="w-full rounded-2xl border border-violet-300/30 bg-black/35 px-4 py-3 text-sm font-bold text-white placeholder-slate-400 outline-none focus:border-cyan-400"
          />
        </div>

        <div className="mt-4">
          <label htmlFor="join-code" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-violet-200">
            Room Code
          </label>
          <input
            id="join-code"
            type="text"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="ABC234"
            className="w-full rounded-2xl border border-violet-300/30 bg-black/40 px-4 py-3.5 text-center font-mono text-2xl font-extrabold tracking-[0.28em] text-amber-300 placeholder-slate-500 outline-none focus:border-cyan-400"
          />
        </div>

        {preview && (
          <div className="mt-3 rounded-2xl border border-emerald-400/35 bg-emerald-950/50 px-4 py-3 text-xs text-emerald-100">
            <div className="flex items-center justify-between font-bold">
              <span>Room {preview.code} Ready</span>
              <span className="uppercase">{preview.status}</span>
            </div>
            <p className="mt-0.5 text-emerald-200/85">
              {MODE_CONFIGS[preview.mode].label} · {preview.playerCount}/{preview.maxPlayers} players
              {preview.openSlotCount === 0 ? ' (FULL)' : ''}
            </p>
          </div>
        )}

        {notFound && (
          <p className="mt-3 text-xs font-semibold text-rose-300">
            No active room found with code “{code}”.
          </p>
        )}

        {err && (
          <p className="mt-3 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-100">
            {err}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="gaming-btn-primary mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold text-white transition disabled:opacity-45"
        >
          {busy ? 'Joining…' : 'Join Room'}
          <ArrowRight className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
