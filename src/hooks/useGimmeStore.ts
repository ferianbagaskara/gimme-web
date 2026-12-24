import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeSoftwareEntry } from '../lib/defaults';
import {
  clearDraftFromLocalStorage,
  createExampleDataFile,
  createNewJsonFile,
  downloadBackupJson,
  isFileSystemAccessSupported,
  loadDraftFromLocalStorage,
  openJsonFile,
  saveDraftToLocalStorage,
  STORAGE_KEYS,
  writeToFileHandle,
  type FsaFileHandle,
} from '../lib/storage/fileStorage';
import type {
  CurrencyCode,
  GameEntry,
  GimmeDataFile,
  Language,
  SaveStatus,
  ThemeMode,
  VocabularyKey,
} from '../types/game';

export type NewGameInput = Omit<GameEntry, 'id' | 'addedAt' | 'updatedAt'>;
export type GamePatch = Partial<Omit<GameEntry, 'id' | 'addedAt'>>;

function readInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEYS.THEME) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readInitialHidePrices(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.HIDE_PRICES) === 'true';
  } catch {
    return false;
  }
}

function readInitialLanguage(): Language {
  try {
    return localStorage.getItem(STORAGE_KEYS.LANGUAGE) === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateGameId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `gm_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function useGimmeStore() {
  const initialDraftRef = useRef<{ data: GimmeDataFile; fileName: string } | null | undefined>(
    undefined
  );
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = loadDraftFromLocalStorage();
  }

  const [data, setData] = useState<GimmeDataFile | null>(
    () => initialDraftRef.current?.data ?? null
  );
  const [fileName, setFileName] = useState<string>(
    () => initialDraftRef.current?.fileName ?? 'gimme-data.json'
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [hasFileHandle, setHasFileHandle] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [hidePrices, setHidePrices] = useState<boolean>(readInitialHidePrices);
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const [language, setLanguageState] = useState<Language>(readInitialLanguage);

  const fileHandleRef = useRef<FsaFileHandle | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const dataRef = useRef<GimmeDataFile | null>(data);
  const fileNameRef = useRef<string>(fileName);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    fileNameRef.current = fileName;
  }, [fileName]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // Ignore storage errors.
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.HIDE_PRICES, String(hidePrices));
    } catch {
      // Ignore storage errors.
    }
  }, [hidePrices]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, language);
    } catch {
      // Ignore storage errors.
    }
  }, [language]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const clearPendingSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const persistData = useCallback(
    (nextData: GimmeDataFile, nextFileName: string = fileNameRef.current) => {
      const stamped: GimmeDataFile = {
        ...nextData,
        exportedAt: new Date().toISOString(),
      };

      dataRef.current = stamped;
      fileNameRef.current = nextFileName;
      setData(stamped);
      setFileName(nextFileName);
      saveDraftToLocalStorage(stamped, nextFileName);

      clearPendingSaveTimer();
      const handle = fileHandleRef.current;

      if (!handle) {
        setSaveStatus('saved');
        return;
      }

      setSaveStatus('saving');
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void writeToFileHandle(handle, stamped)
          .then(() => {
            setSaveStatus('saved');
            setStorageError(null);
          })
          .catch((err: unknown) => {
            setSaveStatus('unsaved');
            setStorageError(
              err instanceof Error ? err.message : 'Failed to save changes to disk.'
            );
          });
      }, 250);
    },
    [clearPendingSaveTimer]
  );

  const updateCurrentData = useCallback(
    (updater: (current: GimmeDataFile) => GimmeDataFile) => {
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
      clearPendingSaveTimer();
      fileHandleRef.current = result.handle;
      setHasFileHandle(result.handle !== null);
      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      saveDraftToLocalStorage(result.data, result.fileName);
      setSaveStatus('saved');
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to open JSON file.');
      return false;
    }
  }, [clearPendingSaveTimer]);

  const createFile = useCallback(async (): Promise<boolean> => {
    setStorageError(null);
    try {
      const result = await createNewJsonFile();
      if (!result) return false;
      clearPendingSaveTimer();
      fileHandleRef.current = result.handle;
      setHasFileHandle(result.handle !== null);
      dataRef.current = result.data;
      fileNameRef.current = result.fileName;
      setData(result.data);
      setFileName(result.fileName);
      saveDraftToLocalStorage(result.data, result.fileName);
      setSaveStatus('saved');
      return true;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to create JSON file.');
      return false;
    }
  }, [clearPendingSaveTimer]);

  const loadExample = useCallback(() => {
    clearPendingSaveTimer();
    setStorageError(null);
    fileHandleRef.current = null;
    setHasFileHandle(false);
    const example = createExampleDataFile();
    dataRef.current = example;
    fileNameRef.current = 'example-gimme-data.json';
    setData(example);
    setFileName('example-gimme-data.json');
    saveDraftToLocalStorage(example, 'example-gimme-data.json');
    setSaveStatus('saved');
  }, [clearPendingSaveTimer]);

  const downloadBackup = useCallback(() => {
    if (!dataRef.current) return;
    downloadBackupJson(dataRef.current, fileNameRef.current);
  }, []);

  const closeFile = useCallback(() => {
    clearPendingSaveTimer();
    fileHandleRef.current = null;
    setHasFileHandle(false);
    dataRef.current = null;
    fileNameRef.current = 'gimme-data.json';
    setData(null);
    setFileName('gimme-data.json');
    setSaveStatus('saved');
    setStorageError(null);
    clearDraftFromLocalStorage();
  }, [clearPendingSaveTimer]);

  const replaceData = useCallback(
    (nextData: GimmeDataFile) => {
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
    storageError,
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
