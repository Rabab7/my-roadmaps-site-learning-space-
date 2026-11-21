import { Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  template: `
    @if (store.confirmDialog().open) {
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmModalTitle"
        (click)="onBackdropClick($event)"
      >
        <div class="modal-card">
          <h3 id="confirmModalTitle">{{ store.confirmDialog().title }}</h3>
          <p>{{ store.confirmDialog().message }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" (click)="store.resolveConfirm(false)">
              Cancel
            </button>
            <button type="button" class="primary-btn" (click)="store.resolveConfirm(true)">
              {{ store.confirmDialog().confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmModalComponent {
  readonly store = inject(TrackerStoreService);

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.store.resolveConfirm(false);
    }
  }
}
