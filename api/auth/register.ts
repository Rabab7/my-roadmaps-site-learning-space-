import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  JsonBodyError,
  createAnonServerClient,
  readJsonBody,
  sendJson,
} from '../../server-lib/admin-auth.js';
import { loadPublicPlatformSettingsWithStatus } from '../../server-lib/platform-settings.js';

interface RegisterRequestBody {
  email?: unknown;
  password?: unknown;
  fullName?: unknown;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STRICT_HOST_HEADER_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/;

export function normalizeConfiguredHostEntry(
  raw: string | undefined,
  options: { isProduction?: boolean } = {},
): { host: string; protocol: 'http' | 'https'; origin: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/[\s*?#@\\<>'"]/.test(trimmed)) return null;

  // Reject any non-HTTP(S) scheme explicitly (e.g. ftp://, javascript:, data:, ws://)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    // Only allow host:port (like localhost:3000), not schemes like javascript:alert(1)
    if (!/^[a-z0-9.-]+:\d{1,5}$/i.test(trimmed)) {
      return null;
    }
  }

  const hasProtocol = /^https?:\/\//i.test(trimmed);
  try {
    const parsed = new URL(hasProtocol ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    if (parsed.username || parsed.password) return null;
    if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) return null;

    const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
    const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

    if (parsed.protocol === 'http:' && (isProduction || !isLocalhost)) {
      return null;
    }

    // Reject unexpected ports on production/non-localhost origins (URL normalizes default :443 to '')
    if (parsed.port !== '' && (isProduction || !isLocalhost)) {
      return null;
    }

    const normalizedHost = parsed.host.toLowerCase();
    const protocol = parsed.protocol === 'http:' ? 'http' : 'https';
    return {
      host: normalizedHost,
      protocol,
      origin: `${protocol}://${normalizedHost}`,
    };
  } catch {
    return null;
  }
}

export function getAllowedRedirectOriginMap(
  env: NodeJS.ProcessEnv = process.env,
): Map<string, string> {
  const allowed = new Map<string, string>();
  const isProduction = env.NODE_ENV === 'production';
  const candidates = [
    env.PUBLIC_APP_URL,
    env.VERCEL_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ];
  for (const raw of candidates) {
    const normalized = normalizeConfiguredHostEntry(raw, { isProduction });
    if (normalized) {
      allowed.set(normalized.host, normalized.origin);
    }
  }
  return allowed;
}

export function buildSafeEmailRedirectTo(
  req: Pick<IncomingMessage, 'headers'>,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const rawForwarded =
    typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : '';
  const rawHostHeader = typeof req.headers.host === 'string' ? req.headers.host : '';
  const rawHost = rawForwarded || rawHostHeader;
  const incomingHost = rawHost.split(',')[0].trim().toLowerCase();
  if (!incomingHost || !STRICT_HOST_HEADER_RE.test(incomingHost)) return undefined;

  // Validate exact incoming host against explicitly configured env origins
  const allowedOrigins = getAllowedRedirectOriginMap(env);
  const canonicalOrigin = allowedOrigins.get(incomingHost);
  if (canonicalOrigin) {
    return `${canonicalOrigin}/login`;
  }

  // Allow localhost / 127.0.0.1 ONLY in non-production development mode
  const isDevelopment = env.NODE_ENV !== 'production';
  if (isDevelopment) {
    try {
      const parsed = new URL(`http://${incomingHost}`);
      if (
        !parsed.username &&
        !parsed.password &&
        parsed.pathname === '/' &&
        !parsed.search &&
        !parsed.hash &&
        parsed.host.toLowerCase() === incomingHost &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        const rawProto =
          typeof req.headers['x-forwarded-proto'] === 'string'
            ? req.headers['x-forwarded-proto']
            : '';
        const proto = rawProto.split(',')[0].trim().toLowerCase() === 'https' ? 'https' : 'http';
        return `${proto}://${parsed.host.toLowerCase()}/login`;
      }
    } catch {
      return undefined;
    }
  }

  // Host is not in exact approved list -> omit emailRedirectTo so Supabase uses its configured Site URL
  return undefined;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const anonClient = createAnonServerClient();
  if (!anonClient) {
    sendJson(res, 503, {
      error: 'Authentication is temporarily unavailable because Supabase server configuration is not set yet.',
    });
    return;
  }

  let body: RegisterRequestBody | null = null;
  try {
    body = await readJsonBody<RegisterRequestBody>(req, 16384);
  } catch (err) {
    if (err instanceof JsonBodyError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (fullName.length < 2 || fullName.length > 120) {
    sendJson(res, 400, { error: 'Please enter your full name (2 to 120 characters).' });
    return;
  }
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    sendJson(res, 400, { error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    sendJson(res, 400, { error: 'Password must be between 6 and 128 characters.' });
    return;
  }

  // Server-enforced registration toggle check:
  // - table_missing / service_role_missing: preserve pre-migration fallback
  // - query_error: fail closed with 503 (never fall back to registrationEnabled=true)
  // - ok & registrationEnabled=false: deny with 403 REGISTRATION_DISABLED
  const settingsResult = await loadPublicPlatformSettingsWithStatus();
  if (settingsResult.status === 'query_error') {
    sendJson(res, 503, {
      error: 'Registration availability cannot be verified right now. Please try again shortly.',
    });
    return;
  }
  if (settingsResult.status === 'ok' && !settingsResult.settings.registrationEnabled) {
    sendJson(res, 403, {
      code: 'REGISTRATION_DISABLED',
      error: 'New student registration is currently closed by the platform administrator.',
    });
    return;
  }

  try {
    const emailRedirectTo = buildSafeEmailRedirectTo(req);
    const { data, error } = await anonClient.auth.signUp({
      email,
      password,
      options: {
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
        data: { full_name: fullName },
      },
    });

    if (error) {
      sendJson(res, 400, { error: error.message || 'Unable to create student account.' });
      return;
    }

    sendJson(res, 200, {
      needsConfirmation: !data.session,
      session: data.session
        ? {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          }
        : null,
      user: data.user
        ? {
            id: data.user.id,
            email: data.user.email || email,
          }
        : null,
    });
  } catch {
    sendJson(res, 500, { error: 'Unable to complete registration right now.' });
  }
}
