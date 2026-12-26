import { createEmptyDataFile, generateDatasetId, normalizeSoftwareEntry } from '../defaults';
import { assertJsonSizeWithinLimit, parseJsonStrictNoDuplicateKeys } from './jsonSafety';
import type {
  BacklogStatus,
  CurrencyCode,
  DiskSnapshot,
  DraftMeta,
  ExternalConflictState,
  GameEntry,
  GimerraDataFile,
  MyRating,
  PlayPriority,
  PreservedDocument,
  PreservedDocumentReason,
} from '../../types/game';
import {
  isLocalStorageAvailable,
  LEGACY_STORAGE_KEYS,
  readLocalItemWithLegacyFallback,
  safeRemoveLocalItem,
  safeSetLocalItem,
  STORAGE_KEYS,
} from './safeStorage';

export { STORAGE_KEYS };

export type FsaPermissionMode = 'read' | 'readwrite';
export type FsaPermissionState = 'granted' | 'denied' | 'prompt';

export interface FsaWritableFileStream {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
  abort?: () => Promise<void>;
}

export interface FsaFileHandle {
  readonly name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsaWritableFileStream>;
  queryPermission?: (descriptor?: { mode?: FsaPermissionMode }) => Promise<FsaPermissionState>;
  requestPermission?: (descriptor?: { mode?: FsaPermissionMode }) => Promise<FsaPermissionState>;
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
  data: GimerraDataFile;
  fileName: string;
  handle: FsaFileHandle | null;
  snapshot: DiskSnapshot | null;
  migratedFrom: string | null;
  warnings: string[];
  rawText: string;
}

export interface ParsedMigrationResult {
  data: GimerraDataFile;
  migratedFrom: string | null;
  warnings: string[];
}

export type LoadWorkingCopyResult =
  | {
      kind: 'storage-blocked';
      error: string;
    }
  | {
      kind: 'empty';
      preservedBackup: PreservedDocument | null;
    }
  | {
      kind: 'corrupted';
      preserved: PreservedDocument;
      storageError: string | null;
    }
  | {
      kind: 'loaded';
      data: GimerraDataFile;
      fileName: string;
      meta: DraftMeta;
      migratedFrom: string | null;
      warnings: string[];
      preservedBackup: PreservedDocument | null;
      storageError: string | null;
    };

export interface WriteToFileOptions {
  expectedSnapshot?: DiskSnapshot | null;
  forceOverwrite?: boolean;
  requestPermission?: boolean;
}

export class IncompatibleDocumentError extends Error {
  readonly reason: PreservedDocumentReason;
  readonly rawText: string;

  constructor(reason: PreservedDocumentReason, message: string, rawText: string) {
    super(message);
    this.name = 'IncompatibleDocumentError';
    this.reason = reason;
    this.rawText = rawText;
  }
}

export class ExternalFileConflictError extends Error {
  readonly conflict: ExternalConflictState;

  constructor(conflict: ExternalConflictState) {
    super(conflict.message);
    this.name = 'ExternalFileConflictError';
    this.conflict = conflict;
  }
}

export class PermissionLostError extends Error {
  readonly permissionState: 'prompt' | 'denied';

  constructor(permissionState: 'prompt' | 'denied', message?: string) {
    super(
      message ??
        (permissionState === 'denied'
          ? 'Disk write permission was denied. Re-open or re-authorize the file to save to disk.'
          : 'Disk write permission is required. Click Retry Save to authorize writing to disk.')
    );
    this.name = 'PermissionLostError';
    this.permissionState = permissionState;
  }
}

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
  'P1 — Must Play',
  'P2 — High',
  'P3 — Medium',
  'P4 — Low',
  'P5 — Optional',
  'N/A — Software',
]);

const LEGACY_PRIORITY_MAP: Readonly<Record<string, PlayPriority>> = {
  'S — Must Play': 'P1 — Must Play',
  'A — Highly Interested': 'P2 — High',
  'B — Worth Playing': 'P3 — Medium',
  'C — Low Priority': 'P4 — Low',
  'D — Optional': 'P5 — Optional',
};

const JSON_PICKER_TYPES: FsaPickerType[] = [
  {
    description: 'Gimerra JSON file',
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
  return (
    (typeof DOMException !== 'undefined' &&
      error instanceof DOMException &&
      error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: unknown }).name;
  return name === 'NotAllowedError' || name === 'SecurityError';
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Deterministic 32-bit FNV-1a hash encoded as 8-char hex.
 * Used for lightweight external-file conflict detection without async crypto overhead.
 */
export function computeContentHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createDiskSnapshot(file: File, rawText: string): DiskSnapshot {
  return {
    lastModified: typeof file.lastModified === 'number' ? file.lastModified : Date.now(),
    size: typeof file.size === 'number' ? file.size : rawText.length,
    contentHash: computeContentHash(rawText),
    rawText,
  };
}

function normalizeEmDashEnum(raw: string): string {
  return raw
    .trim()
    .replace(/\s+(?:-|--|–)\s+/g, ' — ')
    .replace(/\s+/g, ' ');
}

function normalizeBacklogStatus(raw: unknown): { value: BacklogStatus; migrated: boolean } {
  if (typeof raw !== 'string') return { value: 'Not Started', migrated: false };
  if (VALID_BACKLOG_STATUSES.has(raw)) return { value: raw as BacklogStatus, migrated: false };
  const normalized = normalizeEmDashEnum(raw);
  if (VALID_BACKLOG_STATUSES.has(normalized)) {
    return { value: normalized as BacklogStatus, migrated: true };
  }
  return { value: 'Not Started', migrated: false };
}

function normalizeRating(raw: unknown): { value: MyRating; migrated: boolean } {
  if (typeof raw !== 'string') return { value: 'N/A — Not Started', migrated: false };
  if (VALID_RATINGS.has(raw)) return { value: raw as MyRating, migrated: false };
  const normalized = normalizeEmDashEnum(raw);
  if (VALID_RATINGS.has(normalized)) {
    return { value: normalized as MyRating, migrated: true };
  }
  return { value: 'N/A — Not Started', migrated: false };
}

function normalizePriority(raw: unknown): { value: PlayPriority; migrated: boolean } {
  if (typeof raw !== 'string') return { value: '', migrated: false };
  if (VALID_PRIORITIES.has(raw)) return { value: raw as PlayPriority, migrated: false };
  const normalized = normalizeEmDashEnum(raw);
  if (VALID_PRIORITIES.has(normalized)) {
    return { value: normalized as PlayPriority, migrated: true };
  }
  if (Object.prototype.hasOwnProperty.call(LEGACY_PRIORITY_MAP, normalized)) {
    return { value: LEGACY_PRIORITY_MAP[normalized], migrated: false };
  }
  return { value: '', migrated: false };
}

function normalizeBoughtPrice(raw: unknown): { value: number; migrated: boolean } {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return { value: raw, migrated: false };
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed) && parsed >= 0) {
      return { value: parsed, migrated: true };
    }
  }
  return { value: 0, migrated: false };
}

function normalizeCategory(raw: unknown): { value: string[]; migrated: boolean } {
  if (isStringArray(raw)) {
    return { value: raw, migrated: false };
  }
  if (Array.isArray(raw)) {
    const filtered = raw
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
    return { value: filtered, migrated: true };
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return { value: [raw.trim()], migrated: true };
  }
  return { value: [], migrated: false };
}

function validateGameEntry(
  raw: unknown,
  index: number,
  options: { allowMissingId: boolean; warnings: string[] }
): { entry: GameEntry; migrated: boolean } {
  if (!isRecord(raw)) {
    throw new Error(`Invalid game entry at index ${index}.`);
  }

  let migrated = false;
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!rawName) {
    throw new Error(`Game entry at index ${index} is missing required "name".`);
  }

  let id: string;
  if (typeof raw.id === 'string' && raw.id.trim().length > 0) {
    id = raw.id;
  } else if (options.allowMissingId) {
    id = `gm_migrated_${index + 1}`;
    migrated = true;
    options.warnings.push(`Generated missing id "${id}" for "${rawName}".`);
  } else {
    throw new Error(`Game entry at index ${index} is missing required "id".`);
  }

  const backlogRes = normalizeBacklogStatus(raw.backlogStatus);
  if (backlogRes.migrated) {
    migrated = true;
    options.warnings.push(`Normalized backlogStatus for "${rawName}".`);
  }

  const ratingRes = normalizeRating(raw.myRating);
  if (ratingRes.migrated) {
    migrated = true;
    options.warnings.push(`Normalized myRating for "${rawName}".`);
  }

  const priceRes = normalizeBoughtPrice(raw.boughtPrice);
  if (priceRes.migrated) {
    migrated = true;
    options.warnings.push(`Converted string boughtPrice for "${rawName}".`);
  }

  const priorityRes = normalizePriority(raw.playPriority);
  if (priorityRes.migrated) {
    migrated = true;
    options.warnings.push(`Normalized playPriority for "${rawName}".`);
  }

  const categoryRes = normalizeCategory(raw.category);
  if (categoryRes.migrated) {
    migrated = true;
    options.warnings.push(`Normalized category list for "${rawName}".`);
  }

  const gameplayExperience =
    typeof raw.gameplayExperience === 'string' ? raw.gameplayExperience : '';

  const gameStore =
    typeof raw.gameStore === 'string' && raw.gameStore.trim().length > 0
      ? raw.gameStore
      : 'N/A';

  const fallbackDate = todayIsoDate();
  const addedAt =
    typeof raw.addedAt === 'string' && raw.addedAt.length > 0 ? raw.addedAt : fallbackDate;
  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0 ? raw.updatedAt : fallbackDate;

  const entry = normalizeSoftwareEntry({
    id,
    name: rawName,
    backlogStatus: backlogRes.value,
    myRating: ratingRes.value,
    boughtPrice: priceRes.value,
    playPriority: priorityRes.value,
    gameplayExperience,
    category: categoryRes.value,
    gameStore,
    addedAt,
    updatedAt,
  });

  return { entry, migrated };
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = getFsaWindow();
  return (
    typeof win.showOpenFilePicker === 'function' &&
    typeof win.showSaveFilePicker === 'function'
  );
}

function buildVocabularies(
  rawVocab: unknown,
  games: GameEntry[]
): { vocabularies: GimerraDataFile['vocabularies']; migrated: boolean } {
  const defaults = createEmptyDataFile().vocabularies;
  let migrated = false;

  const source = isRecord(rawVocab) ? rawVocab : null;
  if (!source) migrated = true;

  const stores =
    source && isStringArray(source.stores) ? source.stores : defaults.stores;
  const experiences =
    source && isStringArray(source.experiences) ? source.experiences : defaults.experiences;
  const categories =
    source && isStringArray(source.categories) ? source.categories : defaults.categories;

  if (source && (!isStringArray(source.stores) || !isStringArray(source.experiences) || !isStringArray(source.categories))) {
    migrated = true;
  }

  const storeSet = new Set(stores);
  const expSet = new Set(experiences);
  const catSet = new Set(categories);

  for (const game of games) {
    if (game.gameStore && game.gameStore.trim().length > 0) {
      storeSet.add(game.gameStore);
    }
    if (game.gameplayExperience && game.gameplayExperience.trim().length > 0) {
      expSet.add(game.gameplayExperience);
    }
    for (const cat of game.category) {
      if (cat && cat.trim().length > 0) {
        catSet.add(cat);
      }
    }
  }

  return {
    vocabularies: {
      stores: Array.from(storeSet),
      experiences: Array.from(expSet),
      categories: Array.from(catSet),
    },
    migrated,
  };
}

export function parseAndMigrateGimerraDocument(rawText: string): ParsedMigrationResult {
  try {
    assertJsonSizeWithinLimit(rawText);
  } catch (err) {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      err instanceof Error ? err.message : 'JSON file exceeds safety size limit.',
      rawText
    );
  }

  let parsed: unknown;
  try {
    parsed = parseJsonStrictNoDuplicateKeys(rawText);
  } catch (err) {
    throw new IncompatibleDocumentError(
      'corrupted_json',
      err instanceof Error ? `Invalid JSON syntax: ${err.message}` : 'Invalid JSON syntax.',
      rawText
    );
  }

  if (!isRecord(parsed)) {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      'Invalid JSON structure: expected a top-level object.',
      rawText
    );
  }

  const rawVersion = parsed.schemaVersion;
  let migratedFrom: string | null = null;
  let isLegacy = false;

  if (rawVersion === undefined || rawVersion === null || rawVersion === 0) {
    isLegacy = true;
    migratedFrom = rawVersion === 0 ? 'v0' : 'unversioned';
  } else if (rawVersion === '1') {
    isLegacy = true;
    migratedFrom = 'v1-string';
  } else if (rawVersion !== 1) {
    if (typeof rawVersion === 'number' && rawVersion > 1) {
      throw new IncompatibleDocumentError(
        'unsupported_version',
        `Unsupported schemaVersion ${rawVersion}. This version of Gimerra supports schemaVersion 1.`,
        rawText
      );
    }
    throw new IncompatibleDocumentError(
      'unsupported_version',
      `Unsupported schemaVersion "${String(rawVersion)}". Expected 1.`,
      rawText
    );
  }

  if (!Array.isArray(parsed.games)) {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      'Invalid JSON structure: "games" must be an array.',
      rawText
    );
  }

  if (!isLegacy && !isRecord(parsed.vocabularies)) {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      'Invalid JSON structure: missing "vocabularies" object.',
      rawText
    );
  }

  let datasetId: string;
  if (parsed.datasetId === undefined || parsed.datasetId === null) {
    datasetId = generateDatasetId();
  } else if (
    typeof parsed.datasetId === 'string' &&
    parsed.datasetId.trim().length > 0 &&
    parsed.datasetId.length <= 128
  ) {
    datasetId = parsed.datasetId.trim();
  } else {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      'Invalid JSON structure: "datasetId" must be a non-empty string (max 128 chars).',
      rawText
    );
  }

  let revision: number;
  if (parsed.revision === undefined || parsed.revision === null) {
    revision = 0;
  } else if (
    typeof parsed.revision === 'number' &&
    Number.isSafeInteger(parsed.revision) &&
    parsed.revision >= 0
  ) {
    revision = parsed.revision;
  } else {
    throw new IncompatibleDocumentError(
      'invalid_schema',
      'Invalid JSON structure: "revision" must be a non-negative integer.',
      rawText
    );
  }

  const warnings: string[] = [];
  const games: GameEntry[] = [];
  const seenIds = new Set<string>();
  let anyGameMigrated = false;

  for (let idx = 0; idx < parsed.games.length; idx += 1) {
    try {
      const { entry, migrated } = validateGameEntry(parsed.games[idx], idx, {
        allowMissingId: isLegacy,
        warnings,
      });
      if (seenIds.has(entry.id)) {
        throw new Error(`Duplicate game id "${entry.id}" found at index ${idx}.`);
      }
      seenIds.add(entry.id);
      if (migrated) anyGameMigrated = true;
      games.push(entry);
    } catch (err) {
      throw new IncompatibleDocumentError(
        'invalid_schema',
        err instanceof Error ? err.message : `Invalid game entry at index ${idx}.`,
        rawText
      );
    }
  }

  let currency: CurrencyCode = 'IDR';
  if (isRecord(parsed.settings) && typeof parsed.settings.currency === 'string') {
    if (VALID_CURRENCIES.has(parsed.settings.currency)) {
      currency = parsed.settings.currency as CurrencyCode;
    } else {
      warnings.push(`Unknown currency "${parsed.settings.currency}", defaulting display to IDR.`);
    }
  }

  const { vocabularies, migrated: vocabMigrated } = buildVocabularies(
    parsed.vocabularies,
    games
  );
  if (vocabMigrated && isLegacy) {
    warnings.push('Backfilled missing vocabularies from defaults and existing entries.');
  }

  const data: GimerraDataFile = {
    schemaVersion: 1,
    datasetId,
    revision,
    exportedAt:
      typeof parsed.exportedAt === 'string' && parsed.exportedAt.length > 0
        ? parsed.exportedAt
        : new Date().toISOString(),
    settings: { currency },
    vocabularies,
    games,
  };

  const finalMigratedFrom =
    migratedFrom ?? (anyGameMigrated ? 'v1-legacy-fields' : null);

  return {
    data,
    migratedFrom: finalMigratedFrom,
    warnings,
  };
}

export function validateGimerraDataFile(raw: unknown): GimerraDataFile {
  if (!isRecord(raw)) {
    throw new Error('Invalid JSON structure: expected an object.');
  }
  if (raw.schemaVersion !== 1) {
    throw new Error('Unsupported schemaVersion: expected 1.');
  }
  if (!isRecord(raw.vocabularies)) {
    throw new Error('Invalid JSON structure: missing "vocabularies" object.');
  }
  if (!Array.isArray(raw.games)) {
    throw new Error('Invalid JSON structure: "games" must be an array.');
  }
  const { data } = parseAndMigrateGimerraDocument(JSON.stringify(raw));
  return data;
}

function readPreservedBackup(storage?: Storage | null): PreservedDocument | null {
  const res = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.RECOVERY_BACKUP,
    LEGACY_STORAGE_KEYS.RECOVERY_BACKUP,
    storage
  );
  if (!res.ok || !res.value) return null;
  try {
    const parsed: unknown = JSON.parse(res.value);
    if (
      isRecord(parsed) &&
      typeof parsed.rawText === 'string' &&
      typeof parsed.fileName === 'string' &&
      typeof parsed.message === 'string' &&
      typeof parsed.capturedAt === 'string' &&
      (parsed.reason === 'corrupted_json' ||
        parsed.reason === 'unsupported_version' ||
        parsed.reason === 'invalid_schema')
    ) {
      return parsed as unknown as PreservedDocument;
    }
    return null;
  } catch {
    return null;
  }
}

export function preserveRecoveryDocument(
  doc: PreservedDocument,
  storage?: Storage | null
): { ok: boolean; error: string | null } {
  const writeRes = safeSetLocalItem(
    STORAGE_KEYS.RECOVERY_BACKUP,
    JSON.stringify(doc),
    storage
  );
  return { ok: writeRes.ok, error: writeRes.error ?? null };
}

export function clearPreservedRecovery(
  options?: { alsoClearCorruptedDraft?: boolean },
  storage?: Storage | null
): void {
  safeRemoveLocalItem(STORAGE_KEYS.RECOVERY_BACKUP, storage);
  safeRemoveLocalItem(LEGACY_STORAGE_KEYS.RECOVERY_BACKUP, storage);
  if (options?.alsoClearCorruptedDraft) {
    clearWorkingCopy(storage);
  }
}

export function parseDraftMeta(raw: string | null, fallbackFileName: string): DraftMeta {
  const fallback: DraftMeta = {
    fileName: fallbackFileName || 'gimerra-data.json',
    updatedAt: new Date().toISOString(),
    hasDiskTarget: false,
    hasUnsavedDiskChanges: false,
    lastDiskModified: null,
    lastDiskSize: null,
    lastDiskContentHash: null,
  };
  if (!raw) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return fallback;
    return {
      fileName:
        typeof parsed.fileName === 'string' && parsed.fileName.trim().length > 0
          ? parsed.fileName
          : fallback.fileName,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.length > 0
          ? parsed.updatedAt
          : fallback.updatedAt,
      hasDiskTarget: Boolean(parsed.hasDiskTarget),
      hasUnsavedDiskChanges: Boolean(parsed.hasUnsavedDiskChanges),
      lastDiskModified:
        typeof parsed.lastDiskModified === 'number' ? parsed.lastDiskModified : null,
      lastDiskSize: typeof parsed.lastDiskSize === 'number' ? parsed.lastDiskSize : null,
      lastDiskContentHash:
        typeof parsed.lastDiskContentHash === 'string' ? parsed.lastDiskContentHash : null,
      datasetId: typeof parsed.datasetId === 'string' ? parsed.datasetId : undefined,
      revision:
        typeof parsed.revision === 'number' && Number.isSafeInteger(parsed.revision)
          ? parsed.revision
          : undefined,
      closedForSwitch: Boolean(parsed.closedForSwitch),
      migratedFromLocalStorage: Boolean(parsed.migratedFromLocalStorage),
    };
  } catch {
    return fallback;
  }
}

export function saveWorkingCopy(
  data: GimerraDataFile,
  meta: DraftMeta,
  storage?: Storage | null
): { ok: boolean; error: string | null } {
  const dataRes = safeSetLocalItem(STORAGE_KEYS.DRAFT_DATA, JSON.stringify(data), storage);
  const nameRes = safeSetLocalItem(STORAGE_KEYS.DRAFT_FILENAME, meta.fileName, storage);
  const metaRes = safeSetLocalItem(STORAGE_KEYS.DRAFT_META, JSON.stringify(meta), storage);
  if (!dataRes.ok) return { ok: false, error: dataRes.error ?? 'Failed to save local draft.' };
  if (!nameRes.ok) return { ok: false, error: nameRes.error ?? 'Failed to save draft filename.' };
  if (!metaRes.ok) return { ok: false, error: metaRes.error ?? 'Failed to save draft metadata.' };
  return { ok: true, error: null };
}

export function clearWorkingCopy(storage?: Storage | null): void {
  safeRemoveLocalItem(STORAGE_KEYS.DRAFT_DATA, storage);
  safeRemoveLocalItem(STORAGE_KEYS.DRAFT_FILENAME, storage);
  safeRemoveLocalItem(STORAGE_KEYS.DRAFT_META, storage);
  safeRemoveLocalItem(LEGACY_STORAGE_KEYS.DRAFT_DATA, storage);
  safeRemoveLocalItem(LEGACY_STORAGE_KEYS.DRAFT_FILENAME, storage);
  safeRemoveLocalItem(LEGACY_STORAGE_KEYS.DRAFT_META, storage);
}

export function loadWorkingCopy(storage?: Storage | null): LoadWorkingCopyResult {
  const availability = isLocalStorageAvailable(storage);
  if (!availability.available) {
    return {
      kind: 'storage-blocked',
      error: availability.error ?? 'Browser localStorage is blocked or unavailable.',
    };
  }

  const existingBackup = readPreservedBackup(storage);
  const rawRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.DRAFT_DATA,
    LEGACY_STORAGE_KEYS.DRAFT_DATA,
    storage
  );
  if (!rawRes.ok) {
    return {
      kind: 'storage-blocked',
      error: rawRes.error ?? 'Failed to read local draft from browser storage.',
    };
  }

  if (!rawRes.value) {
    return { kind: 'empty', preservedBackup: existingBackup };
  }

  const fileNameRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.DRAFT_FILENAME,
    LEGACY_STORAGE_KEYS.DRAFT_FILENAME,
    storage
  );
  const metaRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.DRAFT_META,
    LEGACY_STORAGE_KEYS.DRAFT_META,
    storage
  );
  const fallbackFileName =
    fileNameRes.ok && fileNameRes.value ? fileNameRes.value : 'gimerra-data.json';
  const meta = parseDraftMeta(metaRes.ok ? metaRes.value : null, fallbackFileName);

  try {
    const { data, migratedFrom, warnings } = parseAndMigrateGimerraDocument(rawRes.value);
    let storageError: string | null = null;
    let preservedBackup = existingBackup;

    if (migratedFrom) {
      const backup: PreservedDocument = {
        rawText: rawRes.value,
        fileName: meta.fileName,
        reason: 'invalid_schema',
        message: `Original document preserved before migrating from ${migratedFrom} to schemaVersion 1.`,
        capturedAt: new Date().toISOString(),
      };
      const preserveRes = preserveRecoveryDocument(backup, storage);
      if (preserveRes.ok) {
        preservedBackup = backup;
      } else {
        storageError = preserveRes.error;
      }

      const saveRes = saveWorkingCopy(
        data,
        {
          ...meta,
          updatedAt: new Date().toISOString(),
        },
        storage
      );
      if (!saveRes.ok) {
        storageError = storageError ?? saveRes.error;
      }
    }

    return {
      kind: 'loaded',
      data,
      fileName: meta.fileName,
      meta,
      migratedFrom,
      warnings,
      preservedBackup,
      storageError,
    };
  } catch (err) {
    const incompatible =
      err instanceof IncompatibleDocumentError
        ? err
        : new IncompatibleDocumentError(
            'corrupted_json',
            err instanceof Error ? err.message : 'Unable to parse stored Gimerra document.',
            rawRes.value
          );

    const preserved: PreservedDocument = {
      rawText: incompatible.rawText,
      fileName: meta.fileName,
      reason: incompatible.reason,
      message: incompatible.message,
      capturedAt: new Date().toISOString(),
    };
    const preserveRes = preserveRecoveryDocument(preserved, storage);

    return {
      kind: 'corrupted',
      preserved,
      storageError: preserveRes.ok ? null : preserveRes.error,
    };
  }
}

export function loadDraftFromLocalStorage(): {
  data: GimerraDataFile;
  fileName: string;
} | null {
  const result = loadWorkingCopy();
  if (result.kind !== 'loaded') return null;
  return { data: result.data, fileName: result.fileName };
}

export function saveDraftToLocalStorage(data: GimerraDataFile, fileName: string): void {
  saveWorkingCopy(data, {
    fileName,
    updatedAt: new Date().toISOString(),
    hasDiskTarget: false,
    hasUnsavedDiskChanges: false,
    lastDiskModified: null,
    lastDiskSize: null,
    lastDiskContentHash: null,
  });
}

export function clearDraftFromLocalStorage(): void {
  clearWorkingCopy();
}

function openJsonFileViaInput(): Promise<OpenedJsonResult | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.className = 'sr-only';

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
        const rawText = await file.text();
        const { data, migratedFrom, warnings } = parseAndMigrateGimerraDocument(rawText);
        resolve({
          data,
          fileName: file.name || 'gimerra-data.json',
          handle: null,
          snapshot: createDiskSnapshot(file, rawText),
          migratedFrom,
          warnings,
          rawText,
        });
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

export function importJsonCopyViaInput(): Promise<OpenedJsonResult | null> {
  return openJsonFileViaInput();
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
      const rawText = await file.text();
      const { data, migratedFrom, warnings } = parseAndMigrateGimerraDocument(rawText);
      return {
        data,
        fileName: handle.name || file.name || 'gimerra-data.json',
        handle,
        snapshot: createDiskSnapshot(file, rawText),
        migratedFrom,
        warnings,
        rawText,
      };
    } catch (err) {
      if (isAbortError(err)) return null;
      throw err instanceof Error ? err : new Error('Failed to open JSON file.');
    }
  }

  return openJsonFileViaInput();
}

export async function readFromFileHandle(handle: FsaFileHandle): Promise<{
  data: GimerraDataFile;
  fileName: string;
  snapshot: DiskSnapshot;
  migratedFrom: string | null;
  warnings: string[];
  rawText: string;
}> {
  if (typeof handle.queryPermission === 'function') {
    const perm = await handle.queryPermission({ mode: 'read' });
    if (perm === 'denied') {
      throw new PermissionLostError('denied', 'Permission to read the disk file was denied.');
    }
  }
  const file = await handle.getFile();
  const rawText = await file.text();
  const { data, migratedFrom, warnings } = parseAndMigrateGimerraDocument(rawText);
  return {
    data,
    fileName: handle.name || file.name || 'gimerra-data.json',
    snapshot: createDiskSnapshot(file, rawText),
    migratedFrom,
    warnings,
    rawText,
  };
}

async function verifyBaselineUnchanged(
  handle: FsaFileHandle,
  expectedSnapshot: DiskSnapshot,
  stageLabel: 'pre-write' | 'pre-close'
): Promise<void> {
  let currentFile: File;
  let currentRaw: string;
  try {
    currentFile = await handle.getFile();
    currentRaw = await currentFile.text();
  } catch (err) {
    if (isPermissionError(err)) {
      throw new PermissionLostError('denied');
    }
    const detail = err instanceof Error && err.message ? `: ${err.message}` : '';
    throw new Error(
      `Save aborted (${stageLabel}): unable to verify the current disk file baseline${detail}`
    );
  }

  if (currentRaw !== expectedSnapshot.rawText) {
    throw new ExternalFileConflictError({
      fileName: handle.name || currentFile.name || 'gimerra-data.json',
      detectedAt: new Date().toISOString(),
      externalModified:
        typeof currentFile.lastModified === 'number' ? currentFile.lastModified : Date.now(),
      externalSize:
        typeof currentFile.size === 'number' ? currentFile.size : currentRaw.length,
      externalRawText: currentRaw,
      message:
        'This JSON file was modified outside Gimerra. Reload from disk or overwrite to resolve the conflict.',
    });
  }
}

export async function writeToFileHandle(
  handle: FsaFileHandle,
  data: GimerraDataFile,
  options: WriteToFileOptions = {}
): Promise<DiskSnapshot> {
  if (typeof handle.queryPermission === 'function') {
    let state = await handle.queryPermission({ mode: 'readwrite' });
    if (
      state !== 'granted' &&
      options.requestPermission &&
      typeof handle.requestPermission === 'function'
    ) {
      state = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (state !== 'granted') {
      throw new PermissionLostError(state === 'denied' ? 'denied' : 'prompt');
    }
  }

  // Fail closed on baseline reread errors and compare exact raw bytes before creating writable stream.
  if (options.expectedSnapshot && !options.forceOverwrite) {
    await verifyBaselineUnchanged(handle, options.expectedSnapshot, 'pre-write');
  }

  const serialized = `${JSON.stringify(data, null, 2)}\n`;
  let writable: FsaWritableFileStream | null = null;
  try {
    writable = await handle.createWritable();
    await writable.write(serialized);

    // Re-check exact raw baseline immediately before committing the staged write.
    if (options.expectedSnapshot && !options.forceOverwrite) {
      await verifyBaselineUnchanged(handle, options.expectedSnapshot, 'pre-close');
    }

    await writable.close();
  } catch (err) {
    if (writable && typeof writable.abort === 'function') {
      try {
        await writable.abort();
      } catch {
        // Ignore abort cleanup error.
      }
    }
    if (err instanceof ExternalFileConflictError || err instanceof PermissionLostError) {
      throw err;
    }
    if (isPermissionError(err)) {
      throw new PermissionLostError('denied');
    }
    throw err instanceof Error ? err : new Error('Failed to write JSON file to disk.');
  }

  // Verify exact persisted disk bytes after close so "Saved to disk" is never reported falsely.
  let verifiedFile: File;
  let verifiedRaw: string;
  try {
    verifiedFile = await handle.getFile();
    verifiedRaw = await verifiedFile.text();
  } catch (err) {
    if (isPermissionError(err)) {
      throw new PermissionLostError('denied');
    }
    const detail = err instanceof Error && err.message ? `: ${err.message}` : '';
    throw new Error(
      `Disk write verification failed: could not reread the saved file${detail}`
    );
  }

  if (verifiedRaw !== serialized) {
    throw new Error(
      'Disk write verification failed: saved file contents do not match expected JSON.'
    );
  }

  return {
    lastModified:
      typeof verifiedFile.lastModified === 'number' ? verifiedFile.lastModified : Date.now(),
    size: typeof verifiedFile.size === 'number' ? verifiedFile.size : verifiedRaw.length,
    contentHash: computeContentHash(verifiedRaw),
    rawText: verifiedRaw,
  };
}

export async function createNewJsonFile(
  initialData: GimerraDataFile = createEmptyDataFile()
): Promise<OpenedJsonResult | null> {
  const fresh: GimerraDataFile = {
    ...initialData,
    exportedAt: new Date().toISOString(),
  };
  const rawText = `${JSON.stringify(fresh, null, 2)}\n`;

  if (isFileSystemAccessSupported()) {
    const win = getFsaWindow();
    try {
      const handle = await win.showSaveFilePicker!({
        suggestedName: 'gimerra-data.json',
        types: JSON_PICKER_TYPES,
      });

      // Refuse to overwrite a non-empty existing file during "Create new file".
      let existingFile: File | null = null;
      try {
        existingFile = await handle.getFile();
      } catch (readErr) {
        if (isPermissionError(readErr)) {
          throw new PermissionLostError('denied');
        }
        // Newly picked handles may throw NotFoundError before first write on some browsers.
        const name = (readErr as { name?: unknown } | null)?.name;
        if (name !== 'NotFoundError') {
          throw readErr instanceof Error
            ? readErr
            : new Error('Unable to inspect selected target file.');
        }
      }
      if (existingFile) {
        const existingRaw = await existingFile.text();
        if (existingRaw.trim().length > 0) {
          throw new Error(
            'Selected file already contains data. Choose a new empty filename or use Open to load it.'
          );
        }
      }

      const snapshot = await writeToFileHandle(handle, fresh, { forceOverwrite: true });
      return {
        data: fresh,
        fileName: handle.name || 'gimerra-data.json',
        handle,
        snapshot,
        migratedFrom: null,
        warnings: [],
        rawText,
      };
    } catch (err) {
      if (isAbortError(err)) return null;
      throw err instanceof Error ? err : new Error('Failed to create JSON file.');
    }
  }

  return {
    data: fresh,
    fileName: 'gimerra-data.json',
    handle: null,
    snapshot: null,
    migratedFrom: null,
    warnings: [],
    rawText,
  };
}

export function downloadRawRecoveryFile(rawText: string, fileName = 'gimerra-recovery.json'): void {
  const blob = new Blob([rawText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadBackupJson(
  data: GimerraDataFile,
  fileName = 'gimerra-data.json'
): void {
  const payload: GimerraDataFile = {
    ...data,
    exportedAt: new Date().toISOString(),
  };
  downloadRawRecoveryFile(`${JSON.stringify(payload, null, 2)}\n`, fileName);
}

export function createExampleDataFile(): GimerraDataFile {
  return {
    schemaVersion: 1,
    datasetId: 'ds_gimerra_example_v1',
    revision: 0,
    exportedAt: new Date().toISOString(),
    settings: {
      currency: 'IDR',
    },
    vocabularies: {
      stores: [...createEmptyDataFile().vocabularies.stores],
      experiences: [...createEmptyDataFile().vocabularies.experiences],
      categories: [...createEmptyDataFile().vocabularies.categories],
    },
    games: [
      {
        id: 'gm_001',
        name: "Baldur's Gate 3",
        backlogStatus: 'Playing',
        myRating: 'S — Best',
        boughtPrice: 699999.0,
        playPriority: 'P1 — Must Play',
        gameplayExperience: 'Epic Adventure',
        category: ['RPG', 'Narrative'],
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
        playPriority: 'P2 — High',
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
