import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './styles/index.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { readValidatedPreferences } from './lib/storage/safeStorage';

declare global {
  interface Window {
    __GIMERRA_BOOT__?: {
      markMounted: () => void;
      setCanSafeReload: (fn: () => boolean) => void;
      resetGimerraKeysOnly: () => void;
      renderFallback: (reason?: string) => void;
    };
  }
}

// Guard storage access and hydrate validated theme before React mounts (CSP-safe).
const prefs = readValidatedPreferences();
document.documentElement.classList.toggle('dark', prefs.theme === 'dark');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

window.__GIMERRA_BOOT__?.markMounted();
