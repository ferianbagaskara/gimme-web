import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type {
  ExternalConflictState,
  Language,
  PreservedDocument,
} from '../types/game';

interface RecoveryBannerProps {
  lang: Language;
  storageBlocked: boolean;
  recoveryDocument: PreservedDocument | null;
  conflictState: ExternalConflictState | null;
  permissionLost: boolean;
  assetFailureNotice: string | null;
  migrationNotice: string | null;
  interruptedSaveRecovered: boolean;
  hasFileHandle: boolean;
  storageError: string | null;
  onDownloadPreserved: () => void;
  onDiscardPreserved: () => void;
  onConflictKeepMine: () => void;
  onConflictReloadDisk: () => void;
  onDownloadMyCopy: () => void;
  onRetrySave: () => void;
  onDismissMigration: () => void;
  onDismissInterrupted: () => void;
  onDismissAssetFailure: () => void;
  onClearStorageError: () => void;
}

export function RecoveryBanner({
  lang,
  storageBlocked,
  recoveryDocument,
  conflictState,
  permissionLost,
  assetFailureNotice,
  migrationNotice,
  interruptedSaveRecovered,
  hasFileHandle,
  storageError,
  onDownloadPreserved,
  onDiscardPreserved,
  onConflictKeepMine,
  onConflictReloadDisk,
  onDownloadMyCopy,
  onRetrySave,
  onDismissMigration,
  onDismissInterrupted,
  onDismissAssetFailure,
  onClearStorageError,
}: RecoveryBannerProps) {
  const t = getStrings(lang);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const handleCopyRaw = async () => {
    if (!recoveryDocument) return;
    try {
      await navigator.clipboard.writeText(recoveryDocument.rawText);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  const hasAny =
    storageBlocked ||
    recoveryDocument !== null ||
    conflictState !== null ||
    permissionLost ||
    assetFailureNotice !== null ||
    migrationNotice !== null ||
    interruptedSaveRecovered ||
    storageError !== null;

  if (!hasAny) return null;

  const recoveryDescription = recoveryDocument
    ? recoveryDocument.reason === 'unsupported_version'
      ? t.recoveryVersionDesc
      : recoveryDocument.reason === 'corrupted_json'
        ? t.recoveryCorruptedDesc
        : t.recoverySchemaDesc
    : '';

  return (
    <div className="mb-4 space-y-3">
      {storageBlocked && (
        <div
          role="alert"
          className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
            <div className="min-w-0">
              <div className="font-semibold">{t.storageBlockedTitle}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{t.storageBlockedDesc}</p>
            </div>
          </div>
        </div>
      )}

      {recoveryDocument && (
        <div
          role="alert"
          className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {t.recoveryTitle}: <span className="font-normal text-muted">{recoveryDocument.fileName}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{recoveryDescription}</p>
              <p className="mt-1 break-words text-xs text-muted">{recoveryDocument.message}</p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadPreserved}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t.downloadRawData}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyRaw()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
                >
                  {copiedRaw ? (
                    <Check className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                  )}
                  <span>{copiedRaw ? t.copied : t.copyRawData}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDiscard) {
                      setConfirmDiscard(true);
                      return;
                    }
                    setConfirmDiscard(false);
                    onDiscardPreserved();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-subtle px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-elevated lg:min-h-[36px]"
                >
                  <Trash2 className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                  <span>{confirmDiscard ? t.confirmDiscardDraft : t.discardDraft}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {conflictState && (
        <div
          role="alert"
          className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t.conflictTitle}</div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{t.conflictDesc}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadMyCopy}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{t.downloadMyCopy}</span>
                </button>
                <button
                  type="button"
                  onClick={onConflictKeepMine}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
                >
                  <span>{t.keepMineOverwrite}</span>
                </button>
                <button
                  type="button"
                  onClick={onConflictReloadDisk}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-hairline bg-subtle px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-elevated lg:min-h-[36px]"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                  <span>{t.reloadFromDisk}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {permissionLost && !conflictState && (
        <div
          role="alert"
          className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
              <div>
                <div className="font-semibold">{t.permissionLostTitle}</div>
                <p className="mt-0.5 text-xs text-muted">{t.permissionLostDesc}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasFileHandle && (
                <button
                  type="button"
                  onClick={onRetrySave}
                  className="min-h-[40px] rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
                >
                  {t.reauthorizeSave}
                </button>
              )}
              <button
                type="button"
                onClick={onDownloadMyCopy}
                className="min-h-[40px] rounded-full border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle lg:min-h-[36px]"
              >
                {t.downloadBackup}
              </button>
            </div>
          </div>
        </div>
      )}

      {assetFailureNotice && (
        <div
          role="alert"
          className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-semibold">{t.assetUpdateBlockedTitle}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {t.assetUpdateBlockedDesc}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[40px] rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
              >
                {t.reloadNow}
              </button>
              <button
                type="button"
                aria-label={t.dismiss}
                onClick={onDismissAssetFailure}
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      )}

      {interruptedSaveRecovered && !conflictState && !permissionLost && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-subtle px-4 py-3 text-xs text-ink">
          <span>{t.interruptedSaveNotice}</span>
          <button
            type="button"
            aria-label={t.dismiss}
            onClick={onDismissInterrupted}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-elevated hover:text-ink"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {migrationNotice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-subtle px-4 py-3 text-xs text-ink">
          <span>
            <strong className="font-semibold">{t.migrationNoticeTitle}:</strong> {migrationNotice}
          </span>
          <button
            type="button"
            aria-label={t.dismiss}
            onClick={onDismissMigration}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-elevated hover:text-ink"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {storageError && !conflictState && !permissionLost && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface px-4 py-3 text-sm text-ink"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
            <span className="break-words text-xs sm:text-sm">{storageError}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {hasFileHandle && (
              <button
                type="button"
                onClick={onRetrySave}
                className="min-h-[40px] rounded-full border border-hairline bg-elevated px-3 text-xs font-medium text-ink hover:bg-subtle lg:min-h-[36px]"
              >
                {t.retrySave}
              </button>
            )}
            <button
              type="button"
              aria-label={t.dismiss}
              onClick={onClearStorageError}
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
