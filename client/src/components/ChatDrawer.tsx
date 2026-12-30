import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Shield } from 'lucide-react';
import {
  COLORS,
  type ChatChannel,
  type ChatMessage,
  REACTION_PRESETS,
  type TeamId,
} from '@team-ludo-6/shared';

interface ChatDrawerProps {
  messages: ChatMessage[];
  selfPlayerId: string;
  selfTeamId: TeamId | null;
  onSendMessage: (channel: ChatChannel, body: string) => void;
  onSendReaction?: (emoji: string) => void;
}

export function ChatDrawer({
  messages,
  selfPlayerId,
  selfTeamId,
  onSendMessage,
  onSendReaction,
}: ChatDrawerProps) {
  const [channel, setChannel] = useState<ChatChannel>('room');
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const visible = messages.filter((m) =>
    channel === 'team' ? m.channel === 'team' : m.channel === 'room',
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visible.length, channel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendMessage(channel, text);
    setDraft('');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2.5 flex gap-1.5 rounded-xl bg-black/30 p-1">
        <button
          type="button"
          onClick={() => setChannel('room')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
            channel === 'room'
              ? 'bg-violet-500/35 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Room Chat
        </button>
        {selfTeamId && (
          <button
            type="button"
            onClick={() => setChannel('team')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
              channel === 'team'
                ? 'bg-emerald-500/35 text-emerald-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Team {selfTeamId}
          </button>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
        {visible.length === 0 ? (
          <p className="py-8 text-center text-slate-400">
            {channel === 'team'
              ? `Private strategy chat — only Team ${selfTeamId} sees this!`
              : 'Say hello to your friends!'}
          </p>
        ) : (
          visible.map((m) => {
            if (m.kind === 'system') {
              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-violet-300/15 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-100/90"
                >
                  {m.body}
                </div>
              );
            }
            const mine = m.senderId === selfPlayerId;
            const pal = m.senderColor ? COLORS[m.senderColor] : null;
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className="mb-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                  {pal && (
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: pal.primary }}
                    />
                  )}
                  <span className="font-semibold text-slate-300">{mine ? 'You' : m.senderName}</span>
                </div>
                <div
                  className={`max-w-[92%] break-words rounded-2xl px-3 py-1.5 text-xs ${
                    mine
                      ? 'rounded-tr-sm border border-violet-400/40 bg-violet-500/30 text-white'
                      : m.channel === 'team'
                        ? 'rounded-tl-sm border border-emerald-400/30 bg-emerald-500/20 text-emerald-50'
                        : 'rounded-tl-sm border border-white/10 bg-white/10 text-slate-100'
                  }`}
                >
                  {m.body}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {onSendReaction && (
        <div className="mt-2 flex flex-wrap gap-1 border-t border-white/10 pt-2">
          {REACTION_PRESETS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => onSendReaction(em)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white/5 text-base transition hover:scale-110 hover:bg-white/15"
              aria-label={`React with ${em}`}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-2">
        <input
          type="text"
          maxLength={280}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={channel === 'team' ? `Message Team ${selfTeamId}…` : 'Message room…'}
          className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send message"
          className="gaming-btn-primary flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-white transition disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
