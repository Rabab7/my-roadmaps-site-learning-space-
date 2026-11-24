import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-user-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    @if (store.isAuthenticated()) {
      <div class="user-menu-root" [class.is-compact]="compact()">
        <button
          type="button"
          class="user-menu-trigger"
          [class.is-compact]="compact()"
          [attr.aria-expanded]="open()"
          aria-haspopup="menu"
          [attr.aria-label]="'Open account menu for ' + store.displayStudentName()"
          (click)="toggle($event)"
        >
          <span class="user-avatar" [class.is-compact]="compact()" aria-hidden="true">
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

          @if (!compact()) {
            <span class="user-menu-copy">
              <strong dir="auto">{{ store.displayStudentName() }}</strong>
              <span>{{ store.supabase.user()?.email }}</span>
            </span>
            <span class="user-menu-chevron" [class.is-open]="open()" aria-hidden="true">⌄</span>
          }
        </button>

        @if (open()) {
          <div
            class="user-menu-dropdown"
            [class.align-left]="placement() === 'sidebar'"
            role="menu"
            aria-label="Student navigation menu"
          >
            <div class="user-menu-header">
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
              <div class="user-menu-header-meta">
                <strong dir="auto">{{ store.displayStudentName() }}</strong>
                <span>{{ store.supabase.user()?.email }}</span>
              </div>
            </div>

            <div class="user-menu-links">
              <a
                routerLink="/dashboard"
                class="user-menu-item"
                role="menuitem"
                (click)="onNavigateDashboard()"
              >
                <span aria-hidden="true">▦</span>
                <span>Dashboard</span>
              </a>

              <a
                routerLink="/my-roadmaps"
                class="user-menu-item"
                role="menuitem"
                (click)="closeAll()"
              >
                <span aria-hidden="true">◈</span>
                <span>My Roadmaps</span>
                <small class="user-menu-badge tabular">
                  {{ store.combinedLearningStats().overallPct }}%
                </small>
              </a>

              <a
                routerLink="/profile"
                class="user-menu-item"
                role="menuitem"
                (click)="closeAll()"
              >
                <span aria-hidden="true">◉</span>
                <span>My Profile</span>
              </a>

              @if (store.supabase.isAdmin()) {
                <a
                  routerLink="/admin"
                  class="user-menu-item is-admin"
                  role="menuitem"
                  (click)="closeAll()"
                >
                  <span aria-hidden="true">★</span>
                  <span>Admin Console</span>
                </a>
              }
            </div>

            <div class="user-menu-footer">
              <button
                type="button"
                class="user-menu-item is-danger"
                role="menuitem"
                (click)="signOut()"
              >
                <span aria-hidden="true">→</span>
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class UserMenuComponent {
  readonly store = inject(TrackerStoreService);
  private readonly router = inject(Router);
  private readonly hostEl = inject(ElementRef<HTMLElement>);

  readonly compact = input(false);
  readonly placement = input<'topbar' | 'sidebar' | 'mobile'>('topbar');

  readonly open = signal(false);
  private readonly brokenUrl = signal<string | null>(null);

  readonly validAvatarUrl = computed(() => {
    const url = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    if (!url || this.brokenUrl() === url) return null;
    return url;
  });

  onImgError(): void {
    const url = this.store.supabase.profile()?.avatarUrl?.trim() || null;
    this.brokenUrl.set(url);
  }

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update((v) => !v);
  }

  close(): void {
    if (this.open()) this.open.set(false);
  }

  closeAll(): void {
    this.open.set(false);
    this.store.toggleMobileMenu(false);
  }

  onNavigateDashboard(): void {
    this.store.activeView.set('dashboard');
    this.store.focusLessonId.set(null);
    this.closeAll();
  }

  onDocumentClick(event: Event): void {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (target && !this.hostEl.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.closeAll();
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
}
