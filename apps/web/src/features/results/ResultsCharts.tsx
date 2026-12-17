import { useState } from 'react';
import type { CostCalculationResult } from '@meterline/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatUsd } from '../../lib/formatters.js';

interface ResultsChartsProps {
  result: CostCalculationResult;
}

export function ResultsCharts({ result }: ResultsChartsProps) {
  const [selectedWaterfallIdx, setSelectedWaterfallIdx] = useState(0);
  const safeIdx =
    selectedWaterfallIdx < result.workloads.length ? selectedWaterfallIdx : 0;
  const activeWorkload = result.workloads[safeIdx];

  // 1. Current vs Optimized Monthly Spend (directly from API summary)
  const spendComparisonData = [
    {
      name: 'Current Spend',
      amount: Number(result.summary.currentMonthlyCost.toFixed(2)),
      fill: '#64748b',
    },
    {
      name: 'Optimized (List)',
      amount: Number(
        result.summary.optimizedMonthlyCostBeforeCommitted.toFixed(2),
      ),
      fill: '#059669',
    },
    {
      name: 'With Assumed 20%',
      amount: Number(
        result.summary.optimizedMonthlyCostAfterCommitted.toFixed(2),
      ),
      fill: '#4f46e5',
    },
  ];

  // 2. Savings Breakdown by Optimization Lever (directly from API summary.leverTotals)
  const leverTotalsData = [
    {
      name: 'Downgrade',
      savings: Number(result.summary.leverTotals.modelDowngrade.toFixed(2)),
    },
    {
      name: 'Routing',
      savings: Number(result.summary.leverTotals.modelRouting.toFixed(2)),
    },
    {
      name: 'Caching',
      savings: Number(result.summary.leverTotals.promptCaching.toFixed(2)),
    },
    {
      name: 'Batch API',
      savings: Number(result.summary.leverTotals.batchPricing.toFixed(2)),
    },
    {
      name: 'Committed (20% Assumed)',
      savings: Number(
        result.summary.leverTotals.committedCapacity.toFixed(2),
      ),
    },
  ];

  // 3. Sequential Optimization Waterfall (directly from selected workload's backend waterfall array)
  const waterfallChartData = (activeWorkload?.waterfall ?? []).map((step) => ({
    stepLabel: `${step.order}. ${step.label.replace('Meterline Committed Capacity (Assumed 20%)', 'Committed (Assumed)')}`,
    costAfter: Number(step.costAfter.toFixed(2)),
    incrementalSavings: Number(step.incrementalMonthlySavings.toFixed(2)),
    costBefore: Number(step.costBefore.toFixed(2)),
    isAssumed: step.isAssumedDiscount,
  }));

  return (
    <section
      aria-labelledby="charts-heading"
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div>
        <h2
          id="charts-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Spend &amp; Optimization Visualizations
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          All chart figures come directly from the deterministic backend
          calculation response. Sequential steps prevent double-counting.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Current vs Optimized */}
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <figcaption className="text-sm font-semibold text-slate-900">
            Current vs. Optimized Monthly Spend
          </figcaption>
          <p className="mt-0.5 text-xs text-slate-500">
            Compares list-rate optimization against Meterline&apos;s assumed 20%
            committed-capacity scenario.
          </p>
          <div
            className="mt-4 h-64 w-full min-w-0"
            role="img"
            aria-label="Bar chart comparing current monthly cost against optimized list spend and spend with assumed 20% committed capacity discount"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 520, height: 256 }}
            >
              <BarChart
                data={spendComparisonData}
                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [formatUsd(Number(value ?? 0)), 'Monthly Cost']}
                />
                <Bar dataKey="amount" name="Monthly Spend" radius={[6, 6, 0, 0]}>
                  {spendComparisonData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>

        {/* Chart 2: Savings Breakdown by Lever */}
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <figcaption className="text-sm font-semibold text-slate-900">
            Monthly Savings by Optimization Lever
          </figcaption>
          <p className="mt-0.5 text-xs text-slate-500">
            Incremental monthly dollars saved per lever across all configured
            workloads (non-double-counted).
          </p>
          <div
            className="mt-4 h-64 w-full min-w-0"
            role="img"
            aria-label="Bar chart showing monthly savings contributed by each optimization lever"
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 520, height: 256 }}
            >
              <BarChart
                data={leverTotalsData}
                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [
                    formatUsd(Number(value ?? 0)),
                    'Incremental Monthly Savings',
                  ]}
                />
                <Bar
                  dataKey="savings"
                  name="Monthly Savings"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>

      {/* Chart 3: Sequential Savings Waterfall */}
      {activeWorkload && (
        <figure className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <figcaption className="text-sm font-semibold text-slate-900">
                Sequential Optimization Waterfall — {activeWorkload.workloadName}
              </figcaption>
              <p className="mt-0.5 text-xs text-slate-500">
                Exact backend order: 1. Model Downgrade → 2. Routing → 3.
                Caching → 4. Batch Pricing → 5. Assumed 20% Committed Capacity.
              </p>
            </div>

            {result.workloads.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.workloads.map((w, idx) => (
                  <button
                    key={w.workloadId}
                    type="button"
                    onClick={() => setSelectedWaterfallIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      idx === safeIdx
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {w.workloadName}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className="mt-4 h-72 w-full min-w-0"
            role="img"
            aria-label={`Sequential waterfall chart for ${activeWorkload.workloadName} showing remaining monthly cost and incremental savings across steps 1 to 5`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 560, height: 288 }}
            >
              <BarChart
                data={waterfallChartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="stepLabel"
                  tick={{ fontSize: 11, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatUsd(Number(value ?? 0)),
                    String(name),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="costAfter"
                  stackId="wf"
                  name="Cost After Step"
                  fill="#4f46e5"
                />
                <Bar
                  dataKey="incrementalSavings"
                  stackId="wf"
                  name="Incremental Step Savings"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </section>
  );
}
