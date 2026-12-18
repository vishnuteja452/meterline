import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(CURRENT_DIR, '../../../..');

interface VercelRewriteRule {
  source: string;
  destination: string;
  has?: Array<{ type: string; key: string; value: string }>;
}

interface VercelConfigFile {
  installCommand: string;
  buildCommand: string;
  outputDirectory: string;
  rewrites: VercelRewriteRule[];
}

function loadVercelConfig(): VercelConfigFile {
  const raw = readFileSync(resolve(REPO_ROOT, 'vercel.json'), 'utf8');
  return JSON.parse(raw) as VercelConfigFile;
}

/**
 * Simulates Vercel's `rewrites` evaluation order on `GET /r/:shareId` and static/API paths
 * using the actual regexes defined in `vercel.json`.
 */
function resolveVercelDestination(
  pathname: string,
  userAgent: string,
  config: VercelConfigFile,
): string {
  const crawlerRule = config.rewrites.find((r) => r.source === '/r/:shareId')!;
  const spaRule = config.rewrites[config.rewrites.length - 1]!;

  for (const rule of config.rewrites) {
    if (!rule.has && rule !== spaRule) {
      if (rule.source === pathname) {
        return rule.destination;
      }
      if (
        rule.source === '/api/reports/:shareId/og.png' &&
        /^\/api\/reports\/([^/]+)\/og\.png$/.test(pathname)
      ) {
        const shareId = /^\/api\/reports\/([^/]+)\/og\.png$/.exec(pathname)![1]!;
        return `/api/report-og?shareId=${shareId}`;
      }
      if (
        rule.source === '/api/reports/:shareId' &&
        /^\/api\/reports\/([^/]+)$/.test(pathname)
      ) {
        const shareId = /^\/api\/reports\/([^/]+)$/.exec(pathname)![1]!;
        return `/api/report?shareId=${shareId}`;
      }
    }
  }

  const shareMatch = /^\/r\/([^/]+)$/.exec(pathname);
  if (shareMatch && crawlerRule.has?.[0]) {
    const uaRegex = new RegExp(crawlerRule.has[0].value);
    if (uaRegex.test(userAgent)) {
      return `/api/crawler-report?shareId=${shareMatch[1]}`;
    }
  }

  // Extract regex inside `/((?!api/|health$|assets/|.*\..*).*)`
  const spaRegexMatch = /^\/\((.*)\)$/.exec(spaRule.source);
  if (spaRegexMatch?.[1]) {
    const innerRegex = new RegExp(`^/${spaRegexMatch[1]}$`);
    if (innerRegex.test(pathname)) {
      return spaRule.destination;
    }
  }

  return pathname;
}

describe('Vercel-Only Deployment Configuration & Social Crawler Routing', () => {
  it('validates CI workflow and Vercel-only monorepo build & function configuration', () => {
    const ciYml = readFileSync(
      resolve(REPO_ROOT, '.github/workflows/ci.yml'),
      'utf8',
    );
    expect(ciYml).toContain('npm ci');
    expect(ciYml).toContain('npm run build');
    expect(ciYml).toContain('npm run typecheck');
    expect(ciYml).toContain('npm test');

    const vercelConfig = loadVercelConfig();
    expect(vercelConfig.installCommand).toContain('npm ci');
    expect(vercelConfig.buildCommand).toContain('--workspace=@meterline/shared');
    expect(vercelConfig.buildCommand).toContain('--workspace=@meterline/api');
    expect(vercelConfig.buildCommand).toContain('--workspace=@meterline/web');
    expect(vercelConfig.buildCommand.indexOf('@meterline/shared')).toBeLessThan(
      vercelConfig.buildCommand.indexOf('@meterline/api'),
    );
    expect(vercelConfig.buildCommand.indexOf('@meterline/api')).toBeLessThan(
      vercelConfig.buildCommand.indexOf('@meterline/web'),
    );
    expect(vercelConfig.outputDirectory).toBe('apps/web/dist');

    const rootPkg = readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8');
    expect(rootPkg).toContain('typecheck:crawler');
    const crawlerTsconfig = readFileSync(
      resolve(REPO_ROOT, 'tsconfig.crawler.json'),
      'utf8',
    );
    expect(crawlerTsconfig).toContain('api/**/*.ts');
  });

  it('routes human browsers on /r/:shareId to the React SPA and social crawlers to /api/crawler-report', () => {
    const vercelConfig = loadVercelConfig();
    const sharePath = '/r/AbCdEfGhIjKlMnOpQrStUvWx01234567';

    // Human browsers (including Edge and desktop Teams WebView clients) must receive /index.html
    const browserUAs = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Teams/1.4.00.32771 Chrome/85.0.4183.121 Electron/10.4.7 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
    ];
    for (const ua of browserUAs) {
      expect(resolveVercelDestination(sharePath, ua, vercelConfig)).toBe(
        '/index.html',
      );
    }

    // Social crawlers (existing + Microsoft Teams + Bluesky/Cardyb) must be routed to backend OG metadata proxy
    const crawlerUAs = [
      'Twitterbot/1.0',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
      'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
      'WhatsApp/2.24.1 N',
      'TelegramBot (like TwitterBot)',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'Mozilla/5.0 Applebot/0.1',
      'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko; compatible; MicrosoftPreview/2.0; +https://aka.ms/MicrosoftPreview)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app) Chrome/120.0.0.0 Safari/537.36',
      'Cardyb/1.0',
    ];
    for (const ua of crawlerUAs) {
      expect(resolveVercelDestination(sharePath, ua, vercelConfig)).toBe(
        '/api/crawler-report?shareId=AbCdEfGhIjKlMnOpQrStUvWx01234567',
      );
    }

    // Static assets & all Vercel serverless API/health routes must not be swallowed by SPA catch-all
    expect(
      resolveVercelDestination('/assets/index-123.js', browserUAs[0]!, vercelConfig),
    ).toBe('/assets/index-123.js');
    expect(
      resolveVercelDestination('/health', browserUAs[0]!, vercelConfig),
    ).toBe('/api/health');
    expect(
      resolveVercelDestination('/api/calculate', browserUAs[0]!, vercelConfig),
    ).toBe('/api/calculate');
    expect(
      resolveVercelDestination('/api/intake', browserUAs[0]!, vercelConfig),
    ).toBe('/api/intake');
    expect(
      resolveVercelDestination('/api/leads', browserUAs[0]!, vercelConfig),
    ).toBe('/api/leads');
    expect(
      resolveVercelDestination(
        '/api/leads/retry-email',
        browserUAs[0]!,
        vercelConfig,
      ),
    ).toBe('/api/leads/retry-email');
    expect(
      resolveVercelDestination(
        '/api/reports/AbCdEfGhIjKlMnOpQrStUvWx01234567',
        browserUAs[0]!,
        vercelConfig,
      ),
    ).toBe('/api/report?shareId=AbCdEfGhIjKlMnOpQrStUvWx01234567');
    expect(
      resolveVercelDestination(
        '/api/reports/AbCdEfGhIjKlMnOpQrStUvWx01234567/og.png',
        browserUAs[0]!,
        vercelConfig,
      ),
    ).toBe('/api/report-og?shareId=AbCdEfGhIjKlMnOpQrStUvWx01234567');
    expect(
      resolveVercelDestination(
        '/api/crawler-report',
        browserUAs[0]!,
        vercelConfig,
      ),
    ).toBe('/api/crawler-report');
  });

  it('serves crawler metadata directly from repository on Vercel without same-host loop', async () => {
    const { analyzeWorkloads } = await import('@meterline/shared');
    const { buildSanitizedPublicReportPayload } = await import(
      '../services/reportSanitizer.js'
    );
    const crawlerModulePath = pathToFileURL(
      resolve(REPO_ROOT, 'api/crawler-report.ts'),
    ).href;
    const mod = (await import(crawlerModulePath)) as {
      handleCrawlerReportRequest: (
        request: Request,
        deps?: {
          fetchImpl?: typeof fetch;
          env?: Record<string, string | undefined>;
          reportRepository?: unknown;
          now?: () => Date;
        },
      ) => Promise<Response>;
    };

    const calc = analyzeWorkloads(
      [
        {
          id: 'w-secret',
          name: 'Private Crawler Secret Workload',
          provider: 'openai',
          modelId: 'gpt-6.3-astra',
          monthlyRequests: 50_000,
          averageInputTokens: 1_000,
          averageOutputTokens: 300,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixShare: 0.2,
          batchEligibleShare: 0.2,
        },
      ],
      { pricingAsOf: '2026-12-16' },
    );
    const sanitized = buildSanitizedPublicReportPayload(calc);
    const shareId = 'ShareReportId_0123456789ABCDEFGH';
    let reportStatus: 'active' | 'revoked' = 'active';
    const fetchSpy = vi.fn();

    const repo = {
      isConfigured: () => true,
      createOrReuseLeadAndPublicReport: vi.fn(),
      claimLeadEmailDispatch: vi.fn(),
      findLeadForRetry: vi.fn(),
      markLeadEmailResult: vi.fn(),
      findPublicReportByShareId: async (id: string) =>
        id === shareId
          ? {
              shareId,
              status: reportStatus,
              createdAt: '2026-12-18T00:00:00.000Z',
              expiresAt: '2027-03-18T00:00:00.000Z',
              payload: sanitized,
            }
          : null,
    };

    const activeRes = await mod.handleCrawlerReportRequest(
      new Request(`https://meterline-iota.vercel.app/r/${shareId}?shareId=${shareId}`, {
        headers: {
          host: 'meterline-iota.vercel.app',
          'x-forwarded-proto': 'https',
          'user-agent': 'Slackbot-LinkExpanding 1.0',
        },
      }),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: {},
        reportRepository: repo,
        now: () => new Date('2026-12-18T12:00:00.000Z'),
      },
    );

    expect(activeRes.status).toBe(200);
    expect(activeRes.headers.get('cache-control')).toContain('no-store');
    const activeHtml = await activeRes.text();
    expect(activeHtml).toContain(
      `https://meterline-iota.vercel.app/api/reports/${shareId}/og.png`,
    );
    expect(activeHtml).not.toContain('Private Crawler Secret Workload');
    expect(fetchSpy).not.toHaveBeenCalled();

    reportStatus = 'revoked';
    const revokedRes = await mod.handleCrawlerReportRequest(
      new Request(`https://meterline-iota.vercel.app/r/${shareId}?shareId=${shareId}`, {
        headers: {
          host: 'meterline-iota.vercel.app',
          'user-agent': 'Twitterbot/1.0',
        },
      }),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: {},
        reportRepository: repo,
        now: () => new Date('2026-12-18T12:00:00.000Z'),
      },
    );
    expect(revokedRes.status).toBe(410);
    expect(revokedRes.headers.get('cache-control')).toContain('no-store');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('proxies crawler metadata safely, preserves 410/404 status & no-store headers, and blocks redirect loops', async () => {
    const crawlerModulePath = pathToFileURL(
      resolve(REPO_ROOT, 'api/crawler-report.ts'),
    ).href;
    const mod = (await import(crawlerModulePath)) as {
      handleCrawlerReportRequest: (
        request: Request,
        deps?: {
          fetchImpl?: typeof fetch;
          env?: Record<string, string | undefined>;
        },
      ) => Promise<Response>;
    };

    const shareId = 'ShareReportId_0123456789ABCDEFGH';

    // 1. Valid active metadata proxy
    const fetchOk = vi.fn(
      async () =>
        new Response(
          '<meta property="og:title" content="Meterline Report — Est. $1,200.00/mo LLM Savings" />',
          {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          },
        ),
    );
    const activeRes = await mod.handleCrawlerReportRequest(
      new Request(`https://frontend.example/r/${shareId}?shareId=${shareId}`, {
        headers: {
          host: 'frontend.example',
          'user-agent': 'Slackbot-LinkExpanding 1.0',
        },
      }),
      {
        fetchImpl: fetchOk as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://api.example' },
      },
    );
    expect(activeRes.status).toBe(200);
    expect(activeRes.headers.get('cache-control')).toContain('no-store');
    expect(await activeRes.text()).toContain('og:title');
    expect(fetchOk).toHaveBeenCalledWith(
      `https://api.example/r/${shareId}`,
      expect.objectContaining({ redirect: 'manual' }),
    );

    // 2. Preserves 410 revoked/expired from backend without caching
    const fetchRevoked = vi.fn(
      async () =>
        new Response('<h1>Shared Report Unavailable</h1>', {
          status: 410,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
    );
    const revokedRes = await mod.handleCrawlerReportRequest(
      new Request(`https://frontend.example/r/${shareId}?shareId=${shareId}`, {
        headers: { host: 'frontend.example', 'user-agent': 'Twitterbot/1.0' },
      }),
      {
        fetchImpl: fetchRevoked as unknown as typeof fetch,
        env: { VITE_API_BASE_URL: 'https://api.example' },
      },
    );
    expect(revokedRes.status).toBe(410);
    expect(revokedRes.headers.get('cache-control')).toContain('no-store');

    // 3. Prevents recursive proxy loop if upstream points to same host or sets proxy header
    const fetchSpy = vi.fn();
    const sameHostLoop = await mod.handleCrawlerReportRequest(
      new Request(`https://frontend.example/r/${shareId}?shareId=${shareId}`, {
        headers: { host: 'frontend.example', 'user-agent': 'Twitterbot/1.0' },
      }),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://frontend.example' },
      },
    );
    expect(sameHostLoop.status).toBe(502);
    expect(fetchSpy).not.toHaveBeenCalled();

    const headerLoop = await mod.handleCrawlerReportRequest(
      new Request(`https://frontend.example/r/${shareId}?shareId=${shareId}`, {
        headers: {
          host: 'frontend.example',
          'x-meterline-crawler-proxy': '1',
        },
      }),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://api.example' },
      },
    );
    expect(headerLoop.status).toBe(502);
    expect(fetchSpy).not.toHaveBeenCalled();

    // 4. Rejects malformed share IDs, invalid characters, malformed percent-encoding, and unconfigured backend URL
    const badIdRes = await mod.handleCrawlerReportRequest(
      new Request('https://frontend.example/r/bad?shareId=bad'),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://api.example' },
      },
    );
    expect(badIdRes.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();

    const invalidCharIdRes = await mod.handleCrawlerReportRequest(
      new Request('https://frontend.example/r/invalid!id_0123456789?shareId=invalid!id_0123456789'),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://api.example' },
      },
    );
    expect(invalidCharIdRes.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();

    const malformedEncodingRes = await mod.handleCrawlerReportRequest(
      new Request('https://frontend.example/r/%E0%A4%A'),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: { PUBLIC_API_URL: 'https://api.example' },
      },
    );
    expect(malformedEncodingRes.status).toBe(400);
    expect(malformedEncodingRes.headers.get('cache-control')).toContain('no-store');
    expect(fetchSpy).not.toHaveBeenCalled();

    const unconfiguredRes = await mod.handleCrawlerReportRequest(
      new Request(`https://frontend.example/r/${shareId}?shareId=${shareId}`, {
        headers: { host: 'frontend.example' },
      }),
      {
        fetchImpl: fetchSpy as unknown as typeof fetch,
        env: {},
      },
    );
    expect(unconfiguredRes.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
