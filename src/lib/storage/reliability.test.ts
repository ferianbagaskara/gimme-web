import { describe, expect, it, vi } from 'vitest';
import { createEmptyDataFile } from '../defaults';
import {
  handleDeploymentAssetFailure,
  isDeploymentAssetError,
} from '../startup/assetRecovery';
import type { DiskSnapshot, ExternalConflictState, GimerraDataFile } from '../../types/game';
import {
  clearWorkingCopy,
  computeContentHash,
  createNewJsonFile,
  ExternalFileConflictError,
  IncompatibleDocumentError,
  loadWorkingCopy,
  parseAndMigrateGimerraDocument,
  PermissionLostError,
  saveWorkingCopy,
  writeToFileHandle,
  type FsaFileHandle,
  type FsaPermissionState,
} from './fileStorage';
import {
  MAX_JSON_BYTES,
  parseJsonStrictNoDuplicateKeys,
  readFileTextStrictUtf8,
} from './jsonSafety';
import {
  clearGimerraStorageOnly,
  readValidatedPreferences,
  SESSION_KEYS,
  STORAGE_KEYS,
} from './safeStorage';
import { DiskSaveCoordinator } from './saveCoordinator';
import {
  clearWorkingCopyAtomic,
  GIMERRA_STORE_NAME,
  loadAndMigrateWorkingCopy,
  updateWorkingCopyMetaAtomic,
  writeWorkingCopyAtomic,
} from './workingCopyDb';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function createBlockedStorage(): Storage {
  const err = () => new Error('SecurityError: The operation is insecure.');
  return {
    get length(): number {
      throw err();
    },
    clear() {
      throw err();
    },
    getItem() {
      throw err();
    },
    key() {
      throw err();
    },
    removeItem() {
      throw err();
    },
    setItem() {
      throw err();
    },
  };
}

function makeSampleData(name = 'Hollow Knight', price = 165999): GimerraDataFile {
  const base = createEmptyDataFile();
  return {
    ...base,
    games: [
      {
        id: 'gm_test_1',
        name,
        backlogStatus: 'Playing',
        myRating: 'S — Best',
        boughtPrice: price,
        playPriority: 'P1 — Must Play',
        gameplayExperience: 'Challenging',
        category: ['Metroidvania'],
        gameStore: 'Steam',
        addedAt: '2026-12-01',
        updatedAt: '2026-12-20',
      },
    ],
  };
}

function createFakeFileHandle(options: {
  initialText: string;
  name?: string;
  lastModified?: number;
  permission?: FsaPermissionState;
  requestPermissionResult?: FsaPermissionState;
  onWriteStart?: () => void;
  onWriteEnd?: () => void;
  onAfterWriteBeforeClose?: () => void;
  getFileErrorOnCall?: number;
  writeError?: Error;
  corruptReadbackText?: string;
  writeDelayMs?: number;
}) {
  let content = options.initialText;
  let lastModified = options.lastModified ?? 1000;
  let permission: FsaPermissionState = options.permission ?? 'granted';
  let writeCount = 0;
  let getFileCalls = 0;
  let currentConcurrency = 0;
  let maxConcurrency = 0;
  let aborted = false;
  let closed = false;
  let lastCreateWritableOptions: { keepExistingData?: boolean } | undefined;
  const writes: string[] = [];
  const encoder = new TextEncoder();

  const handle: FsaFileHandle = {
    name: options.name ?? 'gimerra-data.json',
    async getFile() {
      getFileCalls += 1;
      if (options.getFileErrorOnCall && getFileCalls === options.getFileErrorOnCall) {
        throw new Error('I/O read error while checking baseline');
      }
      const current =
        closed && options.corruptReadbackText !== undefined
          ? options.corruptReadbackText
          : content;
      const bytes = encoder.encode(current);
      const mod = lastModified;
      return {
        name: handle.name,
        size: bytes.byteLength,
        lastModified: mod,
        async arrayBuffer() {
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        },
        async text() {
          return current;
        },
      } as unknown as File;
    },
    async queryPermission() {
      return permission;
    },
    async requestPermission() {
      permission = options.requestPermissionResult ?? permission;
      return permission;
    },
    async createWritable(opts?: { keepExistingData?: boolean }) {
      lastCreateWritableOptions = opts;
      let buffer = '';
      closed = false;
      return {
        async write(data: string) {
          buffer = data;
          options.onAfterWriteBeforeClose?.();
        },
        async close() {
          if (options.writeError) {
            throw options.writeError;
          }
          currentConcurrency += 1;
          maxConcurrency = Math.max(maxConcurrency, currentConcurrency);
          writeCount += 1;
          options.onWriteStart?.();
          if (options.writeDelayMs) {
            await new Promise((resolve) => setTimeout(resolve, options.writeDelayMs));
          }
          content = buffer;
          lastModified += 100;
          writes.push(buffer);
          closed = true;
          currentConcurrency -= 1;
          options.onWriteEnd?.();
        },
        async abort() {
          aborted = true;
          buffer = '';
        },
      };
    },
  };

  return {
    handle,
    getContent: () => content,
    wasAborted: () => aborted,
    setExternalContent: (next: string, nextMod = lastModified + 500) => {
      content = next;
      lastModified = nextMod;
    },
    setPermission: (next: FsaPermissionState) => {
      permission = next;
    },
    getStats: () => ({ writeCount, maxConcurrency, writes, getFileCalls, lastCreateWritableOptions }),
  };
}

function createFakeIdbFactory(options?: {
  failPutKey?: string;
  failPutCallNumber?: { key: string; call: number };
  hangOpen?: boolean;
}) {
  const stores = new Map<string, Map<string, unknown>>();
  const putCounts = new Map<string, number>();

  const clone = <T,>(value: T): T =>
    value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

  const factory = {
    open(_name: string) {
      const req = {
        result: null as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };

      queueMicrotask(() => {
        if (options?.hangOpen) return;
        const db = {
          objectStoreNames: {
            contains: (storeName: string) => stores.has(storeName),
          },
          createObjectStore: (storeName: string) => {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
          },
          close: () => undefined,
          transaction: (storeName: string) => {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
            const liveStore = stores.get(storeName)!;
            const snapshot = new Map(liveStore);
            let aborted = false;
            let pending = 0;
            let scheduledFinish = false;

            const tx = {
              error: null as DOMException | null,
              oncomplete: null as (() => void) | null,
              onerror: null as (() => void) | null,
              onabort: null as (() => void) | null,
              abort() {
                aborted = true;
                // Restore snapshot on abort (atomic rollback).
                stores.set(storeName, snapshot);
                queueMicrotask(() => tx.onabort?.());
              },
              objectStore: () => ({
                get(key: string) {
                  pending += 1;
                  const getReq = {
                    result: undefined as unknown,
                    error: null as DOMException | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    getReq.result = clone(liveStore.get(key));
                    getReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return getReq;
                },
                put(value: { id: string }) {
                  pending += 1;
                  const putReq = {
                    result: value.id,
                    error: null as Error | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    const count = (putCounts.get(value.id) ?? 0) + 1;
                    putCounts.set(value.id, count);
                    const failByCall =
                      options?.failPutCallNumber &&
                      options.failPutCallNumber.key === value.id &&
                      options.failPutCallNumber.call === count;
                    if ((options?.failPutKey && value.id === options.failPutKey) || failByCall) {
                      aborted = true;
                      stores.set(storeName, snapshot);
                      putReq.error = new Error(`Simulated put failure for ${value.id}`);
                      tx.error = putReq.error as unknown as DOMException;
                      putReq.onerror?.();
                      tx.onabort?.();
                      return;
                    }
                    liveStore.set(value.id, clone(value));
                    putReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return putReq;
                },
                delete(key: string) {
                  pending += 1;
                  const delReq = {
                    error: null as DOMException | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    liveStore.delete(key);
                    delReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return delReq;
                },
              }),
            };

            function finishIfIdle() {
              if (aborted || pending > 0 || scheduledFinish) return;
              scheduledFinish = true;
              queueMicrotask(() => {
                if (!aborted && pending === 0) tx.oncomplete?.();
              });
            }

            return tx as unknown as IDBTransaction;
          },
        } as unknown as IDBDatabase;

        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });

      return req as unknown as IDBOpenDBRequest;
    },
    deleteDatabase() {
      stores.clear();
      const delReq = {
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => delReq.onsuccess?.());
      return delReq as unknown as IDBOpenDBRequest;
    },
  };

  return {
    factory: factory as unknown as IDBFactory,
    getRecord: (key: string) => stores.get(GIMERRA_STORE_NAME)?.get(key) as unknown,
  };
}

describe('strict JSON safety', () => {
  it('rejects duplicate object keys including unicode-escaped duplicates', () => {
    expect(() => parseJsonStrictNoDuplicateKeys('{"a":1,"a":2}')).toThrow(/Duplicate JSON key/i);
    expect(() => parseJsonStrictNoDuplicateKeys('{"a":1,"\\u0061":2}')).toThrow(
      /Duplicate JSON key/i
    );
    expect(() =>
      parseJsonStrictNoDuplicateKeys('{"nested":{"x":1,"x":2}}')
    ).toThrow(/Duplicate JSON key/i);
  });

  it('rejects oversized JSON payloads above 10 MiB limit', () => {
    const oversized = `"${'x'.repeat(MAX_JSON_BYTES + 10)}"`;
    expect(() => parseJsonStrictNoDuplicateKeys(oversized)).toThrow(/safety limit/i);
  });

  it('rejects dangerous keys (including unicode-escaped), oversized blobs before read, and malformed UTF-8', async () => {
    expect(() => parseJsonStrictNoDuplicateKeys('{"__proto__":{"polluted":true}}')).toThrow(
      /Dangerous JSON key/i
    );
    expect(() =>
      parseJsonStrictNoDuplicateKeys('{"\\u005f\\u005fproto\\u005f\\u005f":{}}')
    ).toThrow(/Dangerous JSON key/i);
    expect(() => parseJsonStrictNoDuplicateKeys('{"nested":{"constructor":{}}}')).toThrow(
      /Dangerous JSON key/i
    );
    expect(() => parseJsonStrictNoDuplicateKeys('{"prototype":{}}')).toThrow(
      /Dangerous JSON key/i
    );

    const arrayBufferSpy = vi.fn(async () => new ArrayBuffer(0));
    const hugeBlob = {
      size: MAX_JSON_BYTES + 1,
      arrayBuffer: arrayBufferSpy,
    } as unknown as Blob;
    await expect(readFileTextStrictUtf8(hugeBlob)).rejects.toThrow(/safety limit/i);
    expect(arrayBufferSpy).not.toHaveBeenCalled();

    const invalidUtf8 = new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]);
    const badBlob = new Blob([invalidUtf8], { type: 'application/json' });
    await expect(readFileTextStrictUtf8(badBlob)).rejects.toThrow(/Invalid UTF-8/i);
  });

  it('rejects invalid canonical v1 fields without silently normalizing them', () => {
    const sample = makeSampleData('Strict Game', 10000);
    const badStatus = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], backlogStatus: 'BogusStatus' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badStatus)).toThrow(/Invalid backlogStatus/i);

    const badRating = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], myRating: 'Z — Unknown' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badRating)).toThrow(/Invalid myRating/i);

    const badPriority = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], playPriority: 'P9 — Nope' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badPriority)).toThrow(/Invalid playPriority/i);

    const badPrice = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], boughtPrice: -10 }],
    });
    expect(() => parseAndMigrateGimerraDocument(badPrice)).toThrow(/Invalid boughtPrice/i);

    const badCurrency = JSON.stringify({
      ...sample,
      settings: { currency: 'BTC' },
    });
    expect(() => parseAndMigrateGimerraDocument(badCurrency)).toThrow(/Invalid settings\.currency/i);

    const legacyPriority = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], playPriority: 'S — Must Play' }],
    });
    const migrated = parseAndMigrateGimerraDocument(legacyPriority);
    expect(migrated.migratedFrom).toBe('v1-legacy-fields');
    expect(migrated.data.games[0].playPriority).toBe('P1 — Must Play');
  });

  it('rejects duplicate game IDs and missing IDs in v1 schema parsing', () => {
    const sample = makeSampleData('Game One');
    const dupDoc = JSON.stringify({
      ...sample,
      games: [sample.games[0], { ...sample.games[0], name: 'Game Two' }],
    });
    expect(() => parseAndMigrateGimerraDocument(dupDoc)).toThrow(/Duplicate game id/i);

    const badV1 = JSON.stringify({
      schemaVersion: 1,
      vocabularies: { stores: ['N/A'], experiences: [], categories: [] },
      games: [{ name: 'No ID Game', backlogStatus: 'Not Started' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badV1)).toThrow(IncompatibleDocumentError);
  });
});

describe('safe storage & preference validation', () => {
  it('handles blocked localStorage gracefully without throwing', () => {
    const blocked = createBlockedStorage();
    const prefs = readValidatedPreferences(blocked);
    expect(prefs.storageBlocked).toBe(true);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.activeTab).toBe('overview');
    expect(prefs.storageError).toContain('SecurityError');

    const loadRes = loadWorkingCopy(blocked);
    expect(loadRes.kind).toBe('storage-blocked');
  });

  it('repairs invalid Gimerra preference values (including activeTab) without touching sibling keys', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.THEME]: 'neon-purple',
      [STORAGE_KEYS.LANGUAGE]: 'fr',
      [STORAGE_KEYS.HIDE_PRICES]: 'maybe',
      [STORAGE_KEYS.ACTIVE_TAB]: 'settings',
      'finans:theme': 'dark',
      'finans:currency': 'IDR',
    });

    const prefs = readValidatedPreferences(storage);
    expect(prefs.storageBlocked).toBe(false);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.activeTab).toBe('overview');
    expect(prefs.repairedKeys).toHaveLength(4);

    expect(storage.getItem(STORAGE_KEYS.ACTIVE_TAB)).toBe('overview');
    expect(storage.getItem('finans:theme')).toBe('dark');
    expect(storage.getItem('finans:currency')).toBe('IDR');
  });

  it('scopes cleanup strictly to gimerra:* and legacy gimme:* and leaves sibling keys untouched', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: '{"schemaVersion":1}',
      [STORAGE_KEYS.DRAFT_META]: '{"fileName":"gimerra-data.json"}',
      [STORAGE_KEYS.DRAFT_FILENAME]: 'gimerra-data.json',
      [STORAGE_KEYS.RECOVERY_BACKUP]: '{"rawText":"{bad"}',
      [STORAGE_KEYS.THEME]: 'dark',
      'gimme:theme': 'light',
      'gimme:draftData': '{"schemaVersion":1}',
      'finans:accounts': '[{"id":"a1"}]',
      other_app_key: 'keep-me',
    });

    clearWorkingCopy(storage);
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');

    const cleared = clearGimerraStorageOnly(storage);
    expect(cleared.error).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBeNull();
    expect(storage.getItem('gimme:theme')).toBeNull();
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');
    expect(storage.getItem('other_app_key')).toBe('keep-me');
  });
});

describe('IndexedDB working copy & verified legacy migration', () => {
  it('supports atomic compare-and-swap versioning and preserves previous snapshot', async () => {
    const fakeIdb = createFakeIdbFactory();
    const data1 = makeSampleData('First Game', 10000);
    const data2 = makeSampleData('Second Game', 20000);
    const meta = {
      fileName: 'gimerra-data.json',
      updatedAt: '2026-12-26T00:00:00.000Z',
      hasDiskTarget: false,
      hasUnsavedDiskChanges: false,
      lastDiskModified: null,
      lastDiskSize: null,
      lastDiskContentHash: null,
    };

    const w1 = await writeWorkingCopyAtomic(data1, meta, 0, { idbFactory: fakeIdb.factory });
    expect(w1.ok).toBe(true);
    expect(w1.version).toBe(1);

    // Stale CAS write (expectedVersion 0 when active is 1) MUST abort cleanly.
    const stale = await writeWorkingCopyAtomic(data2, meta, 0, { idbFactory: fakeIdb.factory });
    expect(stale.ok).toBe(false);
    expect(stale.conflict).toBe(true);
    expect(stale.currentVersion).toBe(1);

    // Matching CAS write succeeds and moves active -> previous.
    const w2 = await writeWorkingCopyAtomic(data2, meta, 1, { idbFactory: fakeIdb.factory });
    expect(w2.ok).toBe(true);
    expect(w2.version).toBe(2);

    const prev = fakeIdb.getRecord('previous') as { version: number; data: GimerraDataFile };
    expect(prev.version).toBe(1);
    expect(prev.data.games[0].name).toBe('First Game');
  });

  it('backs up and verifies legacy gimme:* draft before migrating, and NEVER deletes originals or sibling keys', async () => {
    const fakeIdb = createFakeIdbFactory();
    const legacySample = makeSampleData('Hades II', 250000);
    const legacyRaw = JSON.stringify(legacySample);
    const storage = createMemoryStorage({
      'gimme:draftData': legacyRaw,
      'gimme:draftFileName': 'legacy-games.json',
      'finans:data': '{"safe":true}',
    });

    const loaded = await loadAndMigrateWorkingCopy({
      idbFactory: fakeIdb.factory,
      localStorage: storage,
    });
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.fileName).toBe('legacy-games.json');
      expect(loaded.data.games[0].name).toBe('Hades II');
      expect(loaded.migratedFrom).toContain('legacy gimme localStorage');
    }

    // Original keys & sibling keys are untouched.
    expect(storage.getItem('gimme:draftData')).toBe(legacyRaw);
    expect(storage.getItem('finans:data')).toBe('{"safe":true}');

    // Verified backup exists in IndexedDB.
    const backup = fakeIdb.getRecord('legacy-migration-backup') as {
      rawText: string;
      migratedAt: string | null;
    };
    expect(backup.rawText).toBe(legacyRaw);
    expect(backup.migratedAt).not.toBeNull();
  });

  it('supports atomic meta-only update and atomic CAS clear preserving previous rawText', async () => {
    const fakeIdb = createFakeIdbFactory();
    const data1 = { ...makeSampleData('Meta Game', 10000), revision: 1 };
    const data2 = { ...makeSampleData('Newer Game', 20000), revision: 2 };
    const meta = {
      fileName: 'gimerra-data.json',
      updatedAt: '2026-12-26T00:00:00.000Z',
      hasDiskTarget: true,
      hasUnsavedDiskChanges: true,
      lastDiskModified: null,
      lastDiskSize: null,
      lastDiskContentHash: null,
    };

    const w1 = await writeWorkingCopyAtomic(data1, meta, 0, { idbFactory: fakeIdb.factory });
    expect(w1.ok).toBe(true);
    const w2 = await writeWorkingCopyAtomic(data2, meta, w1.version!, { idbFactory: fakeIdb.factory });
    expect(w2.ok).toBe(true);

    // Delayed meta update for older rev 1 MUST fail closed and NOT overwrite rev 2.
    const staleMeta = await updateWorkingCopyMetaAtomic(
      w1.version!,
      data1.datasetId,
      data1.revision,
      { hasUnsavedDiskChanges: false },
      { idbFactory: fakeIdb.factory }
    );
    expect(staleMeta.ok).toBe(false);
    expect(staleMeta.conflict).toBe(true);

    const activeAfterStale = fakeIdb.getRecord('active') as { data: GimerraDataFile; rawText: string };
    expect(activeAfterStale.data.revision).toBe(2);
    expect(activeAfterStale.rawText).toContain('Newer Game');

    // Matching meta update updates only metadata and keeps rawText intact.
    const okMeta = await updateWorkingCopyMetaAtomic(
      w2.version!,
      data2.datasetId,
      data2.revision,
      { hasUnsavedDiskChanges: false, lastDiskContentHash: 'deadbeef' },
      { idbFactory: fakeIdb.factory }
    );
    expect(okMeta.ok).toBe(true);
    const activeAfterMeta = fakeIdb.getRecord('active') as {
      data: GimerraDataFile;
      meta: { hasUnsavedDiskChanges: boolean; lastDiskContentHash: string };
    };
    expect(activeAfterMeta.meta.hasUnsavedDiskChanges).toBe(false);
    expect(activeAfterMeta.meta.lastDiskContentHash).toBe('deadbeef');
    expect(activeAfterMeta.data.revision).toBe(2);

    // Stale CAS clear MUST abort and leave active untouched.
    const staleClear = await clearWorkingCopyAtomic(w1.version!, { idbFactory: fakeIdb.factory });
    expect(staleClear.ok).toBe(false);
    expect(staleClear.conflict).toBe(true);
    expect(fakeIdb.getRecord('active')).toBeDefined();

    // Matching CAS clear deletes active and preserves previous rawText.
    const okClear = await clearWorkingCopyAtomic(okMeta.version!, { idbFactory: fakeIdb.factory });
    expect(okClear.ok).toBe(true);
    expect(fakeIdb.getRecord('active')).toBeUndefined();
    const prev = fakeIdb.getRecord('previous') as { rawText: string };
    expect(prev.rawText).toContain('Newer Game');
  });

  it('recovers gracefully if IDB open times out or migration marker write fails', async () => {
    const hangingIdb = createFakeIdbFactory({ hangOpen: true });
    const blockedRes = await loadAndMigrateWorkingCopy({
      idbFactory: hangingIdb.factory,
      localStorage: createMemoryStorage(),
      openTimeoutMs: 40,
    });
    expect(blockedRes.kind).toBe('storage-blocked');

    // Fail the 2nd put to legacy-migration-backup (completion marker write).
    const markerFailIdb = createFakeIdbFactory({
      failPutCallNumber: { key: 'legacy-migration-backup', call: 2 },
    });
    const legacyRaw = JSON.stringify(makeSampleData('Marker Game', 5000));
    const storage = createMemoryStorage({ [STORAGE_KEYS.DRAFT_DATA]: legacyRaw });
    const res = await loadAndMigrateWorkingCopy({
      idbFactory: markerFailIdb.factory,
      localStorage: storage,
    });
    expect(res.kind).toBe('loaded');
    if (res.kind === 'loaded') {
      expect(res.data.games[0].name).toBe('Marker Game');
      expect(res.storageError).toContain('migration marker failed');
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(legacyRaw);
  });

  it('stops migration immediately if legacy backup write fails', async () => {
    const failingIdb = createFakeIdbFactory({ failPutKey: 'legacy-migration-backup' });
    const legacyRaw = JSON.stringify(makeSampleData('Safe Game', 1000));
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: legacyRaw,
    });

    const result = await loadAndMigrateWorkingCopy({
      idbFactory: failingIdb.factory,
      localStorage: storage,
    });
    expect(result.kind).toBe('migration-failed');
    expect(failingIdb.getRecord('active')).toBeUndefined();
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(legacyRaw);
  });
});

describe('corrupted documents & legacy schema migration', () => {
  it('preserves corrupted JSON raw text intact for recovery', () => {
    const corrupted = '{"schemaVersion":1,"games":[{"name":"Truncated"';
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: corrupted,
      [STORAGE_KEYS.DRAFT_FILENAME]: 'broken-library.json',
      'finans:data': '{"safe":true}',
    });

    const result = loadWorkingCopy(storage);
    expect(result.kind).toBe('corrupted');
    if (result.kind === 'corrupted') {
      expect(result.preserved.reason).toBe('corrupted_json');
      expect(result.preserved.rawText).toBe(corrupted);
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(corrupted);
    expect(storage.getItem('finans:data')).toBe('{"safe":true}');
  });

  it('preserves unsupported future schemaVersion documents without overwriting', () => {
    const futureDoc = JSON.stringify({ schemaVersion: 2, games: [], vocabularies: {} });
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: futureDoc,
      [STORAGE_KEYS.DRAFT_FILENAME]: 'future.json',
    });

    const result = loadWorkingCopy(storage);
    expect(result.kind).toBe('corrupted');
    if (result.kind === 'corrupted') {
      expect(result.preserved.reason).toBe('unsupported_version');
    }
  });

  it('safely migrates unversioned legacy documents and backfills datasetId + revision', () => {
    const legacy = JSON.stringify({
      games: [
        {
          name: 'Hades',
          backlogStatus: 'Completed',
          myRating: 'S - Best',
          boughtPrice: '199000',
          playPriority: 'S - Must Play',
          gameplayExperience: 'Challenging',
          category: 'Roguelike',
          gameStore: 'Steam',
        },
        {
          name: 'OBS Studio',
          backlogStatus: 'N/A - Software',
          myRating: 'S - Best',
          boughtPrice: 0,
          playPriority: 'A - Highly Interested',
          gameplayExperience: 'Utility',
          category: ['Tools'],
          gameStore: 'Steam',
        },
      ],
    });

    const parsed = parseAndMigrateGimerraDocument(legacy);
    expect(parsed.migratedFrom).toBe('unversioned');
    expect(parsed.data.schemaVersion).toBe(1);
    expect(parsed.data.datasetId).toMatch(/^ds_/);
    expect(parsed.data.revision).toBe(0);
    expect(parsed.data.games[0].boughtPrice).toBe(199000);
    expect(parsed.data.games[0].playPriority).toBe('P1 — Must Play');
    expect(parsed.data.games[1].myRating).toBe('N/A — Software');
    expect(parsed.data.games[1].playPriority).toBe('N/A — Software');
  });

  it('recovers interrupted saves by flagging hasUnsavedDiskChanges on load', () => {
    const storage = createMemoryStorage();
    const data = makeSampleData('Celeste', 90000);
    saveWorkingCopy(
      data,
      {
        fileName: 'gimerra-data.json',
        updatedAt: '2026-12-25T00:00:00.000Z',
        hasDiskTarget: true,
        hasUnsavedDiskChanges: true,
        lastDiskModified: 1000,
        lastDiskSize: 200,
        lastDiskContentHash: 'abcd1234',
      },
      storage
    );

    const loaded = loadWorkingCopy(storage);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.meta.hasUnsavedDiskChanges).toBe(true);
    }
  });
});

describe('deployment asset-failure recovery', () => {
  it('detects script, link, preload, and dynamic import failures', () => {
    expect(isDeploymentAssetError({ type: 'vite:preloadError' })).toBe(true);
    expect(
      isDeploymentAssetError({
        targetTagName: 'SCRIPT',
        resourceUrl: 'https://example.com/assets/index-abc123.js',
      })
    ).toBe(true);
    expect(
      isDeploymentAssetError({
        targetTagName: 'IMG',
        resourceUrl: 'https://example.com/logo.png',
      })
    ).toBe(false);
  });

  it('reloads at most once when pending changes are recoverable', () => {
    const session = createMemoryStorage();
    const reload = vi.fn();

    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => true, reload })
    ).toEqual({ action: 'reloaded', reason: 'retry-once' });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(session.getItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED)).toBe('1');

    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => true, reload })
    ).toEqual({ action: 'show-fallback', reason: 'already-retried' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does NOT auto-reload when pending changes are not recoverable', () => {
    const session = createMemoryStorage();
    const reload = vi.fn();
    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => false, reload })
    ).toEqual({ action: 'show-fallback', reason: 'unrecoverable-changes' });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('hardened direct-file saving', () => {
  it('fails closed when baseline reread throws a non-permission error', async () => {
    const initialText = JSON.stringify(makeSampleData('Baseline', 1000));
    const fake = createFakeFileHandle({ initialText, getFileErrorOnCall: 1 });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };

    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Updated', 2000), {
        expectedSnapshot: snapshot,
      })
    ).rejects.toThrow(/pre-write/i);
    expect(fake.getContent()).toBe(initialText);
  });

  it('aborts staged write if disk file mutates between write and close', async () => {
    const initialText = JSON.stringify(makeSampleData('Initial', 1000));
    const externalText = JSON.stringify(makeSampleData('External Race', 9999));
    let fakeRef: ReturnType<typeof createFakeFileHandle> | null = null;
    fakeRef = createFakeFileHandle({
      initialText,
      onAfterWriteBeforeClose: () => {
        fakeRef?.setExternalContent(externalText, 3000);
      },
    });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };

    await expect(
      writeToFileHandle(fakeRef.handle, makeSampleData('My Edit', 2000), {
        expectedSnapshot: snapshot,
      })
    ).rejects.toBeInstanceOf(ExternalFileConflictError);
    expect(fakeRef.wasAborted()).toBe(true);
    expect(fakeRef.getContent()).toBe(externalText);
  });

  it('fails truthfully when post-write disk readback does not match serialized JSON', async () => {
    const initialText = JSON.stringify(makeSampleData('Initial', 1000));
    const fake = createFakeFileHandle({
      initialText,
      corruptReadbackText: '{"corrupted":true}',
    });
    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Saved?', 5000))
    ).rejects.toThrow(/verification failed/i);
  });

  it('detects permission loss and recovers after re-authorization', async () => {
    const initialData = makeSampleData('Original', 10000);
    const initialText = JSON.stringify(initialData);
    const fake = createFakeFileHandle({
      initialText,
      permission: 'prompt',
      requestPermissionResult: 'granted',
    });

    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Blocked', 20000))
    ).rejects.toBeInstanceOf(PermissionLostError);

    const snapshot = await writeToFileHandle(fake.handle, makeSampleData('Recovered', 20000), {
      requestPermission: true,
    });
    expect(snapshot.contentHash).toBe(computeContentHash(fake.getContent()));
    expect(snapshot.rawText).toBe(fake.getContent());
  });

  it('serializes concurrent writes with max concurrency of 1 and persists latest state', async () => {
    const initialText = JSON.stringify(makeSampleData('V0', 0));
    const fake = createFakeFileHandle({ initialText, writeDelayMs: 25 });
    const savedNames: string[] = [];
    const coordinator = new DiskSaveCoordinator(
      {
        onSaving: vi.fn(),
        onSaved: (_snap, saved) => {
          savedNames.push(saved.games[0].name);
        },
        onConflict: vi.fn(),
        onPermissionLost: vi.fn(),
        onError: vi.fn(),
      },
      { debounceMs: 5 }
    );

    const initialSnapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };
    coordinator.resetSession(fake.handle, initialSnapshot);

    const p1 = coordinator.flushNow(makeSampleData('V1', 1));
    coordinator.scheduleSave(makeSampleData('V2', 2));
    coordinator.scheduleSave(makeSampleData('V3', 3));
    const pFinal = coordinator.flushNow(makeSampleData('V5', 5));

    expect(await Promise.all([p1, pFinal])).toEqual([true, true]);
    const stats = fake.getStats();
    expect(stats.maxConcurrency).toBe(1);
    expect(stats.writeCount).toBe(2);
    expect(fake.getContent()).toContain('"V5"');
    expect(savedNames).toEqual(['V5']);
  });

  it('refuses non-empty target at pre-write and pre-close and uses keepExistingData: false', async () => {
    const existing = createFakeFileHandle({ initialText: '{"already":"here"}\n' });
    await expect(
      writeToFileHandle(existing.handle, makeSampleData('New', 1000), {
        requireEmptyBaseline: true,
      })
    ).rejects.toThrow(/already contains data/i);
    expect(existing.getContent()).toBe('{"already":"here"}\n');

    let racingHandle: ReturnType<typeof createFakeFileHandle> | null = null;
    racingHandle = createFakeFileHandle({
      initialText: '',
      onAfterWriteBeforeClose: () => {
        racingHandle?.setExternalContent('{"raced":true}\n', 5000);
      },
    });
    await expect(
      writeToFileHandle(racingHandle.handle, makeSampleData('New', 1000), {
        requireEmptyBaseline: true,
      })
    ).rejects.toThrow(/already contains data/i);
    expect(racingHandle.wasAborted()).toBe(true);
    expect(racingHandle.getContent()).toBe('{"raced":true}\n');
    expect(racingHandle.getStats().lastCreateWritableOptions).toEqual({ keepExistingData: false });

    const prevWin = (globalThis as { window?: unknown }).window;
    const nonEmptyHandle = createFakeFileHandle({ initialText: '{"existing":1}' });
    (globalThis as { window?: unknown }).window = {
      showOpenFilePicker: async () => [nonEmptyHandle.handle],
      showSaveFilePicker: async () => nonEmptyHandle.handle,
    };
    try {
      await expect(createNewJsonFile(makeSampleData('New', 0))).rejects.toThrow(
        /already contains data/i
      );
      expect(nonEmptyHandle.getContent()).toBe('{"existing":1}');
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });

  it('detects external file conflict and refuses silent overwrite until forced', async () => {
    const initialText = JSON.stringify(makeSampleData('Local Start', 50000));
    const fake = createFakeFileHandle({ initialText, lastModified: 1000 });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };
    const externalText = JSON.stringify(makeSampleData('External Edit', 75000));
    fake.setExternalContent(externalText, 2000);

    let capturedConflict: ExternalConflictState | null = null;
    const coordinator = new DiskSaveCoordinator(
      {
        onSaving: vi.fn(),
        onSaved: vi.fn(),
        onConflict: (c) => {
          capturedConflict = c;
        },
        onPermissionLost: vi.fn(),
        onError: vi.fn(),
      },
      { debounceMs: 5 }
    );
    coordinator.resetSession(fake.handle, snapshot);

    expect(await coordinator.flushNow(makeSampleData('My Edit', 60000))).toBe(false);
    expect(capturedConflict).not.toBeNull();
    expect(fake.getContent()).toBe(externalText);

    expect(
      await coordinator.flushNow(makeSampleData('My Edit', 60000), { forceOverwrite: true })
    ).toBe(true);
    expect(fake.getContent()).toContain('My Edit');
  });
});
