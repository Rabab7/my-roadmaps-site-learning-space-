import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-confirm-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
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
          <p dir="auto">{{ store.confirmDialog().message }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" (click)="store.resolveConfirm(false)">
              Cancel
            </button>
            <button
              type="button"
              [class]="isDestructiveConfirm() ? 'admin-danger-btn-solid' : 'primary-btn'"
              (click)="store.resolveConfirm(true)"
            >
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

  isDestructiveConfirm(): boolean {
    return /(delete|remove|discard|suspend)/i.test(this.store.confirmDialog().confirmLabel || '');
  }

  onEscapeKey(): void {
    if (this.store.confirmDialog().open) {
      this.store.resolveConfirm(false);
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.store.resolveConfirm(false);
    }
  }
}
