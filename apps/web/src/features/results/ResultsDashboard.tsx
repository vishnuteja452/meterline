import { Suspense, lazy } from 'react';
import type {
  CalculateApiRequest,
  CostCalculationResult,
  CreateLeadResponse,
} from '@meterline/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Loader2,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { formatPercent, formatUsd } from '../../lib/formatters.js';
import { LeadCaptureCard } from './LeadCaptureCard.js';
import { WorkloadResultCard } from './WorkloadResultCard.js';

const ResultsCharts = lazy(() =>
  import('./ResultsCharts.js').then((mod) => ({
    default: mod.ResultsCharts,
  })),
);

interface ResultsDashboardProps {
  result: CostCalculationResult;
  calculationRequest?: CalculateApiRequest | null;
  savedReport?: CreateLeadResponse | null;
  isCalculating: boolean;
  calculationError: string | null;
  onEditWorkloads: () => void;
  onRecalculate: () => void;
  onReportSaved?: (saved: CreateLeadResponse) => void;
  onOpenPublicReport?: (shareId: string) => void;
}

export function ResultsDashboard({
  result,
  calculationRequest = null,
  savedReport = null,
  isCalculating,
  calculationError,
  onEditWorkloads,
  onRecalculate,
  onReportSaved = () => undefined,
  onOpenPublicReport = () => undefined,
}: ResultsDashboardProps) {
  const { summary, assumptions } = result;
  const totalSavingsMonthly = summary.totalMonthlySavingsWithCommitted;
  const isHighSavings = totalSavingsMonthly > 1_000;
  const isLowSavings = totalSavingsMonthly < 50;

  return (
    <div className="space-y-6">
      {/* Action Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onEditWorkloads}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Edit Workloads</span>
          </button>

          <button
            type="button"
            disabled={isCalculating}
            onClick={onRecalculate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {isCalculating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Recalculate</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>
              Pricing snapshot:{' '}
              <strong className="font-mono">{summary.pricingAsOf}</strong>
            </span>
          </span>

          {summary.hasUnverifiedPricingConditions ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-medium text-rose-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Withheld / Needs Review</span>
            </span>
          ) : summary.allSavingsVerifiedRequestLevel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified Request-Level Pricing</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Estimated Pricing (See Notes)</span>
            </span>
          )}
        </div>
      </div>

      {calculationError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {calculationError}
        </div>
      )}

      {/* Headline Metrics */}
      <section aria-labelledby="headline-metrics-heading">
        <h2 id="headline-metrics-heading" className="sr-only">
          Summary Cost and Savings Metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Current Monthly Cost
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {formatUsd(summary.currentMonthlyCost)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {formatUsd(summary.currentAnnualCost)} / year
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Optimized Monthly Cost
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
              {formatUsd(summary.optimizedMonthlyCostAfterCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              List rates:{' '}
              {formatUsd(summary.optimizedMonthlyCostBeforeCommitted)}/mo
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-emerald-800">
              Estimated Monthly Savings
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-900">
              {formatUsd(summary.totalMonthlySavingsWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-emerald-700">
              List-price only: {formatUsd(summary.listPriceMonthlySavings)}/mo
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-emerald-800">
              Estimated Annual Savings
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-900">
              {formatUsd(summary.totalAnnualSavingsWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-emerald-700">
              Includes{' '}
              {formatUsd(summary.committedIncrementalAnnualSavings)}/yr assumed
              committed discount
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
            <p className="text-xs font-medium text-indigo-800">
              Savings Percentage
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-indigo-900">
              {formatPercent(summary.savingsPercentWithCommitted)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-indigo-700">
              Before assumed 20%:{' '}
              {formatPercent(summary.savingsPercentBeforeCommitted)}
            </p>
          </div>
        </div>
      </section>

      {/* Savings-Based Product Messaging */}
      {isHighSavings ? (
        <section
          aria-label="Meterline high-savings recommendation"
          className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6 shadow-sm"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-indigo-700 uppercase">
                High Optimization Potential (&gt; $1,000/month)
              </p>
              <h3 className="mt-1 text-lg font-semibold text-indigo-950">
                Capture more of your {formatUsd(totalSavingsMonthly)}/mo
                opportunity with Meterline
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-indigo-900">
                Meterline&apos;s routing gateway and committed-use capacity are
                built for stacks at this scale. Please note that this calculation
                identifies an optimization opportunity based on published pricing
                and modeled assumptions—it is not a guaranteed billing outcome.
              </p>
            </div>
            <div className="shrink-0">
              <a
                href="#save-share-report"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>Save Report &amp; Request Review</span>
              </a>
            </div>
          </div>
        </section>
      ) : isLowSavings ? (
        <section
          aria-label="Already-efficient setup notice"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Already Efficient or Limited Modeled Savings (&lt; $50/month)
              </p>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">
                Your current setup has limited savings available today
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Honestly: under your quality constraints and volumes, there are
                minimal further savings right now (or pricing/context review is
                needed before savings can be verified). Rather than inventing
                savings, you can track future price drops when provider rate
                cards change.
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  const emailInput = document.getElementById('lead-email');
                  if (emailInput) {
                    emailInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    emailInput.focus();
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Tell me when prices drop for my stack</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="Optimization summary"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <p className="text-sm text-slate-700">
            Your workloads show{' '}
            <strong className="font-semibold text-slate-900">
              {formatUsd(summary.listPriceMonthlySavings)}/mo
            </strong>{' '}
            in list-price optimization opportunities (and{' '}
            <strong className="font-semibold text-slate-900">
              {formatUsd(totalSavingsMonthly)}/mo
            </strong>{' '}
            with Meterline&apos;s assumed 20% committed-capacity discount).
            Review the per-line model options and waterfall steps below before
            changing production traffic.
          </p>
        </section>
      )}

      {/* Assumptions, Committed Capacity Disclosure & Pricing Warnings */}
      <section
        aria-labelledby="transparency-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2
          id="transparency-heading"
          className="text-base font-semibold text-slate-900"
        >
          Verification Status, Assumptions &amp; Pricing Warnings
        </h2>

        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Assumed Committed Discount
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.committedCapacityDiscountRate * 100).toFixed(0)}% off
              remaining list spend. Explicitly <strong>Meterline&apos;s assumed scenario</strong>,
              not a guaranteed public provider discount.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Routing Assumption
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.routingEasyShare * 100).toFixed(0)}% of easy requests
              routed to the cheapest model matching your quality tier.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Cache Hit Assumption
            </span>
            <p className="mt-1 text-slate-600">
              {(assumptions.cacheHitRate * 100).toFixed(0)}% cache read hit rate
              on repeated prompt prefixes (remainder billed at write rates).
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-semibold text-slate-700">
              Request Length Mode
            </span>
            <p className="mt-1 text-slate-600">
              {assumptions.assumeUniformRequestLengths
                ? 'Uniform-length assumption enabled when context split omitted.'
                : 'Strict distribution required on threshold models without split.'}
            </p>
          </div>
        </div>

        {summary.pricingWarnings.length > 0 && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <p className="font-semibold">
              Active Pricing Warnings ({summary.pricingWarnings.length})
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {summary.pricingWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Recharts Visualizations */}
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Loading optimization charts...
          </div>
        }
      >
        <ResultsCharts result={result} />
      </Suspense>

      {/* Lead Capture, Shareable Public Link & Email Delivery */}
      <LeadCaptureCard
        calculationRequest={calculationRequest}
        savedReport={savedReport}
        monthlySavingsWithCommitted={totalSavingsMonthly}
        onReportSaved={onReportSaved}
        onOpenPublicReport={onOpenPublicReport}
      />

      {/* Per-Workload Breakdowns & Top-3 Alternatives per Workload */}
      <section aria-labelledby="per-workload-heading" className="space-y-4">
        <div>
          <h2
            id="per-workload-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Per-Workload Breakdown &amp; Top 3 Alternatives Each
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Every workload line displays its own optimization breakdown,
            quality-filtered top 3 alternatives, and sequential waterfall.
          </p>
        </div>

        {result.workloads.map((workload, idx) => (
          <WorkloadResultCard
            key={workload.workloadId}
            workload={workload}
            index={idx}
          />
        ))}
      </section>
    </div>
  );
}
