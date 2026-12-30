import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Users } from 'lucide-react';
import { type GameMode } from '@team-ludo-6/shared';
import { restApi } from '../lib/api';
import { useGameStore } from '../store/useGameStore';

export function CreateRoomPage() {
  const navigate = useNavigate();
  const { displayName, avatar, setProfile, setSession, setRoom } = useGameStore();
  const [name, setName] = useState(displayName);
  const [mode, setMode] = useState<GameMode>('6p');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setErr('Please enter your player name.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      setProfile(clean, avatar);
      const res = await restApi.createRoom(clean, avatar, mode);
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
      <form onSubmit={handleCreate} className="gaming-card w-full max-w-lg rounded-3xl p-6 sm:p-8">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-indigo-200 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <h1 className="font-display text-3xl font-bold text-white">Create Private Room</h1>
        <p className="mt-1 text-xs text-indigo-200/80">
          You’ll be the Host with a unique 6-character code &amp; invite link.
        </p>

        <div className="mt-5">
          <label htmlFor="create-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-violet-200">
            Your Name
          </label>
          <input
            id="create-name"
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            className="w-full rounded-2xl border border-violet-300/30 bg-black/35 px-4 py-3 text-sm font-bold text-white placeholder-slate-400 outline-none focus:border-amber-300"
          />
        </div>

        <div className="mt-5">
          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-violet-200">
            Select Game Mode
          </span>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['4p', '6p'] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-amber-300 bg-amber-300/15 shadow-lg'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-bold text-white">
                      {m === '4p' ? 'Indian Thayam' : 'Team Ludo 6'}
                    </span>
                    <Users className={`h-4 w-4 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                  </div>
                  <p className="mt-1 text-xs font-bold text-indigo-100">
                    {m === '4p' ? '4P · 2v2 · Traditional Cross Board' : '6P · 2v2v2 · Hexagonal Board'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    {m === '4p'
                      ? '2× Thayakattai dice (1–6, 12) · Capture to enter inner path'
                      : 'Custom die (1–5, 12) · 78 shared squares'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {err && (
          <p className="mt-4 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-100">
            {err}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="gaming-btn-gold mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold transition disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
          {busy ? 'Creating Room…' : 'Create Private Room'}
        </button>
      </form>
    </div>
  );
}
