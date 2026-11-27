import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TrackerStoreService } from './core/services/tracker-store.service';
import { IntroOverlayComponent } from './features/intro-overlay/intro-overlay.component';
import { AuthPromptModalComponent } from './features/shared/auth-prompt-modal.component';
import { ConfirmModalComponent } from './features/shared/confirm-modal.component';
import { LegacyMigrationModalComponent } from './features/shared/legacy-migration-modal.component';
import { ToastContainerComponent } from './features/shared/toast-container.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    IntroOverlayComponent,
    AuthPromptModalComponent,
    LegacyMigrationModalComponent,
    ConfirmModalComponent,
    ToastContainerComponent,
  ],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <app-intro-overlay />
    <router-outlet />
    <app-auth-prompt-modal />
    <app-legacy-migration-modal />
    <app-confirm-modal />
    <app-toast-container />
  `,
})
export class AppComponent {
  readonly store = inject(TrackerStoreService);

  constructor() {
    void this.store.curriculumStore.hydrateFromApi();
  }

  onEscape(): void {
    if (this.store.confirmDialog().open) {
      this.store.resolveConfirm(false);
    } else if (this.store.authPrompt().open) {
      this.store.closeAuthPrompt();
    } else if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }
}
