import { useEffect } from 'react';
import { AlertTriangle, Download, RefreshCw, X } from 'lucide-react';
import { getStrings } from '../../lib/i18n';
import type { Language, SaveStatus } from '../../types/game';

interface SafeCloseModalProps {
  open: boolean;
  lang: Language;
  saveStatus: SaveStatus;
  hasFileHandle: boolean;
  onCancel: () => void;
  onDownloadBackup: () => void;
  onRetrySave: () => void;
  onDiscardAndContinue: () => void;
}

export function SafeCloseModal({
  open,
  lang,
  saveStatus,
  hasFileHandle,
  onCancel,
  onDownloadBackup,
  onRetrySave,
  onDiscardAndContinue,
}: SafeCloseModalProps) {
  const t = getStrings(lang);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const description =
    saveStatus === 'conflict'
      ? t.safeCloseConflictDesc
      : saveStatus === 'local-draft'
        ? t.safeCloseLocalDraftDesc
        : t.safeCloseUnsavedDesc;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gimerra-safe-close-title"
        className="w-full max-w-md rounded-2xl border border-hairline bg-elevated p-5 text-ink md:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-coral" strokeWidth={1.75} />
            <h2 id="gimerra-safe-close-title" className="text-base font-bold">
              {t.safeCloseTitle}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t.cancel}
            onClick={onCancel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-10 lg:w-10"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onDownloadBackup}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[40px]"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            <span>{t.downloadBackup}</span>
          </button>

          {hasFileHandle && saveStatus !== 'conflict' && (
            <button
              type="button"
              onClick={onRetrySave}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
            >
              <RefreshCw className="h-4 w-4 text-muted" strokeWidth={1.75} />
              <span>{t.retrySave}</span>
            </button>
          )}

          <div className="mt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-full border border-hairline bg-subtle px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface lg:min-h-[40px]"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={onDiscardAndContinue}
              className="min-h-[44px] rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-ink lg:min-h-[40px]"
            >
              {t.discardAndContinue}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
