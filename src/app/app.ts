import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TrackerStoreService } from './core/services/tracker-store.service';
import { IntroOverlayComponent } from './features/intro-overlay/intro-overlay.component';
import { ConfirmModalComponent } from './features/shared/confirm-modal.component';
import { ToastContainerComponent } from './features/shared/toast-container.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, IntroOverlayComponent, ConfirmModalComponent, ToastContainerComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <app-intro-overlay />
    <router-outlet />
    <app-confirm-modal />
    <app-toast-container />
  `,
})
export class AppComponent {
  readonly store = inject(TrackerStoreService);

  onEscape(): void {
    if (this.store.confirmDialog().open) {
      this.store.resolveConfirm(false);
    } else if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }
}
