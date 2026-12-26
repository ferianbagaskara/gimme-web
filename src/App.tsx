import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FolderOutput,
  LayoutGrid,
  Library,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { AiSyncModal } from './components/modals/AiSyncModal';
import { GameFormModal } from './components/modals/GameFormModal';
import { SafeCloseModal } from './components/modals/SafeCloseModal';
import { VocabularyManagerModal } from './components/modals/VocabularyManagerModal';
import { RecoveryBanner } from './components/RecoveryBanner';
import { InsightsView } from './components/views/InsightsView';
import { LibraryView } from './components/views/LibraryView';
import { OverviewView } from './components/views/OverviewView';
import { WelcomeScreen } from './components/WelcomeScreen';
import { useGimerraStore } from './hooks/useGimerraStore';
import { CURRENCY_META } from './lib/defaults';
import { getStrings } from './lib/i18n';
import type { CurrencyCode, GameEntry, NavTab, SaveStatus } from './types/game';

const CURRENCY_CODES: CurrencyCode[] = ['IDR', 'USD', 'JPY', 'EUR', 'GBP'];

type OpenMenu = 'file' | 'settings' | null;

const STATUS_DOT_CLASS: Record<SaveStatus, string> = {
  saved: 'bg-tier-a',
  'local-draft': 'bg-tier-b',
  saving: 'bg-tier-s',
  unsaved: 'bg-tier-d',
  conflict: 'bg-coral',
};

export function App() {
  const {
    isLoading,
    data,
    isSwitchGateOpen,
    fileName,
    saveStatus,
    hasFileHandle,
    fsaSupported,
    storageBlocked,
    storageError,
    recoveryDocument,
    migrationNotice,
    interruptedSaveRecovered,
    conflictState,
    workingCopyConflict,
    permissionLost,
    assetFailureNotice,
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
  } = useGimerraStore();

  const t = getStrings(language);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [vocabModalOpen, setVocabModalOpen] = useState(false);
  const [aiSyncOpen, setAiSyncOpen] = useState(false);
  const [safeCloseOpen, setSafeCloseOpen] = useState(false);
  const [gameModal, setGameModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    game: GameEntry | null;
  }>({ open: false, mode: 'add', game: null });

  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const fileButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

  const tabs: { id: NavTab; label: string; icon: typeof LayoutGrid }[] = useMemo(
    () => [
      { id: 'overview', label: t.overview, icon: LayoutGrid },
      { id: 'library', label: t.library, icon: Library },
      { id: 'insights', label: t.insights, icon: BarChart3 },
    ],
    [t.overview, t.library, t.insights]
  );

  useEffect(() => {
    if (!openMenu) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (openMenu === 'file' && fileMenuRef.current && !fileMenuRef.current.contains(target)) {
        setOpenMenu(null);
      }
      if (
        openMenu === 'settings' &&
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const closingMenu = openMenu;
        setOpenMenu(null);
        if (closingMenu === 'file') {
          fileButtonRef.current?.focus();
        } else if (closingMenu === 'settings') {
          settingsButtonRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const statusLabel =
    saveStatus === 'saving'
      ? t.saving
      : saveStatus === 'unsaved'
        ? t.unsavedChanges
        : saveStatus === 'conflict'
          ? t.fileConflict
          : saveStatus === 'local-draft'
            ? t.localDraft
            : t.savedToDisk;

  const statusCompactLabel =
    saveStatus === 'saving'
      ? t.saving
      : saveStatus === 'unsaved'
        ? t.unsaved
        : saveStatus === 'conflict'
          ? t.conflict
          : saveStatus === 'local-draft'
            ? t.localDraft
            : t.savedToDisk;

  const statusDetailLabel =
    saveStatus === 'conflict'
      ? workingCopyConflict
        ? t.idbConflictTitle
        : t.conflictTitle
      : saveStatus === 'unsaved'
        ? permissionLost
          ? t.permissionLostTitle
          : t.diskUnsavedBanner
        : hasFileHandle
          ? t.autoSavingDisk
          : t.localDraftMode;

  const handleRequestCloseFile = () => {
    setOpenMenu(null);
    if (hasUnsavedWorkForClose()) {
      setSafeCloseOpen(true);
      return;
    }
    void flushPendingSave().then(() => {
      void closeFile().then(() => showToast(t.sessionRetainedToast));
    });
  };

  const handleDownloadBackupWithToast = () => {
    downloadBackup();
    showToast(t.backupDownloadedToast);
  };

  const renderRecoveryBanner = () => (
    <>
      {workingCopyConflict && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-semibold">{t.idbConflictTitle}</div>
                {storageError && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{storageError}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadBackupWithToast}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.downloadMyCopy}</span>
              </button>
              <button
                type="button"
                onClick={() => void reloadLocalWorkingCopy()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                <span>{t.reloadLocalCopy}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <RecoveryBanner
        lang={language}
        storageBlocked={storageBlocked}
        recoveryDocument={recoveryDocument}
        conflictState={conflictState}
        permissionLost={permissionLost}
        assetFailureNotice={assetFailureNotice}
        migrationNotice={migrationNotice}
        interruptedSaveRecovered={interruptedSaveRecovered}
        hasFileHandle={hasFileHandle}
        storageError={workingCopyConflict ? null : storageError}
        onDownloadPreserved={downloadPreservedRecovery}
        onDiscardPreserved={discardPreservedRecovery}
        onConflictKeepMine={() =>
          void resolveConflictKeepMine().then((ok) => {
            if (ok) showToast(t.savedToDiskToast);
          })
        }
        onConflictReloadDisk={() => void resolveConflictReloadDisk()}
        onDownloadMyCopy={handleDownloadBackupWithToast}
        onRetrySave={() =>
          void retrySave().then((ok) => {
            if (ok) showToast(t.savedToDiskToast);
          })
        }
        onDismissMigration={dismissMigrationNotice}
        onDismissInterrupted={dismissInterruptedNotice}
        onDismissAssetFailure={dismissAssetFailureNotice}
        onClearStorageError={clearStorageError}
      />
    </>
  );

  const openAddGameModal = () => setGameModal({ open: true, mode: 'add', game: null });
  const openEditGameModal = (game: GameEntry) => setGameModal({ open: true, mode: 'edit', game });
  const closeGameModal = () => setGameModal((prev) => ({ ...prev, open: false }));

  const renderSettingsPopover = (includeLibrarySettings: boolean) => (
    <div
      role="dialog"
      aria-label={t.settings}
      className="fixed left-4 right-4 top-[72px] z-40 rounded-2xl border border-hairline bg-elevated p-4 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72"
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">{t.appearance}</div>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
            <button
              type="button"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                theme === 'light'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.light}</span>
            </button>
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                theme === 'dark'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.dark}</span>
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">{t.language}</div>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
            <button
              type="button"
              aria-pressed={language === 'en'}
              onClick={() => setLanguage('en')}
              className={`min-h-[40px] rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                language === 'en'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.english}
            </button>
            <button
              type="button"
              aria-pressed={language === 'id'}
              onClick={() => setLanguage('id')}
              className={`min-h-[40px] rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                language === 'id'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.indonesia}
            </button>
          </div>
        </div>

        {includeLibrarySettings && data && (
          <>
            <div>
              <label
                htmlFor="gimerra-currency-select"
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                {t.currency}
              </label>
              <select
                id="gimerra-currency-select"
                value={data.settings.currency}
                onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                className="h-11 w-full rounded-xl border border-hairline bg-surface px-3 text-sm font-medium text-ink focus:border-ink lg:h-10"
              >
                {CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs leading-snug text-muted">{t.currencyNote}</p>
            </div>

            <div className="border-t border-hairline pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setVocabModalOpen(true);
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-hairline bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
              >
                <span className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-muted" strokeWidth={1.75} />
                  <span>{t.manageVocabularies}</span>
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  const renderToast = () =>
    toast && (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border border-hairline bg-elevated px-4 py-2 text-xs font-medium text-ink lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            toast.tone === 'warning' ? 'bg-coral' : 'bg-tier-a'
          }`}
          aria-hidden="true"
        />
        <span className="truncate">{toast.message}</span>
        <button
          type="button"
          aria-label={t.dismiss}
          onClick={dismissToast}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="mx-auto flex h-[76px] w-full max-w-[1200px] items-center justify-between px-4 md:px-6 lg:h-[82px]">
          <BrandLogo />
        </header>
        <main className="mx-auto flex w-full max-w-[1200px] justify-center px-4 py-12 md:px-6">
          <div
            role="status"
            aria-live="polite"
            className="w-full max-w-[560px] rounded-2xl border border-hairline bg-surface p-6 text-center text-sm text-muted md:rounded-3xl"
          >
            {t.loadingLibrary}
          </div>
        </main>
      </div>
    );
  }

  if (!data || isSwitchGateOpen) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="mx-auto flex h-[76px] w-full max-w-[1200px] items-center justify-between px-4 md:px-6 lg:h-[82px]">
          <BrandLogo />
          <div ref={settingsMenuRef} className="relative">
            <button
              ref={settingsButtonRef}
              type="button"
              aria-label={t.settings}
              aria-expanded={openMenu === 'settings'}
              onClick={() => setOpenMenu((cur) => (cur === 'settings' ? null : 'settings'))}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:text-ink lg:h-10 lg:w-10"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {openMenu === 'settings' && renderSettingsPopover(false)}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] px-4 pb-12 md:px-6">
          {renderRecoveryBanner()}
          <WelcomeScreen
            lang={language}
            fsaSupported={fsaSupported}
            error={null}
            retainedWorkingCopy={retainedWorkingCopy}
            onOpenFile={() => void openFile()}
            onCreateFile={() => void createFile()}
            onImportFile={() => void importFile()}
            onLoadExample={() => void loadExample()}
            onResumeRetained={resumeRetainedSession}
            onDownloadRetainedBackup={() => {
              downloadRetainedBackup();
              showToast(t.backupDownloadedToast);
            }}
            onDiscardRetained={() => void discardRetainedSession()}
          />
        </main>
        {renderToast()}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="mx-auto flex h-[76px] w-full max-w-[1200px] items-center justify-between gap-2 px-4 md:px-6 lg:grid lg:h-[82px] lg:grid-cols-[1fr_auto_1fr] lg:items-center">
        <div className="min-w-0 shrink-0 lg:justify-self-start">
          <BrandLogo />
        </div>

        <nav
          aria-label={t.primaryNav}
          className="hidden h-[50px] items-center gap-1 rounded-full border border-hairline bg-elevated p-[4px] lg:flex lg:justify-self-center"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`h-10 whitespace-nowrap rounded-full px-5 text-sm font-medium transition-colors ${
                  active ? 'bg-active-pill text-active-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2 lg:justify-self-end">
          <div ref={fileMenuRef} className="relative">
            <button
              ref={fileButtonRef}
              type="button"
              aria-label={`${statusLabel} — ${fileName}`}
              aria-expanded={openMenu === 'file'}
              onClick={() => setOpenMenu((cur) => (cur === 'file' ? null : 'file'))}
              className="flex h-11 w-11 items-center justify-center gap-1.5 rounded-full border border-hairline bg-elevated text-sm font-medium text-ink transition-colors hover:bg-subtle sm:w-auto sm:gap-2 sm:px-3.5 lg:h-10"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${STATUS_DOT_CLASS[saveStatus]}`}
                aria-hidden="true"
              />
              <span className="hidden whitespace-nowrap sm:inline">{statusCompactLabel}</span>
              <ChevronDown className="hidden h-4 w-4 text-muted sm:block" strokeWidth={1.75} />
            </button>

            {openMenu === 'file' && (
              <div
                role="menu"
                className="fixed left-4 right-4 top-[72px] z-40 rounded-2xl border border-hairline bg-elevated p-2 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-64"
              >
                <div className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-ink">{fileName}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT_CLASS[saveStatus]}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{statusDetailLabel}</span>
                  </div>
                </div>

                <div className="my-1 border-t border-hairline" />

                {hasFileHandle && (saveStatus === 'unsaved' || permissionLost) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      void retrySave().then((ok) => {
                        if (ok) showToast(t.savedToDiskToast);
                      });
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
                    <span>{permissionLost ? t.reauthorizeSave : t.retrySave}</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleDownloadBackupWithToast();
                    setOpenMenu(null);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                >
                  <Download className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.downloadBackup}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    setAiSyncOpen(true);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.aiSync}</span>
                </button>

                <div className="my-1 border-t border-hairline" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleRequestCloseFile}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                >
                  <FolderOutput className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.closeSwitchFile}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={hidePrices ? t.showPrices : t.hidePrices}
            aria-pressed={hidePrices}
            onClick={toggleHidePrices}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:text-ink lg:h-10 lg:w-10"
          >
            {hidePrices ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          <div ref={settingsMenuRef} className="relative">
            <button
              ref={settingsButtonRef}
              type="button"
              aria-label={t.settings}
              aria-expanded={openMenu === 'settings'}
              onClick={() => setOpenMenu((cur) => (cur === 'settings' ? null : 'settings'))}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:text-ink lg:h-10 lg:w-10"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {openMenu === 'settings' && renderSettingsPopover(true)}
          </div>

          <button
            type="button"
            aria-label={t.addGame}
            onClick={openAddGameModal}
            className="flex h-11 w-11 items-center justify-center gap-1.5 rounded-full bg-coral text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover sm:w-auto sm:px-4 lg:h-10"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="hidden whitespace-nowrap sm:inline">{t.addGame}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-2 md:px-6 lg:pb-16">
        {renderRecoveryBanner()}

        {activeTab === 'overview' && (
          <OverviewView
            games={data.games}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
            onUpdateGame={updateGame}
            onOpenAiSync={() => setAiSyncOpen(true)}
            onSelectGame={openEditGameModal}
            onOpenLibrary={() => setActiveTab('library')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            games={data.games}
            vocabularies={data.vocabularies}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
            onSelectGame={openEditGameModal}
            onOpenAddGame={openAddGameModal}
            onOpenAiSync={() => setAiSyncOpen(true)}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            games={data.games}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
          />
        )}
      </main>

      <nav
        aria-label={t.primaryNav}
        className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex w-fit max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-hairline bg-elevated p-1.5 lg:hidden"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[48px] min-w-[78px] flex-col items-center justify-center gap-0.5 rounded-full px-4 py-1.5 text-[11px] font-medium leading-tight transition-colors ${
                active ? 'bg-active-pill text-active-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {renderToast()}

      <VocabularyManagerModal
        open={vocabModalOpen}
        lang={language}
        vocabularies={data.vocabularies}
        onClose={() => setVocabModalOpen(false)}
        onAdd={addVocabularyItem}
        onRename={renameVocabularyItem}
        onRemove={removeVocabularyItem}
      />

      <GameFormModal
        open={gameModal.open}
        mode={gameModal.mode}
        initialGame={gameModal.game}
        vocabularies={data.vocabularies}
        currency={data.settings.currency}
        lang={language}
        onClose={closeGameModal}
        onCreate={addGame}
        onUpdate={updateGame}
        onDelete={deleteGame}
      />

      <AiSyncModal
        open={aiSyncOpen}
        data={data}
        lang={language}
        onClose={() => setAiSyncOpen(false)}
        onApplyData={(nextData) => {
          replaceData(nextData);
          showToast(t.aiSyncAppliedToast);
        }}
      />

      <SafeCloseModal
        open={safeCloseOpen}
        lang={language}
        saveStatus={saveStatus}
        hasFileHandle={hasFileHandle}
        onCancel={() => setSafeCloseOpen(false)}
        onDownloadBackup={handleDownloadBackupWithToast}
        onRetrySave={() => {
          void retrySave().then((ok) => {
            if (ok) {
              setSafeCloseOpen(false);
              void closeFile();
              showToast(t.savedToDiskToast);
            }
          });
        }}
        onKeepCopyAndSwitch={() => {
          setSafeCloseOpen(false);
          void closeFile({ discardWorkingCopy: false });
          showToast(t.sessionRetainedToast);
        }}
        onDiscardAndClose={() => {
          setSafeCloseOpen(false);
          void closeFile({ discardWorkingCopy: true });
        }}
      />
    </div>
  );
}
