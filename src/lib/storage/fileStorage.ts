import { createEmptyDataFile, normalizeSoftwareEntry } from '../defaults';
import type {
  BacklogStatus,
  CurrencyCode,
  GameEntry,
  GimmeDataFile,
  MyRating,
  PlayPriority,
} from '../../types/game';

export interface FsaWritableFileStream {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FsaFileHandle {
  readonly name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsaWritableFileStream>;
}

export interface FsaPickerType {
  description?: string;
  accept: Record<string, string[]>;
}

export interface FsaOpenPickerOptions {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: FsaPickerType[];
}

export interface FsaSavePickerOptions {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: FsaPickerType[];
}

interface FsaWindow {
  showOpenFilePicker?: (options?: FsaOpenPickerOptions) => Promise<FsaFileHandle[]>;
  showSaveFilePicker?: (options?: FsaSavePickerOptions) => Promise<FsaFileHandle>;
}

export interface OpenedJsonResult {
  data: GimmeDataFile;
  fileName: string;
  handle: FsaFileHandle | null;
}

export const STORAGE_KEYS = {
  DRAFT_DATA: 'gimme:draftData',
  DRAFT_FILENAME: 'gimme:draftFileName',
  THEME: 'gimme:theme',
  HIDE_PRICES: 'gimme:hidePrices',
  LANGUAGE: 'gimme:language',
} as const;

const VALID_CURRENCIES: ReadonlySet<string> = new Set<CurrencyCode>([
  'IDR',
  'USD',
  'JPY',
  'EUR',
  'GBP',
]);

const VALID_BACKLOG_STATUSES: ReadonlySet<string> = new Set<BacklogStatus>([
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
  'N/A — Software',
]);

const VALID_RATINGS: ReadonlySet<string> = new Set<MyRating>([
  'S — Best',
  'A — Great',
  'B — Good',
  'C — Bad',
  'D — Trash',
  'N/A — Software',
  'N/A — Not Started',
]);

const VALID_PRIORITIES: ReadonlySet<string> = new Set<PlayPriority>([
  '',
  'S — Must Play',
  'A — Highly Interested',
  'B — Worth Playing',
  'C — Low Priority',
  'D — Optional',
  'N/A — Software',
]);

const JSON_PICKER_TYPES: FsaPickerType[] = [
  {
    description: 'Gimme JSON file',
    accept: { 'application/json': ['.json'] },
  },
];

function getFsaWindow(): FsaWindow {
  return window as unknown as FsaWindow;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function validateGameEntry(raw: unknown, index: number): GameEntry {
  if (!isRecord(raw)) {
    throw new Error(`Invalid game entry at index ${index}.`);
  }

  const id = typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id : null;
  const name = typeof raw.name === 'string' && raw.name.trim().length > 0 ? raw.name : null;
  if (!id || !name) {
    throw new Error(`Game entry at index ${index} is missing required "id" or "name".`);
  }

  const backlogStatus =
    typeof raw.backlogStatus === 'string' && VALID_BACKLOG_STATUSES.has(raw.backlogStatus)
      ? (raw.backlogStatus as BacklogStatus)
      : 'Not Started';

  const myRating =
    typeof raw.myRating === 'string' && VALID_RATINGS.has(raw.myRating)
      ? (raw.myRating as MyRating)
      : 'N/A — Not Started';

  const boughtPrice =
    typeof raw.boughtPrice === 'number' && Number.isFinite(raw.boughtPrice) && raw.boughtPrice >= 0
      ? raw.boughtPrice
      : 0;

  const playPriority =
    typeof raw.playPriority === 'string' && VALID_PRIORITIES.has(raw.playPriority)
      ? (raw.playPriority as PlayPriority)
      : '';

  const gameplayExperience =
    typeof raw.gameplayExperience === 'string' ? raw.gameplayExperience : '';

  const category = isStringArray(raw.category) ? raw.category : [];
  const gameStore = typeof raw.gameStore === 'string' && raw.gameStore.trim().length > 0
    ? raw.gameStore
    : 'N/A';

  const fallbackDate = todayIsoDate();
  const addedAt = typeof raw.addedAt === 'string' && raw.addedAt.length > 0 ? raw.addedAt : fallbackDate;
  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0 ? raw.updatedAt : fallbackDate;

  return normalizeSoftwareEntry({
    id,
    name,
    backlogStatus,
    myRating,
    boughtPrice,
    playPriority,
    gameplayExperience,
    category,
    gameStore,
    addedAt,
    updatedAt,
  });
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = getFsaWindow();
  return (
    typeof win.showOpenFilePicker === 'function' &&
    typeof win.showSaveFilePicker === 'function'
  );
}

export function validateGimmeDataFile(raw: unknown): GimmeDataFile {
  if (!isRecord(raw)) {
    throw new Error('Invalid JSON structure: expected an object.');
  }

  if (raw.schemaVersion !== 1) {
    throw new Error('Unsupported schemaVersion: expected 1.');
  }

  const defaults = createEmptyDataFile();

  let currency: CurrencyCode = 'IDR';
  if (isRecord(raw.settings) && typeof raw.settings.currency === 'string') {
    if (VALID_CURRENCIES.has(raw.settings.currency)) {
      currency = raw.settings.currency as CurrencyCode;
    }
  }

  if (!isRecord(raw.vocabularies)) {
    throw new Error('Invalid JSON structure: missing "vocabularies" object.');
  }

  const stores = isStringArray(raw.vocabularies.stores)
    ? raw.vocabularies.stores
    : defaults.vocabularies.stores;
  const experiences = isStringArray(raw.vocabularies.experiences)
    ? raw.vocabularies.experiences
    : defaults.vocabularies.experiences;
  const categories = isStringArray(raw.vocabularies.categories)
    ? raw.vocabularies.categories
    : defaults.vocabularies.categories;

  if (!Array.isArray(raw.games)) {
    throw new Error('Invalid JSON structure: "games" must be an array.');
  }

  const games = raw.games.map((entry, idx) => validateGameEntry(entry, idx));

  return {
    schemaVersion: 1,
    exportedAt:
      typeof raw.exportedAt === 'string' && raw.exportedAt.length > 0
        ? raw.exportedAt
        : new Date().toISOString(),
    settings: { currency },
    vocabularies: {
      stores: Array.from(new Set(stores)),
      experiences: Array.from(new Set(experiences)),
      categories: Array.from(new Set(categories)),
    },
    games,
  };
}

function openJsonFileViaInput(): Promise<OpenedJsonResult | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    let settled = false;
    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.addEventListener('change', async () => {
      settled = true;
      const file = input.files?.[0];
      cleanup();
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        const data = validateGimmeDataFile(parsed);
        resolve({ data, fileName: file.name || 'gimme-data.json', handle: null });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to parse JSON file.'));
      }
    });

    input.addEventListener('cancel', () => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(null);
      }
    });

    document.body.appendChild(input);
    input.click();
  });
}

export async function openJsonFile(): Promise<OpenedJsonResult | null> {
  if (isFileSystemAccessSupported()) {
    const win = getFsaWindow();
    try {
      const [handle] = await win.showOpenFilePicker!({
        multiple: false,
        types: JSON_PICKER_TYPES,
      });
      if (!handle) return null;
      const file = await handle.getFile();
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const data = validateGimmeDataFile(parsed);
      return {
        data,
        fileName: handle.name || file.name || 'gimme-data.json',
        handle,
      };
    } catch (err) {
      if (isAbortError(err)) return null;
      throw err instanceof Error ? err : new Error('Failed to open JSON file.');
    }
  }

  return openJsonFileViaInput();
}

export async function writeToFileHandle(
  handle: FsaFileHandle,
  data: GimmeDataFile
): Promise<void> {
  const payload: GimmeDataFile = {
    ...data,
    exportedAt: new Date().toISOString(),
  };
  const writable = await handle.createWritable();
  await writable.write(`${JSON.stringify(payload, null, 2)}\n`);
  await writable.close();
}

export async function createNewJsonFile(
  initialData: GimmeDataFile = createEmptyDataFile()
): Promise<OpenedJsonResult | null> {
  const fresh: GimmeDataFile = {
    ...initialData,
    exportedAt: new Date().toISOString(),
  };

  if (isFileSystemAccessSupported()) {
    const win = getFsaWindow();
    try {
      const handle = await win.showSaveFilePicker!({
        suggestedName: 'gimme-data.json',
        types: JSON_PICKER_TYPES,
      });
      await writeToFileHandle(handle, fresh);
      return {
        data: fresh,
        fileName: handle.name || 'gimme-data.json',
        handle,
      };
    } catch (err) {
      if (isAbortError(err)) return null;
      throw err instanceof Error ? err : new Error('Failed to create JSON file.');
    }
  }

  saveDraftToLocalStorage(fresh, 'gimme-data.json');
  return {
    data: fresh,
    fileName: 'gimme-data.json',
    handle: null,
  };
}

export function downloadBackupJson(
  data: GimmeDataFile,
  fileName = 'gimme-data.json'
): void {
  const payload: GimmeDataFile = {
    ...data,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function loadDraftFromLocalStorage(): {
  data: GimmeDataFile;
  fileName: string;
} | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DRAFT_DATA);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const data = validateGimmeDataFile(parsed);
    const fileName = localStorage.getItem(STORAGE_KEYS.DRAFT_FILENAME) || 'gimme-data.json';
    return { data, fileName };
  } catch {
    return null;
  }
}

export function saveDraftToLocalStorage(data: GimmeDataFile, fileName: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DRAFT_DATA, JSON.stringify(data));
    localStorage.setItem(STORAGE_KEYS.DRAFT_FILENAME, fileName);
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function clearDraftFromLocalStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.DRAFT_DATA);
    localStorage.removeItem(STORAGE_KEYS.DRAFT_FILENAME);
  } catch {
    // Ignore storage removal errors.
  }
}

export function createExampleDataFile(): GimmeDataFile {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      currency: 'IDR',
    },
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
    games: [
      {
        id: 'gm_001',
        name: "Baldur's Gate 3",
        backlogStatus: 'Playing',
        myRating: 'S — Best',
        boughtPrice: 699999.0,
        playPriority: 'S — Must Play',
        gameplayExperience: 'Epic Adventure',
        category: ['RPG', 'Story-Driven'],
        gameStore: 'Steam',
        addedAt: '2026-11-10',
        updatedAt: '2026-12-20',
      },
      {
        id: 'gm_002',
        name: 'Stardew Valley',
        backlogStatus: 'Playing',
        myRating: 'A — Great',
        boughtPrice: 115999.0,
        playPriority: 'A — Highly Interested',
        gameplayExperience: 'Relaxing & Cozy',
        category: ['Co-op', 'Sim'],
        gameStore: 'Nintendo Store',
        addedAt: '2026-10-04',
        updatedAt: '2026-12-18',
      },
      {
        id: 'gm_003',
        name: 'Alan Wake 2',
        backlogStatus: 'Not Started',
        myRating: 'N/A — Not Started',
        boughtPrice: 569000.0,
        playPriority: '',
        gameplayExperience: '',
        category: [],
        gameStore: 'EGS',
        addedAt: '2026-12-24',
        updatedAt: '2026-12-24',
      },
      {
        id: 'gm_004',
        name: 'Wallpaper Engine',
        backlogStatus: 'N/A — Software',
        myRating: 'N/A — Software',
        boughtPrice: 45999.0,
        playPriority: 'N/A — Software',
        gameplayExperience: '',
        category: [],
        gameStore: 'Steam',
        addedAt: '2026-09-01',
        updatedAt: '2026-09-01',
      },
    ],
  };
}
