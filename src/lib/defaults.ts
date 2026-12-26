import type { CurrencyCode, GameEntry, GimerraDataFile, GimerraVocabularies } from '../types/game';

export const DEFAULT_VOCABULARIES: GimerraVocabularies = {
  stores: ['N/A', 'Steam', 'EGS', 'PS Store', 'Nintendo Store', 'GOG', 'Xbox Store'],
  experiences: [
    'Epic Adventure',
    'Narrative & Cinematic',
    'Action & Power Fantasy',
    'Horror & Suspense',
    'Challenging & Skill-Based',
    'Sandbox & Open-Ended',
    'Relaxing & Cozy',
    'Building & Management',
    'Tactical & Strategic',
    'Arcade & Quick Sessions',
    'Competitive & Social',
  ],
  categories: [
    'Action',
    'Hack & Slash',
    'Fighting',
    'Stealth',
    'FPS',
    'Third-Person Shooter',
    'RPG',
    'JRPG',
    'Adventure',
    'Open World',
    'Narrative',
    'Platformer',
    'Metroidvania',
    'Roguelike',
    'Horror',
    'Survival',
    'Puzzle',
    'Point & Click',
    'Strategy',
    'Sim',
    'Sandbox',
    'Racing',
    'Co-op',
  ],
};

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

export function generateDatasetId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ds_${crypto.randomUUID()}`;
  }
  return `ds_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyDataFile(): GimerraDataFile {
  return {
    schemaVersion: 1,
    datasetId: generateDatasetId(),
    revision: 0,
    exportedAt: new Date().toISOString(),
    settings: { currency: 'IDR' },
    vocabularies: {
      stores: [...DEFAULT_VOCABULARIES.stores],
      experiences: [...DEFAULT_VOCABULARIES.experiences],
      categories: [...DEFAULT_VOCABULARIES.categories],
    },
    games: [],
  };
}
