import { Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="toast-container" aria-live="polite" aria-atomic="true">
      @for (toast of store.toasts(); track toast.id) {
        <div
          class="toast"
          [class.is-error]="toast.variant === 'error'"
          [class.is-success]="toast.variant === 'success'"
        >
          {{ toast.text }}
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly store = inject(TrackerStoreService);
}
