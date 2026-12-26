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
  clearWorkingCopyAtomic,
  loadAndMigrateWorkingCopy,
  preserveRecoveryInDb,
  updateWorkingCopyMetaAtomic,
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
  const [isSwitchGateOpen, setIsSwitchGateOpen] = useState<boolean>(false);
  const [storageBlockedFallback, setStorageBlockedFallback] = useState<RetainedSession | null>(
    null
  );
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
  const idbVersionRef = useRef<number>(0);
  const sessionTokenRef = useRef<number>(0);
  const durableDatasetIdRef = useRef<string | null>(null);
  const durableRevisionRef = useRef<number | null>(null);
  const pendingIdbWritesRef = useRef<number>(0);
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
      options?: { onDone?: (ok: boolean, conflict: boolean, version: number | null) => void }
    ) => {
      pendingIdbWritesRef.current += 1;
      const run = async () => {
        let ok = false;
        let conflict = false;
        let version: number | null = null;
        try {
          const res = await writeWorkingCopyAtomic(nextData, meta, idbVersionRef.current);
          if (res.ok && res.version !== null) {
            ok = true;
            version = res.version;
            idbVersionRef.current = res.version;
            durableDatasetIdRef.current = nextData.datasetId;
            durableRevisionRef.current = nextData.revision;
            setDraftPersisted(true);
            draftPersistedRef.current = true;
            setWorkingCopyConflict(false);
            return;
          }

          conflict = res.conflict;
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
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
          options?.onDone?.(ok, conflict, version);
        }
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
      try {
        const result = await loadAndMigrateWorkingCopy();
        if (cancelled) return;

        if (result.kind === 'storage-blocked') {
          setStorageBlocked(true);
          setStorageError(result.error);
          setDraftPersisted(false);
          draftPersistedRef.current = false;
          if (result.fallbackDraft) {
            setStorageBlockedFallback({
              data: result.fallbackDraft.data,
              meta: result.fallbackDraft.meta,
              version: null,
            });
          }
          return;
        }

        if (result.kind === 'migration-failed') {
          setStorageError(result.error);
          if (result.preservedBackup) {
            setRecoveryDocument(result.preservedBackup);
          }
          return;
        }

        if (result.kind === 'corrupted') {
          setRecoveryDocument(result.preserved);
          if (result.storageError) {
            setStorageError(result.storageError);
          }
          return;
        }

        if (result.kind === 'empty') {
          if (result.preservedBackup) {
            setRecoveryDocument(result.preservedBackup);
          }
          return;
        }

        // Loaded validated working copy from IndexedDB.
        idbVersionRef.current = result.version;
        durableDatasetIdRef.current = result.data.datasetId;
        durableRevisionRef.current = result.data.revision;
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

        dataRef.current = result.data;
        fileNameRef.current = result.fileName;
        setData(result.data);
        setFileName(result.fileName);
        setDraftPersisted(true);
        draftPersistedRef.current = true;
        setHasUnexportedLocalEdits(Boolean(result.meta.hasUnsavedDiskChanges));
        setInterruptedSaveRecovered(Boolean(result.meta.hasUnsavedDiskChanges));
        setSaveStatus(result.meta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');

        // Honor older v1.2.0 retained switch gate without mutating IndexedDB on Resume.
        if (result.meta.closedForSwitch) {
          setIsSwitchGateOpen(true);
        }
      } catch (err) {
        if (cancelled) return;
        setStorageBlocked(true);
        setStorageError(
          err instanceof Error ? err.message : 'Unable to initialize Gimerra local storage.'
        );
        setDraftPersisted(false);
        draftPersistedRef.current = false;
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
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
      onSaved: (snapshot, savedData, savedSession) => {
        // Ignore delayed completions from superseded sessions, datasets, or revisions.
        if (
          savedSession !== sessionTokenRef.current ||
          !dataRef.current ||
          dataRef.current.datasetId !== savedData.datasetId ||
          dataRef.current.revision !== savedData.revision
        ) {
          return;
        }

        const runMetaUpdate = async () => {
          if (
            savedSession !== sessionTokenRef.current ||
            !dataRef.current ||
            dataRef.current.datasetId !== savedData.datasetId ||
            dataRef.current.revision !== savedData.revision
          ) {
            return;
          }

          const res = await updateWorkingCopyMetaAtomic(
            idbVersionRef.current,
            savedData.datasetId,
            savedData.revision,
            {
              hasDiskTarget: true,
              hasUnsavedDiskChanges: false,
              lastDiskModified: snapshot.lastModified,
              lastDiskSize: snapshot.size,
              lastDiskContentHash: snapshot.contentHash,
            }
          );

          if (
            savedSession !== sessionTokenRef.current ||
            !dataRef.current ||
            dataRef.current.datasetId !== savedData.datasetId ||
            dataRef.current.revision !== savedData.revision
          ) {
            return;
          }

          if (res.ok && res.version !== null) {
            idbVersionRef.current = res.version;
            if (!coordinatorRef.current?.hasPendingWork()) {
              setSaveStatus('saved');
              setStorageError(null);
              setPermissionLost(false);
              setConflictState(null);
              setInterruptedSaveRecovered(false);
              setHasUnexportedLocalEdits(false);
            }
            return;
          }

          if (res.conflict) {
            setWorkingCopyConflict(true);
            setSaveStatus('conflict');
            setStorageError(res.error);
          } else {
            setStorageBlocked(true);
            setStorageError(res.error);
          }
        };

        const chained = persistQueueRef.current.then(runMetaUpdate, runMetaUpdate);
        persistQueueRef.current = chained;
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
    const current = dataRef.current;
    if (!current) return true;
    if (pendingIdbWritesRef.current > 0) return false;
    const status = saveStatusRef.current;
    if (status === 'saving') return false;
    if (status === 'saved') return true;
    return (
      draftPersistedRef.current &&
      durableDatasetIdRef.current === current.datasetId &&
      durableRevisionRef.current === current.revision
    );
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
      const current = dataRef.current;
      if (!current) return;
      const status = saveStatusRef.current;
      const durableMatches =
        draftPersistedRef.current &&
        durableDatasetIdRef.current === current.datasetId &&
        durableRevisionRef.current === current.revision;
      const atRisk =
        pendingIdbWritesRef.current > 0 ||
        status === 'saving' ||
        status === 'unsaved' ||
        status === 'conflict' ||
        !durableMatches;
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
      const editSession = sessionTokenRef.current;

      dataRef.current = stamped;
      fileNameRef.current = nextFileName;
      draftPersistedRef.current = false;
      setDraftPersisted(false);
      setData(stamped);
      setFileName(nextFileName);
      setHasUnexportedLocalEdits(true);
      setIsSwitchGateOpen(false);
      setSaveStatus('saving');

      // Persist durably in IndexedDB BEFORE scheduling any disk write.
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
          onDone: (ok, conflict) => {
            if (editSession !== sessionTokenRef.current) return;
            if (!ok) {
              if (!conflict && dataRef.current?.revision === stamped.revision) {
                setSaveStatus('unsaved');
              }
              return;
            }
            if (handle && fileHandleRef.current === handle) {
              coordinator.scheduleSave(stamped);
            } else if (
              dataRef.current?.datasetId === stamped.datasetId &&
              dataRef.current?.revision === stamped.revision
            ) {
              setSaveStatus('local-draft');
            }
          },
        }
      );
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
    async (
      openedData: GimerraDataFile,
      openedName: string,
      handle: FsaFileHandle | null,
      snapshot: DiskSnapshot | null,
      migratedFrom: string | null,
      rawText?: string
    ): Promise<boolean> => {
      let succeeded = false;
      pendingIdbWritesRef.current += 1;

      const run = async () => {
        try {
          // Preserve raw original BEFORE committing migrated data.
          if (migratedFrom && rawText) {
            const backupRes = await preserveRecoveryInDb({
              rawText,
              fileName: openedName,
              reason: 'invalid_schema',
              message: `Original file preserved before migrating from ${migratedFrom} to schemaVersion 1.`,
              capturedAt: new Date().toISOString(),
            });
            if (!backupRes.ok) {
              setStorageError(
                `Migration stopped because backing up the original file failed: ${
                  backupRes.error ?? 'verification failed.'
                }`
              );
              return;
            }
          }

          const res = await writeWorkingCopyAtomic(
            openedData,
            buildMeta(openedName, {
              hasDiskTarget: handle !== null,
              hasUnsavedDiskChanges: false,
              snapshot,
              datasetId: openedData.datasetId,
              revision: openedData.revision,
            }),
            idbVersionRef.current
          );

          // Fail closed on CAS conflict or write error — never overwrite newer active data.
          if (!res.ok || res.version === null) {
            if (res.conflict) {
              setWorkingCopyConflict(true);
              setSaveStatus('conflict');
            } else {
              setStorageBlocked(true);
            }
            setStorageError(res.error);
            return;
          }

          sessionTokenRef.current += 1;
          idbVersionRef.current = res.version;
          durableDatasetIdRef.current = openedData.datasetId;
          durableRevisionRef.current = openedData.revision;
          coordinatorRef.current!.resetSession(handle, snapshot, sessionTokenRef.current);
          fileHandleRef.current = handle;
          setHasFileHandle(handle !== null);
          hasFileHandleRef.current = handle !== null;
          dataRef.current = openedData;
          fileNameRef.current = openedName;
          setData(openedData);
          setFileName(openedName);
          setDraftPersisted(true);
          draftPersistedRef.current = true;
          setConflictState(null);
          setWorkingCopyConflict(false);
          setPermissionLost(false);
          setInterruptedSaveRecovered(false);
          setHasUnexportedLocalEdits(false);
          setIsSwitchGateOpen(false);
          setStorageBlockedFallback(null);
          setMigrationNotice(
            migratedFrom
              ? `Migrated ${openedName} from ${migratedFrom} to schemaVersion 1.`
              : null
          );
          setSaveStatus(handle ? 'saved' : 'local-draft');
          succeeded = true;
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
        }
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      await chained;
      return succeeded;
    },
    []
  );

  const openFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await openJsonFile();
      if (!result) return false;
      return await activateOpenedLibrary(
        result.data,
        result.fileName,
        result.handle,
        result.snapshot,
        result.migratedFrom,
        result.rawText
      );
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
      return await activateOpenedLibrary(
        result.data,
        result.fileName,
        null,
        null,
        result.migratedFrom,
        result.rawText
      );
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
      return await activateOpenedLibrary(
        result.data,
        result.fileName,
        result.handle,
        result.snapshot,
        null
      );
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to create JSON file.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const loadExample = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    const example = createExampleDataFile();
    return activateOpenedLibrary(example, 'example-gimerra-data.json', null, null, null);
  }, [activateOpenedLibrary]);

  // Ephemeral switch gate Resume: never mutates IndexedDB, revision, or saveStatus.
  const resumeRetainedSession = useCallback(() => {
    if (dataRef.current) {
      setIsSwitchGateOpen(false);
      return;
    }
    if (storageBlockedFallback) {
      dataRef.current = storageBlockedFallback.data;
      fileNameRef.current = storageBlockedFallback.meta.fileName;
      setData(storageBlockedFallback.data);
      setFileName(storageBlockedFallback.meta.fileName);
      setStorageBlockedFallback(null);
      setIsSwitchGateOpen(false);
      setSaveStatus('unsaved');
    }
  }, [storageBlockedFallback]);

  const downloadRetainedBackup = useCallback(() => {
    if (dataRef.current) {
      downloadBackupJson(dataRef.current, fileNameRef.current);
      return;
    }
    if (storageBlockedFallback) {
      downloadBackupJson(storageBlockedFallback.data, storageBlockedFallback.meta.fileName);
    }
  }, [storageBlockedFallback]);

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
    sessionTokenRef.current += 1;
    coordinatorRef.current?.resetSession(null, null, sessionTokenRef.current);
    fileHandleRef.current = null;
    setHasFileHandle(false);
    hasFileHandleRef.current = false;
    idbVersionRef.current = result.version;
    durableDatasetIdRef.current = result.data.datasetId;
    durableRevisionRef.current = result.data.revision;
    dataRef.current = result.data;
    fileNameRef.current = result.fileName;
    setData(result.data);
    setFileName(result.fileName);
    setWorkingCopyConflict(false);
    setConflictState(null);
    setPermissionLost(false);
    setStorageError(null);
    setDraftPersisted(true);
    draftPersistedRef.current = true;
    setIsSwitchGateOpen(false);
    setHasUnexportedLocalEdits(Boolean(result.meta.hasUnsavedDiskChanges));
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
      return await activateOpenedLibrary(
        result.data,
        result.fileName,
        handle,
        result.snapshot,
        result.migratedFrom,
        result.rawText
      );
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
    async (options?: { discardWorkingCopy?: boolean }): Promise<boolean> => {
      // Ephemeral switch gate: never mutate IndexedDB, revision, or saveStatus when keeping copy.
      if (!options?.discardWorkingCopy) {
        if (!dataRef.current) return true;
        setIsSwitchGateOpen(true);
        return true;
      }

      if (!dataRef.current) {
        setStorageBlockedFallback(null);
        setIsSwitchGateOpen(false);
        return true;
      }

      let cleared = false;
      pendingIdbWritesRef.current += 1;
      const run = async () => {
        try {
          const res = await clearWorkingCopyAtomic(idbVersionRef.current);
          if (!res.ok) {
            if (res.conflict) {
              setWorkingCopyConflict(true);
              setSaveStatus('conflict');
            } else {
              setStorageBlocked(true);
            }
            setStorageError(res.error);
            return;
          }

          sessionTokenRef.current += 1;
          coordinatorRef.current?.resetSession(null, null, sessionTokenRef.current);
          fileHandleRef.current = null;
          setHasFileHandle(false);
          hasFileHandleRef.current = false;
          dataRef.current = null;
          fileNameRef.current = 'gimerra-data.json';
          idbVersionRef.current = 0;
          durableDatasetIdRef.current = null;
          durableRevisionRef.current = null;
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
          setIsSwitchGateOpen(false);
          setStorageBlockedFallback(null);
          cleared = true;
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
        }
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      await chained;
      return cleared;
    },
    []
  );

  const discardRetainedSession = useCallback(async (): Promise<boolean> => {
    if (dataRef.current) {
      return closeFile({ discardWorkingCopy: true });
    }
    setStorageBlockedFallback(null);
    setIsSwitchGateOpen(false);
    return true;
  }, [closeFile]);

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

  const retainedWorkingCopy: RetainedWorkingCopySummary | null =
    isSwitchGateOpen && data
      ? {
          fileName,
          gameCount: data.games.length,
          updatedAt: data.exportedAt,
          hasUnsavedDiskChanges:
            saveStatus === 'unsaved' || saveStatus === 'conflict' || saveStatus === 'saving',
        }
      : storageBlockedFallback
        ? {
            fileName: storageBlockedFallback.meta.fileName,
            gameCount: storageBlockedFallback.data.games.length,
            updatedAt: storageBlockedFallback.meta.updatedAt,
            hasUnsavedDiskChanges: storageBlockedFallback.meta.hasUnsavedDiskChanges,
          }
        : null;

  return {
    isLoading,
    data,
    isSwitchGateOpen,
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
