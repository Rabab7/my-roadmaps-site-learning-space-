import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  JsonBodyError,
  getSupabaseAnonEnv,
  getSupabaseUrlEnv,
  isMissingRelationOrColumnError,
  isPublicAnonKeyValue,
  isValidSupabaseHttpUrl,
  readJsonBody,
  recordAdminAuditLog,
  sendJson,
  verifySuperAdmin,
} from '../../server-lib/admin-auth.js';
import {
  getPlatformSettingCatalogEntry,
  isApprovedPlatformSettingKey,
  loadAllAdminSettings,
  validatePlatformSettingUpdate,
} from '../../server-lib/platform-settings.js';

interface PatchSettingBody {
  key?: unknown;
  value?: unknown;
}

async function runInfrastructureDiagnostics(supabaseAdmin: SupabaseClient) {
  const checkedAt = new Date().toISOString();

  const supabaseUrlConfigured = isValidSupabaseHttpUrl(getSupabaseUrlEnv());
  const supabaseAnonKeyConfigured = isPublicAnonKeyValue(getSupabaseAnonEnv());
  const serviceRoleKeyConfigured = Boolean((process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim());

  const [
    adminsProbe,
    customRoadmapsProbe,
    profilesAvatarProbe,
    progressLastStudiedProbe,
    settingsProbe,
    auditLogsProbe,
    progressCasProbe,
    customRoadmapsTombstoneProbe,
    curriculumTracksProbe,
    curriculumReleasesProbe,
    bucketsProbe,
  ] = await Promise.all([
    supabaseAdmin.from('platform_admins').select('user_id', { count: 'exact', head: true }),
    supabaseAdmin.from('custom_roadmaps').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('profiles').select('avatar_path').limit(1),
    supabaseAdmin.from('user_progress').select('last_lesson_id').limit(1),
    supabaseAdmin.from('platform_settings').select('key', { count: 'exact', head: true }),
    supabaseAdmin.from('admin_audit_logs').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('user_progress').select('sync_version, tombstones').limit(1),
    supabaseAdmin.from('custom_roadmaps').select('sync_version, deleted_at').limit(1),
    supabaseAdmin.from('curriculum_tracks').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('curriculum_releases').select('version', { count: 'exact', head: true }),
    supabaseAdmin.storage.listBuckets(),
  ]);

  const databaseConnected = !adminsProbe.error;
  const platformAdminsCount = !adminsProbe.error ? (adminsProbe.count ?? null) : null;

  const migration001Ready = !customRoadmapsProbe.error;
  const migration002ProfilesReady = !profilesAvatarProbe.error;
  const migration002ProgressReady = !progressLastStudiedProbe.error;
  const migration003SettingsReady = !settingsProbe.error;
  const migration003AuditLogsReady = !auditLogsProbe.error;
  const migration005ProgressCasReady = !progressCasProbe.error;
  const migration005CustomRoadmapsTombstoneReady = !customRoadmapsTombstoneProbe.error;
  const migration006CurriculumTablesReady =
    !curriculumTracksProbe.error && !curriculumReleasesProbe.error;

  let avatarsBucketExists = false;
  let avatarsBucketPrivate: boolean | null = null;
  if (!bucketsProbe.error && Array.isArray(bucketsProbe.data)) {
    const avatarsBucket = bucketsProbe.data.find(
      (b) => b.id === 'avatars' || b.name === 'avatars',
    );
    if (avatarsBucket) {
      avatarsBucketExists = true;
      avatarsBucketPrivate = avatarsBucket.public === false;
    }
  }

  return {
    checkedAt,
    environment: {
      supabaseUrlConfigured,
      supabaseAnonKeyConfigured,
      serviceRoleKeyConfigured,
    },
    database: {
      connected: databaseConnected,
      platformAdminsCount,
      migration001Ready,
      migration002ProfilesReady,
      migration002ProgressReady,
      migration003SettingsReady,
      migration003AuditLogsReady,
      migration005ProgressCasReady,
      migration005CustomRoadmapsTombstoneReady,
      migration006CurriculumTablesReady,
    },
    storage: {
      bucketCheckSucceeded: !bucketsProbe.error,
      avatarsBucketExists,
      avatarsBucketPrivate,
    },
  };
}

export interface AdminSettingsHandlerDeps {
  verifyAdmin?: typeof verifySuperAdmin;
}

export async function handleAdminSettingsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: AdminSettingsHandlerDeps = {},
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, PATCH');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const verifyFn = deps.verifyAdmin ?? verifySuperAdmin;
  const ctx = await verifyFn(req, res);
  if (!ctx) return;

  const { supabaseAdmin, user } = ctx;

  if (req.method === 'GET') {
    try {
      const [diagnostics, loaded] = await Promise.all([
        runInfrastructureDiagnostics(supabaseAdmin),
        loadAllAdminSettings(supabaseAdmin),
      ]);

      sendJson(res, 200, {
        diagnostics,
        settingsTableReady: loaded.tableReady,
        settings: loaded.settings,
      });
    } catch {
      sendJson(res, 500, { error: 'Failed to inspect server settings and diagnostics.' });
    }
    return;
  }

  // PATCH: validate approved setting key + payload, persist, and write audit log
  let body: PatchSettingBody | null = null;
  try {
    body = await readJsonBody<PatchSettingBody>(req, 16384);
  } catch (err) {
    if (err instanceof JsonBodyError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const rawKey = typeof body?.key === 'string' ? body.key.trim() : '';
  if (!rawKey || !isApprovedPlatformSettingKey(rawKey)) {
    sendJson(res, 400, { error: 'Unknown or unsupported platform setting key.' });
    return;
  }

  const catalogEntry = getPlatformSettingCatalogEntry(rawKey);
  if (!catalogEntry) {
    sendJson(res, 400, { error: 'Unknown or unsupported platform setting key.' });
    return;
  }

  const validation = validatePlatformSettingUpdate(rawKey, body?.value);
  if (!validation.ok) {
    sendJson(res, 400, { error: validation.error });
    return;
  }

  try {
    const { data: existingRow, error: readErr } = await supabaseAdmin
      .from('platform_settings')
      .select('key, value')
      .eq('key', rawKey)
      .maybeSingle();

    if (readErr) {
      if (isMissingRelationOrColumnError(readErr)) {
        sendJson(res, 503, {
          code: 'MIGRATION_003_REQUIRED',
          error:
            'public.platform_settings does not exist yet. Apply Migration 003 before persisting settings.',
        });
        return;
      }
      sendJson(res, 500, { error: 'Failed to inspect current platform setting.' });
      return;
    }

    const { data: savedRow, error: upsertErr } = await supabaseAdmin
      .from('platform_settings')
      .upsert(
        {
          key: rawKey,
          value: validation.value,
          description: catalogEntry.description,
          is_public: catalogEntry.isPublic,
          updated_by: user.id,
        },
        { onConflict: 'key' },
      )
      .select('key, value, description, is_public, updated_at')
      .single();

    if (upsertErr || !savedRow) {
      if (isMissingRelationOrColumnError(upsertErr)) {
        sendJson(res, 503, {
          code: 'MIGRATION_003_REQUIRED',
          error:
            'public.platform_settings does not exist yet. Apply Migration 003 before persisting settings.',
        });
        return;
      }
      sendJson(res, 500, { error: 'Failed to save platform setting.' });
      return;
    }

    const auditResult = await recordAdminAuditLog(supabaseAdmin, {
      adminUserId: user.id,
      action: `settings.${rawKey}.updated`,
      targetType: 'platform_settings',
      targetId: rawKey,
      metadata: {
        previousValue: existingRow?.value ?? null,
        newValue: savedRow.value,
      },
    });

    sendJson(res, 200, {
      ok: true,
      setting: {
        key: String(savedRow.key),
        value: savedRow.value,
        description: String(savedRow.description || ''),
        isPublic: Boolean(savedRow.is_public),
        updatedAt: savedRow.updated_at ? String(savedRow.updated_at) : null,
        source: 'database',
      },
      auditLogged: auditResult.logged,
    });
  } catch {
    sendJson(res, 500, { error: 'Unable to update platform setting.' });
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleAdminSettingsRequest(req, res);
}
