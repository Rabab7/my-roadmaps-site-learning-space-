import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { UserMenuComponent } from '../shared/user-menu.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

@Component({
  selector: 'app-student-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, SidebarComponent, UserMenuComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <div class="app-shell">
      <header class="mobile-header">
        <div class="mobile-brand">
          <div class="brand-icon" aria-hidden="true">R</div>
          <div class="mobile-brand-copy">
            <strong>Rabab Tech · Learning Space</strong>
            <span>My Profile</span>
          </div>
        </div>

        <div class="mobile-header-actions">
          <app-user-menu [compact]="true" placement="mobile" />
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle light or dark theme"
            title="Toggle theme"
          >
            <span aria-hidden="true">◐</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleMobileMenu()"
            [attr.aria-expanded]="store.mobileMenuOpen()"
            aria-label="Open navigation menu"
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </header>

      <app-sidebar />

      <main class="main-content">
        <header class="topbar">
          <div class="topbar-title-group">
            <p class="eyebrow">Rabab Tech · Student Account</p>
            <h1>My Profile</h1>
            <p>Manage your display name, profile photo, password security, and cloud sync status.</p>
          </div>

          <div class="topbar-meta">
            <div class="topbar-auth-strip">
              <span
                class="sync-pill"
                [class.is-synced]="store.supabase.syncStatus() === 'synced'"
                [class.is-unsaved]="store.supabase.syncStatus() === 'unsaved' || store.supabase.syncStatus() === 'syncing' || store.supabase.syncStatus() === 'loading'"
                [class.is-offline]="store.supabase.syncStatus() === 'offline'"
                [class.is-error]="store.supabase.syncStatus() === 'error'"
              >
                {{ syncStatusLabel() }}
              </span>
              <app-user-menu placement="topbar" />
            </div>
          </div>
        </header>

        <section class="profile-page" aria-label="Student Profile Settings">
          <div class="profile-grid">
            <!-- Avatar Card -->
            <article class="profile-card">
              <div class="profile-card-head">
                <div>
                  <span class="eyebrow">Identity</span>
                  <h2>Profile Picture</h2>
                </div>
              </div>

              <div class="profile-avatar-row">
                <div class="profile-avatar-lg" aria-hidden="true">
                  @if (displayedAvatarUrl(); as url) {
                    <img
                      [src]="url"
                      [alt]="store.displayStudentName()"
                      (error)="onAvatarLoadError()"
                    />
                  } @else {
                    <span>{{ store.studentInitials() }}</span>
                  }
                </div>

                <div class="profile-avatar-meta">
                  <strong dir="auto">{{ store.displayStudentName() }}</strong>
                  <span>{{ store.supabase.user()?.email }}</span>
                  <small>PNG, JPG, or WebP · Max 2 MB</small>
                </div>
              </div>

              @if (!store.supabase.avatarFeatureReady()) {
                <div class="profile-migration-note" role="status">
                  <strong>Avatar Storage Setup Not Complete Yet</strong>
                  <p>
                    Cloud avatar storage is not set up on Supabase yet. Required column
                    <code>profiles.avatar_path</code> and the private <code>avatars</code> Storage
                    bucket (Migration 002) must be applied before profile pictures can be uploaded and saved.
                  </p>
                </div>
              }

              @if (displayedAvatarError(); as errMsg) {
                <div class="auth-error" role="alert">{{ errMsg }}</div>
              }
              @if (avatarSuccess()) {
                <div class="auth-notice" role="status">
                  <strong>Updated</strong>
                  <p>{{ avatarSuccess() }}</p>
                </div>
              }

              <div class="profile-avatar-actions">
                <label class="primary-btn profile-upload-label" tabindex="0">
                  <span>
                    @if (avatarUploading()) {
                      Uploading...
                    } @else if (displayedAvatarUrl()) {
                      Change Photo
                    } @else {
                      Upload Photo
                    }
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    [disabled]="avatarUploading()"
                    (change)="onAvatarSelected($event)"
                  />
                </label>

                @if (store.supabase.profile()?.avatarUrl || store.supabase.profile()?.avatarPath) {
                  <button
                    type="button"
                    class="secondary-btn"
                    [disabled]="avatarUploading() || !store.supabase.avatarFeatureReady()"
                    (click)="removeAvatar()"
                  >
                    Remove Photo
                  </button>
                }
              </div>
            </article>

            <!-- Personal Info Card -->
            <article class="profile-card">
              <div class="profile-card-head">
                <div>
                  <span class="eyebrow">Personal Details</span>
                  <h2>Student Name &amp; Email</h2>
                </div>
              </div>

              <form class="auth-form" [formGroup]="nameForm" (ngSubmit)="saveName()">
                <label class="field-group">
                  <span>Full Name</span>
                  <input
                    type="text"
                    formControlName="fullName"
                    placeholder="Enter your full name"
                    autocomplete="name"
                    [attr.aria-invalid]="nameForm.controls.fullName.invalid && nameForm.controls.fullName.touched"
                  />
                  @if (nameForm.controls.fullName.touched && nameForm.controls.fullName.invalid) {
                    <small class="field-error">Please enter at least 2 characters.</small>
                  }
                </label>

                <label class="field-group">
                  <span>Email Address</span>
                  <input
                    type="email"
                    [value]="store.supabase.user()?.email || ''"
                    readonly
                    aria-readonly="true"
                  />
                  <small class="profile-field-hint">
                    Email address is tied to your student login account.
                  </small>
                </label>

                @if (nameError()) {
                  <div class="auth-error" role="alert">{{ nameError() }}</div>
                }
                @if (nameSuccess()) {
                  <div class="auth-notice" role="status">
                    <strong>Saved</strong>
                    <p>{{ nameSuccess() }}</p>
                  </div>
                }

                <div class="profile-form-actions">
                  <button
                    type="submit"
                    class="primary-btn"
                    [disabled]="nameSaving() || nameForm.invalid"
                  >
                    {{ nameSaving() ? 'Saving...' : 'Save Name' }}
                  </button>
                </div>
              </form>
            </article>

            <!-- Security / Password Card -->
            <article class="profile-card">
              <div class="profile-card-head">
                <div>
                  <span class="eyebrow">Security</span>
                  <h2>Change Password</h2>
                </div>
              </div>

              <form class="auth-form" [formGroup]="passwordForm" (ngSubmit)="savePassword()">
                <label class="field-group">
                  <span>New Password</span>
                  <div class="password-input-wrap">
                    <input
                      [type]="showPassword() ? 'text' : 'password'"
                      formControlName="password"
                      placeholder="Minimum 8 characters"
                      autocomplete="new-password"
                    />
                    <button
                      type="button"
                      class="password-toggle-btn"
                      (click)="showPassword.set(!showPassword())"
                    >
                      {{ showPassword() ? 'Hide' : 'Show' }}
                    </button>
                  </div>
                  @if (passwordForm.controls.password.touched && passwordForm.controls.password.invalid) {
                    <small class="field-error">Password must be at least 8 characters.</small>
                  }
                </label>

                <label class="field-group">
                  <span>Confirm New Password</span>
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="confirmPassword"
                    placeholder="Re-enter your new password"
                    autocomplete="new-password"
                  />
                  @if (passwordMismatch()) {
                    <small class="field-error">Passwords do not match.</small>
                  }
                </label>

                @if (passwordError()) {
                  <div class="auth-error" role="alert">{{ passwordError() }}</div>
                }
                @if (passwordSuccess()) {
                  <div class="auth-notice" role="status">
                    <strong>Password Updated</strong>
                    <p>{{ passwordSuccess() }}</p>
                  </div>
                }

                <div class="profile-form-actions">
                  <button
                    type="submit"
                    class="primary-btn"
                    [disabled]="passwordSaving() || passwordForm.invalid || passwordMismatch()"
                  >
                    {{ passwordSaving() ? 'Updating...' : 'Update Password' }}
                  </button>

                  <button
                    type="button"
                    class="secondary-btn"
                    [disabled]="resetSending()"
                    (click)="sendResetEmail()"
                  >
                    {{ resetSending() ? 'Sending...' : 'Email Reset Link' }}
                  </button>
                </div>
              </form>
            </article>

            <!-- Account Info & Cloud Sync Card -->
            <article class="profile-card">
              <div class="profile-card-head">
                <div>
                  <span class="eyebrow">Account &amp; Sync</span>
                  <h2>Learning Account Info</h2>
                </div>
              </div>

              <div class="profile-info-list">
                <div class="profile-info-row">
                  <span>Account Role</span>
                  <strong>{{ store.supabase.isAdmin() ? 'Super Admin & Student' : 'Student' }}</strong>
                </div>
                <div class="profile-info-row">
                  <span>Combined Mastery</span>
                  <strong class="tabular">
                    {{ store.combinedLearningStats().overallPct }}%
                    ({{ store.combinedLearningStats().completedLessons }}/{{ store.combinedLearningStats().totalLessons }} lessons)
                  </strong>
                </div>
                <div class="profile-info-row">
                  <span>Custom Roadmaps</span>
                  <strong class="tabular">{{ store.combinedLearningStats().customRoadmapsCount }}</strong>
                </div>
                <div class="profile-info-row">
                  <span>Cloud Sync Status</span>
                  <strong>{{ syncStatusLabel() }}</strong>
                </div>
                <div class="profile-info-row">
                  <span>Last Synced</span>
                  <strong>{{ formattedLastSync() }}</strong>
                </div>
                <div class="profile-info-row">
                  <span>Account Created</span>
                  <strong>{{ formattedCreatedAt() }}</strong>
                </div>
              </div>

              <div class="profile-form-actions">
                <button type="button" class="secondary-btn" (click)="store.syncNowToCloud()">
                  Sync Now
                </button>
                <a routerLink="/my-roadmaps" class="primary-btn profile-link-btn">
                  Open My Roadmaps →
                </a>
                <a routerLink="/dashboard" class="secondary-btn profile-link-btn">
                  Back to Dashboard
                </a>
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>
  `,
})
export class StudentProfileComponent implements OnInit {
  readonly store = inject(TrackerStoreService);

  readonly nameSaving = signal(false);
  readonly nameError = signal<string | null>(null);
  readonly nameSuccess = signal<string | null>(null);

  readonly passwordSaving = signal(false);
  readonly resetSending = signal(false);
  readonly showPassword = signal(false);
  readonly passwordError = signal<string | null>(null);
  readonly passwordSuccess = signal<string | null>(null);

  readonly avatarUploading = signal(false);
  readonly avatarError = signal<string | null>(null);
  readonly avatarSuccess = signal<string | null>(null);
  private readonly brokenAvatarUrl = signal<string | null>(null);

  readonly nameForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    }),
  });

  readonly passwordForm = new FormGroup({
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly displayedAvatarUrl = computed(() => {
    const remote = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    if (!remote || this.brokenAvatarUrl() === remote) return null;
    return remote;
  });

  readonly displayedAvatarError = computed(
    () => this.avatarError() || this.store.supabase.avatarLoadError(),
  );

  constructor() {
    effect(() => {
      const currentName = this.store.displayStudentName();
      if (!this.nameForm.controls.fullName.dirty && currentName) {
        this.nameForm.controls.fullName.setValue(currentName, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    const userId = this.store.supabase.user()?.id;
    if (userId) {
      void this.store.supabase.fetchProfile(userId);
    }
  }

  passwordMismatch(): boolean {
    const { password, confirmPassword } = this.passwordForm.getRawValue();
    return Boolean(confirmPassword) && password !== confirmPassword;
  }

  syncStatusLabel(): string {
    switch (this.store.supabase.syncStatus()) {
      case 'loading':
        return 'Loading cloud...';
      case 'syncing':
        return 'Syncing...';
      case 'synced':
        return 'Synced to cloud';
      case 'unsaved':
        return 'Unsaved changes';
      case 'offline':
        return 'Offline (queued)';
      case 'error':
        return 'Sync failed';
      default:
        return 'Local';
    }
  }

  formattedLastSync(): string {
    const raw = this.store.supabase.lastSyncedAt();
    if (!raw) return 'Not synced yet in this session';
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleString();
  }

  formattedCreatedAt(): string {
    const raw = this.store.supabase.user()?.created_at;
    if (!raw) return 'Unavailable';
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString();
  }

  onAvatarLoadError(): void {
    const remote = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    if (remote) this.brokenAvatarUrl.set(remote);
  }

  async onAvatarSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;

    this.avatarError.set(null);
    this.avatarSuccess.set(null);

    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.avatarError.set('Please select a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      this.avatarError.set('Image size must be 2 MB or less.');
      return;
    }

    const userId = this.store.supabase.user()?.id;
    if (!userId) {
      this.avatarError.set('Please sign in again before uploading a profile picture.');
      return;
    }

    this.avatarUploading.set(true);
    const { error } = await this.store.supabase.uploadAvatar(userId, file);
    this.avatarUploading.set(false);

    if (error) {
      this.avatarError.set(error);
      return;
    }

    this.brokenAvatarUrl.set(null);
    this.avatarSuccess.set('Profile picture uploaded and saved to your account.');
    this.store.showToast('Profile picture updated.', 'success');
  }

  async removeAvatar(): Promise<void> {
    const userId = this.store.supabase.user()?.id;
    if (!userId) return;

    this.avatarError.set(null);
    this.avatarSuccess.set(null);
    this.avatarUploading.set(true);

    const { error } = await this.store.supabase.removeAvatar(userId);
    this.avatarUploading.set(false);

    if (error) {
      this.avatarError.set(error);
      return;
    }

    this.avatarSuccess.set('Profile picture removed from your account.');
    this.store.showToast('Profile picture removed.');
  }

  async saveName(): Promise<void> {
    this.nameForm.markAllAsTouched();
    this.nameError.set(null);
    this.nameSuccess.set(null);
    if (this.nameForm.invalid) return;

    const userId = this.store.supabase.user()?.id;
    if (!userId) return;

    const fullName = this.nameForm.controls.fullName.value.trim();
    this.nameSaving.set(true);
    const { error } = await this.store.supabase.updateProfileName(userId, fullName);
    this.nameSaving.set(false);

    if (error) {
      this.nameError.set(error);
      return;
    }

    this.nameForm.markAsPristine();
    this.nameSuccess.set('Your display name has been updated.');
    this.store.showToast('Display name saved.', 'success');
  }

  async savePassword(): Promise<void> {
    this.passwordForm.markAllAsTouched();
    this.passwordError.set(null);
    this.passwordSuccess.set(null);
    if (this.passwordForm.invalid || this.passwordMismatch()) return;

    this.passwordSaving.set(true);
    const { error } = await this.store.supabase.updatePassword(
      this.passwordForm.controls.password.value,
    );
    this.passwordSaving.set(false);

    if (error) {
      this.passwordError.set(error);
      return;
    }

    this.passwordForm.reset({ password: '', confirmPassword: '' });
    this.passwordSuccess.set('Your account password has been changed.');
    this.store.showToast('Password updated.', 'success');
  }

  async sendResetEmail(): Promise<void> {
    const email = this.store.supabase.user()?.email;
    if (!email) return;

    this.passwordError.set(null);
    this.passwordSuccess.set(null);
    this.resetSending.set(true);
    const { error } = await this.store.supabase.sendPasswordReset(email);
    this.resetSending.set(false);

    if (error) {
      this.passwordError.set(error);
      return;
    }

    this.passwordSuccess.set(`A password reset link was sent to ${email}.`);
  }

  onEscape(): void {
    if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }
}
