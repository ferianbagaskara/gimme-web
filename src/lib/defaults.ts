import type { CurrencyCode, GameEntry, GimerraDataFile } from '../types/game';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  IDR: { symbol: 'Rp', locale: 'id-ID', label: 'IDR (Rp)' },
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($)' },
  JPY: { symbol: '¥', locale: 'ja-JP', label: 'JPY (¥)' },
  EUR: { symbol: '€', locale: 'de-DE', label: 'EUR (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
};

export function formatPrice(amount: number, currency: CurrencyCode, hidePrices = false): string {
  if (hidePrices) return '••••••';
  const meta = CURRENCY_META[currency];
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${meta.symbol}${currency === 'IDR' ? ' ' : ''}${formatted}`;
}

export function normalizeSoftwareEntry(entry: GameEntry): GameEntry {
  if (entry.backlogStatus !== 'N/A — Software') return entry;
  return {
    ...entry,
    myRating: 'N/A — Software',
    playPriority: 'N/A — Software',
    gameplayExperience: '',
    category: [],
  };
}

export function needsAiFill(entry: GameEntry): boolean {
  if (entry.backlogStatus === 'N/A — Software') return false;
  return (
    entry.playPriority === '' ||
    entry.gameplayExperience === '' ||
    entry.category.length === 0
  );
}

export function createEmptyDataFile(): GimerraDataFile {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: { currency: 'IDR' },
    vocabularies: {
      stores: ['N/A', 'Steam', 'EGS', 'PS Store', 'Nintendo Store', 'GOG', 'Xbox Store'],
      experiences: [
        'Epic Adventure',
        'Relaxing & Cozy',
        'Building & Management',
        'Story-Driven',
        'Challenging',
        'Competitive & Social',
      ],
      categories: [
        'RPG',
        'Story-Driven',
        'Co-op',
        'Action',
        'FPS',
        'Strategy',
        'Metroidvania',
        'Roguelike',
        'Puzzle',
        'Sim',
      ],
    },
    games: [],
  };
}
