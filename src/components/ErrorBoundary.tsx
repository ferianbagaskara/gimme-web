import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import { downloadRawRecoveryFile } from '../lib/storage/fileStorage';
import {
  readValidatedPreferences,
  safeGetLocalItem,
  STORAGE_KEYS,
} from '../lib/storage/safeStorage';
import { readWorkingCopyRawForExport } from '../lib/storage/workingCopyDb';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string | null;
}

function getLocalPreservedDraftRaw(): string | null {
  const backup = safeGetLocalItem(STORAGE_KEYS.RECOVERY_BACKUP);
  if (backup.ok && backup.value) {
    try {
      const parsed = JSON.parse(backup.value) as { rawText?: unknown };
      if (typeof parsed.rawText === 'string' && parsed.rawText.length > 0) {
        return parsed.rawText;
      }
    } catch {
      return backup.value;
    }
  }
  const draft = safeGetLocalItem(STORAGE_KEYS.DRAFT_DATA);
  if (draft.ok && draft.value) return draft.value;
  return null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    componentStack: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
      componentStack: null,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({
      error,
      componentStack: info.componentStack ?? null,
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: null, componentStack: null });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleDownloadDraft = (): void => {
    void (async () => {
      const idbRaw = await readWorkingCopyRawForExport();
      const raw = idbRaw ?? getLocalPreservedDraftRaw();
      if (!raw) return;
      downloadRawRecoveryFile(raw, 'gimerra-recovery-draft.json');
    })();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const prefs = readValidatedPreferences();
    const t = getStrings(prefs.language);
    const errorMessage = this.state.error?.message || 'Unexpected rendering error.';

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink">
        <section
          role="alert"
          aria-live="assertive"
          className="w-full max-w-[560px] rounded-2xl border border-hairline bg-surface p-4 md:rounded-3xl md:p-6"
        >
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-subtle text-coral">
            <AlertCircle className="h-5 w-5" strokeWidth={1.75} />
          </div>

          <h1 className="text-[20px] font-semibold leading-[26px] tracking-[-0.025em] text-ink">
            {t.errorBoundaryTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t.errorBoundaryDesc}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-coral px-5 py-2.5 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[40px]"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.tryAgain}</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-elevated px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[40px]"
            >
              <RefreshCw className="h-4 w-4 text-muted" strokeWidth={1.75} />
              <span>{t.reloadNow}</span>
            </button>

            <button
              type="button"
              onClick={this.handleDownloadDraft}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-subtle px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-elevated lg:min-h-[40px]"
            >
              <Download className="h-4 w-4 text-muted" strokeWidth={1.75} />
              <span>{t.downloadRawData}</span>
            </button>
          </div>

          <details className="mt-6 rounded-2xl border border-hairline bg-subtle p-3.5 text-xs text-muted">
            <summary className="font-medium text-ink">
              {t.technicalDetails}
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted">
              {errorMessage}
              {this.state.componentStack ? `\n${this.state.componentStack}` : ''}
            </pre>
          </details>
        </section>
      </div>
    );
  }
}
