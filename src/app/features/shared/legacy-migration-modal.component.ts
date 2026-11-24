import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-legacy-migration-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.legacyMigrationPrompt().open) {
      @let info = store.legacyMigrationPrompt();
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legacyMigrationTitle"
      >
        <div class="modal-card auth-prompt-card">
          <span class="eyebrow">Local Browser Progress Detected</span>
          <h3 id="legacyMigrationTitle">Import Unsynced Browser Data to Your Account?</h3>
          <p dir="auto">
            We found earlier local progress stored in this browser (<code>learningTracker_v2</code>) from before account isolation was enabled:
          </p>

          <ul class="auth-prompt-benefits">
            <li><strong>{{ info.lessonsCount }}</strong> completed lessons</li>
            <li><strong>{{ info.customTracksCount }}</strong> custom roadmaps / tracks</li>
            <li><strong>{{ info.customResourcesCount }}</strong> personal resource links</li>
          </ul>

          <p class="auth-prompt-note" dir="auto">
            Only import this if it belongs to you. Choosing <strong>Skip &amp; Keep Separate</strong> keeps your account strictly isolated without merging another person's browser data.
          </p>

          <div class="modal-actions auth-prompt-actions">
            <button
              type="button"
              class="secondary-btn"
              (click)="store.resolveLegacyMigration(false)"
            >
              Skip &amp; Keep Separate
            </button>
            <button
              type="button"
              class="primary-btn"
              (click)="store.resolveLegacyMigration(true)"
            >
              Import to My Account
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class LegacyMigrationModalComponent {
  readonly store = inject(TrackerStoreService);
}
