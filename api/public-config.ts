import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getSupabaseAnonEnv,
  getSupabaseUrlEnv,
  isPublicAnonKeyValue,
  isValidSupabaseHttpUrl,
} from '../server-lib/admin-auth.js';
import {
  getDefaultPublicSettings,
  loadPublicPlatformSettingsWithStatus,
  type PublicPlatformSettings,
  type PublicPlatformSettingsLoadStatus,
} from '../server-lib/platform-settings.js';

export interface PublicConfigPayload {
  supabaseUrl: string;
  supabaseAnonKey: string;
  configured: boolean;
  missing?: Array<'SUPABASE_URL' | 'SUPABASE_ANON_KEY'>;
  publicSettings: PublicPlatformSettings;
  settingsStatus?: PublicPlatformSettingsLoadStatus;
}

export function buildPublicConfig(): PublicConfigPayload {
  try {
    const rawUrl = getSupabaseUrlEnv();
    const rawKey = getSupabaseAnonEnv();

    const validUrl = isValidSupabaseHttpUrl(rawUrl);
    const validKey = isPublicAnonKeyValue(rawKey);
    const configured = Boolean(validUrl && validKey);

    const missing: Array<'SUPABASE_URL' | 'SUPABASE_ANON_KEY'> = [];
    if (!validUrl) missing.push('SUPABASE_URL');
    if (!validKey) missing.push('SUPABASE_ANON_KEY');

    return configured
      ? {
          supabaseUrl: rawUrl,
          supabaseAnonKey: rawKey,
          configured: true,
          publicSettings: getDefaultPublicSettings(),
        }
      : {
          supabaseUrl: '',
          supabaseAnonKey: '',
          configured: false,
          missing,
          publicSettings: getDefaultPublicSettings(),
        };
  } catch {
    return {
      supabaseUrl: '',
      supabaseAnonKey: '',
      configured: false,
      missing: ['SUPABASE_URL', 'SUPABASE_ANON_KEY'],
      publicSettings: getDefaultPublicSettings(),
    };
  }
}

export async function buildPublicConfigWithSettings(): Promise<PublicConfigPayload> {
  const base = buildPublicConfig();
  try {
    const loaded = await loadPublicPlatformSettingsWithStatus();
    return {
      ...base,
      publicSettings: loaded.settings,
      settingsStatus: loaded.status,
    };
  } catch {
    return {
      ...base,
      publicSettings: {
        ...base.publicSettings,
        registrationEnabled: false,
      },
      settingsStatus: 'query_error',
    };
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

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

  const payload = await buildPublicConfigWithSettings();
  res.end(JSON.stringify(payload));
}
