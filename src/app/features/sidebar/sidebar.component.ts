import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <aside class="sidebar" [class.is-open]="store.mobileMenuOpen()" aria-label="Main navigation">
      <div class="brand">
        <div class="brand-icon" aria-hidden="true">R</div>
        <div class="brand-text">
          <strong>Rabab Tech</strong>
          <span>Learning Space</span>
        </div>
        <button
          type="button"
          class="icon-btn mobile-close-btn"
          (click)="store.toggleMobileMenu(false)"
          aria-label="Close navigation menu"
        >
          ✕
        </button>
      </div>

      <p class="side-label">Learning Tracks</p>
      <nav class="subject-nav" aria-label="Learning subjects">
        <button
          type="button"
          class="nav-item"
          [class.active]="isDashboardActive()"
          [attr.aria-current]="isDashboardActive() ? 'page' : null"
          (click)="store.navigateToDashboard()"
        >
          <span class="nav-item-main">
            <span class="nav-icon" aria-hidden="true">▦</span>
            <span class="nav-item-name">Dashboard</span>
          </span>
          <span class="nav-item-pct tabular">{{ store.overallProgressPct() }}%</span>
        </button>

        @if (store.isAuthenticated()) {
          <a
            routerLink="/my-roadmaps"
            class="nav-item nav-link-item"
            [class.active]="isMyRoadmapsRoute()"
            [attr.aria-current]="isMyRoadmapsRoute() ? 'page' : null"
            (click)="store.toggleMobileMenu(false)"
          >
            <span class="nav-item-main">
              <span class="nav-icon" aria-hidden="true">◈</span>
              <span class="nav-item-name">My Roadmaps</span>
            </span>
            <span class="nav-item-pct tabular">{{ store.combinedLearningStats().overallPct }}%</span>
          </a>
        }

        @for (subject of store.subjects; track subject.id) {
          <button
            type="button"
            class="nav-item"
            [class.active]="isWorkspaceRoute() && store.activeView() === subject.id"
            [attr.aria-current]="isWorkspaceRoute() && store.activeView() === subject.id ? 'page' : null"
            (click)="store.navigateToSubject(subject.id)"
          >
            <span class="nav-item-main">
              <span
                class="nav-icon nav-monogram tabular"
                [style.--track-color]="subject.accentColor"
                aria-hidden="true"
              >
                {{ subject.icon }}
              </span>
              <span class="nav-item-name">{{ subject.name }}</span>
            </span>
            <span class="nav-item-pct tabular">{{ store.getSubjectProgress(subject) }}%</span>
          </button>
        }
      </nav>

      @if (store.isAuthenticated() && store.state().customTracks.length) {
        <p class="side-label side-label-sub">Custom Roadmaps</p>
        <nav class="subject-nav" aria-label="Custom roadmaps">
          @for (track of store.state().customTracks; track track.id) {
            <button
              type="button"
              class="nav-item"
              [class.active]="isWorkspaceRoute() && store.activeView() === track.id"
              [attr.aria-current]="isWorkspaceRoute() && store.activeView() === track.id ? 'page' : null"
              (click)="store.navigateToSubject(track.id)"
            >
              <span class="nav-item-main">
                <span
                  class="nav-icon nav-monogram tabular"
                  [style.--track-color]="track.accentColor"
                  aria-hidden="true"
                >
                  {{ track.icon }}
                </span>
                <span class="nav-item-name" dir="auto">{{ track.name }}</span>
              </span>
              <span class="nav-item-pct tabular">{{ store.getSubjectProgress(track) }}%</span>
            </button>
          }
        </nav>
      }

      <div class="sidebar-account-box">
        <p class="side-label">Student Account</p>
        @if (store.isAuthenticated()) {
          <div class="sidebar-user-card">
            <div class="sidebar-user-top">
              <span class="user-avatar" aria-hidden="true">
                @if (validAvatarUrl(); as url) {
                  <img
                    [src]="url"
                    [alt]="store.displayStudentName()"
                    (error)="onImgError()"
                  />
                } @else {
                  <span>{{ store.studentInitials() }}</span>
                }
              </span>
              <div class="sidebar-user-meta">
                <strong dir="auto">{{ store.displayStudentName() }}</strong>
                <span>{{ store.supabase.user()?.email }}</span>
              </div>
            </div>
            <div class="sidebar-sync-row">
              <span
                class="sync-pill"
                [class.is-synced]="store.supabase.syncStatus() === 'synced'"
                [class.is-unsaved]="store.supabase.syncStatus() === 'unsaved' || store.supabase.syncStatus() === 'syncing' || store.supabase.syncStatus() === 'loading'"
                [class.is-offline]="store.supabase.syncStatus() === 'offline'"
                [class.is-error]="store.supabase.syncStatus() === 'error'"
              >
                {{ syncLabel() }}
              </span>
              @if (store.supabase.syncStatus() === 'error' || store.supabase.syncStatus() === 'offline' || store.supabase.syncStatus() === 'unsaved') {
                <button
                  type="button"
                  class="step-mini-btn"
                  (click)="store.retryCloudSync()"
                >
                  Retry
                </button>
              }
            </div>
            <div class="sidebar-auth-btns">
              <a
                routerLink="/profile"
                class="step-mini-btn sidebar-profile-link"
                [class.is-current]="isProfileRoute()"
                (click)="store.toggleMobileMenu(false)"
              >
                My Profile
              </a>
              @if (store.supabase.isAdmin()) {
                <a routerLink="/admin" class="step-mini-btn" (click)="store.toggleMobileMenu(false)">
                  Admin Panel
                </a>
              }
              <button type="button" class="step-mini-btn" (click)="signOut()">
                Sign Out
              </button>
            </div>
          </div>
        } @else {
          <div class="sidebar-guest-card">
            <p>Guest Preview Mode · Free 1st lesson per track</p>
            <div class="sidebar-auth-btns">
              <a
                routerLink="/login"
                class="secondary-btn sidebar-auth-link"
                (click)="store.toggleMobileMenu(false)"
              >
                Sign In
              </a>
              <a
                routerLink="/register"
                class="primary-btn sidebar-auth-link"
                (click)="store.toggleMobileMenu(false)"
              >
                Register
              </a>
            </div>
          </div>
        }
      </div>

      <div class="sidebar-bottom">
        <p class="side-label">Workspace Tools</p>
        <button type="button" class="sidebar-action" (click)="store.toggleTheme()">
          <span class="action-glyph" aria-hidden="true">◐</span>
          <span>{{ store.state().theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode' }}</span>
        </button>

        <button type="button" class="sidebar-action" (click)="store.exportJson()">
          <span class="action-glyph" aria-hidden="true">{{ store.isAuthenticated() ? '↓' : '🔒' }}</span>
          <span>Export Progress (JSON)</span>
        </button>

        @if (store.isAuthenticated()) {
          <label
            class="sidebar-action import-label"
            tabindex="0"
            role="button"
            aria-label="Import progress JSON file"
            (keydown.enter)="fileInput.click()"
            (keydown.space)="$event.preventDefault(); fileInput.click()"
          >
            <span class="action-glyph" aria-hidden="true">↑</span>
            <span>Import Progress</span>
            <input
              #fileInput
              type="file"
              accept="application/json"
              hidden
              (change)="onFileSelected($event)"
            />
          </label>
        } @else {
          <button
            type="button"
            class="sidebar-action"
            (click)="store.requireAuth('Sign In to Import Progress', 'Create a student account or sign in to import saved JSON progress into your cloud profile.', '/dashboard')"
          >
            <span class="action-glyph" aria-hidden="true">🔒</span>
            <span>Import Progress</span>
          </button>
        }

        <button
          type="button"
          class="sidebar-action"
          (click)="store.toggleMobileMenu(false); store.playIntroScene(true)"
        >
          <span class="action-glyph" aria-hidden="true">↺</span>
          <span>Replay Intro Scene</span>
        </button>
      </div>
    </aside>

    @if (store.mobileMenuOpen()) {
      <div
        class="sidebar-backdrop"
        aria-hidden="true"
        (click)="store.toggleMobileMenu(false)"
      ></div>
    }
  `,
})
export class SidebarComponent implements OnInit {
  readonly store = inject(TrackerStoreService);
  private readonly router = inject(Router);

  readonly currentPath = signal(this.router.url.split('?')[0]);
  private readonly brokenUrl = signal<string | null>(null);

  readonly isWorkspaceRoute = computed(() => {
    const p = this.currentPath();
    return p === '/' || p === '' || p === '/dashboard';
  });

  readonly isDashboardActive = computed(
    () => this.isWorkspaceRoute() && this.store.activeView() === 'dashboard',
  );

  readonly isMyRoadmapsRoute = computed(() => {
    const p = this.currentPath();
    return p.startsWith('/my-roadmaps') || p.startsWith('/my-learning');
  });

  readonly isProfileRoute = computed(() => this.currentPath().startsWith('/profile'));

  readonly validAvatarUrl = computed(() => {
    const url = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    if (!url || this.brokenUrl() === url) return null;
    return url;
  });

  constructor() {
    this.router.events
      .pipe(
        filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((ev) => {
        this.currentPath.set(ev.urlAfterRedirects.split('?')[0]);
      });
  }

  ngOnInit(): void {
    if (
      this.store.supabase.user() &&
      !this.store.supabase.adminChecked() &&
      !this.store.supabase.adminLoading()
    ) {
      void this.store.supabase.verifyAdminSession(false);
    }
  }

  onImgError(): void {
    const url = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    this.brokenUrl.set(url);
  }

  syncLabel(): string {
    switch (this.store.supabase.syncStatus()) {
      case 'loading':
        return 'Loading cloud...';
      case 'syncing':
        return 'Syncing...';
      case 'synced':
        return 'Synced';
      case 'unsaved':
        return 'Unsaved changes';
      case 'offline':
        return 'Offline';
      case 'error':
        return 'Sync failed';
      default:
        return 'Local only';
    }
  }

  async signOut(): Promise<void> {
    this.store.toggleMobileMenu(false);
    await this.store.supabase.signOut();
    this.store.showToast('Signed out safely. Browser state cleared.');
    const path = this.router.url.split('?')[0];
    if (
      path.startsWith('/dashboard') ||
      path.startsWith('/profile') ||
      path.startsWith('/my-roadmaps') ||
      path.startsWith('/my-learning') ||
      path.startsWith('/admin')
    ) {
      await this.router.navigateByUrl('/');
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      await this.store.importJsonText(String(reader.result || ''));
      input.value = '';
    };
    reader.readAsText(file);
  }
}
