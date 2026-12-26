import type {
  DraftMeta,
  GimerraDataFile,
  PreservedDocument,
  WorkingCopyRecord,
} from '../../types/game';
import {
  IncompatibleDocumentError,
  parseAndMigrateGimerraDocument,
  parseDraftMeta,
  preserveRecoveryDocument,
} from './fileStorage';
import {
  isLocalStorageAvailable,
  LEGACY_STORAGE_KEYS,
  safeGetLocalItem,
  safeRemoveLocalItem,
  STORAGE_KEYS,
} from './safeStorage';

export const GIMERRA_DB_NAME = 'gimerra-working-copy';
export const GIMERRA_DB_VERSION = 1;
export const GIMERRA_STORE_NAME = 'records';

const KEY_ACTIVE = 'active';
const KEY_PREVIOUS = 'previous';
const KEY_RECOVERY = 'recovery';
const KEY_LEGACY_BACKUP = 'legacy-migration-backup';

interface RecoveryRecord {
  id: 'recovery';
  doc: PreservedDocument;
  updatedAt: string;
}

interface LegacyMigrationBackupRecord {
  id: 'legacy-migration-backup';
  sourceDataKey: string;
  fileName: string;
  rawText: string;
  metaRaw: string | null;
  capturedAt: string;
  migratedAt: string | null;
}

type StoredRecord = WorkingCopyRecord | RecoveryRecord | LegacyMigrationBackupRecord;

export interface WorkingCopyDbOptions {
  idbFactory?: IDBFactory | null;
  localStorage?: Storage | null;
  openTimeoutMs?: number;
}

export interface AtomicWriteResult {
  ok: boolean;
  conflict: boolean;
  version: number | null;
  currentVersion: number | null;
  error: string | null;
}

export type LoadAndMigrateResult =
  | {
      kind: 'storage-blocked';
      error: string;
      fallbackDraft: {
        data: GimerraDataFile;
        fileName: string;
        meta: DraftMeta;
      } | null;
    }
  | {
      kind: 'migration-failed';
      error: string;
      preservedBackup: PreservedDocument | null;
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
      version: number;
      migratedFrom: string | null;
      warnings: string[];
      preservedBackup: PreservedDocument | null;
      storageError: string | null;
    };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function getIdbFactory(override?: IDBFactory | null): IDBFactory | null {
  if (override !== undefined) return override;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
    return null;
  } catch {
    return null;
  }
}

const DEFAULT_OPEN_TIMEOUT_MS = 5000;

function openDatabase(factory: IDBFactory, timeoutMs: number = DEFAULT_OPEN_TIMEOUT_MS): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer =
      timeoutMs > 0
        ? globalThis.setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(
              new Error(
                'Gimerra IndexedDB working copy database timed out or is blocked by another tab.'
              )
            );
          }, timeoutMs)
        : null;

    const clearTimer = () => {
      if (timer !== null) {
        globalThis.clearTimeout(timer);
      }
    };

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(GIMERRA_DB_NAME, GIMERRA_DB_VERSION);
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimer();
        reject(err);
      }
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(GIMERRA_STORE_NAME)) {
        db.createObjectStore(GIMERRA_STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        closeSafe(db);
      };
      if (settled) {
        closeSafe(db);
        return;
      }
      settled = true;
      clearTimer();
      resolve(db);
    };

    request.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimer();
      reject(request.error ?? new Error('Failed to open Gimerra IndexedDB working copy store.'));
    };

    request.onblocked = () => {
      if (settled) return;
      settled = true;
      clearTimer();
      reject(new Error('Gimerra IndexedDB working copy database is blocked by another tab.'));
    };
  });
}

function readRecord<T extends StoredRecord>(
  db: IDBDatabase,
  key: StoredRecord['id']
): Promise<T | null> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(GIMERRA_STORE_NAME, 'readonly');
    } catch (err) {
      reject(err);
      return;
    }
    const store = tx.objectStore(GIMERRA_STORE_NAME);
    const req = store.get(key);
    let result: T | null = null;
    req.onsuccess = () => {
      result = (req.result as T | undefined) ?? null;
    };
    req.onerror = () => reject(req.error ?? new Error(`Failed to read "${key}" record.`));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error(`Transaction failed reading "${key}".`));
    tx.onabort = () => reject(tx.error ?? new Error(`Transaction aborted reading "${key}".`));
  });
}

function putRecord(db: IDBDatabase, record: StoredRecord): Promise<void> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(GIMERRA_STORE_NAME, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    const store = tx.objectStore(GIMERRA_STORE_NAME);
    const req = store.put(record);
    req.onerror = () => reject(req.error ?? new Error(`Failed to write "${record.id}" record.`));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Transaction failed writing "${record.id}".`));
    tx.onabort = () => reject(tx.error ?? new Error(`Transaction aborted writing "${record.id}".`));
  });
}

function deleteRecord(db: IDBDatabase, key: StoredRecord['id']): Promise<void> {
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(GIMERRA_STORE_NAME, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    const store = tx.objectStore(GIMERRA_STORE_NAME);
    const req = store.delete(key);
    req.onerror = () => reject(req.error ?? new Error(`Failed to delete "${key}" record.`));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Transaction failed deleting "${key}".`));
    tx.onabort = () => reject(tx.error ?? new Error(`Transaction aborted deleting "${key}".`));
  });
}

function closeSafe(db: IDBDatabase | null): void {
  if (!db) return;
  try {
    db.close();
  } catch {
    // Ignore close errors.
  }
}

export async function isIndexedDbAvailable(
  options?: WorkingCopyDbOptions
): Promise<{ available: boolean; error: string | null }> {
  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) {
    return { available: false, error: 'IndexedDB is unavailable in this browser session.' };
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
    return { available: true, error: null };
  } catch (err) {
    return {
      available: false,
      error: getErrorMessage(err, 'IndexedDB is blocked or unavailable.'),
    };
  } finally {
    closeSafe(db);
  }
}

function serializeCanonical(data: GimerraDataFile): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export async function writeWorkingCopyAtomic(
  data: GimerraDataFile,
  meta: DraftMeta,
  expectedVersion: number,
  options?: WorkingCopyDbOptions
): Promise<AtomicWriteResult> {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: 'Invalid expected working copy version for atomic write.',
    };
  }

  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: 'IndexedDB is unavailable in this browser session.',
    };
  }

  const expectedRaw = serializeCanonical(data);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);

    const txOutcome = await new Promise<
      | { ok: true; version: number }
      | { ok: false; conflict: boolean; currentVersion: number | null; error: string }
    >((resolve) => {
      let conflictResult: {
        conflict: true;
        currentVersion: number;
      } | null = null;
      let nextVersion = 1;
      let txError: string | null = null;

      let tx: IDBTransaction;
      try {
        tx = db!.transaction(GIMERRA_STORE_NAME, 'readwrite');
      } catch (err) {
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: getErrorMessage(err, 'Failed to start IndexedDB write transaction.'),
        });
        return;
      }

      const store = tx.objectStore(GIMERRA_STORE_NAME);
      const getReq = store.get(KEY_ACTIVE);

      getReq.onsuccess = () => {
        const existing = (getReq.result as WorkingCopyRecord | undefined) ?? null;
        const currentVersion = existing?.version ?? 0;

        if (currentVersion !== expectedVersion) {
          conflictResult = { conflict: true, currentVersion };
          try {
            tx.abort();
          } catch {
            // Ignore abort error.
          }
          return;
        }

        nextVersion = currentVersion + 1;
        if (existing) {
          store.put({
            ...existing,
            id: KEY_PREVIOUS,
            rawText: existing.rawText ?? serializeCanonical(existing.data),
          } satisfies WorkingCopyRecord);
        }

        const record: WorkingCopyRecord = {
          id: KEY_ACTIVE,
          version: nextVersion,
          data,
          rawText: expectedRaw,
          meta: {
            ...meta,
            datasetId: data.datasetId,
            revision: data.revision,
          },
          updatedAt: new Date().toISOString(),
        };
        store.put(record);
      };

      getReq.onerror = () => {
        txError = getErrorMessage(getReq.error, 'Failed to read current working copy version.');
      };

      tx.oncomplete = () => {
        resolve({ ok: true, version: nextVersion });
      };

      tx.onabort = () => {
        if (conflictResult) {
          resolve({
            ok: false,
            conflict: true,
            currentVersion: conflictResult.currentVersion,
            error:
              'Local working copy was updated in another tab. Reload or download a backup before continuing.',
          });
          return;
        }
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: txError ?? getErrorMessage(tx.error, 'IndexedDB working copy write was aborted.'),
        });
      };

      tx.onerror = () => {
        txError = getErrorMessage(tx.error, 'IndexedDB working copy write failed.');
      };
    });

    if (!txOutcome.ok) {
      return {
        ok: false,
        conflict: txOutcome.conflict,
        version: null,
        currentVersion: txOutcome.currentVersion,
        error: txOutcome.error,
      };
    }

    // Readback verification in a fresh readonly transaction.
    const verified = await readRecord<WorkingCopyRecord>(db, KEY_ACTIVE);
    if (
      !verified ||
      verified.version !== txOutcome.version ||
      verified.data.revision !== data.revision ||
      verified.data.datasetId !== data.datasetId ||
      verified.data.games.length !== data.games.length ||
      verified.rawText !== expectedRaw
    ) {
      return {
        ok: false,
        conflict: false,
        version: null,
        currentVersion: verified?.version ?? null,
        error: 'Working copy verification failed after IndexedDB write.',
      };
    }

    return {
      ok: true,
      conflict: false,
      version: verified.version,
      currentVersion: verified.version,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: getErrorMessage(err, 'Failed to save working copy to IndexedDB.'),
    };
  } finally {
    closeSafe(db);
  }
}

export async function updateWorkingCopyMetaAtomic(
  expectedVersion: number,
  expectedDatasetId: string,
  expectedRevision: number,
  metaPatch: Partial<DraftMeta>,
  options?: WorkingCopyDbOptions
): Promise<AtomicWriteResult> {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion <= 0) {
    return {
      ok: false,
      conflict: true,
      version: null,
      currentVersion: null,
      error: 'Cannot update working copy metadata without a durable active version.',
    };
  }

  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: 'IndexedDB is unavailable in this browser session.',
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);

    const txOutcome = await new Promise<
      | { ok: true; version: number }
      | { ok: false; conflict: boolean; currentVersion: number | null; error: string }
    >((resolve) => {
      let conflictResult: { conflict: true; currentVersion: number; error: string } | null = null;
      let nextVersion = 1;
      let txError: string | null = null;

      let tx: IDBTransaction;
      try {
        tx = db!.transaction(GIMERRA_STORE_NAME, 'readwrite');
      } catch (err) {
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: getErrorMessage(err, 'Failed to start IndexedDB metadata transaction.'),
        });
        return;
      }

      const store = tx.objectStore(GIMERRA_STORE_NAME);
      const getReq = store.get(KEY_ACTIVE);

      getReq.onsuccess = () => {
        const existing = (getReq.result as WorkingCopyRecord | undefined) ?? null;
        const currentVersion = existing?.version ?? 0;

        if (
          !existing ||
          existing.version !== expectedVersion ||
          existing.data.datasetId !== expectedDatasetId ||
          existing.data.revision !== expectedRevision
        ) {
          conflictResult = {
            conflict: true,
            currentVersion,
            error: 'Working copy advanced before metadata update; skipped stale disk metadata.',
          };
          try {
            tx.abort();
          } catch {
            // Ignore abort error.
          }
          return;
        }

        nextVersion = existing.version + 1;
        const updatedRecord: WorkingCopyRecord = {
          id: KEY_ACTIVE,
          version: nextVersion,
          data: existing.data,
          rawText: existing.rawText ?? serializeCanonical(existing.data),
          meta: {
            ...existing.meta,
            ...metaPatch,
            datasetId: existing.data.datasetId,
            revision: existing.data.revision,
            updatedAt: new Date().toISOString(),
          },
          updatedAt: new Date().toISOString(),
        };
        store.put(updatedRecord);
      };

      getReq.onerror = () => {
        txError = getErrorMessage(getReq.error, 'Failed to read working copy for metadata update.');
      };

      tx.oncomplete = () => {
        resolve({ ok: true, version: nextVersion });
      };

      tx.onabort = () => {
        if (conflictResult) {
          resolve({
            ok: false,
            conflict: true,
            currentVersion: conflictResult.currentVersion,
            error: conflictResult.error,
          });
          return;
        }
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: txError ?? getErrorMessage(tx.error, 'Metadata update transaction aborted.'),
        });
      };

      tx.onerror = () => {
        txError = getErrorMessage(tx.error, 'Metadata update transaction failed.');
      };
    });

    if (!txOutcome.ok) {
      return {
        ok: false,
        conflict: txOutcome.conflict,
        version: null,
        currentVersion: txOutcome.currentVersion,
        error: txOutcome.error,
      };
    }

    const verified = await readRecord<WorkingCopyRecord>(db, KEY_ACTIVE);
    if (
      !verified ||
      verified.version !== txOutcome.version ||
      verified.data.datasetId !== expectedDatasetId ||
      verified.data.revision !== expectedRevision
    ) {
      return {
        ok: false,
        conflict: false,
        version: null,
        currentVersion: verified?.version ?? null,
        error: 'Working copy metadata verification failed after IndexedDB update.',
      };
    }

    return {
      ok: true,
      conflict: false,
      version: verified.version,
      currentVersion: verified.version,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: getErrorMessage(err, 'Failed to update working copy metadata in IndexedDB.'),
    };
  } finally {
    closeSafe(db);
  }
}

export async function clearWorkingCopyAtomic(
  expectedVersion: number,
  options?: WorkingCopyDbOptions
): Promise<AtomicWriteResult> {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: 'Invalid expected working copy version for atomic clear.',
    };
  }

  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: 'IndexedDB is unavailable in this browser session.',
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);

    const txOutcome = await new Promise<
      | { ok: true }
      | { ok: false; conflict: boolean; currentVersion: number | null; error: string }
    >((resolve) => {
      let conflictResult: { conflict: true; currentVersion: number } | null = null;
      let txError: string | null = null;

      let tx: IDBTransaction;
      try {
        tx = db!.transaction(GIMERRA_STORE_NAME, 'readwrite');
      } catch (err) {
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: getErrorMessage(err, 'Failed to start IndexedDB clear transaction.'),
        });
        return;
      }

      const store = tx.objectStore(GIMERRA_STORE_NAME);
      const getReq = store.get(KEY_ACTIVE);

      getReq.onsuccess = () => {
        const existing = (getReq.result as WorkingCopyRecord | undefined) ?? null;
        const currentVersion = existing?.version ?? 0;

        if (currentVersion !== expectedVersion) {
          conflictResult = { conflict: true, currentVersion };
          try {
            tx.abort();
          } catch {
            // Ignore abort error.
          }
          return;
        }

        if (existing) {
          store.put({
            ...existing,
            id: KEY_PREVIOUS,
            rawText: existing.rawText ?? serializeCanonical(existing.data),
          } satisfies WorkingCopyRecord);
          store.delete(KEY_ACTIVE);
        }
      };

      getReq.onerror = () => {
        txError = getErrorMessage(getReq.error, 'Failed to read current working copy version.');
      };

      tx.oncomplete = () => {
        resolve({ ok: true });
      };

      tx.onabort = () => {
        if (conflictResult) {
          resolve({
            ok: false,
            conflict: true,
            currentVersion: conflictResult.currentVersion,
            error:
              'Local working copy was updated in another tab. Reload or download a backup before discarding.',
          });
          return;
        }
        resolve({
          ok: false,
          conflict: false,
          currentVersion: null,
          error: txError ?? getErrorMessage(tx.error, 'IndexedDB clear transaction aborted.'),
        });
      };

      tx.onerror = () => {
        txError = getErrorMessage(tx.error, 'IndexedDB clear transaction failed.');
      };
    });

    if (!txOutcome.ok) {
      return {
        ok: false,
        conflict: txOutcome.conflict,
        version: null,
        currentVersion: txOutcome.currentVersion,
        error: txOutcome.error,
      };
    }

    const remaining = await readRecord<WorkingCopyRecord>(db, KEY_ACTIVE);
    if (remaining) {
      return {
        ok: false,
        conflict: false,
        version: null,
        currentVersion: remaining.version,
        error: 'Working copy could not be cleared from IndexedDB.',
      };
    }

    return {
      ok: true,
      conflict: false,
      version: 0,
      currentVersion: 0,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      conflict: false,
      version: null,
      currentVersion: null,
      error: getErrorMessage(err, 'Failed to clear working copy from IndexedDB.'),
    };
  } finally {
    closeSafe(db);
  }
}

export async function preserveRecoveryInDb(
  doc: PreservedDocument,
  options?: WorkingCopyDbOptions
): Promise<{ ok: boolean; error: string | null }> {
  // Mirror to localStorage when writable for boot-guard compatibility.
  preserveRecoveryDocument(doc, options?.localStorage);

  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) {
    return { ok: false, error: 'IndexedDB is unavailable to store recovery backup.' };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
    const record: RecoveryRecord = {
      id: KEY_RECOVERY,
      doc,
      updatedAt: new Date().toISOString(),
    };
    await putRecord(db, record);
    const verified = await readRecord<RecoveryRecord>(db, KEY_RECOVERY);
    if (!verified || verified.doc.rawText !== doc.rawText) {
      return { ok: false, error: 'Recovery backup verification failed.' };
    }
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: getErrorMessage(err, 'Failed to preserve recovery document in IndexedDB.'),
    };
  } finally {
    closeSafe(db);
  }
}

export async function readRecoveryFromDb(
  options?: WorkingCopyDbOptions
): Promise<PreservedDocument | null> {
  const factory = getIdbFactory(options?.idbFactory);
  if (factory) {
    let db: IDBDatabase | null = null;
    try {
      db = await openDatabase(factory, options?.openTimeoutMs);
      const record = await readRecord<RecoveryRecord>(db, KEY_RECOVERY);
      if (record?.doc) return record.doc;
    } catch {
      // Fall through to localStorage check.
    } finally {
      closeSafe(db);
    }
  }

  const res = safeGetLocalItem(STORAGE_KEYS.RECOVERY_BACKUP, options?.localStorage);
  const legacyRes = safeGetLocalItem(LEGACY_STORAGE_KEYS.RECOVERY_BACKUP, options?.localStorage);
  const raw = res.ok && res.value ? res.value : legacyRes.ok && legacyRes.value ? legacyRes.value : null;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PreservedDocument>;
    if (
      typeof parsed.rawText === 'string' &&
      typeof parsed.fileName === 'string' &&
      typeof parsed.message === 'string' &&
      typeof parsed.capturedAt === 'string' &&
      (parsed.reason === 'corrupted_json' ||
        parsed.reason === 'unsupported_version' ||
        parsed.reason === 'invalid_schema')
    ) {
      return parsed as PreservedDocument;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearRecoveryInDb(
  options?: WorkingCopyDbOptions & { alsoClearWorkingCopy?: boolean }
): Promise<void> {
  safeRemoveLocalItem(STORAGE_KEYS.RECOVERY_BACKUP, options?.localStorage);
  safeRemoveLocalItem(LEGACY_STORAGE_KEYS.RECOVERY_BACKUP, options?.localStorage);

  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
    await deleteRecord(db, KEY_RECOVERY);
    if (options?.alsoClearWorkingCopy) {
      await deleteRecord(db, KEY_ACTIVE);
      await deleteRecord(db, KEY_PREVIOUS);
    }
  } catch {
    // Ignore cleanup errors.
  } finally {
    closeSafe(db);
  }
}

export async function clearWorkingCopyFromDb(options?: WorkingCopyDbOptions): Promise<void> {
  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
    await deleteRecord(db, KEY_ACTIVE);
    await deleteRecord(db, KEY_PREVIOUS);
  } catch {
    // Ignore cleanup errors.
  } finally {
    closeSafe(db);
  }
}

export async function readWorkingCopyRawForExport(
  options?: WorkingCopyDbOptions
): Promise<string | null> {
  const factory = getIdbFactory(options?.idbFactory);
  if (!factory) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
    const recovery = await readRecord<RecoveryRecord>(db, KEY_RECOVERY);
    if (recovery?.doc?.rawText) return recovery.doc.rawText;
    const active = await readRecord<WorkingCopyRecord>(db, KEY_ACTIVE);
    if (active?.rawText) return active.rawText;
    if (active?.data) return serializeCanonical(active.data);
    const previous = await readRecord<WorkingCopyRecord>(db, KEY_PREVIOUS);
    if (previous?.rawText) return previous.rawText;
    if (previous?.data) return serializeCanonical(previous.data);
    const legacy = await readRecord<LegacyMigrationBackupRecord>(db, KEY_LEGACY_BACKUP);
    if (legacy?.rawText) return legacy.rawText;
    return null;
  } catch {
    return null;
  } finally {
    closeSafe(db);
  }
}

export async function deleteGimerraDatabaseOnly(options?: WorkingCopyDbOptions): Promise<void> {
  const factory = getIdbFactory(options?.idbFactory);
  if (!factory || typeof factory.deleteDatabase !== 'function') return;
  await new Promise<void>((resolve) => {
    try {
      const req = factory.deleteDatabase(GIMERRA_DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readLegacyLocalDraftNonDestructive(storage?: Storage | null): {
  sourceDataKey: string;
  rawText: string;
  fileName: string;
  metaRaw: string | null;
} | null {
  const avail = isLocalStorageAvailable(storage);
  if (!avail.available) return null;

  const currentData = safeGetLocalItem(STORAGE_KEYS.DRAFT_DATA, storage);
  if (currentData.ok && currentData.value) {
    const nameRes = safeGetLocalItem(STORAGE_KEYS.DRAFT_FILENAME, storage);
    const metaRes = safeGetLocalItem(STORAGE_KEYS.DRAFT_META, storage);
    return {
      sourceDataKey: STORAGE_KEYS.DRAFT_DATA,
      rawText: currentData.value,
      fileName:
        nameRes.ok && nameRes.value ? nameRes.value : 'gimerra-data.json',
      metaRaw: metaRes.ok ? metaRes.value : null,
    };
  }

  const legacyData = safeGetLocalItem(LEGACY_STORAGE_KEYS.DRAFT_DATA, storage);
  if (legacyData.ok && legacyData.value) {
    const nameRes = safeGetLocalItem(LEGACY_STORAGE_KEYS.DRAFT_FILENAME, storage);
    const metaRes = safeGetLocalItem(LEGACY_STORAGE_KEYS.DRAFT_META, storage);
    return {
      sourceDataKey: LEGACY_STORAGE_KEYS.DRAFT_DATA,
      rawText: legacyData.value,
      fileName:
        nameRes.ok && nameRes.value ? nameRes.value : 'gimerra-data.json',
      metaRaw: metaRes.ok ? metaRes.value : null,
    };
  }

  return null;
}

/**
 * Loads the active working copy from Gimerra's IndexedDB store.
 * If absent and a legacy localStorage draft (gimerra:draft* or gimme:draft*) exists:
 *   1. Writes a verbatim backup record to IndexedDB and verifies it by reading back.
 *      If backup write/verify fails, migration stops immediately without modifying anything.
 *   2. Validates and migrates the JSON safely. Invalid/future schemas are preserved intact.
 *   3. Atomically writes the migrated working copy to IndexedDB with readback verification.
 *   4. NEVER deletes original localStorage keys or touches sibling-app keys.
 */
export async function loadAndMigrateWorkingCopy(
  options?: WorkingCopyDbOptions
): Promise<LoadAndMigrateResult> {
  const factory = getIdbFactory(options?.idbFactory);
  const local = options?.localStorage;

  if (!factory) {
    const legacy = readLegacyLocalDraftNonDestructive(local);
    let fallbackDraft: { data: GimerraDataFile; fileName: string; meta: DraftMeta } | null = null;
    if (legacy) {
      try {
        const parsed = parseAndMigrateGimerraDocument(legacy.rawText);
        const meta = parseDraftMeta(legacy.metaRaw, legacy.fileName);
        fallbackDraft = { data: parsed.data, fileName: meta.fileName, meta };
      } catch {
        fallbackDraft = null;
      }
    }
    return {
      kind: 'storage-blocked',
      error: 'IndexedDB is unavailable or blocked in this browser session.',
      fallbackDraft,
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase(factory, options?.openTimeoutMs);
  } catch (err) {
    const legacy = readLegacyLocalDraftNonDestructive(local);
    let fallbackDraft: { data: GimerraDataFile; fileName: string; meta: DraftMeta } | null = null;
    if (legacy) {
      try {
        const parsed = parseAndMigrateGimerraDocument(legacy.rawText);
        const meta = parseDraftMeta(legacy.metaRaw, legacy.fileName);
        fallbackDraft = { data: parsed.data, fileName: meta.fileName, meta };
      } catch {
        fallbackDraft = null;
      }
    }
    return {
      kind: 'storage-blocked',
      error: getErrorMessage(err, 'IndexedDB is blocked or unavailable.'),
      fallbackDraft,
    };
  }

  try {
    const recoveryRec = await readRecord<RecoveryRecord>(db, KEY_RECOVERY);
    const preservedBackup = recoveryRec?.doc ?? (await readRecoveryFromDb({ idbFactory: null, localStorage: local }));
    const active = await readRecord<WorkingCopyRecord>(db, KEY_ACTIVE);

    if (active) {
      const rawActive = active.rawText ?? JSON.stringify(active.data);
      try {
        const parsed = parseAndMigrateGimerraDocument(rawActive);
        let nextPreservedBackup = preservedBackup;
        if (parsed.migratedFrom) {
          const doc: PreservedDocument = {
            rawText: rawActive,
            fileName: active.meta.fileName || 'gimerra-data.json',
            reason: 'invalid_schema',
            message: `Original working copy preserved before migrating from ${parsed.migratedFrom} to schemaVersion 1.`,
            capturedAt: new Date().toISOString(),
          };
          const backupRes = await preserveRecoveryInDb(doc, options);
          if (backupRes.ok) {
            nextPreservedBackup = doc;
          } else {
            return {
              kind: 'migration-failed',
              error: `Working copy migration stopped because backing up original data failed: ${
                backupRes.error ?? 'verification failed.'
              }`,
              preservedBackup,
            };
          }
        }
        return {
          kind: 'loaded',
          data: parsed.data,
          fileName: active.meta.fileName || 'gimerra-data.json',
          meta: active.meta,
          version: active.version,
          migratedFrom: parsed.migratedFrom,
          warnings: parsed.warnings,
          preservedBackup: nextPreservedBackup,
          storageError: null,
        };
      } catch (err) {
        const incompatible =
          err instanceof IncompatibleDocumentError
            ? err
            : new IncompatibleDocumentError(
                'corrupted_json',
                getErrorMessage(err, 'Stored IndexedDB working copy is corrupted.'),
                rawActive
              );

        const doc: PreservedDocument = {
          rawText: incompatible.rawText,
          fileName: active.meta.fileName || 'gimerra-data.json',
          reason: incompatible.reason,
          message: incompatible.message,
          capturedAt: new Date().toISOString(),
        };
        const backupRes = await preserveRecoveryInDb(doc, options);
        return {
          kind: 'corrupted',
          preserved: doc,
          storageError: backupRes.ok ? null : backupRes.error,
        };
      }
    }

    // No active IDB working copy: check if a prior legacy migration already ran.
    const existingLegacyBackup = await readRecord<LegacyMigrationBackupRecord>(
      db,
      KEY_LEGACY_BACKUP
    );
    if (existingLegacyBackup?.migratedAt) {
      return { kind: 'empty', preservedBackup };
    }

    const legacy = readLegacyLocalDraftNonDestructive(local);
    if (!legacy) {
      return { kind: 'empty', preservedBackup };
    }

    // STEP 1: Write verbatim backup to IndexedDB and verify by fresh readback FIRST.
    const backupRecord: LegacyMigrationBackupRecord = {
      id: KEY_LEGACY_BACKUP,
      sourceDataKey: legacy.sourceDataKey,
      fileName: legacy.fileName,
      rawText: legacy.rawText,
      metaRaw: legacy.metaRaw,
      capturedAt: new Date().toISOString(),
      migratedAt: null,
    };

    try {
      await putRecord(db, backupRecord);
      const verifiedBackup = await readRecord<LegacyMigrationBackupRecord>(db, KEY_LEGACY_BACKUP);
      if (
        !verifiedBackup ||
        verifiedBackup.rawText !== legacy.rawText ||
        verifiedBackup.sourceDataKey !== legacy.sourceDataKey
      ) {
        return {
          kind: 'migration-failed',
          error:
            'Legacy localStorage migration stopped: backup verification failed. Original data remains untouched.',
          preservedBackup,
        };
      }
    } catch (err) {
      return {
        kind: 'migration-failed',
        error: `Legacy localStorage migration stopped because backing up original data failed: ${getErrorMessage(
          err,
          'IndexedDB write failed.'
        )}`,
        preservedBackup,
      };
    }

    // STEP 2: Parse & validate original draft (originals remain untouched on failure).
    let parsed;
    const baseMeta = parseDraftMeta(legacy.metaRaw, legacy.fileName);
    try {
      parsed = parseAndMigrateGimerraDocument(legacy.rawText);
    } catch (err) {
      const incompatible =
        err instanceof IncompatibleDocumentError
          ? err
          : new IncompatibleDocumentError(
              'corrupted_json',
              getErrorMessage(err, 'Unable to parse legacy localStorage draft.'),
              legacy.rawText
            );
      const doc: PreservedDocument = {
        rawText: incompatible.rawText,
        fileName: baseMeta.fileName,
        reason: incompatible.reason,
        message: incompatible.message,
        capturedAt: new Date().toISOString(),
      };
      const preserveRes = await preserveRecoveryInDb(doc, options);
      return {
        kind: 'corrupted',
        preserved: doc,
        storageError: preserveRes.ok ? null : preserveRes.error,
      };
    }

    // STEP 3: Atomic verified write into IndexedDB active slot (originals are NEVER auto-deleted).
    const migratedMeta: DraftMeta = {
      ...baseMeta,
      updatedAt: new Date().toISOString(),
      datasetId: parsed.data.datasetId,
      revision: parsed.data.revision,
      migratedFromLocalStorage: true,
    };

    const writeRes = await writeWorkingCopyAtomic(parsed.data, migratedMeta, 0, options);
    if (!writeRes.ok || writeRes.version === null) {
      return {
        kind: 'migration-failed',
        error: `Legacy localStorage migration stopped before completion: ${
          writeRes.error ?? 'failed to verify new IndexedDB working copy.'
        }`,
        preservedBackup,
      };
    }

    // STEP 4: Record migration completion marker inside backup record (still keeping originals intact).
    let markerError: string | null = null;
    try {
      await putRecord(db, {
        ...backupRecord,
        migratedAt: new Date().toISOString(),
      });
    } catch (err) {
      markerError = `Migration completed, but saving the migration marker failed: ${getErrorMessage(
        err,
        'IndexedDB write failed.'
      )}`;
    }

    const sourceLabel = legacy.sourceDataKey.startsWith('gimme:')
      ? 'legacy gimme localStorage'
      : 'localStorage';
    const migratedFrom = parsed.migratedFrom
      ? `${sourceLabel} (${parsed.migratedFrom})`
      : sourceLabel;

    return {
      kind: 'loaded',
      data: parsed.data,
      fileName: migratedMeta.fileName,
      meta: migratedMeta,
      version: writeRes.version,
      migratedFrom,
      warnings: parsed.warnings,
      preservedBackup,
      storageError: markerError,
    };
  } catch (err) {
    return {
      kind: 'storage-blocked',
      error: getErrorMessage(err, 'Failed to read working copy from IndexedDB.'),
      fallbackDraft: null,
    };
  } finally {
    closeSafe(db);
  }
}
