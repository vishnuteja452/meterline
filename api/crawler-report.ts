import type { IncomingMessage, ServerResponse } from 'node:http';

const SHARE_ID_REGEX = /^[A-Za-z0-9_-]{16,64}$/;
const UPSTREAM_TIMEOUT_MS = 8_000;

function nonCacheableHtmlHeaders(): Record<string, string> {
  return {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
    pragma: 'no-cache',
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSafeFallbackHtml(status: number, title: string, message: string): Response {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)} — Meterline</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status,
    headers: nonCacheableHtmlHeaders(),
  });
}

export interface CrawlerProxyDependencies {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

/**
 * Proxies social crawler requests for `/r/:shareId` from Vercel to the backend Render
 * Open Graph HTML route (`GET /r/:shareId`) without hardcoded URLs, private PII, or loops.
 */
export async function handleCrawlerReportRequest(
  request: Request,
  deps: CrawlerProxyDependencies = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;

  if (request.headers.get('x-meterline-crawler-proxy') === '1') {
    return renderSafeFallbackHtml(
      502,
      'Routing Error',
      'Detected a recursive crawler proxy loop.',
    );
  }

  const requestUrl = new URL(request.url);
  const queryShareId = requestUrl.searchParams.get('shareId') ?? '';
  const pathMatch = /^\/r\/([^/]+)\/?$/.exec(requestUrl.pathname);
  let shareId = queryShareId;
  if (!shareId && pathMatch?.[1]) {
    try {
      shareId = decodeURIComponent(pathMatch[1]);
    } catch {
      return renderSafeFallbackHtml(
        400,
        'Invalid Report Link',
        'The shared report link contains malformed URL encoding.',
      );
    }
  }

  if (!SHARE_ID_REGEX.test(shareId)) {
    return renderSafeFallbackHtml(
      400,
      'Invalid Report Link',
      'The shared report link format is invalid.',
    );
  }

  const rawApiBase = (env.PUBLIC_API_URL || env.VITE_API_BASE_URL || '').trim();
  if (!rawApiBase) {
    return renderSafeFallbackHtml(
      503,
      'Metadata Unavailable',
      'Backend API origin is not configured for Open Graph metadata.',
    );
  }

  let upstreamUrl: URL;
  try {
    const normalizedBase = rawApiBase.replace(/\/+$/, '');
    upstreamUrl = new URL(`${normalizedBase}/r/${encodeURIComponent(shareId)}`);
  } catch {
    return renderSafeFallbackHtml(
      502,
      'Configuration Error',
      'Configured backend API origin is invalid.',
    );
  }

  if (
    upstreamUrl.protocol !== 'https:' &&
    upstreamUrl.protocol !== 'http:'
  ) {
    return renderSafeFallbackHtml(
      502,
      'Configuration Error',
      'Configured backend API origin must use HTTP or HTTPS.',
    );
  }

  const incomingHost =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    requestUrl.host;
  if (incomingHost && upstreamUrl.host.toLowerCase() === incomingHost.toLowerCase()) {
    return renderSafeFallbackHtml(
      502,
      'Configuration Error',
      'PUBLIC_API_URL must point to the backend API service, not the frontend origin.',
    );
  }

  try {
    const upstreamResponse = await fetchImpl(upstreamUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'x-meterline-crawler-proxy': '1',
        'user-agent':
          request.headers.get('user-agent') ?? 'MeterlineCrawlerProxy/1.0',
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
      return renderSafeFallbackHtml(
        502,
        'Metadata Unavailable',
        'Unexpected upstream redirect while resolving shared report metadata.',
      );
    }

    const html = await upstreamResponse.text();
    return new Response(html, {
      status: upstreamResponse.status,
      headers: nonCacheableHtmlHeaders(),
    });
  } catch {
    return renderSafeFallbackHtml(
      502,
      'Metadata Unavailable',
      'Unable to load shared report metadata from the backend service.',
    );
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const url = `${Array.isArray(proto) ? proto[0] : proto}://${Array.isArray(host) ? host[0] : host}${req.url ?? '/'}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      headers.set(key, value.join(', '));
    }
  }

  const webRequest = new Request(url, {
    method: req.method ?? 'GET',
    headers,
  });

  const webResponse = await handleCrawlerReportRequest(webRequest);
  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const body = await webResponse.text();
  res.end(body);
}
