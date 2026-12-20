import { Suspense, lazy, useEffect } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { Header } from '../../components/Header.js';
import { useMeterlineApp } from '../../hooks/useMeterlineApp.js';
import { HeroSection } from '../landing/HeroSection.js';
import { WorkloadBuilder } from '../workloads/WorkloadBuilder.js';

const IntakePanel = lazy(() =>
  import('../intake/IntakePanel.js').then((mod) => ({
    default: mod.IntakePanel,
  })),
);

const ResultsDashboard = lazy(() =>
  import('../results/ResultsDashboard.js').then((mod) => ({
    default: mod.ResultsDashboard,
  })),
);

export interface MeterlineWorkspaceProps {
  builderAnchorRef: React.RefObject<HTMLDivElement | null>;
  onOpenPublicReport: (shareId: string) => void;
  initialAnalyzeScroll?: boolean;
  onConsumeAnalyzeScroll?: () => void;
}

export function MeterlineWorkspace({
  builderAnchorRef,
  onOpenPublicReport,
  initialAnalyzeScroll = false,
  onConsumeAnalyzeScroll,
}: MeterlineWorkspaceProps) {
  const app = useMeterlineApp();

  const handleAnalyzeClick = () => {
    app.setActiveView('builder');
    if (
      builderAnchorRef.current &&
      typeof builderAnchorRef.current.scrollIntoView === 'function'
    ) {
      builderAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (initialAnalyzeScroll) {
      handleAnalyzeClick();
      onConsumeAnalyzeScroll?.();
    }
    // Only run when a pre-hydration click requested scrolling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAnalyzeScroll]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeView={app.activeView}
        onSelectView={(view) => {
          app.setActiveView(view);
        }}
        hasResults={Boolean(app.calculationResult)}
        workloadCount={app.workloads.length}
        pricingAsOf={app.assumptions.pricingAsOf}
        onResetSaved={() => {
          app.resetSavedWorkloads();
        }}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {app.storageRecoveryNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Saved browser workload data was malformed or outdated and has
                been safely reset to defaults.
              </span>
            </div>
            <button
              type="button"
              onClick={app.dismissStorageNotice}
              aria-label="Dismiss storage recovery notice"
              className="rounded p-1 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {app.activeView === 'builder' || !app.calculationResult ? (
          <>
            <HeroSection onAnalyzeClick={handleAnalyzeClick} />

            <div ref={builderAnchorRef} className="space-y-6">
              <Suspense
                fallback={
                  <section
                    aria-label="Loading plain-English intake"
                    className="min-h-[280px] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
                  >
                    <p className="text-sm text-slate-600">
                      Loading plain-English workload intake...
                    </p>
                  </section>
                }
              >
                <IntakePanel
                  description={app.intakeDescription}
                  onDescriptionChange={app.setIntakeDescription}
                  isExtracting={app.isExtracting}
                  intakeError={app.intakeError}
                  intakeReview={app.intakeReview}
                  draftErrors={app.intakeDraftErrors}
                  onSubmitIntake={app.submitIntake}
                  onUpdateDraft={app.updateIntakeDraft}
                  onAddDraft={app.addIntakeDraftToWorkloads}
                  onDiscardDraft={app.discardIntakeDraft}
                  onClearReview={app.clearIntakeReview}
                />
              </Suspense>

              <WorkloadBuilder
                workloads={app.workloads}
                assumptions={app.assumptions}
                rowErrors={app.rowErrors}
                assumptionsErrors={app.assumptionsErrors}
                builderFormError={app.builderFormError}
                calculationError={app.calculationError}
                isCalculating={app.isCalculating}
                onAddWorkload={app.addWorkload}
                onRemoveWorkload={app.removeWorkload}
                onUpdateWorkload={app.updateWorkload}
                onUpdateAssumptions={app.updateAssumptions}
                onResetSaved={app.resetSavedWorkloads}
                onSubmitCalculation={app.submitCalculation}
              />
            </div>
          </>
        ) : (
          <Suspense
            fallback={
              <section
                aria-label="Loading results dashboard..."
                className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm"
              >
                <Loader2
                  className="mx-auto h-7 w-7 animate-spin text-indigo-600"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Loading results dashboard...
                </p>
              </section>
            }
          >
            <ResultsDashboard
              result={app.calculationResult}
              calculationRequest={app.lastCalculationRequest}
              savedReport={app.savedReportResult}
              isCalculating={app.isCalculating}
              calculationError={app.calculationError}
              onEditWorkloads={() => app.setActiveView('builder')}
              onRecalculate={app.submitCalculation}
              onReportSaved={app.setSavedReportResult}
              onOpenPublicReport={onOpenPublicReport}
            />
          </Suspense>
        )}
      </main>
    </div>
  );
}
