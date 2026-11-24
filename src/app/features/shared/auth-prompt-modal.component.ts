import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-auth-prompt-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.authPrompt().open) {
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="authPromptTitle"
        (click)="onBackdropClick($event)"
      >
        <div class="modal-card auth-prompt-card">
          <span class="eyebrow">Rabab Tech · Student Account Required</span>
          <h3 id="authPromptTitle">{{ store.authPrompt().title }}</h3>
          <p dir="auto">{{ store.authPrompt().message }}</p>

          <ul class="auth-prompt-benefits">
            <li>Unlock all 5 core tracks &amp; every interactive lesson</li>
            <li>Save completed lessons, checklists &amp; practice exercises to the cloud</li>
            <li>Create private custom roadmaps &amp; personal resources synced across devices</li>
          </ul>

          <div class="modal-actions auth-prompt-actions">
            <button type="button" class="secondary-btn" (click)="store.closeAuthPrompt()">
              Continue Browsing Free Preview
            </button>
            <button type="button" class="secondary-btn" (click)="goTo('/login')">
              Sign In
            </button>
            <button type="button" class="primary-btn" (click)="goTo('/register')">
              Create Free Account
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class AuthPromptModalComponent {
  readonly store = inject(TrackerStoreService);
  private readonly router = inject(Router);

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.store.closeAuthPrompt();
    }
  }

  goTo(path: '/login' | '/register'): void {
    const returnUrl = this.store.authPrompt().returnUrl || '/dashboard';
    this.store.closeAuthPrompt();
    void this.router.navigate([path], {
      queryParams: { returnUrl },
    });
  }
}
