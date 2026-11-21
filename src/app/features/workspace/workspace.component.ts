import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { DashboardComponent } from '../dashboard/dashboard.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { SubjectViewComponent } from '../subject-view/subject-view.component';

@Component({
  selector: 'app-workspace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SidebarComponent, DashboardComponent, SubjectViewComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <div class="app-shell">
      <!-- Mobile & Tablet Sticky Header -->
      <header class="mobile-header">
        <div class="mobile-brand">
          <div class="brand-icon" aria-hidden="true">L</div>
          <div class="mobile-brand-copy">
            <strong>Learning Space</strong>
            <span>{{ activeTitle() }}</span>
          </div>
        </div>

        <div class="mobile-header-actions">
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
              {{ store.activeSubject() ? 'Learning Track' : 'Personal Learning Workspace' }}
            </p>
            <h1>{{ activeTitle() }}</h1>
            <p>{{ activeSubtitle() }}</p>
          </div>
          <div class="topbar-meta">
            <span class="topbar-date">{{ todayLabel }}</span>
          </div>
        </header>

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

  readonly todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  readonly activeTitle = computed(() => {
    const subj = this.store.activeSubject();
    return subj ? subj.name : 'My Learning Dashboard';
  });

  readonly activeSubtitle = computed(() => {
    const subj = this.store.activeSubject();
    return subj
      ? subj.description
      : 'Structured curriculum, curated Arabic & English resources, and clear milestones.';
  });

  onEscape(): void {
    if (this.store.confirmDialog().open) {
      this.store.resolveConfirm(false);
    } else if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }
}
