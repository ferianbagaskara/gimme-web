import type { Language, NavTab, ThemeMode } from '../../types/game';

export const GIMERRA_STORAGE_PREFIX = 'gimerra:';
export const LEGACY_GIMME_STORAGE_PREFIX = 'gimme:';

export const STORAGE_KEYS = {
  DRAFT_DATA: 'gimerra:draftData',
  DRAFT_FILENAME: 'gimerra:draftFileName',
  DRAFT_META: 'gimerra:draftMeta',
  RECOVERY_BACKUP: 'gimerra:recoveryBackup',
  THEME: 'gimerra:theme',
  HIDE_PRICES: 'gimerra:hidePrices',
  LANGUAGE: 'gimerra:lang',
  ACTIVE_TAB: 'gimerra:activeTab',
} as const;

export const LEGACY_STORAGE_KEYS = {
  DRAFT_DATA: 'gimme:draftData',
  DRAFT_FILENAME: 'gimme:draftFileName',
  DRAFT_META: 'gimme:draftMeta',
  RECOVERY_BACKUP: 'gimme:recoveryBackup',
  THEME: 'gimme:theme',
  HIDE_PRICES: 'gimme:hidePrices',
  LANGUAGE: ['gimme:language', 'gimme:lang'] as const,
} as const;

export const SESSION_KEYS = {
  ASSET_RELOAD_ATTEMPTED: 'gimerra:assetReloadAttempted',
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
  activeTab: NavTab;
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

/**
 * Reads `key` from localStorage, falling back once to legacy `gimme:*` key(s)
 * and silently copying the first matching legacy value to `key`.
 */
export function readLocalItemWithLegacyFallback(
  key: string,
  legacyKeys: string | readonly string[],
  storage?: Storage | null
): StorageReadResult {
  const current = safeGetLocalItem(key, storage);
  if (!current.ok || current.value !== null) {
    return current;
  }

  const candidates = typeof legacyKeys === 'string' ? [legacyKeys] : legacyKeys;
  for (const legacyKey of candidates) {
    const legacy = safeGetLocalItem(legacyKey, storage);
    if (!legacy.ok) {
      return legacy;
    }
    if (legacy.value !== null) {
      safeSetLocalItem(key, legacy.value, storage);
      return { ok: true, value: legacy.value };
    }
  }

  return { ok: true, value: null };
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
  const probeKey = `${GIMERRA_STORAGE_PREFIX}__probe__`;
  try {
    target.setItem(probeKey, '1');
    target.removeItem(probeKey);
    return { available: true, error: null };
  } catch (error) {
    return { available: false, error: getErrorMessage(error) };
  }
}

/**
 * Deletes ONLY Gimerra-scoped keys (`gimerra:*` and legacy `gimme:*`).
 * Never calls `storage.clear()`, ensuring sibling apps on the same origin (such as FINANS) are untouched.
 */
export function clearGimerraStorageOnly(storage?: Storage | null): {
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
      if (
        key &&
        (key.startsWith(GIMERRA_STORAGE_PREFIX) || key.startsWith(LEGACY_GIMME_STORAGE_PREFIX))
      ) {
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

export function isValidNavTab(value: string | null): value is NavTab {
  return value === 'overview' || value === 'library' || value === 'insights';
}

export function readValidatedPreferences(storage?: Storage | null): ValidatedPreferences {
  const availability = isLocalStorageAvailable(storage);
  if (!availability.available) {
    return {
      theme: 'light',
      language: 'en',
      hidePrices: false,
      activeTab: 'overview',
      storageBlocked: true,
      storageError: availability.error,
      repairedKeys: [],
    };
  }

  const repairedKeys: string[] = [];
  let theme: ThemeMode = 'light';
  let language: Language = 'en';
  let hidePrices = false;
  let activeTab: NavTab = 'overview';
  let storageError: string | null = null;
  let storageBlocked = false;

  const themeRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.THEME,
    LEGACY_STORAGE_KEYS.THEME,
    storage
  );
  if (!themeRes.ok) {
    storageBlocked = true;
    storageError = themeRes.error ?? 'Failed to read theme preference.';
  } else if (themeRes.value === 'dark' || themeRes.value === 'light') {
    theme = themeRes.value;
  } else if (themeRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.THEME);
    safeSetLocalItem(STORAGE_KEYS.THEME, 'light', storage);
  }

  const langRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.LANGUAGE,
    LEGACY_STORAGE_KEYS.LANGUAGE,
    storage
  );
  if (!langRes.ok) {
    storageBlocked = true;
    storageError = storageError ?? langRes.error ?? 'Failed to read language preference.';
  } else if (langRes.value === 'en' || langRes.value === 'id') {
    language = langRes.value;
  } else if (langRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.LANGUAGE);
    safeSetLocalItem(STORAGE_KEYS.LANGUAGE, 'en', storage);
  }

  const hideRes = readLocalItemWithLegacyFallback(
    STORAGE_KEYS.HIDE_PRICES,
    LEGACY_STORAGE_KEYS.HIDE_PRICES,
    storage
  );
  if (!hideRes.ok) {
    storageBlocked = true;
    storageError = storageError ?? hideRes.error ?? 'Failed to read privacy preference.';
  } else if (hideRes.value === 'true' || hideRes.value === 'false') {
    hidePrices = hideRes.value === 'true';
  } else if (hideRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.HIDE_PRICES);
    safeSetLocalItem(STORAGE_KEYS.HIDE_PRICES, 'false', storage);
  }

  const tabRes = safeGetLocalItem(STORAGE_KEYS.ACTIVE_TAB, storage);
  if (!tabRes.ok) {
    storageBlocked = true;
    storageError = storageError ?? tabRes.error ?? 'Failed to read active tab preference.';
  } else if (isValidNavTab(tabRes.value)) {
    activeTab = tabRes.value;
  } else if (tabRes.value !== null) {
    repairedKeys.push(STORAGE_KEYS.ACTIVE_TAB);
    safeSetLocalItem(STORAGE_KEYS.ACTIVE_TAB, 'overview', storage);
  }

  return {
    theme,
    language,
    hidePrices,
    activeTab,
    storageBlocked,
    storageError,
    repairedKeys,
  };
}
