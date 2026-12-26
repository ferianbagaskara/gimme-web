import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
    data,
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
    permissionLost,
    assetFailureNotice,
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
  } = useGimerraStore();

  const t = getStrings(language);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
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
        ? t.unsaved
        : saveStatus === 'conflict'
          ? t.conflict
          : saveStatus === 'local-draft'
            ? t.localDraft
            : t.savedToDisk;

  const statusDetailLabel =
    saveStatus === 'conflict'
      ? t.conflictTitle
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
    void flushPendingSave().then(() => closeFile());
  };

  const renderRecoveryBanner = () => (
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
      storageError={storageError}
      onDownloadPreserved={downloadPreservedRecovery}
      onDiscardPreserved={discardPreservedRecovery}
      onConflictKeepMine={() => void resolveConflictKeepMine()}
      onConflictReloadDisk={() => void resolveConflictReloadDisk()}
      onDownloadMyCopy={downloadBackup}
      onRetrySave={() => void retrySave()}
      onDismissMigration={dismissMigrationNotice}
      onDismissInterrupted={dismissInterruptedNotice}
      onDismissAssetFailure={dismissAssetFailureNotice}
      onClearStorageError={clearStorageError}
    />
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
              onClick={() => setTheme('light')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                theme === 'light' ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
              }`}
            >
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.light}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                theme === 'dark' ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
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
              onClick={() => setLanguage('en')}
              className={`min-h-[40px] rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                language === 'en' ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.english}
            </button>
            <button
              type="button"
              onClick={() => setLanguage('id')}
              className={`min-h-[40px] rounded-full py-1.5 text-xs font-medium transition-colors lg:min-h-[34px] ${
                language === 'id' ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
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

  if (!data) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="mx-auto flex h-[68px] w-full max-w-[1200px] items-center justify-between px-4 md:h-[82px] md:px-6">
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
            onOpenFile={() => void openFile()}
            onCreateFile={() => void createFile()}
            onLoadExample={loadExample}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="mx-auto flex h-[68px] w-full max-w-[1200px] items-center justify-between gap-2 px-4 md:h-[82px] md:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center">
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
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${STATUS_DOT_CLASS[saveStatus]}`} />
              <span className="hidden whitespace-nowrap sm:inline">{statusLabel}</span>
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
                      void retrySave();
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
                    downloadBackup();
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

      <main className="mx-auto w-full max-w-[1200px] px-4 pb-28 pt-2 md:px-6 lg:pb-16">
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
        className="fixed bottom-3 left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-hairline bg-elevated p-1.5 lg:hidden"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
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
        onDownloadJson={downloadBackup}
        onApplyData={replaceData}
      />

      <SafeCloseModal
        open={safeCloseOpen}
        lang={language}
        saveStatus={saveStatus}
        hasFileHandle={hasFileHandle}
        onCancel={() => setSafeCloseOpen(false)}
        onDownloadBackup={() => downloadBackup()}
        onRetrySave={() => {
          void retrySave().then((ok) => {
            if (ok) {
              setSafeCloseOpen(false);
              closeFile();
            }
          });
        }}
        onDiscardAndContinue={() => {
          setSafeCloseOpen(false);
          closeFile();
        }}
      />
    </div>
  );
}
