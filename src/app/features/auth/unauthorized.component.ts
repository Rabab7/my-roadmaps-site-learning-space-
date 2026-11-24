import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-unauthorized',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="auth-shell">
      <header class="auth-topbar">
        <a routerLink="/" class="auth-brand-link">
          <span class="brand-icon" aria-hidden="true">R</span>
          <div>
            <strong>Rabab Tech</strong>
            <span>Learning Space</span>
          </div>
        </a>
      </header>

      <main class="auth-main">
        <section class="auth-card">
          <div class="auth-card-head">
            <span class="eyebrow">403 · Access Restricted</span>
            <h1>Access Denied</h1>
            <p dir="auto">
              هذا القسم مخصص لمالك المنصة (Super Admin) فقط. حساب الطالب لا يملك صلاحية الدخول هنا.
            </p>
          </div>

          <div class="auth-actions-stack">
            @if (store.isAuthenticated()) {
              <a routerLink="/dashboard" class="primary-btn auth-submit-btn">
                Return to Student Dashboard
              </a>
            } @else {
              <a routerLink="/" class="primary-btn auth-submit-btn">
                Return to Public Workspace
              </a>
            }
            <a routerLink="/login" class="secondary-btn auth-submit-btn">
              Switch Account
            </a>
          </div>
        </section>
      </main>
    </div>
  `,
})
export class UnauthorizedComponent {
  readonly store = inject(TrackerStoreService);
}
