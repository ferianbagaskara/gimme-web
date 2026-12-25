import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeSoftwareEntry } from '../lib/defaults';
import { installAssetRecoveryListeners } from '../lib/startup/assetRecovery';
import {
  clearPreservedRecovery,
  clearWorkingCopy,
  createExampleDataFile,
  createNewJsonFile,
  downloadBackupJson,
  downloadRawRecoveryFile,
  isFileSystemAccessSupported,
  loadWorkingCopy,
  openJsonFile,
  readFromFileHandle,
  saveWorkingCopy,
  type FsaFileHandle,
  type LoadWorkingCopyResult,
} from '../lib/storage/fileStorage';
import {
  readValidatedPreferences,
  safeSetLocalItem,
  STORAGE_KEYS,
  type ValidatedPreferences,
} from '../lib/storage/safeStorage';
import { DiskSaveCoordinator } from '../lib/storage/saveCoordinator';
import type {
  CurrencyCode,
  DiskSnapshot,
  DraftMeta,
  ExternalConflictState,
  GameEntry,
  GimerraDataFile,
  Language,
  PreservedDocument,
  SaveStatus,
  ThemeMode,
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
  };
}

interface InitialHydrationState {
  prefs: ValidatedPreferences;
  draft: LoadWorkingCopyResult;
}

export function useGimerraStore() {
  const hydrationRef = useRef<InitialHydrationState | null>(null);
  if (hydrationRef.current === null) {
    hydrationRef.current = {
      prefs: readValidatedPreferences(),
      draft: loadWorkingCopy(),
    };
  }
  const initial = hydrationRef.current;
  const loadedDraft = initial.draft.kind === 'loaded' ? initial.draft : null;

  const [data, setData] = useState<GimerraDataFile | null>(() => loadedDraft?.data ?? null);
  const [fileName, setFileName] = useState<string>(
    () => loadedDraft?.fileName ?? 'gimerra-data.json'
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(() => {
    if (!loadedDraft) return 'saved';
    // FileSystemFileHandle cannot be serialized in localStorage across reloads.
    if (loadedDraft.meta.hasUnsavedDiskChanges) return 'unsaved';
    return 'local-draft';
  });
  const [hasFileHandle, setHasFileHandle] = useState<boolean>(false);
  const [storageBlocked, setStorageBlocked] = useState<boolean>(
    () => initial.prefs.storageBlocked || initial.draft.kind === 'storage-blocked'
  );
  const [storageError, setStorageError] = useState<string | null>(() => {
    if (initial.draft.kind === 'storage-blocked') return initial.draft.error;
    if (initial.draft.kind === 'loaded') return initial.draft.storageError;
    if (initial.draft.kind === 'corrupted') return initial.draft.storageError;
    return initial.prefs.storageError;
  });
  const [recoveryDocument, setRecoveryDocument] = useState<PreservedDocument | null>(() => {
    if (initial.draft.kind === 'corrupted') return initial.draft.preserved;
    if (initial.draft.kind === 'loaded') return initial.draft.preservedBackup;
    if (initial.draft.kind === 'empty') return initial.draft.preservedBackup;
    return null;
  });
  const [migrationNotice, setMigrationNotice] = useState<string | null>(() => {
    if (initial.draft.kind === 'loaded' && initial.draft.migratedFrom) {
      return `Migrated from ${initial.draft.migratedFrom} to schemaVersion 1.`;
    }
    return null;
  });
  const [interruptedSaveRecovered, setInterruptedSaveRecovered] = useState<boolean>(
    () => Boolean(loadedDraft?.meta.hasUnsavedDiskChanges)
  );
  const [conflictState, setConflictState] = useState<ExternalConflictState | null>(null);
  const [permissionLost, setPermissionLost] = useState<boolean>(false);
  const [assetFailureNotice, setAssetFailureNotice] = useState<string | null>(null);
  const [draftPersisted, setDraftPersisted] = useState<boolean>(() => Boolean(loadedDraft));
  const [hasUnexportedLocalEdits, setHasUnexportedLocalEdits] = useState<boolean>(
    () => Boolean(loadedDraft?.meta.hasUnsavedDiskChanges)
  );
  const [hidePrices, setHidePrices] = useState<boolean>(() => initial.prefs.hidePrices);
  const [theme, setThemeState] = useState<ThemeMode>(() => initial.prefs.theme);
  const [language, setLanguageState] = useState<Language>(() => initial.prefs.language);

  const fileHandleRef = useRef<FsaFileHandle | null>(null);
  const dataRef = useRef<GimerraDataFile | null>(data);
  const fileNameRef = useRef<string>(fileName);
  const saveStatusRef = useRef<SaveStatus>(saveStatus);
  const draftPersistedRef = useRef<boolean>(draftPersisted);
  const hasFileHandleRef = useRef<boolean>(hasFileHandle);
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
        const persistRes = saveWorkingCopy(
          savedData,
          buildMeta(fileNameRef.current, {
            hasDiskTarget: true,
            hasUnsavedDiskChanges: false,
            snapshot,
          })
        );
        setDraftPersisted(persistRes.ok);
        if (!persistRes.ok) {
          setStorageError(persistRes.error);
        }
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

  const canSafeReload = useCallback((): boolean => {
    if (!dataRef.current) return true;
    const status = saveStatusRef.current;
    if (status === 'saved') return true;
    if (status === 'saving') return false;
    // Allow automatic reload only when the working copy is durably persisted in localStorage.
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
      const stamped: GimerraDataFile = {
        ...nextData,
        exportedAt: new Date().toISOString(),
      };

      const handle = fileHandleRef.current;
      const coordinator = coordinatorRef.current!;

      dataRef.current = stamped;
      fileNameRef.current = nextFileName;
      setData(stamped);
      setFileName(nextFileName);
      setHasUnexportedLocalEdits(true);

      const draftRes = saveWorkingCopy(
        stamped,
        buildMeta(nextFileName, {
          hasDiskTarget: handle !== null,
          hasUnsavedDiskChanges: handle !== null,
          snapshot: coordinator.getSnapshot(),
        })
      );
      setDraftPersisted(draftRes.ok);
      draftPersistedRef.current = draftRes.ok;

      if (!draftRes.ok) {
        setStorageBlocked(true);
        setStorageError(draftRes.error);
      }

      if (!handle) {
        setSaveStatus(draftRes.ok ? 'local-draft' : 'unsaved');
        return;
      }

      coordinator.scheduleSave(stamped);
    },
    []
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

  const openFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await openJsonFile();
      if (!result) return false;
      const coordinator = coordinatorRef.current!;
      coordinator.resetSession(result.handle, result.snapshot);
      fileHandleRef.current = result.handle;
      setHasFileHandle(result.handle !== null);
      hasFileHandleRef.current = result.handle !== null;
      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      setConflictState(null);
      setPermissionLost(false);
      setInterruptedSaveRecovered(false);
      setHasUnexportedLocalEdits(false);
      setMigrationNotice(
        result.migratedFrom
          ? `Migrated ${result.fileName} from ${result.migratedFrom} to schemaVersion 1.`
          : null
      );

      const persistRes = saveWorkingCopy(
        result.data,
        buildMeta(result.fileName, {
          hasDiskTarget: result.handle !== null,
          hasUnsavedDiskChanges: false,
          snapshot: result.snapshot,
        })
      );
      setDraftPersisted(persistRes.ok);
      draftPersistedRef.current = persistRes.ok;
      if (!persistRes.ok) {
        setStorageBlocked(true);
        setStorageError(persistRes.error);
      }

      setSaveStatus(result.handle ? 'saved' : persistRes.ok ? 'local-draft' : 'unsaved');
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to open JSON file.');
      return false;
    }
  }, []);

  const createFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await createNewJsonFile();
      if (!result) return false;
      const coordinator = coordinatorRef.current!;
      coordinator.resetSession(result.handle, result.snapshot);
      fileHandleRef.current = result.handle;
      setHasFileHandle(result.handle !== null);
      hasFileHandleRef.current = result.handle !== null;
      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      setConflictState(null);
      setPermissionLost(false);
      setInterruptedSaveRecovered(false);
      setMigrationNotice(null);
      setHasUnexportedLocalEdits(false);

      const persistRes = saveWorkingCopy(
        result.data,
        buildMeta(result.fileName, {
          hasDiskTarget: result.handle !== null,
          hasUnsavedDiskChanges: false,
          snapshot: result.snapshot,
        })
      );
      setDraftPersisted(persistRes.ok);
      draftPersistedRef.current = persistRes.ok;
      if (!persistRes.ok) {
        setStorageBlocked(true);
        setStorageError(persistRes.error);
      }

      setSaveStatus(result.handle ? 'saved' : persistRes.ok ? 'local-draft' : 'unsaved');
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to create JSON file.');
      return false;
    }
  }, []);

  const loadExample = useCallback(() => {
    const coordinator = coordinatorRef.current!;
    coordinator.resetSession(null, null);
    setStorageError(null);
    fileHandleRef.current = null;
    setHasFileHandle(false);
    hasFileHandleRef.current = false;
    setConflictState(null);
    setPermissionLost(false);
    setInterruptedSaveRecovered(false);
    setMigrationNotice(null);
    setHasUnexportedLocalEdits(false);

    const example = createExampleDataFile();
    dataRef.current = example;
    fileNameRef.current = 'example-gimerra-data.json';
    setData(example);
    setFileName('example-gimerra-data.json');

    const persistRes = saveWorkingCopy(
      example,
      buildMeta('example-gimerra-data.json', {
        hasDiskTarget: false,
        hasUnsavedDiskChanges: false,
        snapshot: null,
      })
    );
    setDraftPersisted(persistRes.ok);
    draftPersistedRef.current = persistRes.ok;
    if (!persistRes.ok) {
      setStorageBlocked(true);
      setStorageError(persistRes.error);
    }

    setSaveStatus(persistRes.ok ? 'local-draft' : 'unsaved');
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
      const coordinator = coordinatorRef.current!;
      coordinator.resetSession(handle, result.snapshot);
      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      setConflictState(null);
      setPermissionLost(false);
      setInterruptedSaveRecovered(false);
      setHasUnexportedLocalEdits(false);
      setStorageError(null);
      setMigrationNotice(
        result.migratedFrom
          ? `Reloaded and migrated ${result.fileName} from ${result.migratedFrom} to schemaVersion 1.`
          : null
      );
      const persistRes = saveWorkingCopy(
        result.data,
        buildMeta(result.fileName, {
          hasDiskTarget: true,
          hasUnsavedDiskChanges: false,
          snapshot: result.snapshot,
        })
      );
      setDraftPersisted(persistRes.ok);
      draftPersistedRef.current = persistRes.ok;
      setSaveStatus('saved');
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to reload file from disk.');
      return false;
    }
  }, []);

  const downloadPreservedRecovery = useCallback(() => {
    if (!recoveryDocument) return;
    downloadRawRecoveryFile(
      recoveryDocument.rawText,
      recoveryDocument.fileName || 'gimerra-recovery.json'
    );
  }, [recoveryDocument]);

  const discardPreservedRecovery = useCallback(() => {
    const clearDraftToo = dataRef.current === null;
    clearPreservedRecovery({ alsoClearCorruptedDraft: clearDraftToo });
    setRecoveryDocument(null);
    if (clearDraftToo) {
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

  const closeFile = useCallback(() => {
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
    setPermissionLost(false);
    setInterruptedSaveRecovered(false);
    setMigrationNotice(null);
    setHasUnexportedLocalEdits(false);
    setDraftPersisted(false);
    draftPersistedRef.current = false;
    setStorageError(null);
    // Scoped cleanup: only removes gimerra:draft* and legacy gimme:draft* keys, never touches non-Gimerra origin data.
    clearWorkingCopy();
  }, []);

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

  return {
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
    permissionLost,
    assetFailureNotice,
    draftPersisted,
    hasUnexportedLocalEdits,
    hidePrices,
    theme,
    language,
    openFile,
    createFile,
    loadExample,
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
    addGame,
    updateGame,
    deleteGame,
    addVocabularyItem,
    renameVocabularyItem,
    removeVocabularyItem,
  };
}
