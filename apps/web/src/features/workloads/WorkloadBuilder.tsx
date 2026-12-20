import {
  AlertTriangle,
  Calculator,
  Loader2,
  Plus,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import type {
  AssumptionsFieldErrors,
  OptimizationAssumptionsForm,
  WorkloadFieldErrors,
  WorkloadFormRow,
} from '../../types/workload.js';
import { WorkloadCard } from './WorkloadCard.js';

interface WorkloadBuilderProps {
  workloads: WorkloadFormRow[];
  assumptions: OptimizationAssumptionsForm;
  rowErrors: Record<string, WorkloadFieldErrors>;
  assumptionsErrors: AssumptionsFieldErrors;
  builderFormError: string | null;
  calculationError: string | null;
  isCalculating: boolean;
  onAddWorkload: () => void;
  onRemoveWorkload: (id: string) => void;
  onUpdateWorkload: (id: string, patch: Partial<WorkloadFormRow>) => void;
  onUpdateAssumptions: (patch: Partial<OptimizationAssumptionsForm>) => void;
  onResetSaved: () => void;
  onSubmitCalculation: () => void;
}

export function WorkloadBuilder({
  workloads,
  assumptions,
  rowErrors,
  assumptionsErrors,
  builderFormError,
  calculationError,
  isCalculating,
  onAddWorkload,
  onRemoveWorkload,
  onUpdateWorkload,
  onUpdateAssumptions,
  onResetSaved,
  onSubmitCalculation,
}: WorkloadBuilderProps) {
  return (
    <section
      aria-labelledby="builder-heading"
      className="cv-auto space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="builder-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Workload Lines &amp; Optimization Assumptions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Configure one or more LLM workloads. Changes save automatically to your
            browser storage across reloads.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddWorkload}
          disabled={workloads.length >= 25}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Workload</span>
        </button>
      </div>

      {workloads.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No workloads configured yet
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Add a manual workload line or extract one from plain English above.
          </p>
          <button
            type="button"
            onClick={onAddWorkload}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add First Workload</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {workloads.map((row, index) => (
            <WorkloadCard
              key={row.id}
              row={row}
              index={index}
              errors={rowErrors[row.id] ?? {}}
              onUpdate={onUpdateWorkload}
              onRemove={onRemoveWorkload}
            />
          ))}
        </div>
      )}

      {/* Optimization Assumptions Card */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sliders className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <span>Calculation &amp; Scenario Assumptions</span>
        </div>

        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="assumption-pricing-date"
              className="block text-xs font-medium text-slate-700"
            >
              Pricing Snapshot Date (YYYY-MM-DD)
            </label>
            <input
              id="assumption-pricing-date"
              type="text"
              value={assumptions.pricingAsOf}
              onChange={(e) =>
                onUpdateAssumptions({ pricingAsOf: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.pricingAsOf)}
              placeholder="2026-12-16"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.pricingAsOf && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.pricingAsOf}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="assumption-routing-share"
              className="block text-xs font-medium text-slate-700"
            >
              Easy-Traffic Routing Share (%)
            </label>
            <input
              id="assumption-routing-share"
              type="number"
              min={0}
              max={100}
              value={assumptions.routingEasyPercent}
              onChange={(e) =>
                onUpdateAssumptions({ routingEasyPercent: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.routingEasyPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.routingEasyPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.routingEasyPercent}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="assumption-cache-hit"
              className="block text-xs font-medium text-slate-700"
            >
              Cache Hit Rate (%)
            </label>
            <input
              id="assumption-cache-hit"
              type="number"
              min={0}
              max={100}
              value={assumptions.cacheHitPercent}
              onChange={(e) =>
                onUpdateAssumptions({ cacheHitPercent: e.target.value })
              }
              aria-invalid={Boolean(assumptionsErrors.cacheHitPercent)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {assumptionsErrors.cacheHitPercent && (
              <p className="mt-1 text-xs text-rose-700">
                {assumptionsErrors.cacheHitPercent}
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span className="text-xs font-medium text-slate-700">
              Meterline Committed Scenario
            </span>
            <p className="mt-0.5 text-sm font-semibold text-indigo-700">
              20% Assumed Discount
            </p>
            <span className="text-[11px] text-slate-500">
              Assumed scenario, not a verified provider rate
            </span>
          </div>
        </div>

        <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={assumptions.assumeUniformRequestLengths}
            onChange={(e) =>
              onUpdateAssumptions({
                assumeUniformRequestLengths: e.target.checked,
              })
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>
            Assume uniform request lengths when no context-threshold percentage
            split is entered (if unchecked on a threshold-sensitive model without a
            split, pricing is withheld for manual review).
          </span>
        </label>
      </div>

      {builderFormError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{builderFormError}</span>
        </div>
      )}

      {calculationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Calculation request failed</p>
            <p className="mt-0.5 text-xs text-rose-700">{calculationError}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={onResetSaved}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset Saved Data</span>
        </button>

        <button
          type="button"
          disabled={isCalculating}
          onClick={onSubmitCalculation}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
        >
          {isCalculating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Calculating Costs...</span>
            </>
          ) : (
            <>
              <Calculator className="h-4 w-4" aria-hidden="true" />
              <span>Calculate Savings</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
