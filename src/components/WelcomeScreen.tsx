import { useState } from 'react';
import {
  AlertCircle,
  Database,
  Download,
  FilePlus2,
  FolderOpen,
  HardDrive,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language, RetainedWorkingCopySummary } from '../types/game';
import { BrandLogo } from './BrandLogo';

interface WelcomeScreenProps {
  lang: Language;
  fsaSupported: boolean;
  error: string | null;
  retainedWorkingCopy: RetainedWorkingCopySummary | null;
  onOpenFile: () => void;
  onCreateFile: () => void;
  onImportFile: () => void;
  onLoadExample: () => void;
  onResumeRetained: () => void;
  onDownloadRetainedBackup: () => void;
  onDiscardRetained: () => void;
}

export function WelcomeScreen({
  lang,
  fsaSupported,
  error,
  retainedWorkingCopy,
  onOpenFile,
  onCreateFile,
  onImportFile,
  onLoadExample,
  onResumeRetained,
  onDownloadRetainedBackup,
  onDiscardRetained,
}: WelcomeScreenProps) {
  const t = getStrings(lang);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  return (
    <div className="mx-auto flex max-w-[560px] flex-col justify-center py-6 sm:py-12">
      <section className="rounded-2xl border border-hairline bg-surface p-4 md:rounded-3xl md:p-6">
        <div className="mb-5">
          <BrandLogo />
        </div>

        <h1 className="text-[20px] font-semibold leading-[26px] tracking-[-0.025em] text-ink">
          {t.welcomeTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t.welcomeSubtitle}
        </p>

        {retainedWorkingCopy && (
          <div className="mt-5 rounded-2xl border border-hairline bg-subtle p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">{t.resumeSessionTitle}</div>
                <div className="mt-0.5 truncate text-xs text-muted-subtle">
                  {retainedWorkingCopy.fileName} ·{' '}
                  <span className="tabular-nums-clean">{retainedWorkingCopy.gameCount}</span>{' '}
                  {t.gamesUnit}
                </div>
              </div>
              {retainedWorkingCopy.hasUnsavedDiskChanges && (
                <span className="rounded-full bg-tier-d px-2.5 py-0.5 text-xs font-semibold text-ink-fixed">
                  {t.unsavedChanges}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onResumeRetained}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-active-pill px-4 text-xs font-semibold text-active-ink transition-opacity hover:opacity-90 lg:min-h-[36px]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.resumeSessionAction}</span>
              </button>
              <button
                type="button"
                onClick={onDownloadRetainedBackup}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 text-xs font-medium text-ink transition-colors hover:bg-surface lg:min-h-[36px]"
              >
                <Download className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                <span>{t.downloadBackup}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirmDiscard) {
                    setConfirmDiscard(true);
                    return;
                  }
                  setConfirmDiscard(false);
                  onDiscardRetained();
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 text-xs font-medium text-muted transition-colors hover:text-ink lg:min-h-[36px]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{confirmDiscard ? t.confirmDiscardLocalCopy : t.discardLocalCopy}</span>
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-hairline bg-subtle p-3.5 text-sm text-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
            <div className="min-w-0">
              <div className="font-medium">{t.invalidFileError}</div>
              <div className="mt-0.5 break-words text-xs text-muted">{error}</div>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onOpenFile}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-coral px-5 py-2.5 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[40px]"
          >
            <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
            <span>{t.openFile}</span>
          </button>

          <button
            type="button"
            onClick={onCreateFile}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-elevated px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
          >
            <FilePlus2 className="h-4 w-4 text-muted" strokeWidth={1.75} />
            <span>{t.createNewFile}</span>
          </button>

          <button
            type="button"
            onClick={onImportFile}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-elevated px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
          >
            <Upload className="h-4 w-4 text-muted" strokeWidth={1.75} />
            <span>{t.importJsonCopy}</span>
          </button>

          <button
            type="button"
            onClick={onLoadExample}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-subtle px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-elevated lg:min-h-[40px]"
          >
            <Database className="h-4 w-4 text-muted" strokeWidth={1.75} />
            <span>{t.loadExample}</span>
          </button>
        </div>

        <div className="mt-5 flex items-start gap-2 border-t border-hairline pt-4 text-xs text-muted">
          <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <div className="space-y-0.5">
            <p>{t.localFirstNote}</p>
            <p>{fsaSupported ? t.fsaSupportedNote : t.fallbackStorageNote}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
