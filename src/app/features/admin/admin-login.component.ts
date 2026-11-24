import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-admin-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-shell">
      <header class="auth-topbar">
        <a routerLink="/" class="auth-brand-link">
          <span class="brand-icon" aria-hidden="true">R</span>
          <div>
            <strong>Rabab Tech</strong>
            <span>Super Admin Console</span>
          </div>
        </a>

        <div class="auth-topbar-actions">
          <a routerLink="/" class="secondary-btn">← Public Workspace</a>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle light or dark theme"
          >
            <span aria-hidden="true">◐</span>
          </button>
        </div>
      </header>

      <main class="auth-main">
        <section class="auth-card">
          <div class="auth-card-head">
            <span class="eyebrow">Owner Access Only · Server Verified</span>
            <h1>Super Admin Sign In</h1>
            <p dir="auto">
              تسجيل الدخول هنا مخصص فقط لمالك منصة Rabab Tech المسجل في جدول <code>platform_admins</code>. لا يوجد تسجيل حسابات أدمن جديدة.
            </p>
          </div>

          @if (!store.supabase.configured() && !store.supabase.configLoading()) {
            <div class="auth-error" role="alert">
              Authentication is temporarily unavailable because Supabase server configuration is not set yet.
            </div>
          }

          @if (isServerUnavailable()) {
            <div class="auth-error" role="alert">
              <strong>Admin Verification Temporarily Unavailable</strong>
              <p>
                {{
                  store.supabase.adminAuthError() ||
                    'The server could not verify your Super Admin session right now (missing server role key or temporary connection error). Your session has been preserved.'
                }}
              </p>
              <div class="auth-unavailable-actions">
                <button
                  type="button"
                  class="primary-btn"
                  [disabled]="retrying()"
                  (click)="retryVerification()"
                >
                  {{ retrying() ? 'Retrying...' : '↻ Retry Verification' }}
                </button>
                <a routerLink="/dashboard" class="secondary-btn">Back to Workspace</a>
              </div>
            </div>
          } @else if (
            store.supabase.user() &&
            store.supabase.adminChecked() &&
            !store.supabase.isAdmin() &&
            !errorMsg()
          ) {
            <div class="auth-notice" role="status">
              <strong>Active session: {{ store.supabase.user()?.email }}</strong>
              <p>
                {{
                  store.supabase.adminAuthError() ||
                    'This account does not have Super Admin access. Sign in with the owner account or return to your student dashboard.'
                }}
              </p>
            </div>
          }

          <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <label class="field-group">
              <span>Owner Email</span>
              <input
                type="email"
                formControlName="email"
                autocomplete="email"
                placeholder="owner@rababtech.com"
              />
            </label>

            <label class="field-group">
              <span>Password</span>
              <div class="password-input-wrap">
                <input
                  [type]="showPassword() ? 'text' : 'password'"
                  formControlName="password"
                  autocomplete="current-password"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  class="password-toggle-btn"
                  (click)="showPassword.set(!showPassword())"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                >
                  {{ showPassword() ? 'Hide' : 'Show' }}
                </button>
              </div>
            </label>

            @if (errorMsg()) {
              <div class="auth-error" role="alert">{{ errorMsg() }}</div>
            }

            <button
              type="submit"
              class="primary-btn auth-submit-btn"
              [disabled]="submitting() || !store.supabase.configured()"
            >
              {{ submitting() ? 'Verifying Super Admin...' : 'Sign In & Verify Authority' }}
            </button>
          </form>

          <p class="auth-switch-copy">
            Looking for student access?
            <a routerLink="/login">Go to Student Login</a>
          </p>
        </section>
      </main>
    </div>
  `,
})
export class AdminLoginComponent implements OnInit {
  readonly store = inject(TrackerStoreService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly retrying = signal(false);
  readonly errorMsg = signal('');
  readonly unavailableReason = signal(false);

  readonly isServerUnavailable = computed(() => {
    if (!this.store.supabase.user()) return false;
    const status = this.store.supabase.adminAuthStatus();
    if (this.store.supabase.adminChecked() && !this.store.supabase.isAdmin()) {
      return status === 503 || status === 500 || status === null;
    }
    return this.unavailableReason() && status !== 403 && status !== 401;
  });

  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  async ngOnInit(): Promise<void> {
    this.unavailableReason.set(
      this.route.snapshot.queryParamMap.get('reason') === 'unavailable',
    );
    await this.store.supabase.initialize();
    if (this.store.supabase.user()) {
      const ok = await this.store.supabase.verifyAdminSession(this.unavailableReason());
      if (ok) {
        await this.router.navigateByUrl('/admin');
      }
    }
  }

  async retryVerification(): Promise<void> {
    this.retrying.set(true);
    this.errorMsg.set('');
    try {
      const ok = await this.store.supabase.verifyAdminSession(true);
      if (ok) {
        this.unavailableReason.set(false);
        this.store.showToast('Super Admin session verified.', 'success');
        await this.router.navigateByUrl('/admin');
      }
    } finally {
      this.retrying.set(false);
    }
  }

  async submit(): Promise<void> {
    this.errorMsg.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.errorMsg.set('Please enter a valid owner email and password.');
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);

    try {
      const signInRes = await this.store.supabase.signIn(email.trim(), password);
      if (signInRes.error) {
        this.errorMsg.set(signInRes.error);
        return;
      }

      const isAdmin = await this.store.supabase.verifyAdminSession(true);
      if (!isAdmin) {
        const status = this.store.supabase.adminAuthStatus();
        const rejectionMessage =
          this.store.supabase.adminAuthError() ||
          'This account is authenticated as a standard student and is not registered in platform_admins.';
        if (status === 403) {
          await this.store.supabase.signOut();
          this.errorMsg.set(rejectionMessage);
        } else if (status === 503 || status === 500 || status === null) {
          // Preserve valid session while showing unavailability banner
          this.unavailableReason.set(true);
        } else {
          this.errorMsg.set(rejectionMessage);
        }
        return;
      }

      this.unavailableReason.set(false);
      this.store.showToast('Super Admin session verified.', 'success');
      await this.router.navigateByUrl('/admin');
    } finally {
      this.submitting.set(false);
    }
  }
}
