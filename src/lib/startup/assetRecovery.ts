import {
  safeGetSessionItem,
  safeSetSessionItem,
  SESSION_KEYS,
} from '../storage/safeStorage';

export type AssetRecoveryOutcome =
  | { action: 'reloaded'; reason: 'retry-once' }
  | { action: 'show-fallback'; reason: 'already-retried' | 'unrecoverable-changes' };

const ASSET_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
  /error loading dynamically imported module/i,
];

export interface AssetErrorCandidate {
  type?: string;
  message?: string;
  targetTagName?: string;
  resourceUrl?: string;
}

export function isDeploymentAssetError(candidate: AssetErrorCandidate): boolean {
  if (candidate.type === 'vite:preloadError') return true;

  if (candidate.resourceUrl) {
    const tag = (candidate.targetTagName ?? '').toUpperCase();
    const isAssetTag = tag === 'SCRIPT' || tag === 'LINK';
    if (isAssetTag && (/\/assets\//i.test(candidate.resourceUrl) || /\.(js|mjs|css)(\?|#|$)/i.test(candidate.resourceUrl))) {
      return true;
    }
  }

  if (candidate.message) {
    return ASSET_ERROR_PATTERNS.some((pattern) => pattern.test(candidate.message ?? ''));
  }

  return false;
}

export function handleDeploymentAssetFailure(options: {
  storage?: Storage | null;
  canSafeReload: () => boolean;
  reload: () => void;
}): AssetRecoveryOutcome {
  const previous = safeGetSessionItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED, options.storage);
  if (previous.ok && previous.value === '1') {
    return { action: 'show-fallback', reason: 'already-retried' };
  }

  if (!options.canSafeReload()) {
    return { action: 'show-fallback', reason: 'unrecoverable-changes' };
  }

  // Record attempt BEFORE reloading so a persistent failure never loops.
  const wrote = safeSetSessionItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED, '1', options.storage);
  if (!wrote.ok) {
    // If sessionStorage is blocked, avoid an unguarded infinite reload loop.
    return { action: 'show-fallback', reason: 'already-retried' };
  }

  options.reload();
  return { action: 'reloaded', reason: 'retry-once' };
}

export function extractErrorMessage(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error && value.message) return value.message;
  if (value && typeof value === 'object' && 'message' in value) {
    const msg = (value as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return '';
}

export function installAssetRecoveryListeners(options: {
  canSafeReload: () => boolean;
  onFallbackRequired: (reason: 'already-retried' | 'unrecoverable-changes', detail: string) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  const trigger = (detail: string) => {
    const outcome = handleDeploymentAssetFailure({
      canSafeReload: options.canSafeReload,
      reload: () => window.location.reload(),
    });
    if (outcome.action === 'show-fallback') {
      options.onFallbackRequired(outcome.reason, detail);
    }
  };

  const onPreloadError = (event: Event) => {
    event.preventDefault();
    const payload = (event as CustomEvent<{ payload?: unknown }>).detail?.payload ??
      (event as unknown as { payload?: unknown }).payload;
    const msg = extractErrorMessage(payload) || 'Failed to preload updated application asset.';
    trigger(msg);
  };

  const onResourceError = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (!target || target === (window as unknown as HTMLElement)) {
      const errorEvent = event as ErrorEvent;
      const msg = errorEvent.message || extractErrorMessage(errorEvent.error);
      if (isDeploymentAssetError({ message: msg })) {
        trigger(msg);
      }
      return;
    }

    const tagName = target.tagName ?? '';
    const resourceUrl =
      target instanceof HTMLScriptElement
        ? target.src
        : target instanceof HTMLLinkElement
          ? target.href
          : '';
    if (isDeploymentAssetError({ targetTagName: tagName, resourceUrl })) {
      trigger(`Failed to load asset: ${resourceUrl || tagName}`);
    }
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const msg = extractErrorMessage(event.reason);
    if (isDeploymentAssetError({ message: msg })) {
      trigger(msg);
    }
  };

  window.addEventListener('vite:preloadError', onPreloadError);
  window.addEventListener('error', onResourceError, true);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('vite:preloadError', onPreloadError);
    window.removeEventListener('error', onResourceError, true);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
