import { Injectable, signal } from '@angular/core';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import type {
  CustomResource,
  LearningTrackerState,
  ResourceCategory,
  ResourceLanguage,
  ThemeMode,
} from '../models/curriculum.models';

export interface CloudProgressPayload {
  lessons: Record<string, boolean>;
  resources: Record<string, boolean>;
  exercises: Record<string, boolean>;
  checklists: Record<string, boolean>;
  customResources: Record<string, CustomResource[]>;
  theme: ThemeMode;
}

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface PublicConfigResponse {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  configured?: boolean;
}

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private client: SupabaseClient | null = null;
  private activeConfigKey: string | null = null;
  private initPromise: Promise<void> | null = null;
  private authSubscription: { unsubscribe: () => void } | null = null;
  private authListeners: Array<(user: User | null) => void> = [];

  readonly configured = signal(false);
  readonly authReady = signal(false);
  readonly configLoading = signal(false);
  readonly configError = signal<string | null>(null);
  readonly user = signal<User | null>(null);
  readonly syncStatus = signal<CloudSyncStatus>('local');
  readonly lastSyncedAt = signal<string | null>(null);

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

          if (cfg.configured === true) {
            url = (cfg.supabaseUrl || '').trim();
            anonKey = (cfg.supabaseAnonKey || '').trim();
          } else {
            this.resetToLocalMode();
            return;
          }
        } catch {
          this.configError.set('Failed to fetch runtime Supabase configuration from /api/public-config.');
          this.resetToLocalMode();
          return;
        }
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
      this.configured.set(true);

      try {
        const { data } = await this.client.auth.getSession();
        const initialUser = data.session?.user ?? null;
        this.user.set(initialUser);
        this.syncStatus.set(initialUser ? 'synced' : 'local');
        this.notifyListeners(initialUser);
      } catch {
        this.user.set(null);
        this.syncStatus.set('local');
      } finally {
        this.authReady.set(true);
      }

      const { data: authListenerData } = this.client.auth.onAuthStateChange((_event, session) => {
        const nextUser = session?.user ?? null;
        this.user.set(nextUser);
        this.syncStatus.set(nextUser ? 'synced' : 'local');
        this.notifyListeners(nextUser);
      });
      this.authSubscription = authListenerData.subscription;
    } finally {
      this.configLoading.set(false);
    }
  }

  private resetToLocalMode(): void {
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
    this.client = null;
    this.activeConfigKey = null;
    this.configured.set(false);
    this.user.set(null);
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

  onAuthChange(cb: (user: User | null) => void): () => void {
    this.authListeners.push(cb);
    return () => {
      this.authListeners = this.authListeners.filter((fn) => fn !== cb);
    };
  }

  private notifyListeners(user: User | null): void {
    this.authListeners.forEach((fn) => fn(user));
  }

  async signIn(email: string, password: string): Promise<{ error: string | null }> {
    if (!this.client) return { error: 'Supabase is not configured in environment yet.' };
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }

  async signUp(
    email: string,
    password: string,
    fullName: string,
  ): Promise<{ error: string | null; needsConfirmation: boolean }> {
    if (!this.client) {
      return { error: 'Supabase is not configured in environment yet.', needsConfirmation: false };
    }
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim() },
      },
    });
    if (error) return { error: error.message, needsConfirmation: false };
    return { error: null, needsConfirmation: !data.session };
  }

  async signOut(): Promise<void> {
    if (!this.client) return;
    await this.client.auth.signOut();
    this.user.set(null);
    this.syncStatus.set('local');
    this.lastSyncedAt.set(null);
  }

  async fetchCloudProgress(userId: string): Promise<CloudProgressPayload | null> {
    if (!this.client) return null;
    this.syncStatus.set('syncing');
    try {
      const [progressRes, customRes] = await Promise.all([
        this.client
          .from('user_progress')
          .select('lessons, resources, exercises, checklists, theme')
          .eq('user_id', userId)
          .maybeSingle(),
        this.client
          .from('custom_resources')
          .select('id, lesson_id, name, url, language, type, description')
          .eq('user_id', userId),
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

      this.syncStatus.set('synced');
      this.lastSyncedAt.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

      if (!progressRes.data) {
        return {
          lessons: {},
          resources: {},
          exercises: {},
          checklists: {},
          customResources: customMap,
          theme: 'light',
        };
      }

      return {
        lessons: (progressRes.data.lessons as Record<string, boolean>) || {},
        resources: (progressRes.data.resources as Record<string, boolean>) || {},
        exercises: (progressRes.data.exercises as Record<string, boolean>) || {},
        checklists: (progressRes.data.checklists as Record<string, boolean>) || {},
        customResources: customMap,
        theme: progressRes.data.theme === 'dark' ? 'dark' : 'light',
      };
    } catch (err) {
      console.error('Supabase fetchCloudProgress error:', err);
      this.syncStatus.set('error');
      return null;
    }
  }

  async upsertCloudProgress(userId: string, state: LearningTrackerState): Promise<boolean> {
    if (!this.client) return false;
    this.syncStatus.set('syncing');
    try {
      const { error } = await this.client.from('user_progress').upsert(
        {
          user_id: userId,
          lessons: state.lessons,
          resources: state.resources,
          exercises: state.exercises,
          checklists: state.checklists,
          theme: state.theme,
        },
        { onConflict: 'user_id' },
      );

      if (error) throw error;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      return true;
    } catch (err) {
      console.error('Supabase upsertCloudProgress error:', err);
      this.syncStatus.set('error');
      return false;
    }
  }

  async upsertCustomResource(userId: string, lessonId: string, resource: CustomResource): Promise<boolean> {
    if (!this.client) return false;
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
      this.lastSyncedAt.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      return true;
    } catch (err) {
      console.error('Supabase upsertCustomResource error:', err);
      this.syncStatus.set('error');
      return false;
    }
  }

  async deleteCustomResource(userId: string, resourceId: string): Promise<boolean> {
    if (!this.client) return false;
    this.syncStatus.set('syncing');
    try {
      const { error } = await this.client
        .from('custom_resources')
        .delete()
        .eq('user_id', userId)
        .eq('id', resourceId);
      if (error) throw error;
      this.syncStatus.set('synced');
      this.lastSyncedAt.set(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      return true;
    } catch (err) {
      console.error('Supabase deleteCustomResource error:', err);
      this.syncStatus.set('error');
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
}
