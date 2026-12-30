import { TEAMS, type TeamId } from '@team-ludo-6/shared';

interface TeamBadgeProps {
  teamId: TeamId;
  compact?: boolean;
  className?: string;
}

export function TeamBadge({ teamId, compact = false, className = '' }: TeamBadgeProps) {
  const meta = TEAMS[teamId];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold tracking-wide ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs'
      } ${className}`}
      style={{
        backgroundColor: meta.badgeBg,
        color: meta.badgeText,
        borderColor: meta.border,
      }}
      aria-label={meta.label}
    >
      <span aria-hidden="true">{meta.symbol}</span>
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
