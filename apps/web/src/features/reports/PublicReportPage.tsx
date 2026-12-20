import { Suspense, lazy, useEffect, useState } from 'react';
import type { PublicReportResponse } from '@meterline/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { formatPercent, formatUsd } from '../../lib/formatters.js';
import { ApiClientError, fetchPublicReport } from '../../services/apiClient.js';
import { WorkloadResultCard } from '../results/WorkloadResultCard.js';

const ResultsCharts = lazy(() =>
  import('../results/ResultsCharts.js').then((mod) => ({
    default: mod.ResultsCharts,
  })),
);

interface PublicReportPageProps {
  shareId: string;
  onStartOwnAnalysis: () => void;
}

export function PublicReportPage({
  shareId,
  onStartOwnAnalysis,
}: PublicReportPageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    status: number;
    code: string;
    message: string;
  } | null>(null);
  const [data, setData] = useState<PublicReportResponse | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchPublicReport(shareId, { signal: controller.signal })
      .then((res) => {
        setData(res);
        setLoading(false);
        const monthly = formatUsd(
          res.report.summary.totalMonthlySavingsWithCommitted,
        );
        document.title = `Meterline Report — Est. ${monthly}/mo Savings`;
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoading(false);
        if (err instanceof ApiClientError) {
          setError({
            status: err.status,
            code: err.code,
            message: err.message,
          });
        } else {
          setError({
            status: 500,
            code: 'UNKNOWN_ERROR',
            message: 'Unable to load this shared report right now.',
          });
        }
      });

    return () => {
      controller.abort();
    };
  }, [shareId]);

  const handleCopyCurrentUrl = async () => {
    try {
      const shareUrl = `${window.location.origin}/r/${shareId}`;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <section
        aria-label="Loading public report"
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
    );
  }

  if (error || !data) {
    return (
      <section
        aria-label="Shared report unavailable"
        className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-6 w-6 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              {error?.code === 'REPORT_EXPIRED'
                ? 'Shared Report Expired'
                : error?.code === 'REPORT_REVOKED'
                  ? 'Shared Report Revoked'
                  : error?.code === 'INVALID_SHARE_ID'
                    ? 'Invalid Report Link'
                    : 'Shared Report Not Found'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {error?.message ??
                'This public report link is invalid or unavailable.'}
            </p>
            <button
              type="button"
              onClick={onStartOwnAnalysis}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Run Your Own LLM Cost Analysis</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { report } = data;
  const { summary, assumptions } = report;

  return (
    <div className="space-y-6">
      {/* Sanitized Public Report Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Public Sanitized Report</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>
                  Snapshot <strong className="font-mono">{summary.pricingAsOf}</strong>
                </span>
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
              Meterline LLM Cost Optimization Report
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Private contact info, email addresses, company names, and custom
              workload labels are stripped from all public share URLs. Created{' '}
              {data.createdAt.slice(0, 10)}
              {data.expiresAt ? ` · Expires ${data.expiresAt.slice(0, 10)}` : ''}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCurrentUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Share Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onStartOwnAnalysis}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analyze Your Own Workloads</span>
            </button>
          </div>
        </div>
      </section>

      {/* Headline Metrics */}
      <section aria-labelledby="public-kpis-heading">
        <h2 id="public-kpis-heading" className="sr-only">
          Public Report Summary Metrics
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

      {/* Transparency & Warnings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          <CheckCircle2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>
            Modeled with {(assumptions.routingEasyShare * 100).toFixed(0)}%
            easy-traffic routing, {(assumptions.cacheHitRate * 100).toFixed(0)}%
            cache hit rate, and Meterline&apos;s assumed{' '}
            {(assumptions.committedCapacityDiscountRate * 100).toFixed(0)}%
            committed-capacity scenario (not a guaranteed provider rate).
          </span>
        </div>

        {summary.pricingWarnings.length > 0 && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <p className="font-semibold">
              Active Pricing Warnings ({summary.pricingWarnings.length})
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {summary.pricingWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Charts & Per-Workload Breakdowns */}
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Loading optimization charts...
          </div>
        }
      >
        <ResultsCharts result={report} />
      </Suspense>

      <section aria-labelledby="public-workloads-heading" className="space-y-4">
        <h2
          id="public-workloads-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Workload Line Breakdowns &amp; Top 3 Alternatives
        </h2>
        {report.workloads.map((w, idx) => (
          <WorkloadResultCard key={w.workloadId} workload={w} index={idx} />
        ))}
      </section>
    </div>
  );
}
