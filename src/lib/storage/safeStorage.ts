import type { Language, ThemeMode } from '../../types/game';

export const GIMME_STORAGE_PREFIX = 'gimme:';

export const STORAGE_KEYS = {
  DRAFT_DATA: 'gimme:draftData',
  DRAFT_FILENAME: 'gimme:draftFileName',
  DRAFT_META: 'gimme:draftMeta',
  RECOVERY_BACKUP: 'gimme:recoveryBackup',
  THEME: 'gimme:theme',
  HIDE_PRICES: 'gimme:hidePrices',
  LANGUAGE: 'gimme:language',
} as const;

export const SESSION_KEYS = {
  ASSET_RELOAD_ATTEMPTED: 'gimme:assetReloadAttempted',
} as const;

export interface StorageReadResult {
  ok: boolean;
  value: string | null;
  error?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export interface ValidatedPreferences {
  theme: ThemeMode;
  language: Language;
  hidePrices: boolean;
  storageBlocked: boolean;
  storageError: string | null;
  repairedKeys: string[];
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Browser storage is unavailable or blocked.';
}

function getDefaultLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function safeGetItemFrom(storage: Storage | null, key: string): StorageReadResult {
  if (!storage) {
    return { ok: false, value: null, error: 'Browser storage is unavailable.' };
  }
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch (error) {
    return { ok: false, value: null, error: getErrorMessage(error) };
  }
}

function safeSetItemIn(
  storage: Storage | null,
  key: string,
  value: string
): StorageWriteResult {
  if (!storage) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }
  try {
    storage.setItem(key, value);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: getErrorMessage(error) };
  }
}

function safeRemoveItemFrom(storage: Storage | null, key: string): StorageWriteResult {
  if (!storage) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }
  try {
    storage.removeItem(key);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: getErrorMessage(error) };
  }
}

export function safeGetLocalItem(key: string, storage?: Storage | null): StorageReadResult {
  return safeGetItemFrom(storage === undefined ? getDefaultLocalStorage() : storage, key);
}

export function safeSetLocalItem(
  key: string,
  value: string,
  storage?: Storage | null
): StorageWriteResult {
  return safeSetItemIn(storage === undefined ? getDefaultLocalStorage() : storage, key, value);
}

export function safeRemoveLocalItem(key: string, storage?: Storage | null): StorageWriteResult {
  return safeRemoveItemFrom(storage === undefined ? getDefaultLocalStorage() : storage, key);
}

export function safeGetSessionItem(key: string, storage?: Storage | null): StorageReadResult {
  return safeGetItemFrom(storage === undefined ? getDefaultSessionStorage() : storage, key);
}

export function safeSetSessionItem(
  key: string,
  value: string,
  storage?: Storage | null
): StorageWriteResult {
  return safeSetItemIn(storage === undefined ? getDefaultSessionStorage() : storage, key, value);
}

export function safeRemoveSessionItem(key: string, storage?: Storage | null): StorageWriteResult {
  return safeRemoveItemFrom(storage === undefined ? getDefaultSessionStorage() : storage, key);
}

export function isLocalStorageAvailable(storage?: Storage | null): {
  available: boolean;
  error: string | null;
} {
  const target = storage === undefined ? getDefaultLocalStorage() : storage;
  if (!target) {
    return { available: false, error: 'Browser localStorage is unavailable or blocked.' };
  }
  const probeKey = `${GIMME_STORAGE_PREFIX}__probe__`;
  try {
    target.setItem(probeKey, '1');
    target.removeItem(probeKey);
    return { available: true, error: null };
  } catch (error) {
    return { available: false, error: getErrorMessage(error) };
  }
}

/**
 * Deletes ONLY Gimme-scoped keys (`gimme:*`). Never calls `storage.clear()`,
 * ensuring sibling apps on the same origin (such as FINANS) are untouched.
 */
export function clearGimmeStorageOnly(storage?: Storage | null): {
  removedKeys: string[];
  error: string | null;
} {
  const target = storage === undefined ? getDefaultLocalStorage() : storage;
  if (!target) {
    return { removedKeys: [], error: 'Browser storage is unavailable.' };
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < target.length; i += 1) {
      const key = target.key(i);
      if (key && key.startsWith(GIMME_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    const removedKeys: string[] = [];
    for (const key of keysToRemove) {
      target.removeItem(key);
      removedKeys.push(key);
    }
    return { removedKeys, error: null };
  } catch (error) {
    return { removedKeys: [], error: getErrorMessage(error) };
  }
}

export function readValidatedPreferences(storage?: Storage | null): ValidatedPreferences {
  const availability = isLocalStorageAvailable(storage);
  if (!availability.available) {
    return {
      theme: 'light',
      language: 'en',
      hidePrices: false,
      storageBlocked: true,
      storageError: availability.error,
      repairedKeys: [],
    };
  }

  const repairedKeys: string[] = [];
  let theme: ThemeMode = 'light';
  let language: Language = 'en';
  let hidePrices = false;
  let storageError: string | null = null;
  let storageBlocked = false;

  const themeRes = safeGetLocalItem(STORAGE_KEYS.THEME, storage);
  if (!themeRes.ok) {
    storageBlocked = true;
    storageError = themeRes.error ?? 'Failed to read theme preference.';
  } else if (themeRes.value === 'dark' || themeRes.value === 'light') {
    theme = themeRes.value;
  } else if (themeRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.THEME);
    safeSetLocalItem(STORAGE_KEYS.THEME, 'light', storage);
  }

  const langRes = safeGetLocalItem(STORAGE_KEYS.LANGUAGE, storage);
  if (!langRes.ok) {
    storageBlocked = true;
    storageError = storageError ?? langRes.error ?? 'Failed to read language preference.';
  } else if (langRes.value === 'en' || langRes.value === 'id') {
    language = langRes.value;
  } else if (langRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.LANGUAGE);
    safeSetLocalItem(STORAGE_KEYS.LANGUAGE, 'en', storage);
  }

  const hideRes = safeGetLocalItem(STORAGE_KEYS.HIDE_PRICES, storage);
  if (!hideRes.ok) {
    storageBlocked = true;
    storageError = storageError ?? hideRes.error ?? 'Failed to read privacy preference.';
  } else if (hideRes.value === 'true' || hideRes.value === 'false') {
    hidePrices = hideRes.value === 'true';
  } else if (hideRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.HIDE_PRICES);
    safeSetLocalItem(STORAGE_KEYS.HIDE_PRICES, 'false', storage);
  }

  return {
    theme,
    language,
    hidePrices,
    storageBlocked,
    storageError,
    repairedKeys,
  };
}
