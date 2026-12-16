import { APP_NAME, SUPPORTED_PROVIDERS } from '@meterline/shared';

export function App() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
            <div>
              <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
                Phase 1 Foundation
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                {APP_NAME}
              </h1>
            </div>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              Workspace Ready
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-slate-600">
            Monorepo foundation verified across shared domain schemas, Express API, and React
            frontend. Supported provider scopes:
          </p>

          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Supported LLM Providers">
            {SUPPORTED_PROVIDERS.map((provider) => (
              <li
                key={provider}
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 capitalize"
              >
                {provider}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
