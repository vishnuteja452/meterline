import { useRef, useState } from 'react';
import {
  CreateLeadRequestSchema,
  MONTHLY_SPEND_BANDS,
  MONTHLY_SPEND_BAND_LABELS,
  type CalculateApiRequest,
  type CreateLeadResponse,
  type MonthlySpendBand,
} from '@meterline/shared';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  ApiClientError,
  retryLeadEmail,
  submitLeadReport,
} from '../../services/apiClient.js';

interface LeadCaptureCardProps {
  calculationRequest: CalculateApiRequest | null;
  savedReport: CreateLeadResponse | null;
  monthlySavingsWithCommitted: number;
  onReportSaved: (saved: CreateLeadResponse) => void;
  onOpenPublicReport: (shareId: string) => void;
}

interface LeadFormErrors {
  email?: string;
  company?: string;
  role?: string;
  consent?: string;
}

export function LeadCaptureCard({
  calculationRequest,
  savedReport,
  monthlySavingsWithCommitted,
  onReportSaved,
  onOpenPublicReport,
}: LeadCaptureCardProps) {
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [monthlySpendBand, setMonthlySpendBand] = useState<
    MonthlySpendBand | ''
  >('');
  const [consent, setConsent] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<LeadFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [isRetryingEmail, setIsRetryingEmail] = useState(false);
  const [lastSubmittedEmail, setLastSubmittedEmail] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async (url: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !calculationRequest) {
      return;
    }

    setSubmitError(null);
    const parsed = CreateLeadRequestSchema.safeParse({
      email,
      company: company || undefined,
      role: role || undefined,
      monthlySpendBand: monthlySpendBand || undefined,
      consent,
      calculationRequest,
    });

    if (!parsed.success) {
      const nextErrors: LeadFormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' && !nextErrors.email) {
          nextErrors.email = issue.message;
        } else if (key === 'company' && !nextErrors.company) {
          nextErrors.company = issue.message;
        } else if (key === 'role' && !nextErrors.role) {
          nextErrors.role = issue.message;
        } else if (key === 'consent' && !nextErrors.consent) {
          nextErrors.consent = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const saved = await submitLeadReport(parsed.data);
      setLastSubmittedEmail(parsed.data.email);
      onReportSaved(saved);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(
          'Unable to save your report right now. Your calculation results remain visible on screen.',
        );
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleRetryEmail = async () => {
    const targetEmail = (lastSubmittedEmail || email).trim();
    if (!savedReport || !targetEmail || isRetryingEmail) {
      return;
    }

    setSubmitError(null);
    setIsRetryingEmail(true);
    try {
      const retryResult = await retryLeadEmail({
        shareId: savedReport.shareId,
        email: targetEmail,
      });
      onReportSaved({
        ...savedReport,
        emailSent: retryResult.emailSent,
        emailStatus: retryResult.emailStatus,
        emailMessage: retryResult.emailMessage,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(
          'Unable to retry email delivery right now. Your public report link remains ready above.',
        );
      }
    } finally {
      setIsRetryingEmail(false);
    }
  };

  const isHighSavings = monthlySavingsWithCommitted > 1_000;
  const isLowSavings = monthlySavingsWithCommitted < 50;

  return (
    <section
      id="save-share-report"
      aria-labelledby="lead-capture-heading"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save &amp; Share Optimization Report</span>
          </div>
          <h2
            id="lead-capture-heading"
            className="mt-1 text-lg font-semibold text-slate-900"
          >
            {isHighSavings
              ? 'Save Your Report & Explore Meterline Committed Capacity'
              : isLowSavings
                ? 'Save This Snapshot or Get Price-Drop Alerts'
                : 'Email Yourself This Report & Create a Shareable URL'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            We ask for your email solely to send your optimization summary and
            host a clean, shareable public link. Your email, company name, role,
            and custom workload labels are stripped from every public report page.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Zero PII on Public Links</span>
        </span>
      </div>

      {savedReport && (
        <div className="mt-5 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>
                {savedReport.duplicateReportReused
                  ? 'Existing Shareable Report Retrieved'
                  : 'Shareable Public Report Created'}
              </span>
            </div>
            {savedReport.expiresAt && (
              <span className="text-xs text-emerald-800">
                Expires {savedReport.expiresAt.slice(0, 10)}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              aria-label="Shareable public report URL"
              value={savedReport.shareUrl}
              className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(savedReport.shareUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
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
                onClick={() => onOpenPublicReport(savedReport.shareId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <span>Open Public Report</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              savedReport.emailSent
                ? 'border-emerald-200 bg-white text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {savedReport.emailSent ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{savedReport.emailMessage}</span>
            </div>

            {!savedReport.emailSent &&
              savedReport.emailStatus !== 'not_configured' &&
              (lastSubmittedEmail || email.trim()) && (
                <button
                  type="button"
                  disabled={isRetryingEmail}
                  onClick={handleRetryEmail}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  {isRetryingEmail ? 'Retrying...' : 'Retry Email Delivery'}
                </button>
              )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="lead-email"
              className="block text-xs font-medium text-slate-700"
            >
              Work Email <span className="text-rose-600">*</span>
            </label>
            <input
              id="lead-email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((p) => ({ ...p, email: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              placeholder="alex@company.com"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-rose-700">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-company"
              className="block text-xs font-medium text-slate-700"
            >
              Company (Optional)
            </label>
            <input
              id="lead-company"
              type="text"
              maxLength={120}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme AI"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {fieldErrors.company && (
              <p className="mt-1 text-xs text-rose-700">{fieldErrors.company}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-role"
              className="block text-xs font-medium text-slate-700"
            >
              Role (Optional)
            </label>
            <input
              id="lead-role"
              type="text"
              maxLength={80}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Engineering Lead"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {fieldErrors.role && (
              <p className="mt-1 text-xs text-rose-700">{fieldErrors.role}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="lead-spend-band"
              className="block text-xs font-medium text-slate-700"
            >
              Monthly LLM Spend (Optional)
            </label>
            <select
              id="lead-spend-band"
              value={monthlySpendBand}
              onChange={(e) =>
                setMonthlySpendBand(e.target.value as MonthlySpendBand | '')
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">Prefer not to say</option>
              {MONTHLY_SPEND_BANDS.map((band) => (
                <option key={band} value={band}>
                  {MONTHLY_SPEND_BAND_LABELS[band]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="inline-flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (fieldErrors.consent) {
                  setFieldErrors((p) => ({ ...p, consent: undefined }));
                }
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              I agree to save this sanitized report and receive the link by
              email (private contact details are never exposed on the public URL).
            </span>
          </label>
          {fieldErrors.consent && (
            <p className="mt-1 text-xs text-rose-700">{fieldErrors.consent}</p>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={isSubmitting || !calculationRequest}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving &amp; Generating Link...</span>
              </>
            ) : (
              <>
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Save Report &amp; Email Link</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
