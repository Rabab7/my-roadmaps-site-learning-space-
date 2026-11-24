import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createServiceRoleClient,
  isMissingRelationOrColumnError,
} from './admin-auth.js';

export type PlatformSettingKey =
  | 'registration_enabled'
  | 'announcement_banner'
  | 'maintenance_mode'
  | 'guest_preview_mode';

export interface AnnouncementBannerSetting {
  enabled: boolean;
  message: string;
  variant: 'info' | 'warning';
}

export interface MaintenanceModeSetting {
  enabled: boolean;
  message: string;
}

export interface GuestPreviewModeSetting {
  enabled: boolean;
  freeLessonsPerTrack: number;
}

export interface PublicPlatformSettings {
  registrationEnabled: boolean;
  announcementBanner: AnnouncementBannerSetting;
  maintenanceMode: MaintenanceModeSetting;
  guestPreviewMode: GuestPreviewModeSetting;
  source: 'database' | 'default';
}

export interface AdminSettingRecord {
  key: PlatformSettingKey;
  value: unknown;
  description: string;
  isPublic: boolean;
  updatedAt: string | null;
  source: 'database' | 'default';
}

export interface SettingCatalogEntry {
  key: PlatformSettingKey;
  defaultValue: unknown;
  description: string;
  isPublic: boolean;
}

export const PLATFORM_SETTINGS_CATALOG: ReadonlyArray<SettingCatalogEntry> = [
  {
    key: 'registration_enabled',
    defaultValue: true,
    description:
      'Controls whether new student signups are accepted on /register and /api/auth/register.',
    isPublic: true,
  },
  {
    key: 'announcement_banner',
    defaultValue: { enabled: false, message: '', variant: 'info' } satisfies AnnouncementBannerSetting,
    description: 'Optional workspace-wide announcement banner displayed to students and guests.',
    isPublic: true,
  },
  {
    key: 'maintenance_mode',
    defaultValue: { enabled: false, message: '' } satisfies MaintenanceModeSetting,
    description: 'Non-blocking maintenance notice shown in the learning workspace.',
    isPublic: true,
  },
  {
    key: 'guest_preview_mode',
    defaultValue: { enabled: true, freeLessonsPerTrack: 1 } satisfies GuestPreviewModeSetting,
    description: 'Controls unauthenticated guest preview availability across official learning tracks.',
    isPublic: true,
  },
];

const APPROVED_KEYS_SET = new Set<string>(PLATFORM_SETTINGS_CATALOG.map((c) => c.key));

export function isApprovedPlatformSettingKey(key: string): key is PlatformSettingKey {
  return APPROVED_KEYS_SET.has(key);
}

export function getPlatformSettingCatalogEntry(
  key: PlatformSettingKey,
): SettingCatalogEntry | undefined {
  return PLATFORM_SETTINGS_CATALOG.find((entry) => entry.key === key);
}

export function getDefaultPublicSettings(): PublicPlatformSettings {
  return {
    registrationEnabled: true,
    announcementBanner: { enabled: false, message: '', variant: 'info' },
    maintenanceMode: { enabled: false, message: '' },
    guestPreviewMode: { enabled: true, freeLessonsPerTrack: 1 },
    source: 'default',
  };
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function normalizeAnnouncementBanner(raw: unknown): AnnouncementBannerSetting {
  if (!raw || typeof raw !== 'object') {
    return { enabled: false, message: '', variant: 'info' };
  }
  const obj = raw as Record<string, unknown>;
  const message = cleanText(obj['message'], 280);
  const variant = obj['variant'] === 'warning' ? 'warning' : 'info';
  return {
    enabled: Boolean(obj['enabled']) && message.length > 0,
    message,
    variant,
  };
}

function normalizeMaintenanceMode(raw: unknown): MaintenanceModeSetting {
  if (!raw || typeof raw !== 'object') {
    return { enabled: false, message: '' };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: Boolean(obj['enabled']),
    message: cleanText(obj['message'], 280),
  };
}

function normalizeGuestPreviewMode(raw: unknown): GuestPreviewModeSetting {
  if (!raw || typeof raw !== 'object') {
    return { enabled: true, freeLessonsPerTrack: 1 };
  }
  const obj = raw as Record<string, unknown>;
  const enabled = obj['enabled'] !== false;
  const rawCount = Number(obj['freeLessonsPerTrack']);
  const count = Number.isInteger(rawCount)
    ? Math.max(0, Math.min(3, rawCount))
    : 1;
  return {
    enabled,
    freeLessonsPerTrack: enabled ? Math.max(1, count) : 0,
  };
}

export function validatePlatformSettingUpdate(
  key: PlatformSettingKey,
  rawValue: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (key === 'registration_enabled') {
    if (typeof rawValue !== 'boolean') {
      return { ok: false, error: 'registration_enabled must be a boolean.' };
    }
    return { ok: true, value: rawValue };
  }

  if (key === 'announcement_banner') {
    if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
      return { ok: false, error: 'announcement_banner must be a JSON object.' };
    }
    const obj = rawValue as Record<string, unknown>;
    if (typeof obj['enabled'] !== 'boolean') {
      return { ok: false, error: 'announcement_banner.enabled must be a boolean.' };
    }
    const variant = obj['variant'] === undefined ? 'info' : obj['variant'];
    if (variant !== 'info' && variant !== 'warning') {
      return { ok: false, error: 'announcement_banner.variant must be "info" or "warning".' };
    }
    const message = cleanText(obj['message'] ?? '', 280);
    if (obj['enabled'] && !message) {
      return { ok: false, error: 'Announcement message is required when banner is enabled.' };
    }
    return {
      ok: true,
      value: {
        enabled: obj['enabled'],
        message,
        variant,
      } satisfies AnnouncementBannerSetting,
    };
  }

  if (key === 'maintenance_mode') {
    if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
      return { ok: false, error: 'maintenance_mode must be a JSON object.' };
    }
    const obj = rawValue as Record<string, unknown>;
    if (typeof obj['enabled'] !== 'boolean') {
      return { ok: false, error: 'maintenance_mode.enabled must be a boolean.' };
    }
    const message = cleanText(obj['message'] ?? '', 280);
    return {
      ok: true,
      value: {
        enabled: obj['enabled'],
        message,
      } satisfies MaintenanceModeSetting,
    };
  }

  if (key === 'guest_preview_mode') {
    if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
      return { ok: false, error: 'guest_preview_mode must be a JSON object.' };
    }
    const obj = rawValue as Record<string, unknown>;
    if (typeof obj['enabled'] !== 'boolean') {
      return { ok: false, error: 'guest_preview_mode.enabled must be a boolean.' };
    }
    const count = Number(obj['freeLessonsPerTrack']);
    if (!Number.isInteger(count) || count < 0 || count > 3) {
      return {
        ok: false,
        error: 'guest_preview_mode.freeLessonsPerTrack must be an integer between 0 and 3.',
      };
    }
    return {
      ok: true,
      value: {
        enabled: obj['enabled'],
        freeLessonsPerTrack: obj['enabled'] ? Math.max(1, count) : 0,
      } satisfies GuestPreviewModeSetting,
    };
  }

  return { ok: false, error: 'Unsupported setting key.' };
}

export type PublicPlatformSettingsLoadStatus =
  | 'ok'
  | 'table_missing'
  | 'service_role_missing'
  | 'query_error';

export interface PublicPlatformSettingsLoadResult {
  status: PublicPlatformSettingsLoadStatus;
  settings: PublicPlatformSettings;
}

export async function loadPublicPlatformSettingsWithStatus(
  existingAdminClient?: SupabaseClient | null,
): Promise<PublicPlatformSettingsLoadResult> {
  const defaults = getDefaultPublicSettings();
  const supabaseAdmin = existingAdminClient ?? createServiceRoleClient();
  if (!supabaseAdmin) {
    return {
      status: 'service_role_missing',
      settings: defaults,
    };
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('platform_settings')
      .select('key, value, is_public')
      .eq('is_public', true)
      .in(
        'key',
        PLATFORM_SETTINGS_CATALOG.map((c) => c.key),
      );

    if (error) {
      if (isMissingRelationOrColumnError(error)) {
        return {
          status: 'table_missing',
          settings: defaults,
        };
      }
      return {
        status: 'query_error',
        settings: {
          ...defaults,
          registrationEnabled: false,
        },
      };
    }

    if (!data) {
      return {
        status: 'query_error',
        settings: {
          ...defaults,
          registrationEnabled: false,
        },
      };
    }

    const result: PublicPlatformSettings = { ...defaults, source: 'database' };
    let hasRegistrationRow = false;

    for (const row of data) {
      const k = String(row.key);
      if (k === 'registration_enabled') {
        hasRegistrationRow = true;
        // Fail closed unless explicitly boolean true
        result.registrationEnabled = row.value === true;
      } else if (k === 'announcement_banner') {
        result.announcementBanner = normalizeAnnouncementBanner(row.value);
      } else if (k === 'maintenance_mode') {
        result.maintenanceMode = normalizeMaintenanceMode(row.value);
      } else if (k === 'guest_preview_mode') {
        result.guestPreviewMode = normalizeGuestPreviewMode(row.value);
      }
    }

    if (!hasRegistrationRow) {
      // Table exists, but required registration_enabled row is missing/private -> fail closed
      result.registrationEnabled = false;
    }

    return {
      status: 'ok',
      settings: result,
    };
  } catch {
    return {
      status: 'query_error',
      settings: {
        ...defaults,
        registrationEnabled: false,
      },
    };
  }
}

export async function loadPublicPlatformSettings(
  existingAdminClient?: SupabaseClient | null,
): Promise<PublicPlatformSettings> {
  const res = await loadPublicPlatformSettingsWithStatus(existingAdminClient);
  return res.settings;
}

export async function loadAllAdminSettings(supabaseAdmin: SupabaseClient): Promise<{
  tableReady: boolean;
  settings: AdminSettingRecord[];
}> {
  const defaultsList: AdminSettingRecord[] = PLATFORM_SETTINGS_CATALOG.map((item) => ({
    key: item.key,
    value: item.defaultValue,
    description: item.description,
    isPublic: item.isPublic,
    updatedAt: null,
    source: 'default',
  }));

  try {
    const { data, error } = await supabaseAdmin
      .from('platform_settings')
      .select('key, value, description, is_public, updated_at')
      .in(
        'key',
        PLATFORM_SETTINGS_CATALOG.map((c) => c.key),
      );

    if (error) {
      if (isMissingRelationOrColumnError(error)) {
        return { tableReady: false, settings: defaultsList };
      }
      return { tableReady: false, settings: defaultsList };
    }

    const byKey = new Map<string, Record<string, unknown>>();
    (data || []).forEach((row) => {
      byKey.set(String(row.key), row as Record<string, unknown>);
    });

    const merged = PLATFORM_SETTINGS_CATALOG.map((entry): AdminSettingRecord => {
      const dbRow = byKey.get(entry.key);
      if (!dbRow) {
        return {
          key: entry.key,
          value: entry.defaultValue,
          description: entry.description,
          isPublic: entry.isPublic,
          updatedAt: null,
          source: 'default',
        };
      }
      let value = dbRow['value'];
      if (entry.key === 'registration_enabled') {
        value = typeof value === 'boolean' ? value : false;
      } else if (entry.key === 'announcement_banner') {
        value = normalizeAnnouncementBanner(value);
      } else if (entry.key === 'maintenance_mode') {
        value = normalizeMaintenanceMode(value);
      } else if (entry.key === 'guest_preview_mode') {
        value = normalizeGuestPreviewMode(value);
      }
      return {
        key: entry.key,
        value,
        description: String(dbRow['description'] || entry.description),
        isPublic: Boolean(dbRow['is_public']),
        updatedAt: dbRow['updated_at'] ? String(dbRow['updated_at']) : null,
        source: 'database',
      };
    });

    return { tableReady: true, settings: merged };
  } catch {
    return { tableReady: false, settings: defaultsList };
  }
}
