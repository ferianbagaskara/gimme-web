import { getBacklogStatusLabel, getMyRatingLabel, getPlayPriorityLabel } from '../lib/i18n';
import type { BacklogStatus, Language, MyRating, PlayPriority } from '../types/game';

export const STATUS_DOT_COLOR: Record<BacklogStatus, string> = {
  Completed: 'bg-tier-a',
  Playing: 'bg-tier-s',
  'Not Started': 'bg-tier-b',
  'On Hold': 'bg-tier-c',
  'Replay Later': 'bg-coral',
  Abandoned: 'bg-tier-d',
  'N/A — Software': 'bg-muted',
};

function priorityClass(priority: PlayPriority): string {
  switch (priority) {
    case 'S — Must Play':
      return 'bg-tier-s text-ink-fixed';
    case 'A — Highly Interested':
      return 'bg-tier-a text-ink-fixed';
    case 'B — Worth Playing':
      return 'bg-tier-b text-ink-fixed';
    case 'C — Low Priority':
      return 'bg-tier-c text-ink-fixed';
    case 'D — Optional':
      return 'bg-tier-d text-ink-fixed';
    case 'N/A — Software':
      return 'bg-subtle text-muted';
    case '':
    default:
      return 'border border-dashed border-hairline bg-transparent text-muted';
  }
}

function ratingClass(rating: MyRating): string {
  switch (rating) {
    case 'S — Best':
      return 'bg-tier-s text-ink-fixed';
    case 'A — Great':
      return 'bg-tier-a text-ink-fixed';
    case 'B — Good':
      return 'bg-tier-b text-ink-fixed';
    case 'C — Bad':
      return 'bg-tier-c text-ink-fixed';
    case 'D — Trash':
      return 'bg-tier-d text-ink-fixed';
    case 'N/A — Software':
    case 'N/A — Not Started':
    default:
      return 'bg-subtle text-muted';
  }
}

function shortPriorityText(priority: PlayPriority, lang: Language): string {
  if (priority === '') return '—';
  if (priority === 'N/A — Software') return 'N/A';
  const letter = priority.charAt(0);
  if (['S', 'A', 'B', 'C', 'D'].includes(letter)) return letter;
  return getPlayPriorityLabel(priority, lang);
}

function shortRatingText(rating: MyRating, lang: Language): string {
  if (rating === 'N/A — Software' || rating === 'N/A — Not Started') return 'N/A';
  const letter = rating.charAt(0);
  if (['S', 'A', 'B', 'C', 'D'].includes(letter)) return letter;
  return getMyRatingLabel(rating, lang);
}

export interface PriorityBadgeProps {
  priority: PlayPriority;
  lang: Language;
  compact?: boolean;
}

export function PriorityBadge({ priority, lang, compact = false }: PriorityBadgeProps) {
  const fullLabel = getPlayPriorityLabel(priority, lang);
  const text = compact ? shortPriorityText(priority, lang) : fullLabel;

  return (
    <span
      title={fullLabel}
      className={`inline-flex items-center whitespace-nowrap rounded-full text-xs font-semibold ${
        compact ? 'h-6 min-w-6 justify-center px-2' : 'px-2.5 py-0.5'
      } ${priorityClass(priority)}`}
    >
      {text}
    </span>
  );
}

export interface RatingBadgeProps {
  rating: MyRating;
  lang: Language;
  compact?: boolean;
}

export function RatingBadge({ rating, lang, compact = false }: RatingBadgeProps) {
  const fullLabel = getMyRatingLabel(rating, lang);
  const text = compact ? shortRatingText(rating, lang) : fullLabel;

  return (
    <span
      title={fullLabel}
      className={`inline-flex items-center whitespace-nowrap rounded-full text-xs font-semibold ${
        compact ? 'h-6 min-w-6 justify-center px-2' : 'px-2.5 py-0.5'
      } ${ratingClass(rating)}`}
    >
      {text}
    </span>
  );
}

export interface StatusPillProps {
  status: BacklogStatus;
  lang: Language;
}

export function StatusPill({ status, lang }: StatusPillProps) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-elevated px-2.5 py-0.5 text-xs font-medium text-ink">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT_COLOR[status]}`} />
      <span>{getBacklogStatusLabel(status, lang)}</span>
    </span>
  );
}
