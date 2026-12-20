import {
  analyzeWorkloads,
  type CreateLeadResponse,
  type PublicReportResponse,
  type RetryLeadEmailResponse,
} from '@meterline/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';

function createSampleCalculation() {
  return analyzeWorkloads(
    [
      {
        id: 'w-fe-secret',
        name: 'Confidential Support Copilot (Private Client)',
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
    ],
    { pricingAsOf: '2026-12-16' },
  );
}

function createSanitizedReportPayload(
  calcResult: ReturnType<typeof createSampleCalculation>,
) {
  return {
    assumptions: calcResult.assumptions,
    workloads: calcResult.workloads.map((w, idx) => ({
      ...w,
      workloadId: `workload-${idx + 1}`,
      workloadName: `Workload ${idx + 1}`,
    })),
    summary: calcResult.summary,
  };
}

describe('Phase 5 Frontend — Lead Capture, Email Retry, Shareable URLs & Public /r/:shareId Route', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('validates lead capture inputs, saves report to /api/leads, allows email retry on failure, and copies link', async () => {
    const calcResult = createSampleCalculation();
    const sanitizedReport = createSanitizedReportPayload(calcResult);
    const shareId = 'ShareReportId_0123456789ABCDEFGH';
    const leadResponse: CreateLeadResponse = {
      shareId,
      shareUrl: `http://localhost:3000/r/${shareId}`,
      ogImageUrl: `http://localhost:4000/api/reports/${shareId}/og.png`,
      expiresAt: '2027-01-16T10:00:00.000Z',
      duplicateReportReused: false,
      emailSent: false,
      emailStatus: 'failed',
      emailMessage:
        'Your shareable report was saved, but email delivery failed. You can copy the report link directly below.',
      report: sanitizedReport,
    };
    const retryResponse: RetryLeadEmailResponse = {
      shareId,
      emailSent: true,
      emailStatus: 'sent',
      emailMessage: 'Report email sent with your shareable link.',
    };

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/api/calculate')) {
          return new Response(JSON.stringify(calcResult), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/leads')) {
          return new Response(JSON.stringify(leadResponse), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/leads/retry-email')) {
          return new Response(JSON.stringify(retryResponse), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

    render(<App />);

    // First calculate to enter ResultsDashboard
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: /Calculate Savings/i },
        { timeout: 5000 },
      ),
    );
    await waitFor(
      () => {
        expect(
          screen.getByRole('heading', {
            name: /Per-Workload Breakdown & Top 3 Alternatives Each/i,
          }),
        ).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Submitting empty form shows validation errors without hitting /api/leads
    fireEvent.click(
      screen.getByRole('button', { name: /Save Report & Email Link/i }),
    );
    expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Please confirm consent to save your report/i),
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Fill lead form and consent
    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'eng@company.com' },
    });
    fireEvent.change(screen.getByLabelText(/Company/i), {
      target: { value: 'Acme Corp' },
    });
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /I agree to save this sanitized report/i,
      }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Save Report & Email Link/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByDisplayValue(leadResponse.shareUrl),
      ).toBeInTheDocument();
    });

    // Honest partial-failure email warning and Retry button are shown alongside saved link
    expect(
      screen.getByText(
        /Your shareable report was saved, but email delivery failed/i,
      ),
    ).toBeInTheDocument();

    // Retry email succeeds cleanly
    fireEvent.click(
      screen.getByRole('button', { name: /Retry Email Delivery/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/Report email sent with your shareable link/i),
      ).toBeInTheDocument();
    });

    // Copy link works cleanly
    fireEvent.click(screen.getByRole('button', { name: /Copy Share Link/i }));
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(leadResponse.shareUrl);
    });
    expect(screen.getByText(/Copied!/i)).toBeInTheDocument();
  });

  it('renders public /r/:shareId with neutral workload labels (no private workload names) and handles expired (410) & not-found (404)', async () => {
    const calcResult = createSampleCalculation();
    const sanitizedReport = createSanitizedReportPayload(calcResult);
    const validShareId = 'PublicValidId_0123456789ABCDEFGH';
    const expiredShareId = 'ExpiredId_0123456789ABCDEFGHJKLM';

    const publicPayload: PublicReportResponse = {
      shareId: validShareId,
      createdAt: '2026-12-17T10:00:00.000Z',
      expiresAt: '2027-01-16T10:00:00.000Z',
      report: sanitizedReport,
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/api/reports/${validShareId}`)) {
        return new Response(JSON.stringify(publicPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith(`/api/reports/${expiredShareId}`)) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'REPORT_EXPIRED',
              message: 'This shared report link has expired.',
            },
          }),
          {
            status: 410,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 'REPORT_NOT_FOUND',
            message: 'Shared report not found.',
          },
        }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    });

    // 1) Active public report renders neutral label ("Workload 1") and strips private workload name
    window.history.pushState({}, '', `/r/${validShareId}`);
    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /Meterline LLM Cost Optimization Report/i,
        }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Public Sanitized Report/i)).toBeInTheDocument();
    expect(screen.getByText('Workload 1')).toBeInTheDocument();
    expect(
      screen.queryByText(/Confidential Support Copilot/i),
    ).not.toBeInTheDocument();
    unmount();

    // 2) Expired public report displays dedicated expired heading
    window.history.pushState({}, '', `/r/${expiredShareId}`);
    const expiredRender = render(<App />);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Shared Report Expired/i }),
      ).toBeInTheDocument();
    });
    expiredRender.unmount();

    // 3) Missing public report displays Shared Report Not Found heading
    window.history.pushState({}, '', '/r/MissingReportId_0123456789ABCDEF');
    render(<App />);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Shared Report Not Found/i }),
      ).toBeInTheDocument();
    });
  });
});
