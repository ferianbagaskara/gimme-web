import { AlertCircle, Database, FilePlus2, FolderOpen, HardDrive } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language } from '../types/game';
import { BrandLogo } from './BrandLogo';

interface WelcomeScreenProps {
  lang: Language;
  fsaSupported: boolean;
  error: string | null;
  onOpenFile: () => void;
  onCreateFile: () => void;
  onLoadExample: () => void;
}

export function WelcomeScreen({
  lang,
  fsaSupported,
  error,
  onOpenFile,
  onCreateFile,
  onLoadExample,
}: WelcomeScreenProps) {
  const t = getStrings(lang);

  return (
    <div className="mx-auto flex max-w-[560px] flex-col justify-center py-8 sm:py-16">
      <section className="rounded-2xl border border-hairline bg-surface p-5 md:rounded-3xl">
        <div className="mb-6">
          <BrandLogo />
        </div>

        <h1 className="text-[20px] font-bold leading-snug tracking-tight text-ink">
          {t.welcomeTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t.welcomeSubtitle}
        </p>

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

        <div className="mt-6 flex flex-col gap-2.5">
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
            onClick={onLoadExample}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-subtle px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-elevated lg:min-h-[40px]"
          >
            <Database className="h-4 w-4 text-muted" strokeWidth={1.75} />
            <span>{t.loadExample}</span>
          </button>
        </div>

        <div className="mt-6 flex items-start gap-2 border-t border-hairline pt-4 text-xs text-muted">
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
