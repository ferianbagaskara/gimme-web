import { useState } from 'react';
import { ChevronDown, Eye, EyeOff, Plus, Settings } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import type { NavTab } from './types/game';

const TABS: { id: NavTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'library', label: 'Library' },
  { id: 'insights', label: 'Insights' },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [hidePrices, setHidePrices] = useState(false);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-5">
        <BrandLogo />

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-full border border-hairline bg-elevated p-1 md:flex"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-active-pill text-active-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex items-center gap-2 rounded-full border border-hairline bg-elevated px-3.5 py-2 text-sm font-medium text-ink"
          >
            <span className="h-2 w-2 rounded-full bg-tier-a" />
            <span>Saved</span>
            <ChevronDown className="h-4 w-4 text-muted" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            aria-label={hidePrices ? 'Show prices' : 'Hide prices'}
            onClick={() => setHidePrices((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-elevated text-muted hover:text-ink"
          >
            {hidePrices ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            aria-label="Settings"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-elevated text-muted hover:text-ink"
          >
            <Settings className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            className="flex items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Add Game</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-6 pb-24 pt-4">
        <div className="rounded-3xl border border-hairline bg-surface p-8">
          <h1 className="text-2xl font-bold tracking-tight capitalize">{activeTab}</h1>
          <p className="mt-1 text-sm text-muted">
            Gimme scaffold ready. Run your Antigravity initial prompts to build out Overview,
            Library, Insights, Local JSON persistence, and the 2-step AI Sync modal.
          </p>
        </div>
      </main>
    </div>
  );
}
