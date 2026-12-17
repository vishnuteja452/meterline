import { useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Header } from './components/Header.js';
import { IntakePanel } from './features/intake/IntakePanel.js';
import { HeroSection } from './features/landing/HeroSection.js';
import { ResultsDashboard } from './features/results/ResultsDashboard.js';
import { WorkloadBuilder } from './features/workloads/WorkloadBuilder.js';
import { useMeterlineApp } from './hooks/useMeterlineApp.js';

export function App() {
  const app = useMeterlineApp();
  const builderAnchorRef = useRef<HTMLDivElement | null>(null);

  const handleAnalyzeClick = () => {
    app.setActiveView('builder');
    if (
      builderAnchorRef.current &&
      typeof builderAnchorRef.current.scrollIntoView === 'function'
    ) {
      builderAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeView={app.activeView}
        onSelectView={app.setActiveView}
        hasResults={Boolean(app.calculationResult)}
        workloadCount={app.workloads.length}
        pricingAsOf={app.assumptions.pricingAsOf}
        onResetSaved={app.resetSavedWorkloads}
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
                Saved browser workload data was malformed or outdated and has been
                safely reset to defaults.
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
          <ResultsDashboard
            result={app.calculationResult}
            isCalculating={app.isCalculating}
            calculationError={app.calculationError}
            onEditWorkloads={() => app.setActiveView('builder')}
            onRecalculate={app.submitCalculation}
          />
        )}
      </main>
    </div>
  );
}
