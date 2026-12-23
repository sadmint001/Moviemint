import { assertPublicUrl } from './security.js';

export interface ScrapedCandidate {
  url: string;
  label: string;
  contentType?: string;
  size?: number;
  kind: 'mp4' | 'hls' | 'download';
}

export interface ScrapeResult {
  sourceUrl: string;
  finalUrl: string;
  title?: string;
  candidates: ScrapedCandidate[];
}

export class ScrapeError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 422) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

function inferKind(url: string, contentType?: string): 'mp4' | 'hls' | 'download' {
  if (/\.m3u8(\?|$)/i.test(url) || /mpegurl/i.test(contentType ?? '')) return 'hls';
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(url) || /^video\//i.test(contentType ?? '')) return 'mp4';
  return 'download';
}

function extractTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.trim();
}

export function extractMediaLinksFromHtml(html: string, baseUrl: string): ScrapedCandidate[] {
  const seen = new Set<string>();
  const candidates: ScrapedCandidate[] = [];

  const pushUrl = (raw: string, label: string) => {
    const cleaned = raw.replace(/\\u002F/g, '/').replace(/\\\//g, '/').trim();
    if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('javascript:')) return;
    let resolved: string;
    try {
      resolved = new URL(cleaned, baseUrl).toString();
    } catch {
      return;
    }
    if (!/^https?:\/\//i.test(resolved)) return;
    if (seen.has(resolved)) return;
    seen.add(resolved);
    candidates.push({
      url: resolved,
      label,
      kind: inferKind(resolved),
    });
  };

  // <video src="..."> and <source src="...">
  for (const match of html.matchAll(/<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    pushUrl(match[1], 'Direct video stream');
  }

  // <meta property="og:video" content="...">
  for (const match of html.matchAll(/<meta\b[^>]*\bproperty=["']og:video(?::url)?["'][^>]*\bcontent=["']([^"']+)["'][^>]*>/gi)) {
    pushUrl(match[1], 'Embedded video');
  }

  // <a href="...mp4|mkv|webm|m3u8|avi">
  for (const match of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+\.(?:mp4|mkv|webm|m3u8|m4v|avi|mov)(?:\?[^"']*)?)["'][^>]*>/gi)) {
    pushUrl(match[1], 'Direct media link');
  }

  // JSON / inline script media URLs (e.g. dlink, downloadUrl, file, src)
  for (const match of html.matchAll(/["'](?:dlink|download_?url|stream_?url|contentUrl|file)["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+)["']/gi)) {
    pushUrl(match[1], 'Resolved download link');
  }

  // Fallback scan for explicit media URLs in scripts
  for (const match of html.matchAll(/https?:\/\/[^\s"'<>]+\.(?:mp4|m3u8|mkv|webm)(?:\?[^\s"'<>]*)?/gi)) {
    pushUrl(match[0], 'Extracted media URL');
  }

  return candidates;
}

export async function resolveScrapedMedia(
  rawUrl: string,
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
  checkPublicUrl: (url: URL) => Promise<void> = assertPublicUrl
): Promise<ScrapeResult> {
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    throw new ScrapeError('invalid_url', 'Invalid URL provided', 400);
  }

  await checkPublicUrl(target);

  let response: Response;
  try {
    response = await fetchImpl(target.toString(), {
      redirect: 'follow',
      headers: {
        ...BROWSER_HEADERS,
        Referer: target.origin,
      },
    });
  } catch {
    throw new ScrapeError('upstream_unavailable', 'Failed to reach target URL', 502);
  }

  if (!response.ok) {
    throw new ScrapeError(
      'upstream_error',
      `Upstream returned HTTP ${response.status}`,
      502
    );
  }

  const finalUrl = response.url || target.toString();
  const contentType = response.headers.get('content-type') ?? '';
  const lengthHeader = response.headers.get('content-length');
  const size = lengthHeader ? Number(lengthHeader) : undefined;

  if (/^(video|audio)\//i.test(contentType) || /mpegurl/i.test(contentType)) {
    return {
      sourceUrl: rawUrl,
      finalUrl,
      candidates: [
        {
          url: finalUrl,
          label: 'Direct media response',
          contentType,
          size: Number.isFinite(size) ? size : undefined,
          kind: inferKind(finalUrl, contentType),
        },
      ],
    };
  }

  if (/application\/json/i.test(contentType)) {
    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const candidates: ScrapedCandidate[] = [];
    if (data) {
      for (const key of ['dlink', 'downloadUrl', 'url', 'streamUrl']) {
        const val = data[key];
        if (typeof val === 'string' && /^https?:\/\//i.test(val)) {
          candidates.push({ url: val, label: `JSON ${key}`, kind: inferKind(val) });
        }
      }
    }
    if (candidates.length === 0) {
      throw new ScrapeError('no_media_links', 'JSON response contained no media links', 422);
    }
    return { sourceUrl: rawUrl, finalUrl, candidates };
  }

  if (!/text\/html|application\/xhtml/i.test(contentType)) {
    throw new ScrapeError(
      'non_html_response',
      `Unsupported non-HTML content type: ${contentType || 'unknown'}`,
      422
    );
  }

  const html = await response.text();
  const candidates = extractMediaLinksFromHtml(html, finalUrl);
  if (candidates.length === 0) {
    throw new ScrapeError(
      'no_media_links',
      'No playable or downloadable media links found on page',
      422
    );
  }

  return {
    sourceUrl: rawUrl,
    finalUrl,
    title: extractTitle(html),
    candidates,
  };
}
