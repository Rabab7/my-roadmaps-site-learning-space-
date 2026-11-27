import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PublicCurriculumResponse } from '../src/app/core/models/curriculum.models.js';
import {
  computeCurriculumEtag,
  getOfficialCurriculum,
  type CurriculumSnapshot,
} from '../server-lib/curriculum-store.js';

export interface PublicCurriculumHandlerDeps {
  loadCurriculum?: () => Promise<CurriculumSnapshot>;
}

function headerMatchesEtag(ifNoneMatchHeader: string | string[] | undefined, etag: string): boolean {
  if (!ifNoneMatchHeader || !etag) return false;
  const raw = Array.isArray(ifNoneMatchHeader) ? ifNoneMatchHeader.join(',') : ifNoneMatchHeader;
  const candidates = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (candidates.includes('*')) return true;
  const normalizeWeak = (tag: string) => tag.replace(/^W\//i, '').trim();
  const targetNormalized = normalizeWeak(etag);
  return candidates.some((candidate) => candidate === etag || normalizeWeak(candidate) === targetNormalized);
}

export async function handlePublicCurriculumRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: PublicCurriculumHandlerDeps = {},
): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const freshParam = (parsedUrl.searchParams.get('fresh') || '').trim().toLowerCase();
  const bypassCache = freshParam === '1' || freshParam === 'true';

  const loadCurriculumFn =
    deps.loadCurriculum ?? (() => getOfficialCurriculum({ bypassCache }));
  const snapshot = await loadCurriculumFn();
  const version = typeof snapshot.version === 'number' ? snapshot.version : 0;
  const etag =
    snapshot.etag ||
    computeCurriculumEtag({
      version,
      source: snapshot.source,
      subjects: snapshot.subjects,
      milestones: snapshot.milestones,
    });

  res.setHeader('ETag', etag);
  res.setHeader(
    'Cache-Control',
    bypassCache ? 'no-store' : 'public, max-age=15, s-maxage=15, must-revalidate',
  );
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (headerMatchesEtag(req.headers['if-none-match'], etag)) {
    res.statusCode = 304;
    res.end();
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const body: PublicCurriculumResponse = {
    version,
    etag,
    source: snapshot.source,
    publishedAt: snapshot.publishedAt ?? null,
    subjects: [...snapshot.subjects],
    milestones: [...snapshot.milestones],
    categoryOrder: [...snapshot.categoryOrder],
  };

  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handlePublicCurriculumRequest(req, res);
}
