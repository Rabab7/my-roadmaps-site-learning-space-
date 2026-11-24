import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export interface VerifiedAdminContext {
  user: User;
  supabaseAdmin: SupabaseClient;
}

export function getSupabaseUrlEnv(): string {
  return (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
}

export function isValidSupabaseHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function getSupabaseAnonEnv(): string {
  return (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ''
  ).trim();
}

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as { role?: unknown };
    return typeof parsed?.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

export function isPublicAnonKeyValue(value: string): boolean {
  if (!value) return false;
  if (value.startsWith('sb_secret_')) return false;
  if (decodeJwtRole(value) === 'service_role') return false;
  return true;
}

export function getSupabaseServerCredentials(): { url: string; serviceRoleKey: string } | null {
  const url = getSupabaseUrlEnv();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!isValidSupabaseHttpUrl(url) || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export function getSupabaseAnonCredentials(): { url: string; anonKey: string } | null {
  const url = getSupabaseUrlEnv();
  const anonKey = getSupabaseAnonEnv();
  if (!isValidSupabaseHttpUrl(url) || !isPublicAnonKeyValue(anonKey)) return null;
  return { url, anonKey };
}

export function createServiceRoleClient(): SupabaseClient | null {
  const creds = getSupabaseServerCredentials();
  if (!creds) return null;

  return createClient(creds.url, creds.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createAnonServerClient(): SupabaseClient | null {
  const creds = getSupabaseAnonCredentials();
  if (!creds) return null;

  return createClient(creds.url, creds.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function isMissingRelationOrColumnError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the')
  );
}

const SENSITIVE_META_KEY_RE = /(password|token|secret|service_role|authorization|apikey|api_key|cookie)/i;

function sanitizeAuditMetadata(value: unknown, depth = 0): unknown {
  if (depth > 3) return '[truncated]';
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return value.slice(0, 500);
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_META_KEY_RE.test(k)) continue;
      out[k.slice(0, 64)] = sanitizeAuditMetadata(v, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 200);
}

export async function recordAdminAuditLog(
  supabaseAdmin: SupabaseClient,
  entry: {
    adminUserId: string;
    action: string;
    targetType: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ logged: boolean; tableMissing: boolean }> {
  try {
    const sanitizedMeta = (sanitizeAuditMetadata(entry.metadata || {}) || {}) as Record<
      string,
      unknown
    >;
    const { error } = await supabaseAdmin.from('admin_audit_logs').insert({
      admin_user_id: entry.adminUserId,
      action: entry.action.trim().slice(0, 100),
      target_type: entry.targetType.trim().slice(0, 64),
      target_id: (entry.targetId || '').trim().slice(0, 128),
      metadata: sanitizedMeta,
    });
    if (error) {
      return {
        logged: false,
        tableMissing: isMissingRelationOrColumnError(error),
      };
    }
    return { logged: true, tableMissing: false };
  } catch {
    return { logged: false, tableMissing: false };
  }
}

export function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (statusCode === 413 && !res.headersSent) {
    res.setHeader('Connection', 'close');
  }
  res.end(JSON.stringify(body));
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const raw = req.headers.authorization;
  if (!raw || typeof raw !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}

export class JsonBodyError extends Error {
  constructor(
    public readonly statusCode: 400 | 413,
    message: string,
  ) {
    super(message);
    this.name = 'JsonBodyError';
  }
}

export async function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage,
  maxBytes = 65536,
): Promise<T | null> {
  const maybeExpressReq = req as IncomingMessage & { body?: unknown };
  if (maybeExpressReq.body !== undefined) {
    if (
      maybeExpressReq.body === null ||
      typeof maybeExpressReq.body !== 'object' ||
      Array.isArray(maybeExpressReq.body)
    ) {
      throw new JsonBodyError(400, 'Request body must be a JSON object.');
    }
    const serializedBytes = Buffer.byteLength(JSON.stringify(maybeExpressReq.body), 'utf8');
    if (serializedBytes > maxBytes) {
      throw new JsonBodyError(413, 'Request payload too large.');
    }
    return maybeExpressReq.body as T;
  }

  const rawContentLength = req.headers['content-length'];
  if (typeof rawContentLength === 'string' && rawContentLength.trim()) {
    const declaredBytes = Number(rawContentLength.trim());
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      req.pause();
      throw new JsonBodyError(413, 'Request payload too large.');
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const cleanup = (): void => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
    };

    const onData = (chunk: Buffer): void => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        chunks.length = 0;
        cleanup();
        // Pause incoming stream without destroying the socket so the caller can flush JSON 413 cleanly
        req.pause();
        reject(new JsonBodyError(413, 'Request payload too large.'));
        return;
      }
      chunks.push(chunk);
    };

    const onEnd = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!chunks.length) {
        resolve(null);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      chunks.length = 0;
      if (!raw) {
        resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new JsonBodyError(400, 'Request body must be a JSON object.'));
          return;
        }
        resolve(parsed as T);
      } catch {
        reject(new JsonBodyError(400, 'Malformed JSON request body.'));
      }
    };

    const onError = (): void => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanup();
      reject(new JsonBodyError(400, 'Unable to read request body.'));
    };

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}

export async function getAdminIdsSet(supabaseAdmin: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin.from('platform_admins').select('user_id');
  if (error || !data) return new Set<string>();
  return new Set(data.map((row) => String(row.user_id)));
}

/**
 * Verifies the caller's Supabase JWT using the server-only service_role client,
 * then checks membership in the protected public.platform_admins registry.
 */
export async function verifySuperAdmin(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<VerifiedAdminContext | null> {
  const supabaseAdmin = createServiceRoleClient();
  if (!supabaseAdmin) {
    sendJson(res, 503, {
      error: 'Server admin configuration is incomplete. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
    });
    return null;
  }

  const token = extractBearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: 'Authentication required.' });
    return null;
  }

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  if (userError || !userData?.user) {
    sendJson(res, 401, { error: 'Invalid or expired session.' });
    return null;
  }

  const user = userData.user;
  const { data: adminRow, error: adminError } = await supabaseAdmin
    .from('platform_admins')
    .select('singleton, user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError) {
    sendJson(res, 500, { error: 'Failed to verify administrator registry.' });
    return null;
  }

  if (!adminRow) {
    sendJson(res, 403, { error: 'Access denied. Super Admin authorization required.' });
    return null;
  }

  return { user, supabaseAdmin };
}
