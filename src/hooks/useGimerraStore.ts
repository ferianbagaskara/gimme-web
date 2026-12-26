import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeSoftwareEntry } from '../lib/defaults';
import { installAssetRecoveryListeners } from '../lib/startup/assetRecovery';
import {
  createExampleDataFile,
  createNewJsonFile,
  downloadBackupJson,
  downloadRawRecoveryFile,
  importJsonCopyViaInput,
  isFileSystemAccessSupported,
  openJsonFile,
  readFromFileHandle,
  type FsaFileHandle,
} from '../lib/storage/fileStorage';
import {
  readValidatedPreferences,
  safeSetLocalItem,
  STORAGE_KEYS,
  type ValidatedPreferences,
} from '../lib/storage/safeStorage';
import { DiskSaveCoordinator } from '../lib/storage/saveCoordinator';
import {
  clearRecoveryInDb,
  clearWorkingCopyFromDb,
  loadAndMigrateWorkingCopy,
  writeWorkingCopyAtomic,
} from '../lib/storage/workingCopyDb';
import type {
  CurrencyCode,
  DiskSnapshot,
  DraftMeta,
  ExternalConflictState,
  GameEntry,
  GimerraDataFile,
  Language,
  NavTab,
  PreservedDocument,
  RetainedWorkingCopySummary,
  SaveStatus,
  ThemeMode,
  ToastMessage,
  VocabularyKey,
} from '../types/game';

export type NewGameInput = Omit<GameEntry, 'id' | 'addedAt' | 'updatedAt'>;
export type GamePatch = Partial<Omit<GameEntry, 'id' | 'addedAt'>>;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateGameId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `gm_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function buildMeta(
  fileName: string,
  options: {
    hasDiskTarget: boolean;
    hasUnsavedDiskChanges: boolean;
    snapshot: DiskSnapshot | null;
    closedForSwitch?: boolean;
    datasetId?: string;
    revision?: number;
  }
): DraftMeta {
  return {
    fileName,
    updatedAt: new Date().toISOString(),
    hasDiskTarget: options.hasDiskTarget,
    hasUnsavedDiskChanges: options.hasUnsavedDiskChanges,
    lastDiskModified: options.snapshot?.lastModified ?? null,
    lastDiskSize: options.snapshot?.size ?? null,
    lastDiskContentHash: options.snapshot?.contentHash ?? null,
    datasetId: options.datasetId,
    revision: options.revision,
    closedForSwitch: options.closedForSwitch ?? false,
  };
}

interface RetainedSession {
  data: GimerraDataFile;
  meta: DraftMeta;
  version: number | null;
}

export function useGimerraStore() {
  const initialPrefsRef = useRef<ValidatedPreferences | null>(null);
  if (initialPrefsRef.current === null) {
    initialPrefsRef.current = readValidatedPreferences();
  }
  const initialPrefs = initialPrefsRef.current;

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [data, setData] = useState<GimerraDataFile | null>(null);
  const [fileName, setFileName] = useState<string>('gimerra-data.json');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [hasFileHandle, setHasFileHandle] = useState<boolean>(false);
  const [storageBlocked, setStorageBlocked] = useState<boolean>(initialPrefs.storageBlocked);
  const [storageError, setStorageError] = useState<string | null>(initialPrefs.storageError);
  const [recoveryDocument, setRecoveryDocument] = useState<PreservedDocument | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [interruptedSaveRecovered, setInterruptedSaveRecovered] = useState<boolean>(false);
  const [conflictState, setConflictState] = useState<ExternalConflictState | null>(null);
  const [workingCopyConflict, setWorkingCopyConflict] = useState<boolean>(false);
  const [permissionLost, setPermissionLost] = useState<boolean>(false);
  const [assetFailureNotice, setAssetFailureNotice] = useState<string | null>(null);
  const [draftPersisted, setDraftPersisted] = useState<boolean>(false);
  const [hasUnexportedLocalEdits, setHasUnexportedLocalEdits] = useState<boolean>(false);
  const [retainedSession, setRetainedSession] = useState<RetainedSession | null>(null);
  const [hidePrices, setHidePrices] = useState<boolean>(initialPrefs.hidePrices);
  const [theme, setThemeState] = useState<ThemeMode>(initialPrefs.theme);
  const [language, setLanguageState] = useState<Language>(initialPrefs.language);
  const [activeTab, setActiveTabState] = useState<NavTab>(initialPrefs.activeTab);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fileHandleRef = useRef<FsaFileHandle | null>(null);
  const dataRef = useRef<GimerraDataFile | null>(data);
  const fileNameRef = useRef<string>(fileName);
  const saveStatusRef = useRef<SaveStatus>(saveStatus);
  const draftPersistedRef = useRef<boolean>(draftPersisted);
  const hasFileHandleRef = useRef<boolean>(hasFileHandle);
  const idbVersionRef = useRef<number | null>(null);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const toastIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const coordinatorRef = useRef<DiskSaveCoordinator | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    fileNameRef.current = fileName;
  }, [fileName]);

  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  useEffect(() => {
    draftPersistedRef.current = draftPersisted;
  }, [draftPersisted]);

  useEffect(() => {
    hasFileHandleRef.current = hasFileHandle;
  }, [hasFileHandle]);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const queueWorkingCopyWrite = useCallback(
    (
      nextData: GimerraDataFile,
      meta: DraftMeta,
      options?: { expectedVersionOverride?: number | null; onDone?: (ok: boolean) => void }
    ) => {
      const run = async () => {
        const expected =
          options?.expectedVersionOverride !== undefined
            ? options.expectedVersionOverride
            : idbVersionRef.current;

        const res = await writeWorkingCopyAtomic(nextData, meta, expected);
        if (res.ok && res.version !== null) {
          idbVersionRef.current = res.version;
          setDraftPersisted(true);
          draftPersistedRef.current = true;
          setWorkingCopyConflict(false);
          options?.onDone?.(true);
          return;
        }

        setDraftPersisted(false);
        draftPersistedRef.current = false;
        if (res.conflict) {
          setWorkingCopyConflict(true);
          setSaveStatus('conflict');
          setStorageError(res.error);
        } else {
          setStorageBlocked(true);
          setStorageError(res.error);
        }
        options?.onDone?.(false);
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      return chained;
    },
    []
  );

  // Async startup hydration & verified legacy migration from localStorage -> IndexedDB.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await loadAndMigrateWorkingCopy();
      if (cancelled) return;

      if (result.kind === 'storage-blocked') {
        setStorageBlocked(true);
        setStorageError(result.error);
        setDraftPersisted(false);
        draftPersistedRef.current = false;
        if (result.fallbackDraft) {
          const summary: RetainedSession = {
            data: result.fallbackDraft.data,
            meta: result.fallbackDraft.meta,
            version: null,
          };
          setRetainedSession(summary);
        }
        setIsLoading(false);
        return;
      }

      if (result.kind === 'migration-failed') {
        setStorageError(result.error);
        if (result.preservedBackup) {
          setRecoveryDocument(result.preservedBackup);
        }
        setIsLoading(false);
        return;
      }

      if (result.kind === 'corrupted') {
        setRecoveryDocument(result.preserved);
        if (result.storageError) {
          setStorageError(result.storageError);
        }
        setIsLoading(false);
        return;
      }

      if (result.kind === 'empty') {
        if (result.preservedBackup) {
          setRecoveryDocument(result.preservedBackup);
        }
        setIsLoading(false);
        return;
      }

      // Loaded validated working copy from IndexedDB.
      idbVersionRef.current = result.version;
      if (result.preservedBackup) {
        setRecoveryDocument(result.preservedBackup);
      }
      if (result.migratedFrom) {
        setMigrationNotice(
          `Migrated from ${result.migratedFrom} to schemaVersion 1 (original browser copy preserved).`
        );
      }
      if (result.storageError) {
        setStorageError(result.storageError);
      }

      // If the user explicitly closed/switched while retaining their working copy,
      // stay on Welcome and present the safe Resume / Backup gate rather than auto-opening.
      if (result.meta.closedForSwitch) {
        setRetainedSession({
          data: result.data,
          meta: result.meta,
          version: result.version,
        });
        setIsLoading(false);
        return;
      }

      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      setDraftPersisted(true);
      draftPersistedRef.current = true;
      setHasUnexportedLocalEdits(Boolean(result.meta.hasUnsavedDiskChanges));
      setInterruptedSaveRecovered(Boolean(result.meta.hasUnsavedDiskChanges));
      setSaveStatus(result.meta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (coordinatorRef.current === null) {
    coordinatorRef.current = new DiskSaveCoordinator({
      onSaving: () => {
        setSaveStatus('saving');
      },
      onSaved: (snapshot, savedData) => {
        setSaveStatus('saved');
        setStorageError(null);
        setPermissionLost(false);
        setConflictState(null);
        setInterruptedSaveRecovered(false);
        setHasUnexportedLocalEdits(false);
        void queueWorkingCopyWrite(
          savedData,
          buildMeta(fileNameRef.current, {
            hasDiskTarget: true,
            hasUnsavedDiskChanges: false,
            snapshot,
            datasetId: savedData.datasetId,
            revision: savedData.revision,
          })
        );
      },
      onConflict: (conflict) => {
        setSaveStatus('conflict');
        setConflictState(conflict);
        setStorageError(conflict.message);
      },
      onPermissionLost: (_state, message) => {
        setSaveStatus('unsaved');
        setPermissionLost(true);
        setStorageError(message);
      },
      onError: (message) => {
        setSaveStatus('unsaved');
        setStorageError(message);
      },
    });
  }

  useEffect(() => {
    const coordinator = coordinatorRef.current;
    return () => {
      coordinator?.dispose();
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const res = safeSetLocalItem(STORAGE_KEYS.THEME, theme);
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [theme]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.HIDE_PRICES, String(hidePrices));
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [hidePrices]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.LANGUAGE, language);
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [language]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.ACTIVE_TAB, activeTab);
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [activeTab]);

  const canSafeReload = useCallback((): boolean => {
    if (!dataRef.current) return true;
    const status = saveStatusRef.current;
    if (status === 'saved') return true;
    if (status === 'saving') return false;
    return draftPersistedRef.current;
  }, []);

  useEffect(() => {
    window.__GIMERRA_BOOT__?.setCanSafeReload(canSafeReload);
    const cleanup = installAssetRecoveryListeners({
      canSafeReload,
      onFallbackRequired: (_reason, detail) => {
        setAssetFailureNotice(detail);
      },
    });
    return cleanup;
  }, [canSafeReload]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dataRef.current) return;
      const status = saveStatusRef.current;
      const atRisk =
        status === 'saving' ||
        status === 'unsaved' ||
        status === 'conflict' ||
        !draftPersistedRef.current;
      if (atRisk) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const persistData = useCallback(
    (nextData: GimerraDataFile, nextFileName: string = fileNameRef.current) => {
      const currentRev = dataRef.current?.revision ?? nextData.revision;
      const stamped: GimerraDataFile = {
        ...nextData,
        revision: Math.max(currentRev, nextData.revision) + 1,
        exportedAt: new Date().toISOString(),
      };

      const handle = fileHandleRef.current;
      const coordinator = coordinatorRef.current!;

      dataRef.current = stamped;
      fileNameRef.current = nextFileName;
      setData(stamped);
      setFileName(nextFileName);
      setHasUnexportedLocalEdits(true);
      setRetainedSession(null);

      if (!handle) {
        setSaveStatus('saving');
      }

      void queueWorkingCopyWrite(
        stamped,
        buildMeta(nextFileName, {
          hasDiskTarget: handle !== null,
          hasUnsavedDiskChanges: handle !== null,
          snapshot: coordinator.getSnapshot(),
          datasetId: stamped.datasetId,
          revision: stamped.revision,
        }),
        {
          onDone: (ok) => {
            if (!handle) {
              setSaveStatus(ok ? 'local-draft' : 'unsaved');
            }
          },
        }
      );

      if (handle) {
        coordinator.scheduleSave(stamped);
      }
    },
    [queueWorkingCopyWrite]
  );

  const updateCurrentData = useCallback(
    (updater: (current: GimerraDataFile) => GimerraDataFile) => {
      const current = dataRef.current;
      if (!current) return;
      const next = updater(current);
      if (next === current) return;
      persistData(next);
    },
    [persistData]
  );

  const activateOpenedLibrary = useCallback(
    (
      openedData: GimerraDataFile,
      openedName: string,
      handle: FsaFileHandle | null,
      snapshot: DiskSnapshot | null,
      migratedFrom: string | null
    ) => {
      const coordinator = coordinatorRef.current!;
      coordinator.resetSession(handle, snapshot);
      fileHandleRef.current = handle;
      setHasFileHandle(handle !== null);
      hasFileHandleRef.current = handle !== null;
      dataRef.current = openedData;
      fileNameRef.current = openedName;
      setData(openedData);
      setFileName(openedName);
      setConflictState(null);
      setWorkingCopyConflict(false);
      setPermissionLost(false);
      setInterruptedSaveRecovered(false);
      setHasUnexportedLocalEdits(false);
      setRetainedSession(null);
      setMigrationNotice(
        migratedFrom
          ? `Migrated ${openedName} from ${migratedFrom} to schemaVersion 1.`
          : null
      );

      // Force-adopt the newly opened document as the active working copy version.
      void queueWorkingCopyWrite(
        openedData,
        buildMeta(openedName, {
          hasDiskTarget: handle !== null,
          hasUnsavedDiskChanges: false,
          snapshot,
          datasetId: openedData.datasetId,
          revision: openedData.revision,
        }),
        {
          expectedVersionOverride: null,
          onDone: (ok) => {
            setSaveStatus(handle ? 'saved' : ok ? 'local-draft' : 'unsaved');
          },
        }
      );

      setSaveStatus(handle ? 'saved' : 'saving');
    },
    [queueWorkingCopyWrite]
  );

  const openFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await openJsonFile();
      if (!result) return false;
      activateOpenedLibrary(
        result.data,
        result.fileName,
        result.handle,
        result.snapshot,
        result.migratedFrom
      );
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to open JSON file.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const importFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await importJsonCopyViaInput();
      if (!result) return false;
      activateOpenedLibrary(
        result.data,
        result.fileName,
        null,
        null,
        result.migratedFrom
      );
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to import JSON copy.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const createFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await createNewJsonFile();
      if (!result) return false;
      activateOpenedLibrary(
        result.data,
        result.fileName,
        result.handle,
        result.snapshot,
        null
      );
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to create JSON file.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const loadExample = useCallback(() => {
    setStorageError(null);
    const example = createExampleDataFile();
    activateOpenedLibrary(example, 'example-gimerra-data.json', null, null, null);
  }, [activateOpenedLibrary]);

  const resumeRetainedSession = useCallback(() => {
    if (!retainedSession) return;
    const { data: retainedData, meta: retainedMeta, version } = retainedSession;
    coordinatorRef.current?.resetSession(null, null);
    fileHandleRef.current = null;
    setHasFileHandle(false);
    hasFileHandleRef.current = false;
    dataRef.current = retainedData;
    fileNameRef.current = retainedMeta.fileName;
    idbVersionRef.current = version;
    setData(retainedData);
    setFileName(retainedMeta.fileName);
    setRetainedSession(null);
    setHasUnexportedLocalEdits(Boolean(retainedMeta.hasUnsavedDiskChanges));
    setInterruptedSaveRecovered(Boolean(retainedMeta.hasUnsavedDiskChanges));
    setSaveStatus(retainedMeta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');

    if (version !== null) {
      void queueWorkingCopyWrite(retainedData, {
        ...retainedMeta,
        closedForSwitch: false,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [retainedSession, queueWorkingCopyWrite]);

  const downloadRetainedBackup = useCallback(() => {
    if (!retainedSession) return;
    downloadBackupJson(retainedSession.data, retainedSession.meta.fileName);
  }, [retainedSession]);

  const discardRetainedSession = useCallback(() => {
    setRetainedSession(null);
    idbVersionRef.current = null;
    void clearWorkingCopyFromDb();
  }, []);

  const reloadLocalWorkingCopy = useCallback(async (): Promise<boolean> => {
    const result = await loadAndMigrateWorkingCopy();
    if (result.kind !== 'loaded') {
      setStorageError(
        result.kind === 'storage-blocked' || result.kind === 'migration-failed'
          ? result.error
          : 'Unable to reload local working copy.'
      );
      return false;
    }
    idbVersionRef.current = result.version;
    dataRef.current = result.data;
    fileNameRef.current = result.fileName;
    setData(result.data);
    setFileName(result.fileName);
    setWorkingCopyConflict(false);
    setConflictState(null);
    setStorageError(null);
    setDraftPersisted(true);
    draftPersistedRef.current = true;
    setSaveStatus(result.meta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');
    return true;
  }, []);

  const downloadBackup = useCallback(() => {
    if (!dataRef.current) return;
    downloadBackupJson(dataRef.current, fileNameRef.current);
    setHasUnexportedLocalEdits(false);
  }, []);

  const retrySave = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    const current = dataRef.current;
    if (!handle || !current) return false;
    return coordinatorRef.current!.flushNow(current, { requestPermission: true });
  }, []);

  const resolveConflictKeepMine = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    const current = dataRef.current;
    if (!handle || !current) return false;
    return coordinatorRef.current!.flushNow(current, {
      forceOverwrite: true,
      requestPermission: true,
    });
  }, []);

  const resolveConflictReloadDisk = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    if (!handle) return false;
    try {
      const result = await readFromFileHandle(handle);
      activateOpenedLibrary(
        result.data,
        result.fileName,
        handle,
        result.snapshot,
        result.migratedFrom
      );
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to reload file from disk.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const downloadPreservedRecovery = useCallback(() => {
    if (!recoveryDocument) return;
    downloadRawRecoveryFile(
      recoveryDocument.rawText,
      recoveryDocument.fileName || 'gimerra-recovery.json'
    );
  }, [recoveryDocument]);

  const discardPreservedRecovery = useCallback(() => {
    const clearCopyToo = dataRef.current === null;
    void clearRecoveryInDb({ alsoClearWorkingCopy: clearCopyToo });
    setRecoveryDocument(null);
    if (clearCopyToo) {
      setStorageError(null);
    }
  }, []);

  const hasUnsavedWorkForClose = useCallback((): boolean => {
    if (!dataRef.current) return false;
    const status = saveStatusRef.current;
    if (status === 'conflict' || status === 'unsaved' || status === 'saving') return true;
    if (!hasFileHandleRef.current && hasUnexportedLocalEdits) return true;
    return false;
  }, [hasUnexportedLocalEdits]);

  const flushPendingSave = useCallback(async (): Promise<boolean> => {
    if (!fileHandleRef.current || !dataRef.current) return true;
    if (!coordinatorRef.current!.hasPendingWork() && saveStatusRef.current === 'saved') {
      return true;
    }
    return coordinatorRef.current!.flushNow(dataRef.current);
  }, []);

  const closeFile = useCallback(
    (options?: { discardWorkingCopy?: boolean }) => {
      const currentData = dataRef.current;
      const currentFileName = fileNameRef.current;
      const snapshot = coordinatorRef.current?.getSnapshot() ?? null;
      const wasDiskTarget = hasFileHandleRef.current;
      const hadUnsaved =
        saveStatusRef.current !== 'saved' || (!wasDiskTarget && hasUnexportedLocalEdits);

      coordinatorRef.current?.resetSession(null, null);
      fileHandleRef.current = null;
      setHasFileHandle(false);
      hasFileHandleRef.current = false;
      dataRef.current = null;
      fileNameRef.current = 'gimerra-data.json';
      setData(null);
      setFileName('gimerra-data.json');
      setSaveStatus('saved');
      setConflictState(null);
      setWorkingCopyConflict(false);
      setPermissionLost(false);
      setInterruptedSaveRecovered(false);
      setMigrationNotice(null);
      setHasUnexportedLocalEdits(false);
      setDraftPersisted(false);
      draftPersistedRef.current = false;
      setStorageError(null);

      if (options?.discardWorkingCopy || !currentData) {
        idbVersionRef.current = null;
        setRetainedSession(null);
        void clearWorkingCopyFromDb();
        return;
      }

      const retainedMeta = buildMeta(currentFileName, {
        hasDiskTarget: wasDiskTarget,
        hasUnsavedDiskChanges: hadUnsaved,
        snapshot,
        datasetId: currentData.datasetId,
        revision: currentData.revision,
        closedForSwitch: true,
      });
      setRetainedSession({
        data: currentData,
        meta: retainedMeta,
        version: idbVersionRef.current,
      });
      void queueWorkingCopyWrite(currentData, retainedMeta, {
        expectedVersionOverride: null,
      });
    },
    [hasUnexportedLocalEdits, queueWorkingCopyWrite]
  );

  const replaceData = useCallback(
    (nextData: GimerraDataFile) => {
      persistData({
        ...nextData,
        games: nextData.games.map(normalizeSoftwareEntry),
      });
    },
    [persistData]
  );

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const dismissMigrationNotice = useCallback(() => {
    setMigrationNotice(null);
  }, []);

  const dismissInterruptedNotice = useCallback(() => {
    setInterruptedSaveRecovered(false);
  }, []);

  const dismissAssetFailureNotice = useCallback(() => {
    setAssetFailureNotice(null);
  }, []);

  const setCurrency = useCallback(
    (currency: CurrencyCode) => {
      // Display-only currency switch: NEVER mutate boughtPrice values.
      updateCurrentData((current) => {
        if (current.settings.currency === currency) return current;
        return {
          ...current,
          settings: {
            ...current.settings,
            currency,
          },
        };
      });
    },
    [updateCurrentData]
  );

  const toggleHidePrices = useCallback(() => {
    setHidePrices((prev) => !prev);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
  }, []);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
  }, []);

  const addGame = useCallback(
    (input: NewGameInput) => {
      const today = todayIsoDate();
      const entry = normalizeSoftwareEntry({
        ...input,
        id: generateGameId(),
        addedAt: today,
        updatedAt: today,
      });
      updateCurrentData((current) => ({
        ...current,
        games: [entry, ...current.games],
      }));
    },
    [updateCurrentData]
  );

  const updateGame = useCallback(
    (id: string, patch: GamePatch) => {
      const today = todayIsoDate();
      updateCurrentData((current) => ({
        ...current,
        games: current.games.map((game) => {
          if (game.id !== id) return game;
          return normalizeSoftwareEntry({
            ...game,
            ...patch,
            id: game.id,
            addedAt: game.addedAt,
            updatedAt: today,
          });
        }),
      }));
    },
    [updateCurrentData]
  );

  const deleteGame = useCallback(
    (id: string) => {
      updateCurrentData((current) => ({
        ...current,
        games: current.games.filter((game) => game.id !== id),
      }));
    },
    [updateCurrentData]
  );

  const addVocabularyItem = useCallback(
    (key: VocabularyKey, rawValue: string) => {
      const value = rawValue.trim();
      if (!value) return;
      updateCurrentData((current) => {
        const list = current.vocabularies[key];
        const exists = list.some((item) => item.toLowerCase() === value.toLowerCase());
        if (exists) return current;
        return {
          ...current,
          vocabularies: {
            ...current.vocabularies,
            [key]: [...list, value],
          },
        };
      });
    },
    [updateCurrentData]
  );

  const renameVocabularyItem = useCallback(
    (key: VocabularyKey, oldValue: string, rawNewValue: string) => {
      if (key === 'stores' && oldValue === 'N/A') return;
      const newValue = rawNewValue.trim();
      if (!newValue || newValue === oldValue) return;
      const today = todayIsoDate();

      updateCurrentData((current) => {
        const list = current.vocabularies[key];
        const collision = list.some(
          (item) => item !== oldValue && item.toLowerCase() === newValue.toLowerCase()
        );
        if (collision) return current;

        const nextList = list.map((item) => (item === oldValue ? newValue : item));
        const nextGames = current.games.map((game) => {
          if (key === 'stores' && game.gameStore === oldValue) {
            return { ...game, gameStore: newValue, updatedAt: today };
          }
          if (key === 'experiences' && game.gameplayExperience === oldValue) {
            return { ...game, gameplayExperience: newValue, updatedAt: today };
          }
          if (key === 'categories' && game.category.includes(oldValue)) {
            return {
              ...game,
              category: Array.from(
                new Set(game.category.map((tag) => (tag === oldValue ? newValue : tag)))
              ),
              updatedAt: today,
            };
          }
          return game;
        });

        return {
          ...current,
          vocabularies: {
            ...current.vocabularies,
            [key]: nextList,
          },
          games: nextGames,
        };
      });
    },
    [updateCurrentData]
  );

  const removeVocabularyItem = useCallback(
    (key: VocabularyKey, value: string) => {
      if (key === 'stores' && value === 'N/A') return;
      updateCurrentData((current) => ({
        ...current,
        vocabularies: {
          ...current.vocabularies,
          [key]: current.vocabularies[key].filter((item) => item !== value),
        },
      }));
    },
    [updateCurrentData]
  );

  const retainedWorkingCopy: RetainedWorkingCopySummary | null = retainedSession
    ? {
        fileName: retainedSession.meta.fileName,
        gameCount: retainedSession.data.games.length,
        updatedAt: retainedSession.meta.updatedAt,
        hasUnsavedDiskChanges: retainedSession.meta.hasUnsavedDiskChanges,
      }
    : null;

  return {
    isLoading,
    data,
    fileName,
    saveStatus,
    hasFileHandle,
    fsaSupported: isFileSystemAccessSupported(),
    storageBlocked,
    storageError,
    recoveryDocument,
    migrationNotice,
    interruptedSaveRecovered,
    conflictState,
    workingCopyConflict,
    permissionLost,
    assetFailureNotice,
    draftPersisted,
    hasUnexportedLocalEdits,
    retainedWorkingCopy,
    hidePrices,
    theme,
    language,
    activeTab,
    toast,
    showToast,
    dismissToast,
    openFile,
    importFile,
    createFile,
    loadExample,
    resumeRetainedSession,
    downloadRetainedBackup,
    discardRetainedSession,
    reloadLocalWorkingCopy,
    downloadBackup,
    closeFile,
    replaceData,
    clearStorageError,
    retrySave,
    resolveConflictKeepMine,
    resolveConflictReloadDisk,
    downloadPreservedRecovery,
    discardPreservedRecovery,
    dismissMigrationNotice,
    dismissInterruptedNotice,
    dismissAssetFailureNotice,
    hasUnsavedWorkForClose,
    flushPendingSave,
    setCurrency,
    toggleHidePrices,
    setTheme,
    setLanguage,
    setActiveTab,
    addGame,
    updateGame,
    deleteGame,
    addVocabularyItem,
    renameVocabularyItem,
    removeVocabularyItem,
  };
}
