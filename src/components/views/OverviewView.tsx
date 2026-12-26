import { useMemo } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import type { GamePatch } from '../../hooks/useGimerraStore';
import { formatPrice, needsAiFill } from '../../lib/defaults';
import { getBacklogStatusLabel, getStrings } from '../../lib/i18n';
import type { BacklogStatus, CurrencyCode, GameEntry, Language } from '../../types/game';
import { PriorityBadge, RatingBadge, STATUS_DOT_COLOR } from '../TierBadge';

const ALL_BACKLOG_STATUSES: BacklogStatus[] = [
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
  'N/A — Software',
];

const MAX_CURRENTLY_PLAYING = 4;
const MAX_CATEGORY_CHIPS = 3;

export interface OverviewViewProps {
  games: GameEntry[];
  currency: CurrencyCode;
  hidePrices: boolean;
  lang: Language;
  onUpdateGame: (id: string, patch: GamePatch) => void;
  onOpenAiSync: () => void;
  onSelectGame: (game: GameEntry) => void;
  onOpenLibrary: () => void;
}

function getGameMeta(game: GameEntry): string {
  const parts: string[] = [];
  if (game.gameStore && game.gameStore !== 'N/A') {
    parts.push(game.gameStore);
  }
  if (game.gameplayExperience) {
    parts.push(game.gameplayExperience);
  }
  return parts.join(' · ');
}

export function OverviewView({
  games,
  currency,
  hidePrices,
  lang,
  onUpdateGame,
  onOpenAiSync,
  onSelectGame,
  onOpenLibrary,
}: OverviewViewProps) {
  const t = getStrings(lang);

  const stats = useMemo(() => {
    let playableCount = 0;
    let softwareCount = 0;
    let completedCount = 0;
    let unplayedCount = 0;
    let unplayedAmount = 0;
    let aiFillCount = 0;
    const playing: GameEntry[] = [];
    const upNext: GameEntry[] = [];
    const replayLater: GameEntry[] = [];

    for (const game of games) {
      if (needsAiFill(game)) {
        aiFillCount += 1;
      }

      if (game.backlogStatus === 'N/A — Software') {
        softwareCount += 1;
        continue;
      }

      playableCount += 1;

      if (game.backlogStatus === 'Completed') {
        completedCount += 1;
      } else if (game.backlogStatus === 'Not Started') {
        unplayedCount += 1;
        unplayedAmount += game.boughtPrice;
        if (game.playPriority === 'P1 — Must Play') {
          upNext.push(game);
        }
      } else if (game.backlogStatus === 'Playing') {
        playing.push(game);
      } else if (game.backlogStatus === 'Replay Later') {
        replayLater.push(game);
      }
    }

    const completionRate =
      playableCount > 0 ? Math.round((completedCount / playableCount) * 100) : 0;

    return {
      playableCount,
      softwareCount,
      completedCount,
      completionRate,
      unplayedCount,
      unplayedAmount,
      aiFillCount,
      playing,
      upNext,
      replayLater,
    };
  }, [games]);

  const visiblePlaying = stats.playing.slice(0, MAX_CURRENTLY_PLAYING);
  const hasMorePlaying = stats.playing.length > MAX_CURRENTLY_PLAYING;

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[20px] font-bold leading-snug tracking-tight text-ink">{t.overview}</h1>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-4">
        <div className="flex flex-col justify-between rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
          <div className="text-xs font-medium text-muted">{t.playableLibrary}</div>
          <div className="mt-2 text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean">
            {stats.playableCount}
          </div>
          <div className="mt-2 min-h-[1rem] text-xs text-muted">
            {stats.softwareCount > 0 && (
              <span>
                <span className="tabular-nums-clean">{stats.softwareCount}</span>{' '}
                {t.softwareExcluded}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
          <div className="text-xs font-medium text-muted">{t.completionRate}</div>
          <div className="mt-2 text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean">
            {stats.completionRate}%
          </div>
          <div className="mt-3 space-y-1.5">
            <div
              role="progressbar"
              aria-label={t.completionRate}
              aria-valuenow={stats.completionRate}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-subtle"
            >
              <div
                className="h-full rounded-full bg-tier-a transition-all duration-300"
                style={{ width: `${stats.completionRate}%` }}
              />
            </div>
            <div className="text-xs text-muted">
              <span className="tabular-nums-clean">{stats.completedCount}</span> {t.completedOf}{' '}
              <span className="tabular-nums-clean">{stats.playableCount}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
          <div className="text-xs font-medium text-muted">{t.unplayedBacklog}</div>
          <div
            title={formatPrice(stats.unplayedAmount, currency, hidePrices)}
            className="mt-2 truncate text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean"
          >
            {formatPrice(stats.unplayedAmount, currency, hidePrices)}
          </div>
          <div className="mt-2 text-xs text-muted">
            <span className="tabular-nums-clean">{stats.unplayedCount}</span> {t.unplayedGames}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{t.needsAiFill}</span>
            {stats.aiFillCount > 0 && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-coral" aria-hidden="true" />
            )}
          </div>
          <div className="mt-2 text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean">
            {stats.aiFillCount}
          </div>
          <div className="mt-2">
            <button
              type="button"
              onClick={onOpenAiSync}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
            >
              <span>{t.syncJson}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </section>

      {/* Currently Playing */}
      <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLOR.Playing}`}
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold tracking-tight text-ink">{t.currentlyPlaying}</h2>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
              {stats.playing.length}
            </span>
          </div>

          {hasMorePlaying && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink lg:min-h-[32px]"
            >
              <span>{t.viewAllInLibrary}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {visiblePlaying.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center text-sm text-muted">
            {t.currentlyPlayingEmpty}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {visiblePlaying.map((game) => {
              const meta = getGameMeta(game);
              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-hairline bg-elevated p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onSelectGame(game)}
                        className="block max-w-full truncate text-left text-sm font-semibold text-ink transition-colors hover:underline"
                      >
                        {game.name}
                      </button>
                      {meta && (
                        <div className="mt-0.5 truncate text-xs text-muted">{meta}</div>
                      )}
                    </div>
                    <PriorityBadge priority={game.playPriority} lang={lang} compact />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
                    <span className="truncate text-xs font-medium text-muted tabular-nums-clean">
                      {formatPrice(game.boughtPrice, currency, hidePrices)}
                    </span>
                    <select
                      aria-label={`${t.backlogStatus}: ${game.name}`}
                      value={game.backlogStatus}
                      onChange={(event) =>
                        onUpdateGame(game.id, {
                          backlogStatus: event.target.value as BacklogStatus,
                        })
                      }
                      className="h-11 rounded-xl border border-hairline bg-surface px-2.5 text-xs font-medium text-ink focus:border-ink lg:h-9"
                    >
                      {ALL_BACKLOG_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {getBacklogStatusLabel(status, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Up Next — Must Play */}
      <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-ink">{t.upNextMustPlay}</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
            {stats.upNext.length}
          </span>
        </div>

        {stats.upNext.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center text-sm text-muted">
            {t.upNextEmpty}
          </div>
        ) : (
          <div className="mt-4 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-elevated">
            {stats.upNext.map((game) => {
              const meta = getGameMeta(game);
              const visibleCategories = game.category.slice(0, MAX_CATEGORY_CHIPS);
              const extraCategories = game.category.length - visibleCategories.length;

              return (
                <div
                  key={game.id}
                  className="flex min-h-[56px] flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                    <PriorityBadge priority={game.playPriority} lang={lang} compact />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onSelectGame(game)}
                        className="block max-w-full truncate text-left text-sm font-semibold text-ink transition-colors hover:underline"
                      >
                        {game.name}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {meta && (
                          <span className="truncate text-xs text-muted">{meta}</span>
                        )}
                        {visibleCategories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle"
                          >
                            {cat}
                          </span>
                        ))}
                        {extraCategories > 0 && (
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
                            +{extraCategories}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-xs font-medium text-muted tabular-nums-clean">
                      {formatPrice(game.boughtPrice, currency, hidePrices)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateGame(game.id, { backlogStatus: 'Playing' })}
                      className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
                    >
                      <Play className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>{t.startPlaying}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Replay Later Strip */}
      <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLOR['Replay Later']}`}
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold tracking-tight text-ink">{t.replayLater}</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
            {stats.replayLater.length}
          </span>
        </div>

        {stats.replayLater.length === 0 ? (
          <div className="mt-3 text-sm text-muted">{t.replayLaterEmpty}</div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {stats.replayLater.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame(game)}
                className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full border border-hairline bg-elevated py-1 pl-3.5 pr-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
              >
                <span className="truncate">{game.name}</span>
                <RatingBadge rating={game.myRating} lang={lang} compact />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
