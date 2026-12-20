import type { SupportedProvider } from '@meterline/shared';
import { ArrowDownRight, Calculator, Layers, ShieldCheck } from 'lucide-react';

const APP_NAME = 'Meterline — LLM Cost Optimizer';
const SUPPORTED_PROVIDERS: readonly SupportedProvider[] = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'together',
];

interface HeroSectionProps {
  onAnalyzeClick: () => void;
}

export function HeroSection({ onAnalyzeClick }: HeroSectionProps) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            Verified Pricing &amp; Sequential Savings Analytics
          </p>
          <h1
            id="hero-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
          >
            {APP_NAME}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Teams pick a flagship LLM at launch and never revisit the bill. Routing
            simple classification, summarisation, or FAQ traffic without prompt
            caching or batch pricing quietly multiplies monthly spend. Meterline
            evaluates each workload deterministically against official provider rate
            cards so you see real monthly and annual savings—never inflated or
            double-counted percentages.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onAnalyzeClick}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <span>Analyze my LLM costs</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-slate-500">
              No login required. Manual workloads persist automatically in this
              browser.
            </span>
          </div>
        </div>

        <div className="grid shrink-0 gap-3 sm:grid-cols-3 lg:w-80 lg:grid-cols-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>Multi-Workload Audit</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Describe stacks in plain English or configure every request, token,
              and quality constraint manually.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Calculator className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Deterministic Waterfall</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Applies downgrade, routing, caching, batching, and Meterline&apos;s
              assumed 20% discount sequentially.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <span>Honest Verification</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Distinguishes published list rates, uniform-length estimates, and
              unverified long-context cutoffs.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">
            Verified catalog providers:
          </span>
          <ul
            className="flex flex-wrap gap-2"
            aria-label="Supported LLM Providers"
          >
            {SUPPORTED_PROVIDERS.map((provider) => (
              <li
                key={provider}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 capitalize"
              >
                {provider}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
