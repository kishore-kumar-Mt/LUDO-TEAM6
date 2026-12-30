import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Dices, History, Plus, Users } from 'lucide-react';
import { AVATAR_OPTIONS } from '@team-ludo-6/shared';
import { HowToPlayModal } from '../components/HowToPlayModal';
import { MatchHistoryModal } from '../components/MatchHistoryModal';
import { useGameStore } from '../store/useGameStore';

export function HomePage() {
  const navigate = useNavigate();
  const { displayName, avatar, setProfile, error, setError } = useGameStore();
  const [nameInput, setNameInput] = useState(displayName);
  const [selectedAvatar, setSelectedAvatar] = useState(avatar);
  const [showRules, setShowRules] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const persistProfile = () => {
    const clean = nameInput.trim();
    if (!clean) {
      setError('Please enter your player name first.');
      return false;
    }
    setError(null);
    setProfile(clean, selectedAvatar);
    return true;
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl text-center">
        {/* Emblem */}
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl border border-violet-300/40 bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 shadow-[0_18px_45px_rgba(124,58,237,0.5)]">
          <Dices className="h-10 w-10 text-amber-200" />
        </div>

        <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl">
          TEAM LUDO <span className="text-amber-300">6</span>
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-sm text-indigo-100/80 sm:text-base">
          Real-time multiplayer <strong>Team Ludo</strong> with custom <strong>1–5, 12</strong> dice in private rooms. No account or login required!
        </p>

        {/* Guest Profile Card */}
        <div className="gaming-card mt-8 rounded-3xl p-6 text-left">
          <label
            htmlFor="home-name"
            className="mb-2 block text-xs font-bold uppercase tracking-wider text-violet-200"
          >
            Enter Player Name
          </label>
          <input
            id="home-name"
            type="text"
            maxLength={24}
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Your nickname (e.g. Alex)"
            className="w-full rounded-2xl border border-violet-300/30 bg-black/35 px-4 py-3 text-base font-bold text-white placeholder-slate-400 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/20"
          />

          <div className="mt-4">
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-violet-200">
              Pick Avatar
            </span>
            <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
              {AVATAR_OPTIONS.map((emo) => (
                <button
                  key={emo}
                  type="button"
                  onClick={() => setSelectedAvatar(emo)}
                  className={`flex h-10 w-full cursor-pointer items-center justify-center rounded-xl text-xl transition ${
                    selectedAvatar === emo
                      ? 'scale-105 border-2 border-amber-300 bg-amber-300/20 shadow'
                      : 'border border-white/10 bg-white/5 hover:bg-white/15'
                  }`}
                  aria-label={`Choose avatar ${emo}`}
                >
                  {emo}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="mt-3 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-100">
              {error}
            </p>
          )}

          {/* Primary Actions */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                if (persistProfile()) navigate('/create');
              }}
              className="gaming-btn-gold flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold transition"
            >
              <Plus className="h-5 w-5" />
              Create Room
            </button>
            <button
              type="button"
              onClick={() => {
                if (persistProfile()) navigate('/join');
              }}
              className="gaming-btn-primary flex cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold text-white transition"
            >
              <Users className="h-5 w-5" />
              Join Room
            </button>
          </div>
        </div>

        {/* Secondary Links */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-indigo-100 transition hover:bg-white/15"
          >
            <BookOpen className="h-4 w-4 text-amber-300" />
            How to Play
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-indigo-100 transition hover:bg-white/15"
          >
            <History className="h-4 w-4 text-violet-300" />
            Match History
          </button>
        </div>
      </div>

      {showRules && <HowToPlayModal onClose={() => setShowRules(false)} />}
      {showHistory && <MatchHistoryModal onClose={() => setShowHistory(false)} />}
    </div>
  );
}
