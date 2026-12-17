import type { WorkloadCostBreakdown } from '@meterline/shared';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import {
  PRICING_ACCURACY_META,
  PRICING_CONDITION_LABELS,
  PROVIDER_LABELS,
  QUALITY_REQUIREMENT_LABELS,
  SUITABILITY_TIER_LABELS,
  TASK_TYPE_LABELS,
  formatNumber,
  formatPercent,
  formatUsd,
} from '../../lib/formatters.js';

interface WorkloadResultCardProps {
  workload: WorkloadCostBreakdown;
  index: number;
}

export function WorkloadResultCard({
  workload,
  index,
}: WorkloadResultCardProps) {
  const accuracyMeta = PRICING_ACCURACY_META[workload.pricingAccuracy];
  const accuracyBadgeClass =
    accuracyMeta.tone === 'verified'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : accuracyMeta.tone === 'estimate'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-rose-200 bg-rose-50 text-rose-800';

  const downgradeStep = workload.waterfall.find(
    (s) => s.lever === 'model_downgrade',
  );
  const recommendedHeadline =
    downgradeStep && downgradeStep.applied && workload.recommendedModels[0]
      ? `Switch to ${workload.recommendedModels[0].displayName}`
      : workload.listPriceMonthlySavings > 0
        ? `Keep ${workload.displayName} + optimize usage levers`
        : workload.pricingAccuracy.startsWith('withheld')
          ? 'Pricing withheld pending review'
          : `Keep ${workload.displayName} (already optimal)`;

  return (
    <article
      aria-label={`Result breakdown for ${workload.workloadName}`}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              Line {index + 1}
            </span>
            <h3 className="text-base font-semibold text-slate-900">
              {workload.workloadName}
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${accuracyBadgeClass}`}
            >
              {accuracyMeta.tone === 'verified' ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{accuracyMeta.label}</span>
            </span>
          </div>

          <p className="mt-1.5 text-xs text-slate-600">
            Current:{' '}
            <span className="font-medium text-slate-800">
              {PROVIDER_LABELS[workload.provider]} — {workload.displayName}
            </span>{' '}
            · Task: {TASK_TYPE_LABELS[workload.taskType]} · Quality:{' '}
            {QUALITY_REQUIREMENT_LABELS[workload.qualityRequirement]} · Volume:{' '}
            {formatNumber(workload.monthlyInputTokens)} in /{' '}
            {formatNumber(workload.monthlyOutputTokens)} out tokens/mo · Rate
            mode: {PRICING_CONDITION_LABELS[workload.pricingCondition]}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs font-medium text-slate-500">
            Recommendation
          </p>
          <p className="text-sm font-semibold text-indigo-700">
            {recommendedHeadline}
          </p>
        </div>
      </div>

      {/* Key numbers row */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs text-slate-500">Current Monthly Spend</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {formatUsd(workload.monthlyBaseCost)}
          </p>
          <p className="text-[11px] tabular-nums text-slate-500">
            {formatUsd(workload.annualBaseCost)} / yr
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs text-slate-500">Optimized (List Rates)</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-700">
            {formatUsd(workload.optimizedMonthlyCostBeforeCommitted)}
          </p>
          <p className="text-[11px] tabular-nums text-slate-600">
            Saves {formatUsd(workload.listPriceMonthlySavings)}/mo
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
          <p className="text-xs text-indigo-800">
            With Assumed 20% Committed
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-indigo-900">
            {formatUsd(workload.optimizedMonthlyCostAfterCommitted)}
          </p>
          <p className="text-[11px] tabular-nums text-indigo-700">
            +{formatUsd(workload.committedIncrementalMonthlySavings)}/mo assumed
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
          <p className="text-xs text-emerald-800">Total Potential Savings</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-900">
            {formatUsd(workload.totalMonthlySavingsWithCommitted)}/mo
          </p>
          <p className="text-[11px] tabular-nums text-emerald-700">
            {formatUsd(workload.totalAnnualSavingsWithCommitted)} / yr
          </p>
        </div>
      </div>

      {/* One-sentence explanation */}
      <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
        {workload.summaryReason}
      </p>

      {/* Per-workload warnings */}
      {workload.pricingWarnings.length > 0 && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Pricing Verification Notes</span>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {workload.pricingWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Top 3 Model Alternatives for THIS workload line */}
      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">
          Top Model Alternatives for {workload.workloadName}
        </h4>

        {workload.recommendedModels.length === 0 ? (
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            No cheaper eligible catalog models met your quality requirement,
            context window, or verified pricing criteria for this workload line.
          </p>
        ) : (
          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
            <table
              aria-label={`Top model alternatives for ${workload.workloadName}`}
              className="min-w-full divide-y divide-slate-200 text-left text-xs"
            >
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Model &amp; Provider
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Quality Tier
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Est. Monthly Cost
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Monthly Savings
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-semibold">
                    Reason &amp; Trade-off
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {workload.recommendedModels.map((opt) => (
                  <tr key={opt.modelId}>
                    <td className="px-3.5 py-3 align-top">
                      <p className="font-semibold text-slate-900">
                        {opt.displayName}
                      </p>
                      <p className="text-slate-500">
                        {PROVIDER_LABELS[opt.provider]}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                        {SUITABILITY_TIER_LABELS[opt.qualityTier]}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top font-semibold tabular-nums text-slate-900">
                      {formatUsd(opt.estimatedMonthlyCost)}
                    </td>
                    <td className="px-3.5 py-3 align-top tabular-nums text-emerald-700">
                      <span className="font-semibold">
                        {formatUsd(opt.monthlySavings)}
                      </span>{' '}
                      <span className="text-slate-500">
                        ({formatPercent(opt.savingsPercent)})
                      </span>
                    </td>
                    <td className="px-3.5 py-3 align-top text-slate-600">
                      <p className="text-slate-800">{opt.reason}</p>
                      <p className="mt-1 text-slate-500">
                        Trade-off: {opt.tradeoff}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sequential 5-Step Waterfall Breakdown Table */}
      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">
          Sequential Waterfall Steps
        </h4>
        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
          <table
            aria-label={`Sequential waterfall steps for ${workload.workloadName}`}
            className="min-w-full divide-y divide-slate-200 text-left text-xs"
          >
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Step
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Active Model(s)
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Before
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Savings
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  After
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {workload.waterfall.map((step) => (
                <tr key={`${workload.workloadId}-${step.order}`}>
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    {step.order}. {step.label}
                    {step.isAssumedDiscount && (
                      <span className="ml-1.5 inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        Assumed Scenario
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                    {step.activeModelId}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-slate-700">
                    {formatUsd(step.costBefore)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-emerald-700">
                    -{formatUsd(step.incrementalMonthlySavings)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-slate-900">
                    {formatUsd(step.costAfter)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{step.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}
