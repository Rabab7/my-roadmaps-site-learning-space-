import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

const ENV_TEMPLATE = `SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
SUPABASE_ANON_KEY="YOUR_SUPABASE_PUBLISHABLE_ANON_KEY"`;

const SUPABASE_SCHEMA_SQL = `-- Learning Space — Supabase PostgreSQL Schema & Row Level Security
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create table if not exists public.user_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lessons jsonb not null default '{}'::jsonb,
  resources jsonb not null default '{}'::jsonb,
  exercises jsonb not null default '{}'::jsonb,
  checklists jsonb not null default '{}'::jsonb,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

drop policy if exists "Users can view own progress" on public.user_progress;
create policy "Users can view own progress"
  on public.user_progress for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own progress" on public.user_progress;
create policy "Users can insert own progress"
  on public.user_progress for insert with check (auth.uid() = user_id);

drop policy if exists "Users can update own progress" on public.user_progress;
create policy "Users can update own progress"
  on public.user_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete own progress" on public.user_progress;
create policy "Users can delete own progress"
  on public.user_progress for delete using (auth.uid() = user_id);

create table if not exists public.custom_resources (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null,
  name text not null,
  url text not null,
  language text not null default 'English' check (language in ('Arabic', 'English')),
  type text not null default 'Articles & Tutorials',
  description text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.custom_resources enable row level security;

drop policy if exists "Users can view own custom resources" on public.custom_resources;
create policy "Users can view own custom resources"
  on public.custom_resources for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own custom resources" on public.custom_resources;
create policy "Users can insert own custom resources"
  on public.custom_resources for insert with check (auth.uid() = user_id);

drop policy if exists "Users can update own custom resources" on public.custom_resources;
create policy "Users can update own custom resources"
  on public.custom_resources for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete own custom resources" on public.custom_resources;
create policy "Users can delete own custom resources"
  on public.custom_resources for delete using (auth.uid() = user_id);

create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles for each row execute function public.handle_updated_at();

drop trigger if exists set_user_progress_updated_at on public.user_progress;
create trigger set_user_progress_updated_at
  before update on public.user_progress for each row execute function public.handle_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;

  insert into public.user_progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();`;

@Component({
  selector: 'app-supabase-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="supabase-page">
      <div class="supabase-page-inner">
        <header class="supabase-topbar">
          <a routerLink="/" class="secondary-btn supabase-back-link">
            ← Back to Learning Space
          </a>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle light or dark theme"
            title="Toggle theme"
          >
            <span aria-hidden="true">◐</span>
          </button>
        </header>

        <section class="supabase-hero-card">
          <div class="supabase-status-row">
            <span class="eyebrow">Private Integration Console · /supabase</span>
            <span
              class="supabase-status-badge"
              [class.is-connected]="store.supabase.configured()"
            >
              {{ store.supabase.configured() ? 'Connected via Server Config' : 'Not Connected Yet' }}
            </span>
          </div>
          <h1>Supabase Cloud Sync &amp; Database Setup</h1>
          <p dir="auto">
            الصفحة دي مخفية عن المستخدمين العاديين ومخصصة ليك انت بس علشان تربط المشروع بـ Supabase وتدير المزامنة السحابية وقت ما تكون جاهز للـ Production.
          </p>
        </section>

        <div class="supabase-grid">
          <!-- Connection & Account Panel -->
          <section class="supabase-panel">
            <h2>1. Connection &amp; Account Sync</h2>

            @if (!store.supabase.configured()) {
              @if (store.supabase.configError(); as cfgErr) {
                <div class="auth-error" role="alert">
                  <strong>Runtime Config Error:</strong> {{ cfgErr }}
                </div>
              }
              <div class="auth-notice" dir="auto">
                <strong>الربط مع Supabase لسه متفعلش على السيرفر</strong>
                <p>
                  المشروع شغال حالياً بكفاءة على التخزين المحلي (<code>learningTracker_v2</code>) مع تصدير واستيراد JSON بدون أي تأثير على المستخدمين.
                </p>
                <p>
                  لأسباب أمنية، لا يتم حفظ مفاتيح أو إعدادات السيرفر داخل المتصفح — السيرفر بيقرأ متغيرين البيئة <code>SUPABASE_URL</code> و <code>SUPABASE_ANON_KEY</code> تلقائياً من السيرفر عبر <code>/api/public-config</code>.
                </p>
              </div>

              <div class="code-snippet-block">
                <div class="code-snippet-head">
                  <span>Environment Variables (.env / Hosting Secrets)</span>
                  <button type="button" class="note-jump-btn" (click)="copyEnvTemplate()">
                    Copy Variables
                  </button>
                </div>
                <pre class="sql-preview"><code>{{ envTemplate }}</code></pre>
              </div>

              <div class="supabase-steps" dir="auto">
                <h3>الخطوات المطلوبة بعد تشغيل كود الـ SQL:</h3>
                <ol>
                  <li>
                    من لوحة <strong>Supabase Dashboard</strong> ادخل على <strong>Project Settings → API</strong> (أو <strong>Data API</strong> و <strong>API Keys</strong>).
                  </li>
                  <li>
                    انسخ <strong>Project URL</strong> وحطه في <code>SUPABASE_URL</code>، وانسخ مفتاح <strong>anon / publishable</strong> (ممنوع استخدام <code>service_role</code>) وحطه في <code>SUPABASE_ANON_KEY</code>.
                  </li>
                  <li>
                    <strong>أين تضع المتغيرين؟</strong>
                    لو مشغّل المشروع محلياً: أنشئ ملف <code>.env</code> في جذر المشروع (بجانب <code>.env.example</code>) وضع فيه السطرين ثم أعد تشغيل السيرفر.
                    أما على الاستضافة (Cloud Run / Vercel / Railway / Render): أضفهم في <strong>Environment Variables / Secrets</strong> ثم أعد النشر.
                  </li>
                  <li>
                    من <strong>Supabase → Authentication → URL Configuration</strong> أضف رابط موقعك في <strong>Site URL</strong> و <strong>Redirect URLs</strong>.
                  </li>
                  <li>
                    بعد حفظهم وإعادة تشغيل السيرفر، اضغط الزر بالأسفل لإعادة الفحص — هتظهرلك شاشة تسجيل الدخول والمزامنة تلقائياً هنا.
                  </li>
                </ol>
              </div>

              <div class="custom-roadmap-form-actions">
                <button
                  type="button"
                  class="primary-btn"
                  [disabled]="checking()"
                  (click)="checkConnection()"
                >
                  {{ checking() ? 'Checking Server Config...' : 'Re-check Server Connection' }}
                </button>
              </div>
            } @else if (store.supabase.user(); as user) {
              <div class="auth-account-card">
                <div class="auth-user-row">
                  <div class="auth-avatar" aria-hidden="true">
                    {{ (user.email || 'U').slice(0, 1).toUpperCase() }}
                  </div>
                  <div>
                    <strong>{{ user.email }}</strong>
                    <span class="auth-status-sub">
                      Sync Status: {{ store.supabase.syncStatus() }}
                      @if (store.supabase.lastSyncedAt(); as syncedAt) {
                        · Last synced {{ syncedAt }}
                      }
                    </span>
                  </div>
                </div>

                <div class="auth-actions-stack">
                  <button type="button" class="primary-btn" (click)="store.syncNowToCloud()">
                    Force Sync Local Progress to Supabase
                  </button>
                  <button type="button" class="secondary-btn" (click)="handleSignOut()">
                    Sign Out (Keep Local Copy)
                  </button>
                </div>
              </div>
            } @else {
              <div class="auth-tabs" role="tablist">
                <button
                  type="button"
                  class="auth-tab"
                  [class.active]="mode() === 'signin'"
                  (click)="mode.set('signin'); errorMsg.set('')"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  class="auth-tab"
                  [class.active]="mode() === 'signup'"
                  (click)="mode.set('signup'); errorMsg.set('')"
                >
                  Create Account
                </button>
              </div>

              <form class="auth-form" [formGroup]="authForm" (ngSubmit)="submit()">
                @if (mode() === 'signup') {
                  <label class="field-group">
                    <span>Full Name</span>
                    <input
                      type="text"
                      formControlName="fullName"
                      placeholder="Your name"
                    />
                  </label>
                }

                <label class="field-group">
                  <span>Email Address</span>
                  <input
                    type="email"
                    formControlName="email"
                    placeholder="you@example.com"
                  />
                </label>

                <label class="field-group">
                  <span>Password</span>
                  <input
                    type="password"
                    formControlName="password"
                    placeholder="Minimum 6 characters"
                  />
                </label>

                @if (errorMsg()) {
                  <div class="auth-error" role="alert">{{ errorMsg() }}</div>
                }
                @if (infoMsg()) {
                  <div class="auth-info" role="status">{{ infoMsg() }}</div>
                }

                <button type="submit" class="primary-btn auth-submit-btn" [disabled]="submitting()">
                  @if (submitting()) {
                    Connecting...
                  } @else if (mode() === 'signin') {
                    Sign In &amp; Sync Progress
                  } @else {
                    Create Account &amp; Sync
                  }
                </button>
              </form>
            }
          </section>

          <!-- Database SQL Schema Panel -->
          <section class="supabase-panel">
            <div class="code-snippet-head">
              <h2>2. Database Schema (SQL Editor)</h2>
              <button type="button" class="note-jump-btn" (click)="copySchemaSql()">
                Copy SQL Schema
              </button>
            </div>
            <p class="supabase-panel-sub" dir="auto">
              شغّل الكود ده مرة واحدة في <strong>Supabase → SQL Editor</strong> علشان ينشئ جداول <code>profiles</code> و <code>user_progress</code> و <code>custom_resources</code> مع الحماية الكاملة (RLS).
            </p>
            <pre class="sql-preview sql-preview-tall"><code>{{ schemaSql }}</code></pre>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class SupabasePageComponent {
  readonly store = inject(TrackerStoreService);

  readonly envTemplate = ENV_TEMPLATE;
  readonly schemaSql = SUPABASE_SCHEMA_SQL;

  readonly mode = signal<'signin' | 'signup'>('signin');
  readonly submitting = signal(false);
  readonly checking = signal(false);
  readonly errorMsg = signal('');
  readonly infoMsg = signal('');

  readonly authForm = new FormGroup({
    fullName: new FormControl('', { nonNullable: true }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  async checkConnection(): Promise<void> {
    this.checking.set(true);
    try {
      const ok = await this.store.supabase.refreshConfig();
      const cfgErr = this.store.supabase.configError();
      if (ok) {
        this.store.showToast('Supabase connected via server config!', 'success');
      } else if (cfgErr) {
        this.store.showToast(cfgErr, 'error');
      } else {
        this.store.showToast(
          'SUPABASE_URL / SUPABASE_ANON_KEY are not set in server environment yet.',
          'error',
        );
      }
    } finally {
      this.checking.set(false);
    }
  }

  async copyEnvTemplate(): Promise<void> {
    await this.copyText(this.envTemplate, 'Environment variable template copied.');
  }

  async copySchemaSql(): Promise<void> {
    await this.copyText(this.schemaSql, 'Supabase SQL schema copied to clipboard.');
  }

  private async copyText(text: string, successMessage: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.store.showToast(successMessage, 'success');
    } catch {
      this.store.showToast('Could not copy automatically — please select and copy the text manually.', 'error');
    }
  }

  async submit(): Promise<void> {
    this.errorMsg.set('');
    this.infoMsg.set('');

    const { email, password, fullName } = this.authForm.getRawValue();
    if (!email.trim() || password.length < 6) {
      this.errorMsg.set('Please enter a valid email and a password of at least 6 characters.');
      return;
    }

    this.submitting.set(true);
    try {
      if (this.mode() === 'signin') {
        const res = await this.store.supabase.signIn(email.trim(), password);
        if (res.error) {
          this.errorMsg.set(res.error);
        } else {
          this.store.showToast('Signed in! Cloud sync is active.', 'success');
        }
      } else {
        const res = await this.store.supabase.signUp(email.trim(), password, fullName);
        if (res.error) {
          this.errorMsg.set(res.error);
        } else if (res.needsConfirmation) {
          this.infoMsg.set(
            'Account created! Please check your email to confirm your address before signing in.',
          );
        } else {
          this.store.showToast('Account created and synced!', 'success');
        }
      }
    } finally {
      this.submitting.set(false);
    }
  }

  async handleSignOut(): Promise<void> {
    await this.store.supabase.signOut();
    this.store.showToast('Signed out. Local progress remains safely saved.');
  }
}
