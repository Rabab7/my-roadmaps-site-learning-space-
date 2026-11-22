import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="sidebar" [class.is-open]="store.mobileMenuOpen()" aria-label="Main navigation">
      <div class="brand">
        <div class="brand-icon" aria-hidden="true">L</div>
        <div class="brand-text">
          <strong>Learning Space</strong>
          <span>Personal Dev Roadmap</span>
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
          [class.active]="store.activeView() === 'dashboard'"
          [attr.aria-current]="store.activeView() === 'dashboard' ? 'page' : null"
          (click)="store.navigateToDashboard()"
        >
          <span class="nav-item-main">
            <span class="nav-icon" aria-hidden="true">▦</span>
            <span class="nav-item-name">Dashboard</span>
          </span>
          <span class="nav-item-pct tabular">{{ store.overallProgressPct() }}%</span>
        </button>

        @for (subject of store.subjects; track subject.id) {
          <button
            type="button"
            class="nav-item"
            [class.active]="store.activeView() === subject.id"
            [attr.aria-current]="store.activeView() === subject.id ? 'page' : null"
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

      @if (store.state().customTracks.length) {
        <p class="side-label side-label-sub">Custom Roadmaps</p>
        <nav class="subject-nav" aria-label="Custom roadmaps">
          @for (track of store.state().customTracks; track track.id) {
            <button
              type="button"
              class="nav-item"
              [class.active]="store.activeView() === track.id"
              [attr.aria-current]="store.activeView() === track.id ? 'page' : null"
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

      <div class="sidebar-bottom">
        <p class="side-label">Workspace Tools</p>
        <button type="button" class="sidebar-action" (click)="store.toggleTheme()">
          <span class="action-glyph" aria-hidden="true">◐</span>
          <span>{{ store.state().theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode' }}</span>
        </button>

        <button type="button" class="sidebar-action" (click)="store.exportJson()">
          <span class="action-glyph" aria-hidden="true">↓</span>
          <span>Export Progress (JSON)</span>
        </button>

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
export class SidebarComponent {
  readonly store = inject(TrackerStoreService);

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
