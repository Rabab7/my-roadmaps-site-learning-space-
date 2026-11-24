import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { DashboardComponent } from '../dashboard/dashboard.component';
import { UserMenuComponent } from '../shared/user-menu.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { SubjectViewComponent } from '../subject-view/subject-view.component';

@Component({
  selector: 'app-workspace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SidebarComponent, DashboardComponent, SubjectViewComponent, UserMenuComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <div class="app-shell">
      <!-- Mobile & Tablet Sticky Header -->
      <header class="mobile-header">
        <div class="mobile-brand">
          <div class="brand-icon" aria-hidden="true">R</div>
          <div class="mobile-brand-copy">
            <strong>Rabab Tech · Learning Space</strong>
            <span>{{ activeTitle() }}</span>
          </div>
        </div>

        <div class="mobile-header-actions">
          @if (store.isAuthenticated()) {
            <app-user-menu [compact]="true" placement="mobile" />
          } @else {
            <a routerLink="/login" class="step-mini-btn mobile-auth-link">Sign In</a>
          }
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
            <p class="eyebrow">
              {{ store.activeSubject() ? 'Rabab Tech · Learning Track' : 'Rabab Tech · Personal Learning Workspace' }}
            </p>
            <h1>{{ activeTitle() }}</h1>
            <p>{{ activeSubtitle() }}</p>
          </div>
          <div class="topbar-meta">
            <div class="topbar-auth-strip">
              @if (store.isAuthenticated()) {
                <span
                  class="sync-pill"
                  [class.is-synced]="store.supabase.syncStatus() === 'synced'"
                  [class.is-unsaved]="store.supabase.syncStatus() === 'unsaved' || store.supabase.syncStatus() === 'syncing' || store.supabase.syncStatus() === 'loading'"
                  [class.is-offline]="store.supabase.syncStatus() === 'offline'"
                  [class.is-error]="store.supabase.syncStatus() === 'error'"
                >
                  {{ syncStatusText() }}
                </span>
                @if (store.supabase.syncStatus() === 'error' || store.supabase.syncStatus() === 'offline' || store.supabase.syncStatus() === 'unsaved') {
                  <button type="button" class="step-mini-btn" (click)="store.retryCloudSync()">
                    Retry Sync
                  </button>
                }
                <app-user-menu placement="topbar" />
              } @else {
                <a routerLink="/login" class="secondary-btn topbar-action-btn">Sign In</a>
                <a routerLink="/register" class="primary-btn topbar-action-btn">Create Free Account</a>
              }
            </div>
            <span class="topbar-date">{{ todayLabel }}</span>
          </div>
        </header>

        @if (store.supabase.maintenanceMode().enabled) {
          <div class="platform-banner is-warning" role="status">
            <strong>Scheduled Maintenance Notice:</strong>
            <span dir="auto">
              {{
                store.supabase.maintenanceMode().message ||
                  'Platform maintenance is currently scheduled. Some changes may sync with a brief delay.'
              }}
            </span>
          </div>
        }

        @if (store.supabase.announcementBanner().enabled && store.supabase.announcementBanner().message) {
          <div
            class="platform-banner"
            [class.is-warning]="store.supabase.announcementBanner().variant === 'warning'"
            role="status"
          >
            <strong>Announcement:</strong>
            <span dir="auto">{{ store.supabase.announcementBanner().message }}</span>
          </div>
        }

        @if (store.supabase.sessionExpired()) {
          <div class="recovery-banner" role="alert">
            <div>
              <strong>Session expired:</strong>
              <span>Your sign-in session expired. Sign in again to continue syncing progress.</span>
            </div>
            <a routerLink="/login" class="primary-btn">Sign In Again</a>
          </div>
        }

        @if (store.hadCorruptedData()) {
          <div class="recovery-banner" role="alert">
            <div>
              <strong>Saved progress warning:</strong>
              <span>
                Corrupted storage data was detected and backed up safely to recovery storage.
              </span>
            </div>
            <button
              type="button"
              class="secondary-btn"
              (click)="store.dismissRecoveryBanner()"
            >
              Dismiss
            </button>
          </div>
        }

        @if (store.activeSubject(); as subject) {
          <app-subject-view [subject]="subject" />
        } @else {
          <app-dashboard />
        }
      </main>
    </div>
  `,
})
export class WorkspaceComponent {
  readonly store = inject(TrackerStoreService);
  private readonly router = inject(Router);

  readonly todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  readonly activeTitle = computed(() => {
    const subj = this.store.activeSubject();
    if (subj) return subj.name;
    return this.store.isAuthenticated() ? 'My Learning Dashboard' : 'Learning Space';
  });

  readonly activeSubtitle = computed(() => {
    const subj = this.store.activeSubject();
    if (subj) return subj.description;
    return this.store.isAuthenticated()
      ? 'Structured curriculum, curated Arabic & English resources, and cloud-synced milestones.'
      : 'Explore all 5 tracks, preview the first lesson of each track for free, and sign in to unlock full progress tracking.';
  });

  syncStatusText(): string {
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

  onEscape(): void {
    if (this.store.confirmDialog().open) {
      this.store.resolveConfirm(false);
    } else if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }
}
