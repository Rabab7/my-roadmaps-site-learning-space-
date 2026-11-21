import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-auth-modal',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (store.authModalOpen()) {
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="authModalTitle"
        (click)="onBackdropClick($event)"
      >
        <div class="modal-card auth-modal-card">
          <div class="modal-header-row">
            <div>
              <p class="eyebrow">Supabase Cloud Sync</p>
              <h3 id="authModalTitle">
                @if (store.supabase.user()) {
                  Your Cloud Account
                } @else {
                  Sync Progress Across Devices
                }
              </h3>
            </div>
            <button
              type="button"
              class="icon-btn"
              (click)="store.closeAuthModal()"
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>

          @if (!store.supabase.configured()) {
            <div class="auth-notice" dir="auto">
              <strong>Local Storage Mode is Active</strong>
              <p>
                تقدمك محفوظ حالياً بأمان على المتصفح (<code>learningTracker_v2</code>) مع إمكانية التصدير والاستيراد بصيغة JSON.
              </p>
              <p>
                لتفعيل المزامنة السحابية عبر <strong>Supabase</strong> في الإنتاج، أضف
                <code>SUPABASE_URL</code> و <code>SUPABASE_ANON_KEY</code> في متغيرات البيئة (<code>.env</code> أو إعدادات الاستضافة) ونفّذ ملف <code>supabase/schema.sql</code>.
              </p>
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
                    Status: {{ store.supabase.syncStatus() }}
                    @if (store.supabase.lastSyncedAt(); as syncedAt) {
                      · Last synced {{ syncedAt }}
                    }
                  </span>
                </div>
              </div>

              <div class="auth-actions-stack">
                <button type="button" class="primary-btn" (click)="store.syncNowToCloud()">
                  Force Sync Local Progress to Cloud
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

            <form class="auth-form" (ngSubmit)="submit()">
              @if (mode() === 'signup') {
                <label class="field-group">
                  <span>Full Name</span>
                  <input
                    type="text"
                    name="fullName"
                    [(ngModel)]="fullName"
                    placeholder="e.g. Rabab Ali"
                  />
                </label>
              }

              <label class="field-group">
                <span>Email Address</span>
                <input
                  type="email"
                  name="email"
                  [(ngModel)]="email"
                  placeholder="you@example.com"
                  required
                />
              </label>

              <label class="field-group">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  [(ngModel)]="password"
                  placeholder="Minimum 6 characters"
                  minlength="6"
                  required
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
        </div>
      </div>
    }
  `,
})
export class AuthModalComponent {
  readonly store = inject(TrackerStoreService);

  readonly mode = signal<'signin' | 'signup'>('signin');
  readonly submitting = signal(false);
  readonly errorMsg = signal('');
  readonly infoMsg = signal('');

  email = '';
  password = '';
  fullName = '';

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.store.closeAuthModal();
    }
  }

  async submit(): Promise<void> {
    this.errorMsg.set('');
    this.infoMsg.set('');

    if (!this.email.trim() || this.password.length < 6) {
      this.errorMsg.set('Please enter a valid email and a password of at least 6 characters.');
      return;
    }

    this.submitting.set(true);
    try {
      if (this.mode() === 'signin') {
        const res = await this.store.supabase.signIn(this.email.trim(), this.password);
        if (res.error) {
          this.errorMsg.set(res.error);
        } else {
          this.store.showToast('Signed in! Cloud sync is active.', 'success');
          this.store.closeAuthModal();
        }
      } else {
        const res = await this.store.supabase.signUp(
          this.email.trim(),
          this.password,
          this.fullName,
        );
        if (res.error) {
          this.errorMsg.set(res.error);
        } else if (res.needsConfirmation) {
          this.infoMsg.set(
            'Account created! Please check your email to confirm your address before signing in.',
          );
        } else {
          this.store.showToast('Account created and synced!', 'success');
          this.store.closeAuthModal();
        }
      }
    } finally {
      this.submitting.set(false);
    }
  }

  async handleSignOut(): Promise<void> {
    await this.store.supabase.signOut();
    this.store.showToast('Signed out. Local progress remains safely saved.');
    this.store.closeAuthModal();
  }
}
