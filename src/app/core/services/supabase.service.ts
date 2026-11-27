import { Injectable, signal } from '@angular/core';
import { createClient, type AuthChangeEvent, type SupabaseClient, type User } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import type {
  AnnouncementBannerConfig,
  CloudSyncStatus,
  CustomResource,
  CustomTrackRoadmap,
  DashboardCustomTrack,
  GuestPreviewModeConfig,
  LastStudiedEntry,
  LearningTrackerState,
  LevelItem,
  MaintenanceModeConfig,
  ProgressTombstones,
  PublicPlatformSettings,
  ResourceCategory,
  ResourceLanguage,
  StudentProfile,
  SubjectId,
  ThemeMode,
} from '../models/curriculum.models';

export interface CloudProgressPayload {
  lessons: Record<string, boolean>;
  resources: Record<string, boolean>;
  exercises: Record<string, boolean>;
  checklists: Record<string, boolean>;
  customResources: Record<string, CustomResource[]>;
  customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>>;
  customTracks: DashboardCustomTrack[];
  customRoadmapsLoaded: boolean;
  lastStudied?: LastStudiedEntry | null;
  theme: ThemeMode;
  syncVersion?: number;
  tombstones?: ProgressTombstones;
}

export interface CasProgressSyncResult {
  ok: boolean;
  conflict: boolean;
  idempotent?: boolean;
  newVersion?: number;
  serverVersion?: number;
  serverRow?: CloudProgressPayload | null;
  permanentError?: boolean;
  transientError?: boolean;
  errorMessage?: string;
  fallbackUsed?: boolean;
}

type PublicPlatformSettingsStatus =
  | 'ok'
  | 'table_missing'
  | 'service_role_missing'
  | 'query_error';

interface PublicConfigResponse {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  configured?: boolean;
  missing?: string[];
  publicSettings?: PublicPlatformSettings;
  settingsStatus?: PublicPlatformSettingsStatus;
}

export function createEmptyTombstones(): ProgressTombstones {
  return {
    lessons: {},
    resources: {},
    exercises: {},
    checklists: {},
    customResources: {},
  };
}

export function normalizeProgressTombstones(raw: unknown): ProgressTombstones {
  const empty = createEmptyTombstones();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }
  const obj = raw as Record<string, unknown>;
  const pickMap = (val: unknown): Record<string, string> => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
        out[k] = v;
      }
    }
    return out;
  };
  return {
    lessons: pickMap(obj['lessons']),
    resources: pickMap(obj['resources']),
    exercises: pickMap(obj['exercises']),
    checklists: pickMap(obj['checklists']),
    customResources: pickMap(obj['customResources']),
  };
}

function isValidTrackCustomSubjectId(value: string): boolean {
  const clean = value.trim();
  return clean.length > 0 && clean.length <= 80 && /^[a-zA-Z0-9_-]+$/.test(clean);
}

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private client: SupabaseClient | null = null;
  private activeConfigKey: string | null = null;
  private activeSupabaseUrl = '';
  private activeSupabaseAnonKey = '';
  private latestAccessToken: string | null = null;
  private initPromise: Promise<void> | null = null;
  private authSubscription: { unsubscribe: () => void } | null = null;
  private authListeners: Array<(user: User | null, event?: AuthChangeEvent | 'INIT') => void> = [];
  private manualSignOutInProgress = false;
  private adminVerifiedForUserId: string | null = null;
  private adminVerifyPromise: Promise<boolean> | null = null;
  private publicSettingsLoaded = false;
  private activeAvatarObjectUrl: string | null = null;

  readonly configured = signal(false);
  readonly authReady = signal(false);
  readonly configLoading = signal(false);
  readonly configError = signal<string | null>(null);
  readonly user = signal<User | null>(null);
  readonly profile = signal<StudentProfile | null>(null);
  readonly isAdmin = signal(false);
  readonly adminChecked = signal(false);
  readonly adminLoading = signal(false);
  readonly adminAuthError = signal<string | null>(null);
  readonly adminAuthStatus = signal<number | null>(null);
  readonly registrationEnabled = signal(true);
  readonly publicSettingsStatus = signal<PublicPlatformSettingsStatus | null>(null);
  readonly announcementBanner = signal<AnnouncementBannerConfig>({
    enabled: false,
    message: '',
    variant: 'info',
  });
  readonly maintenanceMode = signal<MaintenanceModeConfig>({
    enabled: false,
    message: '',
  });
  readonly guestPreviewMode = signal<GuestPreviewModeConfig>({
    enabled: true,
    freeLessonsPerTrack: 1,
  });
  readonly publicSettingsSource = signal<'database' | 'default'>('default');
  readonly syncStatus = signal<CloudSyncStatus>('local');
  readonly syncError = signal<string | null>(null);
  readonly lastSyncedAt = signal<string | null>(null);
  readonly customRoadmapsTableReady = signal(true);
  readonly avatarFeatureReady = signal(false);
  readonly avatarLoadError = signal<string | null>(null);
  readonly lastStudiedColumnsReady = signal(false);
  readonly progressCasReady = signal(true);
  readonly customRoadmapsTombstonesReady = signal(true);
  readonly sessionExpired = signal(false);
  readonly passwordRecoveryMode = signal(false);
  readonly isOnline = signal(typeof navigator !== 'undefined' ? navigator.onLine : true);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        if (this.user() && this.syncStatus() === 'offline') {
          this.syncStatus.set('unsaved');
        }
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
        if (this.user()) {
          this.syncStatus.set('offline');
        }
      });
    }
  }

  async refreshConfig(): Promise<boolean> {
    if (this.initPromise) {
      await this.initPromise;
    }
    this.initPromise = this.runInitialize(true);
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
    return this.configured();
  }

  async initialize(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }
    if (this.client && this.configured()) {
      return;
    }
    this.initPromise = this.runInitialize(false);
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async runInitialize(forceRefresh: boolean): Promise<void> {
    this.configLoading.set(true);
    this.configError.set(null);

    try {
      let url = environment.supabaseUrl.trim();
      let anonKey = environment.supabaseAnonKey.trim();

      if (!url || !anonKey) {
        try {
          const res = await fetch('/api/public-config', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });

          if (!res.ok) {
            this.configError.set(
              `Unable to load Supabase config from /api/public-config (HTTP ${res.status}).`,
            );
            this.resetToLocalMode();
            return;
          }

          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (!contentType.includes('application/json')) {
            this.configError.set(
              `Invalid /api/public-config response type (${contentType || 'unknown'}). Expected application/json.`,
            );
            this.resetToLocalMode();
            return;
          }

          const cfg = (await res.json()) as PublicConfigResponse | null;
          if (!cfg || typeof cfg !== 'object') {
            this.configError.set('Malformed JSON payload returned by /api/public-config.');
            this.resetToLocalMode();
            return;
          }

          if (cfg.settingsStatus) {
            this.publicSettingsStatus.set(cfg.settingsStatus);
          }
          if (cfg.publicSettings) {
            this.applyPublicSettings(cfg.publicSettings);
            this.publicSettingsLoaded = true;
          }

          if (cfg.configured === true) {
            url = (cfg.supabaseUrl || '').trim();
            anonKey = (cfg.supabaseAnonKey || '').trim();
          } else {
            if (Array.isArray(cfg.missing) && cfg.missing.length) {
              this.configError.set(
                `Missing server environment variable(s): ${cfg.missing.join(', ')}.`,
              );
            }
            this.resetToLocalMode();
            return;
          }
        } catch {
          this.configError.set(
            'Failed to fetch runtime Supabase configuration from /api/public-config.',
          );
          this.resetToLocalMode();
          return;
        }
      } else if (!this.publicSettingsLoaded || forceRefresh) {
        void this.refreshPublicSettings();
      }

      if (!this.isValidHttpUrl(url) || !anonKey) {
        if (url || anonKey) {
          this.configError.set('Supabase configuration contains an invalid URL or missing anon key.');
        }
        this.resetToLocalMode();
        return;
      }

      const configKey = `${url}::${anonKey}`;
      if (this.client && this.activeConfigKey === configKey) {
        this.configured.set(true);
        if (!forceRefresh || this.authReady()) {
          this.authReady.set(true);
          return;
        }
      }

      this.authSubscription?.unsubscribe();
      this.authSubscription = null;

      this.client = createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      this.activeConfigKey = configKey;
      this.activeSupabaseUrl = url;
      this.activeSupabaseAnonKey = anonKey;
      this.configured.set(true);

      try {
        const { data } = await this.client.auth.getSession();
        const initialUser = data.session?.user ?? null;
        this.latestAccessToken = data.session?.access_token ?? null;
        this.user.set(initialUser);
        this.syncStatus.set(
          initialUser ? (this.isOnline() ? 'loading' : 'offline') : 'local',
        );
        if (initialUser) {
          void this.fetchProfile(initialUser.id);
          void this.verifyAdminSession(false);
        }
        this.notifyListeners(initialUser, 'INIT');
      } catch {
        this.latestAccessToken = null;
        this.user.set(null);
        this.syncStatus.set('local');
      } finally {
        this.authReady.set(true);
      }

      const { data: authListenerData } = this.client.auth.onAuthStateChange((event, session) => {
        const previousUser = this.user();
        const nextUser = session?.user ?? null;
        this.latestAccessToken = session?.access_token ?? null;

        if (event === 'PASSWORD_RECOVERY') {
          this.passwordRecoveryMode.set(true);
        }

        if (event === 'SIGNED_OUT') {
          if (previousUser && !this.manualSignOutInProgress) {
            this.sessionExpired.set(true);
          }
          this.manualSignOutInProgress = false;
          this.clearAuthMetadata();
        } else if (nextUser && previousUser?.id !== nextUser.id) {
          this.sessionExpired.set(false);
          this.clearAuthMetadata();
          void this.fetchProfile(nextUser.id);
        }

        this.user.set(nextUser);
        this.syncStatus.set(
          nextUser ? (this.isOnline() ? 'loading' : 'offline') : 'local',
        );
        if (nextUser && previousUser?.id !== nextUser.id) {
          void this.verifyAdminSession(false);
        }
        this.notifyListeners(nextUser, event);
      });
      this.authSubscription = authListenerData.subscription;
    } finally {
      this.configLoading.set(false);
    }
  }

  private applyPublicSettings(settings?: PublicPlatformSettings | null): void {
    if (!settings || typeof settings !== 'object') return;
    if (typeof settings.registrationEnabled === 'boolean') {
      this.registrationEnabled.set(settings.registrationEnabled);
    }
    if (settings.announcementBanner && typeof settings.announcementBanner === 'object') {
      this.announcementBanner.set({
        enabled: Boolean(settings.announcementBanner.enabled),
        message: String(settings.announcementBanner.message || ''),
        variant: settings.announcementBanner.variant === 'warning' ? 'warning' : 'info',
      });
    }
    if (settings.maintenanceMode && typeof settings.maintenanceMode === 'object') {
      this.maintenanceMode.set({
        enabled: Boolean(settings.maintenanceMode.enabled),
        message: String(settings.maintenanceMode.message || ''),
      });
    }
    if (settings.guestPreviewMode && typeof settings.guestPreviewMode === 'object') {
      const count = Number(settings.guestPreviewMode.freeLessonsPerTrack);
      this.guestPreviewMode.set({
        enabled: settings.guestPreviewMode.enabled !== false,
        freeLessonsPerTrack: Number.isInteger(count) ? Math.max(0, Math.min(3, count)) : 1,
      });
    }
    this.publicSettingsSource.set(settings.source === 'database' ? 'database' : 'default');
  }

  async refreshPublicSettings(): Promise<void> {
    try {
      const res = await fetch('/api/public-config', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const cfg = (await res.json().catch(() => null)) as PublicConfigResponse | null;
      if (cfg?.settingsStatus) {
        this.publicSettingsStatus.set(cfg.settingsStatus);
      }
      if (cfg?.publicSettings) {
        this.applyPublicSettings(cfg.publicSettings);
        this.publicSettingsLoaded = true;
      }
    } catch {
      // Keep current/default public settings silently on transient fetch errors
    }
  }

  private clearAuthMetadata(): void {
    this.revokeActiveAvatarObjectUrl();
    this.avatarLoadError.set(null);
    this.profile.set(null);
    this.isAdmin.set(false);
    this.adminChecked.set(false);
    this.adminLoading.set(false);
    this.adminAuthError.set(null);
    this.adminAuthStatus.set(null);
    this.adminVerifiedForUserId = null;
    this.adminVerifyPromise = null;
    this.lastSyncedAt.set(null);
    this.syncError.set(null);
  }

  private revokeActiveAvatarObjectUrl(): void {
    if (this.activeAvatarObjectUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.activeAvatarObjectUrl);
    }
    this.activeAvatarObjectUrl = null;
  }

  private isOwnedAvatarPath(userId: string, path: string): boolean {
    const clean = path.trim();
    if (!clean || clean.includes('..') || clean.startsWith('/')) return false;
    return clean.startsWith(`${userId}/`);
  }

  private formatAvatarStorageError(rawMessage?: string): string {
    const msg = (rawMessage || '').trim();
    const lower = msg.toLowerCase();
    if (lower.includes('bucket not found') || lower.includes('nosuchbucket')) {
      return 'Avatar storage setup is not complete yet: the private "avatars" Storage bucket does not exist on Supabase.';
    }
    if (lower.includes('avatar_path') || (lower.includes('column') && lower.includes('does not exist'))) {
      return 'Avatar storage setup is not complete yet: required profile columns (profiles.avatar_path) do not exist on Supabase.';
    }
    if (lower.includes('row-level security') || lower.includes('unauthorized') || lower.includes('forbidden')) {
      return 'Access denied by Supabase Storage security policy. Please verify your session and try again.';
    }
    return msg || 'Unable to access private avatar storage on Supabase.';
  }

  private async loadPrivateAvatarObjectUrl(
    userId: string,
    avatarPath: string,
  ): Promise<{ objectUrl: string | null; error: string | null }> {
    if (!this.client) {
      return { objectUrl: null, error: 'Not connected to Supabase.' };
    }
    if (!this.isOwnedAvatarPath(userId, avatarPath)) {
      return { objectUrl: null, error: 'Invalid avatar storage path.' };
    }
    const { data: sessionData } = await this.client.auth.getSession();
    if (sessionData.session?.user?.id !== userId) {
      return { objectUrl: null, error: 'Authenticated session does not match this student profile.' };
    }

    const { data, error } = await this.client.storage.from('avatars').download(avatarPath);
    if (error || !data) {
      const formatted = this.formatAvatarStorageError(
        error?.message || 'Empty response returned from Supabase Storage.',
      );
      this.avatarLoadError.set(formatted);
      return { objectUrl: null, error: formatted };
    }
    if (this.user()?.id !== userId) {
      return { objectUrl: null, error: 'Authenticated user changed while loading avatar.' };
    }

    this.revokeActiveAvatarObjectUrl();
    const objectUrl = URL.createObjectURL(data);
    this.activeAvatarObjectUrl = objectUrl;
    this.avatarLoadError.set(null);
    return { objectUrl, error: null };
  }

  private resetToLocalMode(): void {
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
    this.client = null;
    this.activeConfigKey = null;
    this.activeSupabaseUrl = '';
    this.activeSupabaseAnonKey = '';
    this.latestAccessToken = null;
    this.configured.set(false);
    this.publicSettingsStatus.set(null);
    this.user.set(null);
    this.clearAuthMetadata();
    this.authReady.set(true);
    this.syncStatus.set('local');
  }

  private isValidHttpUrl(value: string): boolean {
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

  onAuthChange(cb: (user: User | null, event?: AuthChangeEvent | 'INIT') => void): () => void {
    this.authListeners.push(cb);
    return () => {
      this.authListeners = this.authListeners.filter((fn) => fn !== cb);
    };
  }

  private notifyListeners(user: User | null, event?: AuthChangeEvent | 'INIT'): void {
    this.authListeners.forEach((fn) => fn(user, event));
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.client) return null;
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session?.access_token) {
      this.latestAccessToken = null;
      return null;
    }
    this.latestAccessToken = data.session.access_token;
    return data.session.access_token;
  }

  async signIn(email: string, password: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Supabase is not configured on this server yet.' };
    this.sessionExpired.set(false);
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (!error && data.user) {
      this.user.set(data.user);
    }
    return { error: error ? error.message : null };
  }

  async signUp(
    email: string,
    password: string,
    fullName: string,
  ): Promise<{ error: string | null; needsConfirmation: boolean }> {
    if (!this.client) {
      return { error: 'Supabase is not configured on this server yet.', needsConfirmation: false };
    }
    this.sessionExpired.set(false);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        error?: string;
        code?: string;
        needsConfirmation?: boolean;
        session?: { access_token?: string; refresh_token?: string } | null;
      } | null;

      if (!res.ok) {
        if (res.status === 403 && body?.code === 'REGISTRATION_DISABLED') {
          this.registrationEnabled.set(false);
        }
        return {
          error: body?.error || `Registration failed (HTTP ${res.status}).`,
          needsConfirmation: false,
        };
      }

      if (body?.session?.access_token && body?.session?.refresh_token) {
        const { data: sessionData, error: sessionErr } = await this.client.auth.setSession({
          access_token: body.session.access_token,
          refresh_token: body.session.refresh_token,
        });
        if (sessionErr) {
          return { error: sessionErr.message, needsConfirmation: false };
        }
        if (sessionData.user) {
          this.user.set(sessionData.user);
        }
        return { error: null, needsConfirmation: false };
      }

      return { error: null, needsConfirmation: body?.needsConfirmation !== false };
    } catch {
      return {
        error: 'Unable to reach registration server. Please check your connection and try again.',
        needsConfirmation: false,
      };
    }
  }

  async sendPasswordReset(email: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Supabase is not configured on this server yet.' };
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo });
    return { error: error ? error.message : null };
  }

  async updatePassword(newPassword: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Supabase is not configured on this server yet.' };
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (!error) {
      this.passwordRecoveryMode.set(false);
    }
    return { error: error ? error.message : null };
  }

  async signOut(): Promise<void> {
    this.manualSignOutInProgress = true;
    this.sessionExpired.set(false);
    this.passwordRecoveryMode.set(false);
    this.clearAuthMetadata();

    if (this.client) {
      try {
        await this.client.auth.signOut();
      } catch {
        // Ignore network errors on local signout cleanup
      }
    }

    this.user.set(null);
    this.syncStatus.set('local');
    this.notifyListeners(null, 'SIGNED_OUT');
    this.manualSignOutInProgress = false;
  }

  dismissSessionExpired(): void {
    this.sessionExpired.set(false);
  }

  async fetchProfile(userId: string): Promise<StudentProfile | null> {
    if (!this.client) return null;
    try {
      const { data, error } = await this.client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error || !data) return null;
      const row = data as Record<string, unknown>;
      const hasAvatarColumn = Object.prototype.hasOwnProperty.call(row, 'avatar_path');
      this.avatarFeatureReady.set(hasAvatarColumn);

      const rawPath =
        hasAvatarColumn && typeof row['avatar_path'] === 'string'
          ? row['avatar_path'].trim()
          : '';
      const safePath = rawPath && this.isOwnedAvatarPath(userId, rawPath) ? rawPath : null;

      this.avatarLoadError.set(null);
      const existingSameAvatarUrl =
        safePath &&
        this.profile()?.id === userId &&
        this.profile()?.avatarPath === safePath
          ? (this.profile()?.avatarUrl ?? null)
          : null;

      if (!safePath) {
        this.revokeActiveAvatarObjectUrl();
      }

      const prof: StudentProfile = {
        id: String(row['id'] || userId),
        email: String(row['email'] || this.user()?.email || ''),
        fullName: String(row['full_name'] || ''),
        avatarPath: safePath,
        avatarUrl: existingSameAvatarUrl,
        updatedAt: row['updated_at'] ? String(row['updated_at']) : null,
      };
      this.profile.set(prof);

      if (safePath) {
        const { objectUrl } = await this.loadPrivateAvatarObjectUrl(userId, safePath);
        if (this.user()?.id === userId) {
          if (!objectUrl) {
            this.revokeActiveAvatarObjectUrl();
          }
          const updatedProf: StudentProfile = { ...prof, avatarUrl: objectUrl };
          this.profile.set(updatedProf);
          return updatedProf;
        }
      }

      return prof;
    } catch {
      return null;
    }
  }

  async updateProfileName(userId: string, fullName: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Not connected to Supabase.' };
    const clean = fullName.trim();
    if (!clean) return { error: 'Full name cannot be empty.' };

    const { error } = await this.client
      .from('profiles')
      .update({ full_name: clean })
      .eq('id', userId);

    if (error) return { error: error.message };
    this.profile.update((prev) =>
      prev
        ? { ...prev, fullName: clean }
        : {
            id: userId,
            email: this.user()?.email || '',
            fullName: clean,
            avatarPath: null,
            avatarUrl: null,
            updatedAt: null,
          },
    );
    return { error: null };
  }

  async uploadAvatar(
    userId: string,
    file: File,
  ): Promise<{ error: string | null; avatarPath?: string; avatarUrl?: string }> {
    if (!this.client) return { error: 'Not connected to Supabase.' };

    if (!this.avatarFeatureReady()) {
      await this.fetchProfile(userId);
    }
    if (!this.avatarFeatureReady()) {
      return {
        error:
          'Avatar storage setup is not complete yet. Required database columns (profiles.avatar_path) and the private "avatars" Storage bucket have not been created on Supabase (Migration 002 pending).',
      };
    }

    const { data: sessionData } = await this.client.auth.getSession();
    if (sessionData.session?.user?.id !== userId) {
      return { error: 'Authenticated session does not match this student profile.' };
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return { error: 'Please choose a PNG, JPG, or WebP image.' };
    }
    if (file.size > 2 * 1024 * 1024) {
      return { error: 'Image must be 2 MB or smaller.' };
    }

    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `${userId}/avatar.${ext}`;
    const previousPath = this.profile()?.avatarPath ?? null;

    const { error: uploadErr } = await this.client.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true, contentType: file.type });

    if (uploadErr) {
      return { error: this.formatAvatarStorageError(uploadErr.message) };
    }

    const nowIso = new Date().toISOString();
    const { error: updateErr } = await this.client
      .from('profiles')
      .update({ avatar_path: filePath, avatar_updated_at: nowIso })
      .eq('id', userId);

    if (updateErr) {
      return { error: this.formatAvatarStorageError(updateErr.message) };
    }

    // Confirm uploaded file can be read back from private Storage before reporting success
    const { objectUrl, error: downloadErr } = await this.loadPrivateAvatarObjectUrl(userId, filePath);
    if (!objectUrl) {
      return {
        error:
          downloadErr ||
          'Avatar uploaded, but could not be verified from private Storage. Please check Storage RLS policies.',
      };
    }

    // Remove stale previous avatar extension files inside user's folder
    const staleCandidates = [
      previousPath,
      `${userId}/avatar.png`,
      `${userId}/avatar.jpg`,
      `${userId}/avatar.webp`,
    ].filter((p): p is string => Boolean(p && p !== filePath && this.isOwnedAvatarPath(userId, p)));
    if (staleCandidates.length) {
      const { error: cleanupErr } = await this.client.storage
        .from('avatars')
        .remove(Array.from(new Set(staleCandidates)));
      if (cleanupErr) {
        console.warn('Could not clean up previous avatar file:', cleanupErr.message);
      }
    }

    this.profile.update((prev) =>
      prev
        ? { ...prev, avatarPath: filePath, avatarUrl: objectUrl, updatedAt: nowIso }
        : {
            id: userId,
            email: this.user()?.email || '',
            fullName: '',
            avatarPath: filePath,
            avatarUrl: objectUrl,
            updatedAt: nowIso,
          },
    );

    return { error: null, avatarPath: filePath, avatarUrl: objectUrl };
  }

  async removeAvatar(userId: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Not connected to Supabase.' };
    if (!this.avatarFeatureReady()) {
      await this.fetchProfile(userId);
    }
    if (!this.avatarFeatureReady()) {
      return {
        error:
          'Avatar storage setup is not complete yet. Required database columns (profiles.avatar_path) and the private "avatars" Storage bucket have not been created on Supabase.',
      };
    }

    const { data: sessionData } = await this.client.auth.getSession();
    if (sessionData.session?.user?.id !== userId) {
      return { error: 'Authenticated session does not match this student profile.' };
    }

    const pathsToDelete = new Set<string>([
      `${userId}/avatar.png`,
      `${userId}/avatar.jpg`,
      `${userId}/avatar.webp`,
    ]);
    const currentPath = this.profile()?.avatarPath;
    if (currentPath && this.isOwnedAvatarPath(userId, currentPath)) {
      pathsToDelete.add(currentPath);
    }

    const { data: listedFiles, error: listErr } = await this.client.storage.from('avatars').list(userId);
    if (listErr) {
      return { error: this.formatAvatarStorageError(listErr.message) };
    }
    if (Array.isArray(listedFiles)) {
      for (const item of listedFiles) {
        if (item.name) {
          const full = `${userId}/${item.name}`;
          if (this.isOwnedAvatarPath(userId, full)) {
            pathsToDelete.add(full);
          }
        }
      }
    }

    const { error: removeErr } = await this.client.storage
      .from('avatars')
      .remove(Array.from(pathsToDelete));

    if (removeErr) {
      return { error: this.formatAvatarStorageError(removeErr.message) };
    }

    const { error } = await this.client
      .from('profiles')
      .update({ avatar_path: '', avatar_updated_at: null })
      .eq('id', userId);

    if (error) return { error: this.formatAvatarStorageError(error.message) };

    this.revokeActiveAvatarObjectUrl();
    this.avatarLoadError.set(null);
    this.profile.update((prev) =>
      prev ? { ...prev, avatarPath: null, avatarUrl: null } : null,
    );
    return { error: null };
  }

  /**
   * Server-verified Super Admin authorization via /api/admin/session.
   * Deduplicates concurrent checks and never caches transient 503/500/network errors
   * as an authoritative non-admin status.
   */
  async verifyAdminSession(forceRefresh = false): Promise<boolean> {
    if (!forceRefresh && this.adminVerifyPromise) {
      return this.adminVerifyPromise;
    }
    if (forceRefresh && this.adminVerifyPromise) {
      await this.adminVerifyPromise.catch(() => false);
    }

    const task = this.runVerifyAdminSession(forceRefresh);
    this.adminVerifyPromise = task;
    try {
      return await task;
    } finally {
      if (this.adminVerifyPromise === task) {
        this.adminVerifyPromise = null;
      }
    }
  }

  private async runVerifyAdminSession(forceRefresh: boolean): Promise<boolean> {
    await this.initialize();
    if (!this.client) {
      this.isAdmin.set(false);
      this.adminChecked.set(true);
      this.adminLoading.set(false);
      this.adminAuthStatus.set(null);
      this.adminAuthError.set('Supabase is not configured.');
      this.adminVerifiedForUserId = null;
      return false;
    }

    const { data: sessionData } = await this.client.auth.getSession();
    const sessionUser = sessionData.session?.user ?? this.user();
    const token = sessionData.session?.access_token ?? null;

    if (!sessionUser || !token) {
      this.isAdmin.set(false);
      this.adminChecked.set(true);
      this.adminLoading.set(false);
      this.adminAuthError.set(null);
      this.adminAuthStatus.set(null);
      this.adminVerifiedForUserId = null;
      return false;
    }

    if (this.user()?.id !== sessionUser.id) {
      this.user.set(sessionUser);
    }

    if (!forceRefresh && this.adminChecked() && this.adminVerifiedForUserId === sessionUser.id) {
      return this.isAdmin();
    }

    this.adminLoading.set(true);
    try {
      const res = await fetch('/api/admin/session', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const body = (await res.json().catch(() => null)) as {
        isAdmin?: boolean;
        error?: string;
      } | null;

      const ok = res.ok && body?.isAdmin === true;
      this.isAdmin.set(ok);
      this.adminChecked.set(true);
      this.adminAuthStatus.set(res.status);

      // Only cache definitive authorization results (200 OK or 403 Forbidden)
      if (res.status === 200 || res.status === 403) {
        this.adminVerifiedForUserId = sessionUser.id;
      } else {
        this.adminVerifiedForUserId = null;
      }

      if (ok) {
        this.adminAuthError.set(null);
      } else if (res.status === 503) {
        this.adminAuthError.set(
          body?.error || 'Server admin configuration is missing (SUPABASE_SERVICE_ROLE_KEY).',
        );
      } else if (res.status >= 500) {
        this.adminAuthError.set(
          body?.error || 'Server error while verifying Super Admin authorization.',
        );
      } else if (res.status === 401) {
        this.adminAuthError.set(body?.error || 'Authentication session expired.');
      } else {
        this.adminAuthError.set(
          body?.error || 'This account is not authorized as Super Admin in platform_admins.',
        );
      }

      return ok;
    } catch {
      this.isAdmin.set(false);
      this.adminChecked.set(true);
      this.adminAuthStatus.set(null);
      this.adminVerifiedForUserId = null;
      this.adminAuthError.set('Unable to reach server admin verification endpoint.');
      return false;
    } finally {
      this.adminLoading.set(false);
    }
  }

  markUnsaved(): void {
    if (!this.user()) return;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return;
    }
    this.syncStatus.set('unsaved');
  }

  private parseUserProgressRow(
    pRow: Record<string, unknown>,
    customResources: Record<string, CustomResource[]>,
    customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>>,
    customTracks: DashboardCustomTrack[],
    customRoadmapsLoaded: boolean,
  ): CloudProgressPayload {
    const hasLastStudiedCols =
      Object.prototype.hasOwnProperty.call(pRow, 'last_lesson_id') &&
      Object.prototype.hasOwnProperty.call(pRow, 'last_subject_id');
    this.lastStudiedColumnsReady.set(hasLastStudiedCols);

    const hasCasCols =
      Object.prototype.hasOwnProperty.call(pRow, 'sync_version') &&
      Object.prototype.hasOwnProperty.call(pRow, 'tombstones');
    this.progressCasReady.set(hasCasCols);

    let lastStudied: LastStudiedEntry | null = null;
    if (hasLastStudiedCols) {
      const lid = String(pRow['last_lesson_id'] || '').trim();
      const sid = String(pRow['last_subject_id'] || '').trim();
      const rawKind = String(pRow['last_studied_kind'] || '').trim();
      const kind: LastStudiedEntry['kind'] =
        rawKind === 'customTrack' || rawKind === 'trackCustom' ? rawKind : 'official';
      const updatedAt = pRow['last_studied_at']
        ? String(pRow['last_studied_at'])
        : String(pRow['updated_at'] || '');
      if (lid && sid) {
        lastStudied = { subjectId: sid, lessonId: lid, kind, updatedAt };
      }
    }

    const rawVer = Number(pRow['sync_version']);
    const syncVersion = Number.isFinite(rawVer) && rawVer >= 1 ? rawVer : 1;

    return {
      lessons: (pRow['lessons'] as Record<string, boolean>) || {},
      resources: (pRow['resources'] as Record<string, boolean>) || {},
      exercises: (pRow['exercises'] as Record<string, boolean>) || {},
      checklists: (pRow['checklists'] as Record<string, boolean>) || {},
      customResources,
      customRoadmaps,
      customTracks,
      customRoadmapsLoaded,
      lastStudied,
      theme: pRow['theme'] === 'dark' ? 'dark' : 'light',
      syncVersion,
      tombstones: normalizeProgressTombstones(pRow['tombstones']),
    };
  }

  private classifySupabaseWriteError(err: unknown): {
    permanent: boolean;
    missingSchema: boolean;
    message: string;
  } {
    const obj = (err && typeof err === 'object' ? err : {}) as {
      code?: string;
      status?: number;
      message?: string;
    };
    const code = String(obj.code || '').toUpperCase();
    const status = Number(obj.status || 0);
    const msg = String(obj.message || 'Unknown sync error');
    const lower = msg.toLowerCase();

    const missingSchema =
      code === 'PGRST202' ||
      code === 'PGRST204' ||
      code === '42883' ||
      code === '42703' ||
      lower.includes('sync_user_progress_cas') ||
      lower.includes('does not exist') ||
      lower.includes('could not find the function') ||
      lower.includes('could not find the') && lower.includes('column');

    const permanent =
      !missingSchema &&
      (status === 400 ||
        status === 401 ||
        status === 403 ||
        code === '42501' ||
        code === 'PGRST301' ||
        code === '22P02' ||
        lower.includes('jwt expired') ||
        lower.includes('permission denied') ||
        lower.includes('row-level security'));

    return { permanent, missingSchema, message: msg };
  }

  private async fetchActiveCustomRoadmapsRows(userId: string) {
    if (!this.client) {
      return { data: null, error: null };
    }
    const baseSelect =
      'id, kind, subject_id, title, short_name, icon, accent_color, description, roadmap_url, levels, sort_order';

    if (this.customRoadmapsTombstonesReady()) {
      const res = await this.client
        .from('custom_roadmaps')
        .select(baseSelect)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true });

      if (!res.error) {
        return res;
      }

      const code = String((res.error as { code?: string }).code || '').toUpperCase();
      const msg = String(res.error.message || '').toLowerCase();
      if (code === '42703' || code === 'PGRST204' || msg.includes('deleted_at')) {
        this.customRoadmapsTombstonesReady.set(false);
      } else {
        return res;
      }
    }

    return this.client
      .from('custom_roadmaps')
      .select(baseSelect)
      .eq('user_id', userId)
      .order('sort_order', { ascending: true });
  }

  async fetchCloudProgress(userId: string): Promise<CloudProgressPayload | null> {
    if (!this.client) return null;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return null;
    }
    this.syncStatus.set('loading');
    this.syncError.set(null);

    try {
      const [progressRes, customRes, roadmapsRes] = await Promise.all([
        this.client
          .from('user_progress')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle(),
        this.client
          .from('custom_resources')
          .select('id, lesson_id, name, url, language, type, description')
          .eq('user_id', userId),
        this.fetchActiveCustomRoadmapsRows(userId),
      ]);

      if (progressRes.error) throw progressRes.error;
      if (customRes.error) throw customRes.error;

      const customMap: Record<string, CustomResource[]> = {};
      (customRes.data || []).forEach((row) => {
        const lid = String(row.lesson_id);
        customMap[lid] ||= [];
        customMap[lid].push({
          id: String(row.id),
          name: String(row.name),
          url: String(row.url),
          language: (row.language === 'Arabic' ? 'Arabic' : 'English') as ResourceLanguage,
          type: row.type as ResourceCategory,
          description: String(row.description || ''),
        });
      });

      const customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>> = {};
      const customTracks: DashboardCustomTrack[] = [];
      let customRoadmapsLoaded = false;

      if (roadmapsRes.error) {
        const code = (roadmapsRes.error as { code?: string }).code || '';
        const msg = roadmapsRes.error.message || '';
        const missingTable =
          code === '42P01' ||
          code === 'PGRST205' ||
          msg.includes('custom_roadmaps');
        if (missingTable) {
          this.customRoadmapsTableReady.set(false);
        } else {
          throw roadmapsRes.error;
        }
      } else {
        this.customRoadmapsTableReady.set(true);
        customRoadmapsLoaded = true;
        (roadmapsRes.data || []).forEach((row) => {
          const kind = String(row.kind || '');
          const levels = Array.isArray(row.levels) ? (row.levels as LevelItem[]) : [];

          if (kind === 'track_custom') {
            const subId = String(row.subject_id || '').trim() as SubjectId;
            if (isValidTrackCustomSubjectId(subId)) {
              customRoadmaps[subId] = {
                title: String(row.title || ''),
                description: String(row.description || ''),
                roadmapUrl: String(row.roadmap_url || ''),
                levels,
              };
            }
          } else if (kind === 'custom_track') {
            const title = String(row.title || '').trim();
            if (title) {
              customTracks.push({
                id: String(row.id),
                name: title,
                shortName: String(row.short_name || title),
                icon: String(row.icon || 'CR'),
                accentColor: String(row.accent_color || '#2563eb'),
                description: String(row.description || ''),
                roadmapUrl: String(row.roadmap_url || ''),
                levels,
                isCustom: true,
              });
            }
          }
        });
      }

      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );

      if (!progressRes.data) {
        this.lastStudiedColumnsReady.set(false);
        return {
          lessons: {},
          resources: {},
          exercises: {},
          checklists: {},
          customResources: customMap,
          customRoadmaps,
          customTracks,
          customRoadmapsLoaded,
          lastStudied: null,
          theme: 'light',
          syncVersion: 1,
          tombstones: createEmptyTombstones(),
        };
      }

      return this.parseUserProgressRow(
        progressRes.data as Record<string, unknown>,
        customMap,
        customRoadmaps,
        customTracks,
        customRoadmapsLoaded,
      );
    } catch (err) {
      console.error('Supabase fetchCloudProgress error:', err);
      this.syncError.set('Unable to load cloud progress. Retry when online.');
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return null;
    }
  }

  async syncUserProgressCas(
    userId: string,
    state: LearningTrackerState,
    options: {
      expectedVersion: number | null;
      mutationId: string;
      tombstones: ProgressTombstones;
    },
  ): Promise<CasProgressSyncResult> {
    if (!this.client) {
      return {
        ok: false,
        conflict: false,
        transientError: true,
        errorMessage: 'Supabase client is not initialized.',
      };
    }
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return {
        ok: false,
        conflict: false,
        transientError: true,
        errorMessage: 'Browser is offline.',
      };
    }

    if (!this.progressCasReady()) {
      const legacyOk = await this.upsertCloudProgress(userId, state);
      return {
        ok: legacyOk,
        conflict: false,
        fallbackUsed: true,
        transientError: !legacyOk,
        newVersion: options.expectedVersion ?? 1,
      };
    }

    this.syncStatus.set('syncing');
    this.syncError.set(null);

    try {
      const { data, error } = await this.client.rpc('sync_user_progress_cas', {
        p_user_id: userId,
        p_expected_version: options.expectedVersion,
        p_mutation_id: options.mutationId,
        p_lessons: state.lessons,
        p_resources: state.resources,
        p_exercises: state.exercises,
        p_checklists: state.checklists,
        p_theme: state.theme,
        p_last_lesson_id: state.lastStudied?.lessonId || '',
        p_last_subject_id: state.lastStudied?.subjectId || '',
        p_last_studied_kind: state.lastStudied?.kind || '',
        p_last_studied_at: state.lastStudied?.updatedAt || null,
        p_tombstones: options.tombstones,
      });

      if (error) {
        const classified = this.classifySupabaseWriteError(error);
        if (classified.missingSchema) {
          this.progressCasReady.set(false);
          const legacyOk = await this.upsertCloudProgress(userId, state);
          return {
            ok: legacyOk,
            conflict: false,
            fallbackUsed: true,
            transientError: !legacyOk,
            newVersion: options.expectedVersion ?? 1,
          };
        }
        this.syncError.set(classified.message);
        this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
        return {
          ok: false,
          conflict: false,
          permanentError: classified.permanent,
          transientError: !classified.permanent,
          errorMessage: classified.message,
        };
      }

      const rpc = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
      if (rpc['conflict'] === true) {
        this.syncStatus.set('reconciling');
        const serverVer = Number(rpc['server_version']) || 1;
        const rawServerRow =
          rpc['server_row'] && typeof rpc['server_row'] === 'object'
            ? (rpc['server_row'] as Record<string, unknown>)
            : null;
        const parsedServer = rawServerRow
          ? this.parseUserProgressRow(
              rawServerRow,
              state.customResources,
              state.customRoadmaps,
              state.customTracks,
              true,
            )
          : null;
        return {
          ok: false,
          conflict: true,
          serverVersion: serverVer,
          serverRow: parsedServer,
        };
      }

      const newVer = Number(rpc['sync_version']) || (options.expectedVersion ?? 0) + 1;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );
      return {
        ok: true,
        conflict: false,
        idempotent: rpc['idempotent'] === true,
        newVersion: newVer,
      };
    } catch (err) {
      const classified = this.classifySupabaseWriteError(err);
      this.syncError.set(classified.message);
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return {
        ok: false,
        conflict: false,
        permanentError: classified.permanent,
        transientError: !classified.permanent,
        errorMessage: classified.message,
      };
    }
  }

  flushProgressKeepalive(
    userId: string,
    state: LearningTrackerState,
    options: {
      expectedVersion: number | null;
      mutationId: string;
      tombstones: ProgressTombstones;
    },
  ): boolean {
    if (
      typeof fetch !== 'function' ||
      !this.activeSupabaseUrl ||
      !this.activeSupabaseAnonKey ||
      !this.latestAccessToken
    ) {
      return false;
    }
    try {
      if (this.progressCasReady()) {
        const endpoint = `${this.activeSupabaseUrl}/rest/v1/rpc/sync_user_progress_cas`;
        void fetch(endpoint, {
          method: 'POST',
          keepalive: true,
          headers: {
            apikey: this.activeSupabaseAnonKey,
            Authorization: `Bearer ${this.latestAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_user_id: userId,
            p_expected_version: options.expectedVersion,
            p_mutation_id: options.mutationId,
            p_lessons: state.lessons,
            p_resources: state.resources,
            p_exercises: state.exercises,
            p_checklists: state.checklists,
            p_theme: state.theme,
            p_last_lesson_id: state.lastStudied?.lessonId || '',
            p_last_subject_id: state.lastStudied?.subjectId || '',
            p_last_studied_kind: state.lastStudied?.kind || '',
            p_last_studied_at: state.lastStudied?.updatedAt || null,
            p_tombstones: options.tombstones,
          }),
        }).catch(() => {});
        return true;
      }

      const payload: Record<string, unknown> = {
        user_id: userId,
        lessons: state.lessons,
        resources: state.resources,
        exercises: state.exercises,
        checklists: state.checklists,
        theme: state.theme,
      };
      if (this.lastStudiedColumnsReady()) {
        payload['last_lesson_id'] = state.lastStudied?.lessonId || '';
        payload['last_subject_id'] = state.lastStudied?.subjectId || '';
        payload['last_studied_kind'] = state.lastStudied?.kind || '';
        payload['last_studied_at'] = state.lastStudied?.updatedAt || null;
      }
      const endpoint = `${this.activeSupabaseUrl}/rest/v1/user_progress?on_conflict=user_id`;
      void fetch(endpoint, {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: this.activeSupabaseAnonKey,
          Authorization: `Bearer ${this.latestAccessToken}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(payload),
      }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  async upsertCloudProgress(userId: string, state: LearningTrackerState): Promise<boolean> {
    if (!this.client) return false;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return false;
    }
    this.syncStatus.set('syncing');
    this.syncError.set(null);

    try {
      const payload: Record<string, unknown> = {
        user_id: userId,
        lessons: state.lessons,
        resources: state.resources,
        exercises: state.exercises,
        checklists: state.checklists,
        theme: state.theme,
      };

      if (this.lastStudiedColumnsReady()) {
        payload['last_lesson_id'] = state.lastStudied?.lessonId || '';
        payload['last_subject_id'] = state.lastStudied?.subjectId || '';
        payload['last_studied_kind'] = state.lastStudied?.kind || '';
        payload['last_studied_at'] = state.lastStudied?.updatedAt || null;
      }

      const { error } = await this.client.from('user_progress').upsert(
        payload,
        { onConflict: 'user_id' },
      );

      if (error) throw error;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );
      return true;
    } catch (err) {
      console.error('Supabase upsertCloudProgress error:', err);
      this.syncError.set('Failed to sync progress.');
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return false;
    }
  }

  async upsertCustomResource(
    userId: string,
    lessonId: string,
    resource: CustomResource,
  ): Promise<boolean> {
    if (!this.client) return false;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return false;
    }
    this.syncStatus.set('syncing');
    try {
      const { error } = await this.client.from('custom_resources').upsert(
        {
          id: resource.id,
          user_id: userId,
          lesson_id: lessonId,
          name: resource.name,
          url: resource.url,
          language: resource.language,
          type: resource.type,
          description: resource.description,
        },
        { onConflict: 'user_id,id' },
      );
      if (error) throw error;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );
      return true;
    } catch (err) {
      console.error('Supabase upsertCustomResource error:', err);
      this.syncError.set('Failed to save custom resource to cloud.');
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return false;
    }
  }

  async deleteCustomResource(userId: string, resourceId: string): Promise<boolean> {
    if (!this.client) return false;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return false;
    }
    this.syncStatus.set('syncing');
    try {
      const { error } = await this.client
        .from('custom_resources')
        .delete()
        .eq('user_id', userId)
        .eq('id', resourceId);
      if (error) throw error;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );
      return true;
    } catch (err) {
      console.error('Supabase deleteCustomResource error:', err);
      this.syncError.set('Failed to remove custom resource from cloud.');
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return false;
    }
  }

  async syncAllCustomResources(
    userId: string,
    customMap: Record<string, CustomResource[]>,
  ): Promise<boolean> {
    if (!this.client) return false;
    const rows = Object.entries(customMap).flatMap(([lessonId, list]) =>
      list.map((res) => ({
        id: res.id,
        user_id: userId,
        lesson_id: lessonId,
        name: res.name,
        url: res.url,
        language: res.language,
        type: res.type,
        description: res.description,
      })),
    );
    if (!rows.length) return true;

    try {
      const { error } = await this.client
        .from('custom_resources')
        .upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('Supabase syncAllCustomResources error:', err);
      return false;
    }
  }

  async syncAllCustomRoadmaps(
    userId: string,
    customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>>,
    customTracks: DashboardCustomTrack[],
    deletedRoadmapIds: readonly string[] = [],
  ): Promise<boolean> {
    if (!this.client || !this.customRoadmapsTableReady()) return false;
    if (!this.isOnline()) {
      this.syncStatus.set('offline');
      return false;
    }

    const useSoftDelete = this.customRoadmapsTombstonesReady();
    const rows: Array<Record<string, unknown>> = [];

    customTracks.forEach((track, idx) => {
      rows.push({
        id: track.id,
        user_id: userId,
        kind: 'custom_track',
        subject_id: '',
        title: track.name,
        short_name: track.shortName,
        icon: track.icon,
        accent_color: track.accentColor,
        description: track.description,
        roadmap_url: track.roadmapUrl || '',
        levels: track.levels,
        sort_order: idx,
        ...(useSoftDelete ? { deleted_at: null } : {}),
      });
    });

    Object.entries(customRoadmaps).forEach(([subjectId, rm], idx) => {
      if (!rm || !isValidTrackCustomSubjectId(subjectId)) return;
      rows.push({
        id: `track-custom-${subjectId}`,
        user_id: userId,
        kind: 'track_custom',
        subject_id: subjectId,
        title: rm.title,
        short_name: '',
        icon: '',
        accent_color: '#2563eb',
        description: rm.description,
        roadmap_url: rm.roadmapUrl || '',
        levels: rm.levels,
        sort_order: idx,
        ...(useSoftDelete ? { deleted_at: null } : {}),
      });
    });

    try {
      if (rows.length > 0) {
        const { error: upsertErr } = await this.client
          .from('custom_roadmaps')
          .upsert(rows, { onConflict: 'user_id,id' });
        if (upsertErr) {
          const code = String((upsertErr as { code?: string }).code || '').toUpperCase();
          const msg = String(upsertErr.message || '').toLowerCase();
          if (useSoftDelete && (code === '42703' || code === 'PGRST204' || msg.includes('deleted_at'))) {
            this.customRoadmapsTombstonesReady.set(false);
            const fallbackRows = rows.map(({ deleted_at: _removed, ...rest }) => rest);
            const { error: retryErr } = await this.client
              .from('custom_roadmaps')
              .upsert(fallbackRows, { onConflict: 'user_id,id' });
            if (retryErr) throw retryErr;
          } else {
            throw upsertErr;
          }
        }
      }

      // Only remove roadmaps explicitly deleted by the student on this client (soft-delete tombstone when Migration 005 is ready)
      const explicitDeletes = deletedRoadmapIds.filter((id) => Boolean(id && id.trim()));
      if (explicitDeletes.length > 0) {
        for (const roadmapId of explicitDeletes) {
          await this.deleteCustomRoadmapRow(userId, roadmapId);
        }
      }

      this.syncStatus.set('synced');
      this.lastSyncedAt.set(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      );
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === '42P01' || code === 'PGRST205') {
        this.customRoadmapsTableReady.set(false);
        return false;
      }
      console.error('Supabase syncAllCustomRoadmaps error:', err);
      this.syncError.set('Failed to save custom roadmaps to cloud.');
      this.syncStatus.set(this.isOnline() ? 'error' : 'offline');
      return false;
    }
  }

  async deleteCustomRoadmapRow(userId: string, roadmapId: string): Promise<boolean> {
    if (!this.client || !this.customRoadmapsTableReady()) return false;
    if (!this.isOnline()) return false;
    try {
      if (this.customRoadmapsTombstonesReady()) {
        const { error: softErr } = await this.client
          .from('custom_roadmaps')
          .update({ deleted_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('id', roadmapId);
        if (!softErr) return true;

        const code = String((softErr as { code?: string }).code || '').toUpperCase();
        const msg = String(softErr.message || '').toLowerCase();
        if (code === '42703' || code === 'PGRST204' || msg.includes('deleted_at')) {
          this.customRoadmapsTombstonesReady.set(false);
        } else {
          return false;
        }
      }

      const { error } = await this.client
        .from('custom_roadmaps')
        .delete()
        .eq('user_id', userId)
        .eq('id', roadmapId);
      if (error) throw error;
      return true;
    } catch {
      return false;
    }
  }
}
