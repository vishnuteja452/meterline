import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Header } from './components/Header.js';
import { HeroSection } from './features/landing/HeroSection.js';

const MeterlineWorkspace = lazy(() =>
  import('./features/workspace/MeterlineWorkspace.js').then((mod) => ({
    default: mod.MeterlineWorkspace,
  })),
);

const PublicReportPage = lazy(() =>
  import('./features/reports/PublicReportPage.js').then((mod) => ({
    default: mod.PublicReportPage,
  })),
);

function extractPublicShareId(pathname: string): string | null {
  const match = /^\/r\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const builderAnchorRef = useRef<HTMLDivElement | null>(null);
  const [pendingScroll, setPendingScroll] = useState(false);
  const [publicShareId, setPublicShareId] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? extractPublicShareId(window.location.pathname)
      : null,
  );

  useEffect(() => {
    const onPopState = () => {
      setPublicShareId(extractPublicShareId(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigateHome = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setPublicShareId(null);
    document.title = 'Meterline — LLM Cost Optimizer';
  };

  const navigatePublicReport = (shareId: string) => {
    const targetPath = `/r/${encodeURIComponent(shareId)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setPublicShareId(shareId);
  };

  if (publicShareId) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Header
          activeView="builder"
          onSelectView={() => {
            navigateHome();
          }}
          hasResults={false}
          workloadCount={1}
          pricingAsOf="2026-12-16"
          onResetSaved={() => {
            navigateHome();
          }}
        />
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <Suspense
            fallback={
              <section
                aria-label="Loading shared optimization report..."
                className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm"
              >
                <Loader2
                  className="mx-auto h-7 w-7 animate-spin text-indigo-600"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Loading shared optimization report...
                </p>
              </section>
            }
          >
            <PublicReportPage
              shareId={publicShareId}
              onStartOwnAnalysis={() => {
                navigateHome();
              }}
            />
          </Suspense>
        </main>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <Header
            activeView="builder"
            onSelectView={() => undefined}
            hasResults={false}
            workloadCount={1}
            pricingAsOf="2026-12-16"
            onResetSaved={() => undefined}
          />
          <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
            <HeroSection
              onAnalyzeClick={() => {
                setPendingScroll(true);
              }}
            />
            <section
              aria-label="Loading workload builder"
              className="min-h-[420px] rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm"
            >
              <Loader2
                className="mx-auto h-6 w-6 animate-spin text-indigo-600"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm text-slate-600">
                Loading interactive workload builder...
              </p>
            </section>
          </main>
        </div>
      }
    >
      <MeterlineWorkspace
        builderAnchorRef={builderAnchorRef}
        onOpenPublicReport={navigatePublicReport}
        initialAnalyzeScroll={pendingScroll}
        onConsumeAnalyzeScroll={() => setPendingScroll(false)}
      />
    </Suspense>
  );
}
