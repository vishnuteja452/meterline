import { Resend } from 'resend';
import type { EmailDeliveryStatus, SanitizedPublicReportPayload } from '@meterline/shared';
import type { ApiEnvConfig } from '../config/env.js';

export interface EmailSendResult {
  sent: boolean;
  status: EmailDeliveryStatus;
  messageId?: string;
  message: string;
}

export interface SendReportEmailParams {
  toEmail: string;
  shareId: string;
  shareUrl: string;
  report: SanitizedPublicReportPayload;
}

export interface TransactionalEmailService {
  isConfigured(): boolean;
  sendReportEmail(params: SendReportEmailParams): Promise<EmailSendResult>;
}

export type ResendEmailSender = (payload: {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}) => Promise<{ data: { id: string } | null; error: { message?: string } | null }>;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function buildReportEmailContent(params: {
  shareUrl: string;
  report: SanitizedPublicReportPayload;
}): { subject: string; html: string; text: string } {
  const { summary, workloads } = params.report;
  const monthlySavings = formatUsd(summary.totalMonthlySavingsWithCommitted);
  const annualSavings = formatUsd(summary.totalAnnualSavingsWithCommitted);
  const currentMonthly = formatUsd(summary.currentMonthlyCost);
  const optimizedMonthly = formatUsd(summary.optimizedMonthlyCostAfterCommitted);
  const listMonthlySavings = formatUsd(summary.listPriceMonthlySavings);
  const safeUrl = escapeHtml(params.shareUrl);

  const subject = `Your Meterline LLM Cost Report — Est. ${monthlySavings}/mo Savings`;

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="background:#0f172a;padding:20px 24px;color:#ffffff;">
          <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;">Meterline — LLM Cost Optimizer</p>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">Your Optimization Report Is Ready</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
            Here is your deterministic LLM spend summary across <strong>${workloads.length}</strong> workload line(s) as of <strong>${escapeHtml(summary.pricingAsOf)}</strong>. Your public report link strips private email and company details before sharing.
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
            <tr>
              <td style="padding:12px;border:1px solid #e2e8f0;background:#f8fafc;border-radius:8px;">
                <div style="font-size:12px;color:#64748b;">Current Monthly Spend</div>
                <div style="font-size:18px;font-weight:700;color:#0f172a;margin-top:4px;">${currentMonthly}</div>
              </td>
              <td style="width:12px;"></td>
              <td style="padding:12px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:8px;">
                <div style="font-size:12px;color:#166534;">Estimated Monthly Savings</div>
                <div style="font-size:18px;font-weight:700;color:#14532d;margin-top:4px;">${monthlySavings} (${annualSavings}/yr)</div>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#475569;">
            Optimized monthly spend: <strong>${optimizedMonthly}/mo</strong> (list-price savings alone: ${listMonthlySavings}/mo; total includes Meterline's assumed 20% committed-capacity scenario). Estimates are based on catalog pricing and modeled assumptions, not guaranteed billing outcomes.
          </p>
          <a href="${safeUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">
            View Your Shareable Report
          </a>
          <p style="margin:20px 0 0;font-size:12px;color:#64748b;word-break:break-all;">
            Direct link: <a href="${safeUrl}" style="color:#4f46e5;">${safeUrl}</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    'Meterline — LLM Cost Optimizer',
    '',
    `Your optimization report (${workloads.length} workload(s), catalog snapshot ${summary.pricingAsOf}) is ready.`,
    `Current Monthly Spend: ${currentMonthly}`,
    `Optimized Monthly Spend (with assumed 20% committed): ${optimizedMonthly}`,
    `Estimated Monthly Savings: ${monthlySavings} (${annualSavings}/yr; list-price savings alone: ${listMonthlySavings}/mo)`,
    '',
    `View sanitized public report: ${params.shareUrl}`,
    '',
    'Note: Private contact details are excluded from your public report link. Estimates reflect modeled assumptions and catalog pricing rather than guaranteed billing.',
  ].join('\n');

  return { subject, html, text };
}

export function createResendEmailService(
  env: Pick<ApiEnvConfig, 'RESEND_API_KEY' | 'RESEND_FROM_EMAIL'>,
  senderOverride?: ResendEmailSender,
): TransactionalEmailService {
  const configured = Boolean(
    senderOverride || (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
  );
  const fromAddress = env.RESEND_FROM_EMAIL ?? 'Meterline <reports@meterline.local>';

  const sender: ResendEmailSender | null =
    senderOverride ??
    (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL
      ? async (payload) => {
          const resend = new Resend(env.RESEND_API_KEY);
          const response = await resend.emails.send(payload);
          return {
            data: response.data ? { id: response.data.id } : null,
            error: response.error
              ? { message: response.error.message }
              : null,
          };
        }
      : null);

  return {
    isConfigured(): boolean {
      return configured;
    },

    async sendReportEmail(params): Promise<EmailSendResult> {
      if (!sender || !configured) {
        console.info(
          `[meterline-email] shareId=${params.shareId.slice(0, 8)} status=not_configured`,
        );
        return {
          sent: false,
          status: 'not_configured',
          message:
            'Report saved, but email delivery is not configured on this server. Copy your share link above directly.',
        };
      }

      const content = buildReportEmailContent({
        shareUrl: params.shareUrl,
        report: params.report,
      });

      try {
        const result = await sender({
          from: fromAddress,
          to: [params.toEmail],
          subject: content.subject,
          html: content.html,
          text: content.text,
        });

        if (result.error || !result.data?.id) {
          console.warn(
            `[meterline-email] shareId=${params.shareId.slice(0, 8)} status=failed`,
          );
          return {
            sent: false,
            status: 'failed',
            message:
              'Report saved, but the email provider could not deliver the message. Your shareable report link is ready above.',
          };
        }

        console.info(
          `[meterline-email] shareId=${params.shareId.slice(0, 8)} status=sent`,
        );
        return {
          sent: true,
          status: 'sent',
          messageId: result.data.id,
          message: 'Report email sent with your shareable link.',
        };
      } catch {
        console.warn(
          `[meterline-email] shareId=${params.shareId.slice(0, 8)} status=failed`,
        );
        return {
          sent: false,
          status: 'failed',
          message:
            'Report saved, but an error occurred while sending the email. Your shareable report link is ready above.',
        };
      }
    },
  };
}
