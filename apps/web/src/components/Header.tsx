import { BarChart3, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { ActiveView } from '../hooks/useMeterlineApp.js';

interface HeaderProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  hasResults: boolean;
  workloadCount: number;
  pricingAsOf: string;
  onResetSaved: () => void;
}

export function Header({
  activeView,
  onSelectView,
  hasResults,
  workloadCount,
  pricingAsOf,
  onResetSaved,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white"
            aria-hidden="true"
          >
            M
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              Meterline
            </p>
            <p className="text-xs text-slate-500">
              Catalog snapshot: <span className="font-mono">{pricingAsOf}</span>
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary application views"
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => onSelectView('builder')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              activeView === 'builder'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Workloads ({workloadCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (hasResults) {
                onSelectView('results');
              }
            }}
            disabled={!hasResults}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
              activeView === 'results'
                ? 'bg-indigo-600 text-white'
                : hasResults
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>Results Dashboard</span>
          </button>

          <button
            type="button"
            onClick={onResetSaved}
            title="Clear saved workloads and reset defaults"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset Saved Data</span>
            <span className="sm:hidden">Reset</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
