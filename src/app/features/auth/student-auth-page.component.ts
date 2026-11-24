import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
  type ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, merge, startWith } from 'rxjs';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

export type AuthPageMode = 'login' | 'register' | 'forgot' | 'reset';

function trimmedMinLengthValidator(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = typeof control.value === 'string' ? control.value.trim() : '';
    return val.length >= min ? null : { trimmedMinLength: { requiredLength: min } };
  };
}

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  if (typeof confirmPassword !== 'string' || confirmPassword.length === 0) {
    return null;
  }
  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-student-auth-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-shell">
      <header class="auth-topbar">
        <a routerLink="/" class="auth-brand-link" aria-label="Return to Rabab Tech Learning Space">
          <span class="brand-icon" aria-hidden="true">R</span>
          <div>
            <strong>Rabab Tech</strong>
            <span>Learning Space</span>
          </div>
        </a>

        <div class="auth-topbar-actions">
          <a routerLink="/" class="secondary-btn">← Public Workspace</a>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle light or dark theme"
            title="Toggle theme"
          >
            <span aria-hidden="true">◐</span>
          </button>
        </div>
      </header>

      <main class="auth-main">
        <section class="auth-card">
          <div class="auth-card-head">
            <span class="eyebrow">Rabab Tech · Student Portal</span>
            <h1>{{ heading() }}</h1>
            <p dir="auto">{{ subtitle() }}</p>
          </div>

          @if (store.supabase.sessionExpired()) {
            <div class="auth-error" role="alert">
              Your previous session expired. Please sign in again to continue syncing your progress.
            </div>
          }

          @if (!store.supabase.configured() && !store.supabase.configLoading()) {
            <div class="auth-error" role="alert">
              Authentication is temporarily unavailable because Supabase server configuration is not set yet.
            </div>
          }

          @if (mode() === 'login') {
            <form class="auth-form" [formGroup]="loginForm" (ngSubmit)="submitLogin()" novalidate>
              <label class="field-group">
                <span>Email Address</span>
                <input
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  placeholder="student@example.com"
                />
                @if (loginForm.controls.email.touched && loginForm.controls.email.invalid) {
                  <small class="field-error">Please enter a valid email address.</small>
                }
              </label>

              <label class="field-group">
                <span>Password</span>
                <div class="password-input-wrap">
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="current-password"
                    placeholder="Enter your password"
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
                @if (loginForm.controls.password.touched && loginForm.controls.password.invalid) {
                  <small class="field-error">Password must be at least 6 characters.</small>
                }
              </label>

              <div class="auth-inline-links">
                <a routerLink="/forgot-password">Forgot password?</a>
              </div>

              @if (errorMsg()) {
                <div class="auth-error" role="alert">{{ errorMsg() }}</div>
              }
              @if (infoMsg()) {
                <div class="auth-info" role="status">{{ infoMsg() }}</div>
              }

              <button
                type="submit"
                class="primary-btn auth-submit-btn"
                [disabled]="submitting() || !store.supabase.configured()"
              >
                {{ submitting() ? 'Signing in...' : 'Sign In to My Workspace' }}
              </button>
            </form>

            <p class="auth-switch-copy">
              New to Rabab Tech?
              <a routerLink="/register" [queryParams]="{ returnUrl: returnUrl() }">Create a free student account</a>
            </p>
          } @else if (mode() === 'register') {
            @if (!store.supabase.registrationEnabled()) {
              <div class="auth-notice" role="status">
                @if (store.supabase.publicSettingsStatus() === 'query_error') {
                  <strong>Registration Availability Unavailable</strong>
                  <p>
                    The server could not verify registration settings from Supabase right now. Please try again shortly or contact the platform administrator.
                  </p>
                } @else {
                  <strong>Registration Currently Closed</strong>
                  <p>
                    New student signups are temporarily paused by the platform administrator. Existing students and administrators can still sign in normally.
                  </p>
                }
                <div class="auth-unavailable-actions">
                  <a routerLink="/login" [queryParams]="{ returnUrl: returnUrl() }" class="primary-btn">
                    Go to Student Sign In
                  </a>
                  <a routerLink="/" class="secondary-btn">Return to Workspace</a>
                </div>
              </div>
            }

            <form class="auth-form" [formGroup]="registerForm" (ngSubmit)="submitRegister()" novalidate>
              <label class="field-group">
                <span>Full Name</span>
                <input
                  type="text"
                  formControlName="fullName"
                  autocomplete="name"
                  placeholder="Your full name"
                />
                @if (registerForm.controls.fullName.touched && registerForm.controls.fullName.invalid) {
                  <small class="field-error">Please enter your full name (at least 2 characters).</small>
                }
              </label>

              <label class="field-group">
                <span>Email Address</span>
                <input
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  placeholder="you@example.com"
                />
                @if (registerForm.controls.email.touched && registerForm.controls.email.invalid) {
                  <small class="field-error">Please enter a valid email address.</small>
                }
              </label>

              <label class="field-group">
                <span>Password</span>
                <div class="password-input-wrap">
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="new-password"
                    placeholder="Minimum 6 characters"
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
                @if (registerForm.controls.password.touched && registerForm.controls.password.invalid) {
                  <small class="field-error">Password must be at least 6 characters.</small>
                }
              </label>

              <label class="field-group">
                <span>Confirm Password</span>
                <div class="password-input-wrap">
                  <input
                    [type]="showConfirmPassword() ? 'text' : 'password'"
                    formControlName="confirmPassword"
                    autocomplete="new-password"
                    placeholder="Re-enter your password"
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    (click)="showConfirmPassword.set(!showConfirmPassword())"
                    [attr.aria-label]="showConfirmPassword() ? 'Hide confirm password' : 'Show confirm password'"
                  >
                    {{ showConfirmPassword() ? 'Hide' : 'Show' }}
                  </button>
                </div>
                @if (registerForm.controls.confirmPassword.touched && registerForm.controls.confirmPassword.hasError('required')) {
                  <small class="field-error">Please confirm your password.</small>
                } @else if (passwordMismatch()) {
                  <small class="field-error">Passwords do not match.</small>
                }
              </label>

              @if (errorMsg()) {
                <div class="auth-error" role="alert">{{ errorMsg() }}</div>
              }
              @if (infoMsg()) {
                <div class="auth-info" role="status">{{ infoMsg() }}</div>
              }

              <button
                type="submit"
                class="primary-btn auth-submit-btn"
                [disabled]="registerSubmitDisabled()"
              >
                {{ submitting() ? 'Creating Account...' : 'Create Student Account' }}
              </button>
            </form>

            <p class="auth-switch-copy">
              Already have an account?
              <a routerLink="/login" [queryParams]="{ returnUrl: returnUrl() }">Sign in</a>
            </p>
          } @else if (mode() === 'forgot') {
            <form class="auth-form" [formGroup]="forgotForm" (ngSubmit)="submitForgot()" novalidate>
              <label class="field-group">
                <span>Registered Email Address</span>
                <input
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  placeholder="student@example.com"
                />
                @if (forgotForm.controls.email.touched && forgotForm.controls.email.invalid) {
                  <small class="field-error">Please enter a valid email address.</small>
                }
              </label>

              @if (errorMsg()) {
                <div class="auth-error" role="alert">{{ errorMsg() }}</div>
              }
              @if (infoMsg()) {
                <div class="auth-info" role="status">{{ infoMsg() }}</div>
              }

              <button
                type="submit"
                class="primary-btn auth-submit-btn"
                [disabled]="submitting() || !store.supabase.configured()"
              >
                {{ submitting() ? 'Sending Reset Link...' : 'Send Password Reset Email' }}
              </button>
            </form>

            <p class="auth-switch-copy">
              Remembered your password?
              <a routerLink="/login">Back to Sign In</a>
            </p>
          } @else {
            <form class="auth-form" [formGroup]="resetForm" (ngSubmit)="submitReset()" novalidate>
              <label class="field-group">
                <span>New Password</span>
                <div class="password-input-wrap">
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="new-password"
                    placeholder="Minimum 6 characters"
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
                @if (resetForm.controls.password.touched && resetForm.controls.password.invalid) {
                  <small class="field-error">Password must be at least 6 characters.</small>
                }
              </label>

              <label class="field-group">
                <span>Confirm New Password</span>
                <div class="password-input-wrap">
                  <input
                    [type]="showConfirmPassword() ? 'text' : 'password'"
                    formControlName="confirmPassword"
                    autocomplete="new-password"
                    placeholder="Re-enter your new password"
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    (click)="showConfirmPassword.set(!showConfirmPassword())"
                    [attr.aria-label]="showConfirmPassword() ? 'Hide confirm password' : 'Show confirm password'"
                  >
                    {{ showConfirmPassword() ? 'Hide' : 'Show' }}
                  </button>
                </div>
                @if (resetPasswordMismatch()) {
                  <small class="field-error">Passwords do not match.</small>
                }
              </label>

              @if (errorMsg()) {
                <div class="auth-error" role="alert">{{ errorMsg() }}</div>
              }
              @if (infoMsg()) {
                <div class="auth-info" role="status">{{ infoMsg() }}</div>
              }

              <button
                type="submit"
                class="primary-btn auth-submit-btn"
                [disabled]="submitting() || !store.supabase.configured()"
              >
                {{ submitting() ? 'Updating Password...' : 'Update Password' }}
              </button>
            </form>

            <p class="auth-switch-copy">
              <a routerLink="/login">Return to Sign In</a>
            </p>
          }
        </section>
      </main>
    </div>
  `,
})
export class StudentAuthPageComponent implements OnInit {
  readonly store = inject(TrackerStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly mode = signal<AuthPageMode>('login');
  readonly returnUrl = signal('/dashboard');
  readonly submitting = signal(false);
  readonly errorMsg = signal('');
  readonly infoMsg = signal('');
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);

  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  readonly registerForm = new FormGroup(
    {
      fullName: new FormControl('', {
        nonNullable: true,
        validators: [
          Validators.required,
          trimmedMinLengthValidator(2),
          Validators.maxLength(120),
        ],
      }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email, Validators.maxLength(254)],
      }),
      password: new FormControl('', {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.minLength(6),
          Validators.maxLength(128),
        ],
      }),
      confirmPassword: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
    },
    { validators: [passwordsMatchValidator] },
  );

  private readonly registerFormValid = toSignal(
    merge(this.registerForm.statusChanges, this.registerForm.valueChanges).pipe(
      startWith(null),
      map(() => this.registerForm.valid),
    ),
    { initialValue: this.registerForm.valid },
  );

  readonly registerSubmitDisabled = computed(
    () =>
      this.submitting() ||
      !this.store.supabase.configured() ||
      !this.store.supabase.registrationEnabled() ||
      !this.registerFormValid(),
  );

  readonly forgotForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  readonly resetForm = new FormGroup({
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly heading = computed(() => {
    switch (this.mode()) {
      case 'register':
        return 'Create Student Account';
      case 'forgot':
        return 'Reset Your Password';
      case 'reset':
        return 'Choose a New Password';
      default:
        return 'Student Sign In';
    }
  });

  readonly subtitle = computed(() => {
    switch (this.mode()) {
      case 'register':
        return 'سجّل حساب مجاني علشان تفتح كل الدروس وتحفظ تقدمك وخرائطك المخصصة.';
      case 'forgot':
        return 'أدخل بريدك الإلكتروني وهنبعتلك رابط آمن لإعادة تعيين كلمة المرور.';
      case 'reset':
        return 'أدخل كلمة المرور الجديدة لحسابك.';
      default:
        return 'ادخل لحسابك علشان تكمل مسارك التعليمي وتزامن تقدمك بين كل أجهزتك.';
    }
  });

  passwordMismatch(): boolean {
    const c = this.registerForm.controls;
    return (
      (c.confirmPassword.touched || c.confirmPassword.dirty) &&
      c.confirmPassword.value.length > 0 &&
      c.password.value !== c.confirmPassword.value
    );
  }

  resetPasswordMismatch(): boolean {
    const c = this.resetForm.controls;
    return c.confirmPassword.touched && c.password.value !== c.confirmPassword.value;
  }

  ngOnInit(): void {
    const routeMode = this.route.snapshot.data['mode'] as AuthPageMode | undefined;
    if (routeMode) {
      this.mode.set(routeMode);
    }
    const rawReturn = this.route.snapshot.queryParamMap.get('returnUrl');
    if (rawReturn && rawReturn.startsWith('/') && !rawReturn.startsWith('//')) {
      this.returnUrl.set(rawReturn);
    }
    void this.store.supabase.initialize().then(() => {
      if (
        this.mode() === 'register' &&
        this.store.supabase.configured() &&
        !this.store.supabase.registrationEnabled()
      ) {
        void this.store.supabase.refreshPublicSettings();
      }
    });
  }

  async submitLogin(): Promise<void> {
    this.errorMsg.set('');
    this.infoMsg.set('');
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid) return;

    const { email, password } = this.loginForm.getRawValue();
    this.submitting.set(true);
    try {
      const res = await this.store.supabase.signIn(email.trim(), password);
      if (res.error) {
        this.errorMsg.set(res.error);
        return;
      }
      this.store.showToast('Welcome back to Learning Space!', 'success');
      await this.router.navigateByUrl(this.returnUrl());
    } finally {
      this.submitting.set(false);
    }
  }

  async submitRegister(): Promise<void> {
    if (this.submitting()) return;
    this.errorMsg.set('');
    this.infoMsg.set('');
    if (!this.store.supabase.registrationEnabled()) {
      this.errorMsg.set(
        this.store.supabase.publicSettingsStatus() === 'query_error'
          ? 'Registration availability could not be verified from the server right now. Please try again shortly.'
          : 'New student registration is currently closed by the platform administrator.',
      );
      return;
    }
    this.registerForm.markAllAsTouched();

    const { fullName, email, password, confirmPassword } = this.registerForm.getRawValue();
    if (this.registerForm.invalid || password !== confirmPassword) {
      if (password !== confirmPassword) {
        this.errorMsg.set('Passwords do not match.');
      }
      return;
    }

    this.submitting.set(true);
    try {
      const res = await this.store.supabase.signUp(email.trim(), password, fullName);
      if (res.error) {
        this.errorMsg.set(res.error);
        return;
      }
      if (res.needsConfirmation) {
        this.infoMsg.set(
          'Account created! Please check your email inbox to confirm your address before signing in.',
        );
        this.registerForm.reset({ fullName: '', email: '', password: '', confirmPassword: '' });
      } else {
        this.store.showToast('Account created! Your learning workspace is ready.', 'success');
        await this.router.navigateByUrl(this.returnUrl());
      }
    } finally {
      this.submitting.set(false);
    }
  }

  async submitForgot(): Promise<void> {
    this.errorMsg.set('');
    this.infoMsg.set('');
    this.forgotForm.markAllAsTouched();
    if (this.forgotForm.invalid) return;

    this.submitting.set(true);
    try {
      const res = await this.store.supabase.sendPasswordReset(
        this.forgotForm.controls.email.value.trim(),
      );
      if (res.error) {
        this.errorMsg.set(res.error);
        return;
      }
      this.infoMsg.set(
        'If an account exists for that email, a password reset link has been sent.',
      );
    } finally {
      this.submitting.set(false);
    }
  }

  async submitReset(): Promise<void> {
    this.errorMsg.set('');
    this.infoMsg.set('');
    this.resetForm.markAllAsTouched();

    const { password, confirmPassword } = this.resetForm.getRawValue();
    if (this.resetForm.invalid || password !== confirmPassword) {
      if (password !== confirmPassword) {
        this.errorMsg.set('Passwords do not match.');
      }
      return;
    }

    if (!this.store.supabase.user()) {
      this.errorMsg.set(
        'Your recovery link is missing or expired. Please request a new password reset email.',
      );
      return;
    }

    this.submitting.set(true);
    try {
      const res = await this.store.supabase.updatePassword(password);
      if (res.error) {
        this.errorMsg.set(res.error);
        return;
      }
      this.store.showToast('Password updated successfully!', 'success');
      await this.router.navigateByUrl('/dashboard');
    } finally {
      this.submitting.set(false);
    }
  }
}
