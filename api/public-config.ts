import type { IncomingMessage, ServerResponse } from 'node:http';

export interface PublicConfigPayload {
  supabaseUrl: string;
  supabaseAnonKey: string;
  configured: boolean;
}

function isValidSupabaseUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function isPublicAnonKey(value: string): boolean {
  if (!value) return false;
  // Never serve secret keys accidentally placed in public key slots
  if (value.startsWith('sb_secret_')) return false;
  return true;
}

export function buildPublicConfig(): PublicConfigPayload {
  try {
    const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const rawKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    const validUrl = isValidSupabaseUrl(rawUrl);
    const validKey = isPublicAnonKey(rawKey);
    const configured = Boolean(validUrl && validKey);

    return {
      supabaseUrl: configured ? rawUrl : '',
      supabaseAnonKey: configured ? rawKey : '',
      configured,
    };
  } catch {
    return {
      supabaseUrl: '',
      supabaseAnonKey: '',
      configured: false,
    };
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  res.statusCode = 200;
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  res.end(JSON.stringify(buildPublicConfig()));
}
