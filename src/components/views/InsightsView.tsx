import { useMemo, useState } from 'react';
import { BarChart3, PieChart, Sparkles, Wallet } from 'lucide-react';
import { formatPrice } from '../../lib/defaults';
import { getBacklogStatusLabel, getStrings } from '../../lib/i18n';
import type { BacklogStatus, CurrencyCode, GameEntry, Language } from '../../types/game';
import { STATUS_DOT_COLOR } from '../TierBadge';

export interface InsightsViewProps {
  games: GameEntry[];
  currency: CurrencyCode;
  hidePrices: boolean;
  lang: Language;
}

const STATUS_ORDER: BacklogStatus[] = [
  'Completed',
  'Playing',
  'Not Started',
  'On Hold',
  'Replay Later',
  'Abandoned',
  'N/A — Software',
];

function formatPct(part: number, total: number): string {
  if (total <= 0 || part <= 0) return '0%';
  const pct = (part / total) * 100;
  return pct >= 10 || Number.isInteger(pct) ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}

function barWidth(part: number, total: number): string {
  if (total <= 0 || part <= 0) return '0%';
  return `${Math.min(100, (part / total) * 100)}%`;
}

export function InsightsView({ games, currency, hidePrices, lang }: InsightsViewProps) {
  const t = getStrings(lang);
  const [excludeSoftware, setExcludeSoftware] = useState(true);

  const softwareCount = useMemo(
    () => games.filter((g) => g.backlogStatus === 'N/A — Software').length,
    [games],
  );

  const filteredGames = useMemo(
    () =>
      excludeSoftware
        ? games.filter((g) => g.backlogStatus !== 'N/A — Software')
        : games,
    [games, excludeSoftware],
  );

  const metrics = useMemo(() => {
    const totalCount = filteredGames.length;
    let totalSpent = 0;
    let paidSum = 0;
    let paidCount = 0;
    let freeCount = 0;

    const statusCounts: Record<BacklogStatus, number> = {
      Completed: 0,
      Playing: 0,
      'Not Started': 0,
      'On Hold': 0,
      'Replay Later': 0,
      Abandoned: 0,
      'N/A — Software': 0,
    };

    const statusSpend: Record<BacklogStatus, { spend: number; count: number }> = {
      Completed: { spend: 0, count: 0 },
      Playing: { spend: 0, count: 0 },
      'Not Started': { spend: 0, count: 0 },
      'On Hold': { spend: 0, count: 0 },
      'Replay Later': { spend: 0, count: 0 },
      Abandoned: { spend: 0, count: 0 },
      'N/A — Software': { spend: 0, count: 0 },
    };

    const storeMap = new Map<string, { spend: number; count: number }>();

    for (const game of filteredGames) {
      const price = Number.isFinite(game.boughtPrice) && game.boughtPrice > 0 ? game.boughtPrice : 0;
      totalSpent += price;
      if (price > 0) {
        paidSum += price;
        paidCount += 1;
      } else {
        freeCount += 1;
      }

      statusCounts[game.backlogStatus] += 1;
      statusSpend[game.backlogStatus].spend += price;
      statusSpend[game.backlogStatus].count += 1;

      const storeKey = game.gameStore.trim() || 'N/A';
      const existingStore = storeMap.get(storeKey);
      if (existingStore) {
        existingStore.spend += price;
        existingStore.count += 1;
      } else {
        storeMap.set(storeKey, { spend: price, count: 1 });
      }
    }

    const averagePrice = totalCount > 0 ? totalSpent / totalCount : 0;
    const paidAvg = paidCount > 0 ? paidSum / paidCount : 0;

    const healthRows = STATUS_ORDER.filter(
      (status) => !(excludeSoftware && status === 'N/A — Software' && statusCounts[status] === 0),
    ).map((status) => ({
      status,
      count: statusCounts[status],
    }));

    const spendByStatus = STATUS_ORDER.filter((status) => statusSpend[status].count > 0)
      .map((status) => ({
        status,
        spend: statusSpend[status].spend,
        count: statusSpend[status].count,
      }))
      .sort((a, b) => b.spend - a.spend || b.count - a.count || a.status.localeCompare(b.status));

    const spendByStore = Array.from(storeMap.entries())
      .map(([store, data]) => ({ store, spend: data.spend, count: data.count }))
      .sort((a, b) => b.spend - a.spend || b.count - a.count || a.store.localeCompare(b.store));

    const saGames = filteredGames.filter(
      (g) => g.myRating === 'S — Best' || g.myRating === 'A — Great',
    );
    const expMap = new Map<string, number>();
    const catMap = new Map<string, number>();

    for (const game of saGames) {
      const exp = game.gameplayExperience.trim();
      if (exp) {
        expMap.set(exp, (expMap.get(exp) ?? 0) + 1);
      }
      for (const rawCat of game.category) {
        const cat = rawCat.trim();
        if (cat) {
          catMap.set(cat, (catMap.get(cat) ?? 0) + 1);
        }
      }
    }

    const topExperiences = Array.from(expMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8);

    const topCategories = Array.from(catMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 12);

    return {
      totalCount,
      totalSpent,
      averagePrice,
      paidAvg,
      freeCount,
      healthRows,
      spendByStatus,
      spendByStore,
      saCount: saGames.length,
      topExperiences,
      topCategories,
      maxExpCount: topExperiences[0]?.count ?? 0,
    };
  }, [filteredGames, excludeSoftware]);

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-[20px] font-bold leading-snug tracking-tight text-ink">{t.insights}</h1>
          {excludeSoftware && softwareCount > 0 && (
            <span className="text-xs font-medium text-muted tabular-nums-clean">
              {softwareCount} {t.softwareHidden}
            </span>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={excludeSoftware}
          onClick={() => setExcludeSoftware((prev) => !prev)}
          className={`inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors lg:min-h-[40px] ${
            excludeSoftware
              ? 'border-active-pill bg-active-pill text-active-ink'
              : 'border-hairline bg-surface text-muted hover:bg-subtle hover:text-ink'
          }`}
        >
          <span
            aria-hidden="true"
            className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
              excludeSoftware ? 'bg-surface/30' : 'bg-subtle'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full transition-transform ${
                excludeSoftware
                  ? 'translate-x-3.5 bg-active-ink'
                  : 'translate-x-0.5 bg-muted'
              }`}
            />
          </span>
          <span className="whitespace-nowrap">{t.excludeSoftware}</span>
        </button>
      </div>

      {/* Empty State */}
      {metrics.totalCount === 0 ? (
        <div className="rounded-2xl border border-hairline bg-surface px-6 py-14 text-center md:rounded-3xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted">
            <BarChart3 className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-medium text-ink">{t.noInsightsData}</p>
          {excludeSoftware && softwareCount > 0 && (
            <p className="mt-1.5 text-xs text-muted tabular-nums-clean">
              {softwareCount} {t.softwareHidden}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* 3 Spend KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 md:gap-5">
            <div className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted">{t.totalSpent}</p>
                <Wallet className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
              </div>
              <p
                title={formatPrice(metrics.totalSpent, currency, hidePrices)}
                className="mt-2 truncate text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean"
              >
                {formatPrice(metrics.totalSpent, currency, hidePrices)}
              </p>
              <p className="mt-1 text-xs text-muted tabular-nums-clean">
                {metrics.totalCount} {t.gamesUnit}
              </p>
            </div>

            <div className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
              <p className="text-xs font-medium text-muted">{t.averagePrice}</p>
              <p
                title={formatPrice(metrics.averagePrice, currency, hidePrices)}
                className="mt-2 truncate text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean"
              >
                {formatPrice(metrics.averagePrice, currency, hidePrices)}
              </p>
              <p className="mt-1 truncate text-xs text-muted tabular-nums-clean">
                {t.paidAvg}: {formatPrice(metrics.paidAvg, currency, hidePrices)}
              </p>
            </div>

            <div className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
              <p className="text-xs font-medium text-muted">{t.freeGames}</p>
              <p className="mt-2 text-[30px] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean">
                {metrics.freeCount}
              </p>
              <p className="mt-1 text-xs text-muted tabular-nums-clean">
                {formatPct(metrics.freeCount, metrics.totalCount)} {t.ofLibrary}
              </p>
            </div>
          </div>

          {/* Backlog Health */}
          <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">{t.backlogHealth}</h2>
              <span className="text-xs font-medium text-muted tabular-nums-clean">
                {metrics.totalCount} {t.gamesUnit}
              </span>
            </div>

            <div
              className="mt-4 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-subtle"
              role="img"
              aria-label={t.backlogHealth}
            >
              {metrics.healthRows
                .filter((row) => row.count > 0)
                .map((row) => (
                  <div
                    key={row.status}
                    title={`${getBacklogStatusLabel(row.status, lang)}: ${row.count} (${formatPct(
                      row.count,
                      metrics.totalCount,
                    )})`}
                    className={`h-full transition-all ${STATUS_DOT_COLOR[row.status]}`}
                    style={{ width: barWidth(row.count, metrics.totalCount) }}
                  />
                ))}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
              {metrics.healthRows.map((row) => (
                <div key={row.status} className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT_COLOR[row.status]}`}
                    />
                    <span className="truncate text-xs font-medium text-ink">
                      {getBacklogStatusLabel(row.status, lang)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums-clean">
                    <span className="font-semibold text-ink">{row.count}</span>
                    <span className="text-muted">{formatPct(row.count, metrics.totalCount)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Spend Breakdown */}
          <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2">
            {/* Spend by Status */}
            <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
              <div className="flex items-center gap-2">
                <PieChart className="h-4 w-4 text-muted" strokeWidth={1.75} />
                <h2 className="text-base font-semibold text-ink">{t.spendByStatus}</h2>
              </div>

              <div className="mt-5 space-y-4">
                {metrics.spendByStatus.map((row) => (
                  <div key={row.status} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLOR[row.status]}`}
                        />
                        <span className="truncate text-sm font-medium text-ink">
                          {getBacklogStatusLabel(row.status, lang)}
                        </span>
                        <span className="shrink-0 text-xs text-muted tabular-nums-clean">
                          ({row.count})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-2 text-xs tabular-nums-clean">
                        <span className="font-semibold text-ink">
                          {formatPrice(row.spend, currency, hidePrices)}
                        </span>
                        <span className="w-10 text-right text-muted">
                          {formatPct(row.spend, metrics.totalSpent)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-full rounded-full ${STATUS_DOT_COLOR[row.status]}`}
                        style={{ width: barWidth(row.spend, metrics.totalSpent) }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Spend by Store */}
            <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted" strokeWidth={1.75} />
                <h2 className="text-base font-semibold text-ink">{t.spendByStore}</h2>
              </div>

              <div className="mt-5 space-y-4">
                {metrics.spendByStore.map((row) => (
                  <div key={row.store} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{row.store}</span>
                        <span className="shrink-0 text-xs text-muted tabular-nums-clean">
                          ({row.count})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-2 text-xs tabular-nums-clean">
                        <span className="font-semibold text-ink">
                          {formatPrice(row.spend, currency, hidePrices)}
                        </span>
                        <span className="w-10 text-right text-muted">
                          {formatPct(row.spend, metrics.totalSpent)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className="h-full rounded-full bg-active-pill"
                        style={{ width: barWidth(row.spend, metrics.totalSpent) }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* S & A Rated Taste Profile */}
          <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-muted" strokeWidth={1.75} />
                  <h2 className="text-base font-semibold text-ink">{t.tasteProfile}</h2>
                </div>
                <p className="mt-1 text-xs text-muted">{t.tasteProfileSubtitle}</p>
              </div>
              <div className="flex w-fit items-center gap-1.5">
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-tier-s px-2 text-xs font-semibold text-ink-fixed">
                  S
                </span>
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-tier-a px-2 text-xs font-semibold text-ink-fixed">
                  A
                </span>
                <span className="ml-1 text-xs font-medium text-muted tabular-nums-clean">
                  {metrics.saCount} {t.gamesUnit}
                </span>
              </div>
            </div>

            {metrics.saCount === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center">
                <p className="text-sm text-muted">{t.tasteProfileEmpty}</p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
                {/* Top Experiences */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t.topExperiences}
                  </h3>
                  {metrics.topExperiences.length === 0 ? (
                    <p className="mt-3 text-xs text-muted">{t.unanalyzed}</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {metrics.topExperiences.map((exp) => (
                        <div key={exp.name} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-sm font-medium text-ink">
                              {exp.name}
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-ink tabular-nums-clean">
                              {exp.count}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                            <div
                              className="h-full rounded-full bg-tier-a"
                              style={{ width: barWidth(exp.count, metrics.maxExpCount) }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Categories */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {t.topCategories}
                  </h3>
                  {metrics.topCategories.length === 0 ? (
                    <p className="mt-3 text-xs text-muted">{t.unanalyzed}</p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {metrics.topCategories.map((cat) => (
                        <span
                          key={cat.name}
                          className="inline-flex items-center gap-2 rounded-full border border-hairline bg-elevated px-3 py-1.5 text-xs font-medium text-ink"
                        >
                          <span>{cat.name}</span>
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-xs font-semibold text-ink tabular-nums-clean">
                            {cat.count}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
