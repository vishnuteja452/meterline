import { analyzeWorkloads, type IntakeResponse } from '@meterline/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { WORKLOAD_STORAGE_KEY } from '../lib/storage.js';

function createHighSavingsResult() {
  return analyzeWorkloads(
    [
      {
        id: 'w-1',
        name: 'Customer Support Chat',
        provider: 'openai',
        modelId: 'gpt-6.3-astra',
        monthlyRequests: 150_000,
        averageInputTokens: 1_500,
        averageOutputTokens: 400,
        taskType: 'chat',
        qualityRequirement: 'good_enough',
        repeatedPrefixShare: 0.5,
        batchEligibleShare: 0.4,
      },
      {
        id: 'w-2',
        name: 'Nightly Ticket Tagger',
        provider: 'anthropic',
        modelId: 'claude-opus-5-5',
        monthlyRequests: 80_000,
        averageInputTokens: 1_000,
        averageOutputTokens: 200,
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
        repeatedPrefixShare: 0.6,
        batchEligibleShare: 0.9,
      },
    ],
    { pricingAsOf: '2026-12-16' },
  );
}

function createLowSavingsResult() {
  return analyzeWorkloads(
    [
      {
        id: 'w-low',
        name: 'Tiny Already Optimal Classifier',
        provider: 'mistral',
        modelId: 'ministral-3-3b',
        monthlyRequests: 5_000,
        averageInputTokens: 400,
        averageOutputTokens: 100,
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
        repeatedPrefixShare: 0,
        batchEligibleShare: 0,
      },
    ],
    { pricingAsOf: '2026-12-16' },
  );
}

describe('Meterline Web Application (Phase 4)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders landing copy, CTA, workload builder, and validates required & numeric fields', async () => {
    render(<App />);

    expect(
      screen.getByRole('button', { name: /Analyze my LLM costs/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByLabelText('Workload Name', {}, { timeout: 5000 }),
    ).toHaveValue('Customer Support Chat');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Enter invalid values: blank name, negative requests, >100% prefix, invalid calendar date
    fireEvent.change(screen.getByLabelText('Workload Name'), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getByLabelText('Monthly Requests'), {
      target: { value: '-25' },
    });
    fireEvent.change(screen.getByLabelText('Repeated Prompt Prefix (%)'), {
      target: { value: '150' },
    });
    fireEvent.change(
      screen.getByLabelText('Pricing Snapshot Date (YYYY-MM-DD)'),
      {
        target: { value: '2027-99-99' },
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Fix the highlighted validation errors/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Enter a percentage between 0 and 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Invalid calendar date/i)).toBeInTheDocument();
  });

  it('adds, edits, removes workloads, persists across remount, and recovers from malformed storage', async () => {
    const firstRender = render(<App />);

    // Add second workload
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Workload/i }, { timeout: 5000 }),
    );
    const nameInputs = screen.getAllByLabelText('Workload Name');
    expect(nameInputs).toHaveLength(2);

    // Edit second workload provider & name -> model dropdown updates for provider
    fireEvent.change(nameInputs[1]!, { target: { value: 'Code Review Helper' } });
    const providerSelects = screen.getAllByLabelText('Provider');
    fireEvent.change(providerSelects[1]!, { target: { value: 'deepseek' } });
    const modelSelects = screen.getAllByLabelText('Current Model');
    expect((modelSelects[1] as HTMLSelectElement).value).toMatch(/^deepseek/);

    // Persist edits across component remount (simulates browser reload)
    firstRender.unmount();
    const secondRender = render(<App />);

    const restoredNames = await screen.findAllByLabelText(
      'Workload Name',
      {},
      { timeout: 5000 },
    );
    expect(restoredNames).toHaveLength(2);
    expect(restoredNames[1]).toHaveValue('Code Review Helper');
    const restoredProviders = screen.getAllByLabelText('Provider');
    expect(restoredProviders[1]).toHaveValue('deepseek');

    // Remove first workload
    fireEvent.click(screen.getByRole('button', { name: 'Remove workload 1' }));
    expect(screen.getAllByLabelText('Workload Name')).toHaveLength(1);
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Code Review Helper',
    );

    // Remove remaining workload -> empty state
    fireEvent.click(screen.getByRole('button', { name: 'Remove workload 1' }));
    expect(
      screen.getByText(/No workloads configured yet/i),
    ).toBeInTheDocument();

    // Malformed localStorage recovery on fresh mount
    secondRender.unmount();
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, 'not-valid-json');
    render(<App />);
    expect(
      await screen.findByText(
        /Saved browser workload data was malformed/i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('handles natural-language intake success, uncertain model review guard, and manual preservation', async () => {
    const intakePayload: IntakeResponse = {
      provider: 'openai',
      model: 'gpt-4o-mini',
      promptVersion: 'v1.0.0',
      workloads: [
        {
          id: 'intake-1',
          name: 'Extracted Doc Summariser',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 50_000,
          averageInputTokens: 2_000,
          averageOutputTokens: 400,
          taskType: 'summarisation',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.3,
          batchEligibleShare: 0.8,
          aboveThresholdRequestShare: null,
          missingFields: [],
          inferredFields: ['taskType'],
          uncertainFields: [
            {
              field: 'modelId',
              reason: 'Description said "GPT-6 Astra"; confirm exact catalog version.',
            },
          ],
          assumptions: ['Mapped doc summary pipeline to summarisation.'],
          readyForCalculation: false,
        },
      ],
      warnings: [],
      readyForCalculation: false,
      reviewRequired: true,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(intakePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);

    fireEvent.change(
      await screen.findByLabelText(
        'Workload description',
        {},
        { timeout: 5000 },
      ),
      {
        target: {
          value:
            'We summarise 50k documents a month on GPT-6 Astra with 2000 input tokens.',
        },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: /Extract Workloads/i }));

    expect(
      await screen.findByText(/Review Extracted Drafts Before Calculation/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Uncertain modelId must block adding until confirmed/edited
    fireEvent.click(
      screen.getByRole('button', { name: /Add to Workload Builder/i }),
    );
    expect(
      screen.getByText(
        /Confirm or replace the uncertain model selection before adding/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByLabelText('Workload Name')).toHaveLength(1);

    // Confirm uncertain model and add draft while preserving existing manual line
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Confirm selected catalog model matches this workload/i,
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Add to Workload Builder/i }),
    );

    await waitFor(() => {
      expect(screen.getAllByLabelText('Workload Name')).toHaveLength(2);
    });
    const names = screen.getAllByLabelText('Workload Name');
    expect(names[0]).toHaveValue('Customer Support Chat');
    expect(names[1]).toHaveValue('Extracted Doc Summariser');
  });

  it('shows clear fallback alert on natural-language intake failure without losing manual form', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'LLM_NOT_CONFIGURED',
            message:
              'Natural-language workload intake requires a configured API key on the server.',
          },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<App />);

    fireEvent.change(
      await screen.findByLabelText(
        'Workload description',
        {},
        { timeout: 5000 },
      ),
      {
        target: { value: 'Run 20k support queries on GPT-6.3 Astra.' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: /Extract Workloads/i }));

    expect(
      await screen.findByText(/Natural-language intake fallback/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/requires a configured API key/i),
    ).toBeInTheDocument();
    // Manual builder stays usable
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('handles calculation validation and server errors cleanly while preserving workload inputs', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Request validation failed.',
              issues: [{ path: 'workloads.0.modelId', message: 'Invalid model' }],
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_ERROR',
              message: 'An unexpected internal error occurred.',
            },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    render(<App />);
    fireEvent.change(
      await screen.findByLabelText('Workload Name', {}, { timeout: 5000 }),
      {
        target: { value: 'Preserved Enterprise Bot' },
      },
    );

    // 400 API validation error
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(
      await screen.findByText(/Calculation request failed/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Invalid model/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Preserved Enterprise Bot',
    );

    // 500 server error
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(
      await screen.findByText(/An unexpected internal error occurred/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Preserved Enterprise Bot',
    );
    expect(
      screen.queryByRole('heading', {
        name: /Per-Workload Breakdown/i,
      }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate calculation submits, renders multi-workload results, per-line top-3 alternatives, and high-savings messaging', async () => {
    const highResult = createHighSavingsResult();
    expect(highResult.summary.totalMonthlySavingsWithCommitted).toBeGreaterThan(
      1_000,
    );

    let resolveApi!: (value: Response) => void;
    const pendingPromise = new Promise<Response>((resolve) => {
      resolveApi = resolve;
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(pendingPromise);

    render(<App />);

    const calcBtn = await screen.findByRole(
      'button',
      { name: /Calculate Savings/i },
      { timeout: 5000 },
    );
    fireEvent.click(calcBtn);
    fireEvent.click(calcBtn); // duplicate click while in-flight
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    resolveApi(
      new Response(JSON.stringify(highResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(
      await screen.findByText(
        /Per-Workload Breakdown & Top 3 Alternatives Each/i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();

    // High-savings > $1,000/month messaging + opportunity disclaimer
    expect(
      screen.getByText(/High Optimization Potential \(> \$1,000\/month\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a guaranteed billing outcome/i),
    ).toBeInTheDocument();

    // Per-workload breakdown cards each show their own top-3 alternatives separately from waterfall steps
    const line1Card = screen.getByRole('article', {
      name: /Result breakdown for Customer Support Chat/i,
    });
    const line2Card = screen.getByRole('article', {
      name: /Result breakdown for Nightly Ticket Tagger/i,
    });

    const expectedLine1Models = highResult.workloads[0]!.recommendedModels;
    const expectedLine2Models = highResult.workloads[1]!.recommendedModels;
    expect(expectedLine1Models.length).toBeGreaterThan(0);
    expect(expectedLine1Models.length).toBeLessThanOrEqual(3);
    expect(expectedLine2Models.length).toBeGreaterThan(0);
    expect(expectedLine2Models.length).toBeLessThanOrEqual(3);

    const altTable1 = within(line1Card).getByRole('table', {
      name: /Top model alternatives for Customer Support Chat/i,
    });
    const altRows1 = within(altTable1).getAllByRole('row');
    expect(altRows1).toHaveLength(1 + expectedLine1Models.length);
    for (const opt of expectedLine1Models) {
      expect(within(altTable1).getByText(opt.displayName)).toBeInTheDocument();
    }

    const altTable2 = within(line2Card).getByRole('table', {
      name: /Top model alternatives for Nightly Ticket Tagger/i,
    });
    const altRows2 = within(altTable2).getAllByRole('row');
    expect(altRows2).toHaveLength(1 + expectedLine2Models.length);
    for (const opt of expectedLine2Models) {
      expect(within(altTable2).getByText(opt.displayName)).toBeInTheDocument();
    }

    // Sequential waterfall tables are verified independently (header + 5 sequential steps)
    const wfTable1 = within(line1Card).getByRole('table', {
      name: /Sequential waterfall steps for Customer Support Chat/i,
    });
    expect(within(wfTable1).getAllByRole('row')).toHaveLength(6);

    const wfTable2 = within(line2Card).getByRole('table', {
      name: /Sequential waterfall steps for Nightly Ticket Tagger/i,
    });
    expect(within(wfTable2).getAllByRole('row')).toHaveLength(6);

    // Assumed 20% committed disclosure, charts, waterfall steps, & pricing snapshot date visible
    expect(screen.getAllByText('2026-12-16').length).toBeGreaterThanOrEqual(2);
    expect(
      await screen.findByText(
        /Current vs\. Optimized Monthly Spend/i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Monthly Savings by Optimization Lever/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Sequential Optimization Waterfall/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Meterline's assumed/i).length,
    ).toBeGreaterThan(0);

    // Return to editing without losing workload input
    fireEvent.click(screen.getByRole('button', { name: /Edit Workloads/i }));
    expect(screen.getByLabelText('Workload Name')).toHaveValue(
      'Customer Support Chat',
    );
  });

  it('displays honest low-savings messaging and empty alternatives state when no cheaper eligible models exist', async () => {
    const lowResult = createLowSavingsResult();
    expect(lowResult.summary.totalMonthlySavingsWithCommitted).toBeLessThan(50);
    expect(lowResult.workloads[0]!.recommendedModels).toEqual([]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(lowResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: /Calculate Savings/i },
        { timeout: 5000 },
      ),
    );

    expect(
      await screen.findByText(
        /Your current setup has limited savings available today/i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /No cheaper eligible catalog models met your quality requirement/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /Tell me when prices drop for my stack/i,
      }),
    ).toBeInTheDocument();
  });

  it('blocks calculation when restored localStorage contains an unknown or mismatched model until a verified model is selected', async () => {
    window.localStorage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        workloads: [
          {
            id: 'stale-row-1',
            name: 'Restored Stale Workload',
            provider: 'openai',
            modelId: 'claude-sonnet-5-5',
            monthlyRequests: '50000',
            averageInputTokens: '1000',
            averageOutputTokens: '250',
            taskType: 'chat',
            qualityRequirement: 'good_enough',
            repeatedPrefixPercent: '30',
            batchEligiblePercent: '20',
            aboveThresholdPercent: '',
          },
        ],
        assumptions: {
          pricingAsOf: '2026-12-16',
          routingEasyPercent: '40',
          cacheHitPercent: '95',
          assumeUniformRequestLengths: true,
        },
      }),
    );

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    // Preserved remaining fields while resetting invalid model selection to empty placeholder
    expect(
      await screen.findByLabelText('Workload Name', {}, { timeout: 5000 }),
    ).toHaveValue('Restored Stale Workload');
    expect(screen.getByLabelText('Provider')).toHaveValue('openai');
    expect(screen.getByLabelText('Monthly Requests')).toHaveValue(50_000);
    expect(screen.getByLabelText('Current Model')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Select a verified catalog model\./i),
    ).toBeInTheDocument();

    // Selecting a verified OpenAI catalog model allows calculation to proceed
    const validResult = createLowSavingsResult();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(validResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    fireEvent.change(screen.getByLabelText('Current Model'), {
      target: { value: 'gpt-6.3-astra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Calculate Savings/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        /Per-Workload Breakdown & Top 3 Alternatives Each/i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });
});
