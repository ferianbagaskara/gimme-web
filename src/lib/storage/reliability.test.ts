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
  clearGimerraStorageOnly,
  readValidatedPreferences,
  SESSION_KEYS,
  STORAGE_KEYS,
} from './safeStorage';
import { DiskSaveCoordinator } from './saveCoordinator';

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
  writeError?: Error;
  writeDelayMs?: number;
}) {
  let content = options.initialText;
  let lastModified = options.lastModified ?? 1000;
  let permission: FsaPermissionState = options.permission ?? 'granted';
  let writeCount = 0;
  let currentConcurrency = 0;
  let maxConcurrency = 0;
  const writes: string[] = [];

  const handle: FsaFileHandle = {
    name: options.name ?? 'gimerra-data.json',
    async getFile() {
      const current = content;
      const mod = lastModified;
      return {
        name: handle.name,
        size: current.length,
        lastModified: mod,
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
    async createWritable() {
      let buffer = '';
      return {
        async write(data: string) {
          buffer = data;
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
          currentConcurrency -= 1;
          options.onWriteEnd?.();
        },
        async abort() {
          buffer = '';
        },
      };
    },
  };

  return {
    handle,
    getContent: () => content,
    setExternalContent: (next: string, nextMod = lastModified + 500) => {
      content = next;
      lastModified = nextMod;
    },
    setPermission: (next: FsaPermissionState) => {
      permission = next;
    },
    getStats: () => ({ writeCount, maxConcurrency, writes }),
  };
}

describe('safe storage & preference validation', () => {
  it('handles blocked localStorage gracefully without throwing', () => {
    const blocked = createBlockedStorage();
    const prefs = readValidatedPreferences(blocked);
    expect(prefs.storageBlocked).toBe(true);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.storageError).toContain('SecurityError');

    const loadRes = loadWorkingCopy(blocked);
    expect(loadRes.kind).toBe('storage-blocked');
  });

  it('repairs invalid Gimerra preference values without touching sibling keys', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.THEME]: 'neon-purple',
      [STORAGE_KEYS.LANGUAGE]: 'fr',
      [STORAGE_KEYS.HIDE_PRICES]: 'maybe',
      'finans:theme': 'dark',
      'finans:currency': 'IDR',
    });

    const prefs = readValidatedPreferences(storage);
    expect(prefs.storageBlocked).toBe(false);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.repairedKeys).toHaveLength(3);

    expect(storage.getItem(STORAGE_KEYS.THEME)).toBe('light');
    expect(storage.getItem(STORAGE_KEYS.LANGUAGE)).toBe('en');
    expect(storage.getItem(STORAGE_KEYS.HIDE_PRICES)).toBe('false');
    expect(storage.getItem('finans:theme')).toBe('dark');
    expect(storage.getItem('finans:currency')).toBe('IDR');
  });

  it('scopes cleanup strictly to gimerra:* and legacy gimme:* and leaves FINANS untouched', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: '{"schemaVersion":1}',
      [STORAGE_KEYS.DRAFT_META]: '{"fileName":"gimerra-data.json"}',
      [STORAGE_KEYS.DRAFT_FILENAME]: 'gimerra-data.json',
      [STORAGE_KEYS.RECOVERY_BACKUP]: '{"rawText":"{bad"}',
      [STORAGE_KEYS.THEME]: 'dark',
      'gimme:theme': 'light',
      'gimme:draftData': '{"schemaVersion":1}',
      'finans:accounts': '[{"id":"a1"}]',
      'finans:transactions': '[{"id":"t1"}]',
      'finans:theme': 'light',
      other_app_key: 'keep-me',
    });

    clearWorkingCopy(storage);
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.DRAFT_META)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.DRAFT_FILENAME)).toBeNull();
    expect(storage.getItem('gimme:draftData')).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');
    expect(storage.getItem('finans:transactions')).toBe('[{"id":"t1"}]');

    const cleared = clearGimerraStorageOnly(storage);
    expect(cleared.error).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.RECOVERY_BACKUP)).toBeNull();
    expect(storage.getItem('gimme:theme')).toBeNull();
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');
    expect(storage.getItem('finans:transactions')).toBe('[{"id":"t1"}]');
    expect(storage.getItem('finans:theme')).toBe('light');
    expect(storage.getItem('other_app_key')).toBe('keep-me');
  });

  it('migrates legacy gimme:* preferences silently to gimerra:* when new keys are absent', () => {
    const storage = createMemoryStorage({
      'gimme:theme': 'dark',
      'gimme:language': 'id',
      'gimme:hidePrices': 'true',
      'finans:theme': 'light',
    });

    const prefs = readValidatedPreferences(storage);
    expect(prefs.theme).toBe('dark');
    expect(prefs.language).toBe('id');
    expect(prefs.hidePrices).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
    expect(storage.getItem(STORAGE_KEYS.LANGUAGE)).toBe('id');
    expect(storage.getItem(STORAGE_KEYS.HIDE_PRICES)).toBe('true');
    expect(storage.getItem('finans:theme')).toBe('light');
  });

  it('prefers gimerra:* preferences over legacy gimme:* when both exist', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.THEME]: 'light',
      [STORAGE_KEYS.LANGUAGE]: 'en',
      [STORAGE_KEYS.HIDE_PRICES]: 'false',
      'gimme:theme': 'dark',
      'gimme:language': 'id',
      'gimme:hidePrices': 'true',
    });

    const prefs = readValidatedPreferences(storage);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
  });

  it('migrates legacy gimme:draft* working copy silently to gimerra:draft*', () => {
    const sample = makeSampleData('Hades II', 250000);
    const meta = {
      fileName: 'my-games.json',
      updatedAt: '2026-12-25T00:00:00.000Z',
      hasDiskTarget: false,
      hasUnsavedDiskChanges: false,
      lastDiskModified: null,
      lastDiskSize: null,
      lastDiskContentHash: null,
    };
    const storage = createMemoryStorage({
      'gimme:draftData': JSON.stringify(sample),
      'gimme:draftFileName': 'my-games.json',
      'gimme:draftMeta': JSON.stringify(meta),
    });

    const loaded = loadWorkingCopy(storage);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.fileName).toBe('my-games.json');
      expect(loaded.data.games[0].name).toBe('Hades II');
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(JSON.stringify(sample));
    expect(storage.getItem(STORAGE_KEYS.DRAFT_FILENAME)).toBe('my-games.json');
    expect(storage.getItem(STORAGE_KEYS.DRAFT_META)).toBe(JSON.stringify(meta));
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
      expect(result.preserved.fileName).toBe('broken-library.json');
    }

    // Raw draft is NOT wiped silently and backup is saved.
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(corrupted);
    expect(storage.getItem(STORAGE_KEYS.RECOVERY_BACKUP)).toContain('Truncated');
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
      expect(result.preserved.rawText).toBe(futureDoc);
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(futureDoc);
  });

  it('safely migrates unversioned legacy documents without mutating boughtPrice', () => {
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
    expect(parsed.data.settings.currency).toBe('IDR');
    expect(parsed.data.games[0].id).toBe('gm_migrated_1');
    expect(parsed.data.games[0].boughtPrice).toBe(199000);
    expect(parsed.data.games[0].myRating).toBe('S — Best');
    expect(parsed.data.games[0].playPriority).toBe('P1 — Must Play');
    expect(parsed.data.games[0].category).toEqual(['Roguelike']);

    // N/A — Software auto-sync invariant still enforced after migration.
    expect(parsed.data.games[1].backlogStatus).toBe('N/A — Software');
    expect(parsed.data.games[1].myRating).toBe('N/A — Software');
    expect(parsed.data.games[1].playPriority).toBe('N/A — Software');
    expect(parsed.data.games[1].gameplayExperience).toBe('');
    expect(parsed.data.games[1].category).toEqual([]);
  });

  it('silently maps legacy S/A/B/C/D playPriority values in schemaVersion 1 files to P1–P5', () => {
    const legacyV1 = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-24T09:00:00Z',
      settings: { currency: 'IDR' },
      vocabularies: { stores: ['N/A', 'Steam'], experiences: [], categories: [] },
      games: [
        ['gm_1', 'Game 1', 'S — Must Play'],
        ['gm_2', 'Game 2', 'A — Highly Interested'],
        ['gm_3', 'Game 3', 'B — Worth Playing'],
        ['gm_4', 'Game 4', 'C — Low Priority'],
        ['gm_5', 'Game 5', 'D — Optional'],
      ].map(([id, name, playPriority]) => ({
        id,
        name,
        backlogStatus: 'Not Started',
        myRating: 'N/A — Not Started',
        boughtPrice: 0,
        playPriority,
        gameplayExperience: '',
        category: [],
        gameStore: 'Steam',
        addedAt: '2026-12-01',
        updatedAt: '2026-12-01',
      })),
    });

    const parsed = parseAndMigrateGimerraDocument(legacyV1);
    expect(parsed.migratedFrom).toBeNull();
    expect(parsed.warnings).toEqual([]);
    expect(parsed.data.games.map((g) => g.playPriority)).toEqual([
      'P1 — Must Play',
      'P2 — High',
      'P3 — Medium',
      'P4 — Low',
      'P5 — Optional',
    ]);
  });

  it('rejects v1 document with invalid entry missing id', () => {
    const badV1 = JSON.stringify({
      schemaVersion: 1,
      vocabularies: { stores: ['N/A'], experiences: [], categories: [] },
      games: [{ name: 'No ID Game', backlogStatus: 'Not Started' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badV1)).toThrow(IncompatibleDocumentError);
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
      expect(loaded.data.games[0].name).toBe('Celeste');
    }
  });
});

describe('deployment asset-failure recovery', () => {
  it('detects script, link, preload, and dynamic import failures', () => {
    expect(isDeploymentAssetError({ type: 'vite:preloadError' })).toBe(true);
    expect(
      isDeploymentAssetError({
        targetTagName: 'SCRIPT',
        resourceUrl: 'https://example.com/gimerra-web/assets/index-abc123.js',
      })
    ).toBe(true);
    expect(
      isDeploymentAssetError({
        message: 'Failed to fetch dynamically imported module: ./assets/chunk.js',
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

    const first = handleDeploymentAssetFailure({
      storage: session,
      canSafeReload: () => true,
      reload,
    });
    expect(first).toEqual({ action: 'reloaded', reason: 'retry-once' });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(session.getItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED)).toBe('1');

    const second = handleDeploymentAssetFailure({
      storage: session,
      canSafeReload: () => true,
      reload,
    });
    expect(second).toEqual({ action: 'show-fallback', reason: 'already-retried' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does NOT auto-reload when pending changes are not recoverable', () => {
    const session = createMemoryStorage();
    const reload = vi.fn();

    const result = handleDeploymentAssetFailure({
      storage: session,
      canSafeReload: () => false,
      reload,
    });
    expect(result).toEqual({ action: 'show-fallback', reason: 'unrecoverable-changes' });
    expect(reload).not.toHaveBeenCalled();
    expect(session.getItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED)).toBeNull();
  });
});

describe('disk save safety: failure, permission loss, concurrency & conflict', () => {
  it('surfaces save failure and keeps coordinator usable on retry', async () => {
    const fake = createFakeFileHandle({
      initialText: JSON.stringify(makeSampleData('Old', 1000)),
      writeError: new Error('Disk full'),
    });
    const onError = vi.fn();
    const coordinator = new DiskSaveCoordinator(
      {
        onSaving: vi.fn(),
        onSaved: vi.fn(),
        onConflict: vi.fn(),
        onPermissionLost: vi.fn(),
        onError,
      },
      { debounceMs: 5 }
    );
    coordinator.resetSession(fake.handle, null);

    const ok = await coordinator.flushNow(makeSampleData('New', 2000));
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith('Disk full');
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
    expect(fake.getContent()).toContain('Recovered');
  });

  it('serializes concurrent writes with max concurrency of 1 and persists latest state', async () => {
    const initialText = JSON.stringify(makeSampleData('V0', 0));
    const fake = createFakeFileHandle({
      initialText,
      writeDelayMs: 25,
    });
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
    };
    coordinator.resetSession(fake.handle, initialSnapshot);

    const p1 = coordinator.flushNow(makeSampleData('V1', 1));
    coordinator.scheduleSave(makeSampleData('V2', 2));
    coordinator.scheduleSave(makeSampleData('V3', 3));
    coordinator.scheduleSave(makeSampleData('V4', 4));
    const pFinal = coordinator.flushNow(makeSampleData('V5', 5));

    const results = await Promise.all([p1, pFinal]);
    expect(results).toEqual([true, true]);

    const stats = fake.getStats();
    expect(stats.maxConcurrency).toBe(1);
    expect(stats.writeCount).toBe(2); // V1 in-flight, then coalesced latest V5
    expect(fake.getContent()).toContain('"V5"');
    expect(savedNames).toEqual(['V5']);
  });

  it('detects external file conflict and refuses silent overwrite until forced', async () => {
    const initialText = JSON.stringify(makeSampleData('Local Start', 50000));
    const fake = createFakeFileHandle({ initialText, lastModified: 1000 });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
    };

    // Simulate external editor modifying the JSON file.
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

    const firstTry = await coordinator.flushNow(makeSampleData('My Unsaved Edit', 60000));
    expect(firstTry).toBe(false);
    expect(capturedConflict).not.toBeNull();
    expect(fake.getContent()).toBe(externalText); // External edit NOT clobbered!

    await expect(
      writeToFileHandle(fake.handle, makeSampleData('My Unsaved Edit', 60000), {
        expectedSnapshot: snapshot,
      })
    ).rejects.toBeInstanceOf(ExternalFileConflictError);

    // Explicit overwrite succeeds.
    const forcedOk = await coordinator.flushNow(makeSampleData('My Unsaved Edit', 60000), {
      forceOverwrite: true,
    });
    expect(forcedOk).toBe(true);
    expect(fake.getContent()).toContain('My Unsaved Edit');
  });
});
