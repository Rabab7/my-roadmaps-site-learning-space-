import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { DashboardCustomTrack } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

const ACCENT_PRESETS = [
  { label: 'Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Rose', value: '#e11d48' },
  { label: 'Cyan', value: '#0891b2' },
];

@Component({
  selector: 'app-dashboard-custom-tracks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="dashboard-custom-tracks" aria-label="Custom Track Roadmaps">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Build Your Own Path · خرائط تراكات مخصصة بالكامل</p>
          <h2>Custom Roadmaps</h2>
          <p class="section-subcopy" dir="auto">
            أضف خريطة كاملة لأي تراك جديد (زي React أو Node.js أو System Design) بنفس نظام المستويات والدروس والأهداف والمصادر والتمارين.
          </p>
        </div>

        @if (store.isAuthenticated()) {
          <button type="button" class="primary-btn" (click)="addingTrack.set(!addingTrack())">
            {{ addingTrack() ? 'Close Form' : '+ Add Custom Roadmap' }}
          </button>
        } @else {
          <button
            type="button"
            class="primary-btn"
            (click)="store.requireAuth('Sign In to Create Custom Roadmaps', 'Custom track roadmaps are saved privately to your student account and synced across devices.', '/dashboard')"
          >
            🔒 + Add Custom Roadmap
          </button>
        }
      </div>

      @if (!store.isAuthenticated()) {
        <div class="custom-tracks-empty guest-custom-lock">
          <div>
            <strong>Student Account Required · خرائط مخصصة خاصة بحسابك</strong>
            <p dir="auto">
              سجّل دخولك أو أنشئ حساب طالب مجاني لبناء خرائط تراكات مخصصة وحفظ مستوياتها ودروسها ومصادرها على حسابك السحابي.
            </p>
          </div>
          <div class="guest-preview-actions">
            <a routerLink="/login" class="secondary-btn">Sign In</a>
            <a routerLink="/register" class="primary-btn">Create Free Account</a>
          </div>
        </div>
      } @else {
        @if (addingTrack()) {
          <form class="custom-roadmap-add-box" [formGroup]="trackForm" (ngSubmit)="submitTrack()">
            <h5>Create a Custom Roadmap · أنشئ خريطة لتراك جديد</h5>
            <div class="custom-form-grid">
              <input
                type="text"
                formControlName="name"
                placeholder="Roadmap name * (e.g. React, Node.js, PostgreSQL, System Design)"
                aria-label="Custom roadmap name"
              />
              <input
                type="url"
                formControlName="roadmapUrl"
                placeholder="External roadmap URL (optional, e.g. https://roadmap.sh/react)"
                aria-label="External roadmap URL"
              />
              <input
                class="custom-form-full"
                type="text"
                formControlName="description"
                placeholder="Short description or learning goal (optional)"
                aria-label="Custom roadmap description"
              />

              <div class="custom-form-full color-swatch-picker">
                <span class="color-picker-label">Accent Color:</span>
                <div class="color-swatch-row">
                  @for (color of accentPresets; track color.value) {
                    <button
                      type="button"
                      class="color-swatch"
                      [class.active]="trackForm.controls.accentColor.value === color.value"
                      [style.background]="color.value"
                      [attr.aria-label]="'Select ' + color.label + ' color'"
                      [title]="color.label"
                      (click)="trackForm.controls.accentColor.setValue(color.value)"
                    ></button>
                  }
                </div>
              </div>

              <div class="custom-form-full custom-roadmap-form-actions">
                <button type="submit" class="primary-btn">+ Create &amp; Open Roadmap</button>
                <button type="button" class="secondary-btn" (click)="addingTrack.set(false)">
                  Cancel
                </button>
              </div>
            </div>
          </form>
        }

        @if (store.state().customTracks.length) {
          <div class="path-grid">
            @for (track of store.state().customTracks; track track.id) {
              @let pct = store.getSubjectProgress(track);
              @let total = trackTotalLessons(track);
              @let done = store.getSubjectCompletedCount(track);
              @let inProg = store.getSubjectInProgressCount(track);

              <article class="path-card custom-path-card" [style.--track-color]="track.accentColor">
                <button
                  type="button"
                  class="custom-path-open-area"
                  (click)="store.navigateToSubject(track.id)"
                >
                  <div class="path-card-top">
                    <div class="path-icon tabular" [style.--track-color]="track.accentColor" aria-hidden="true">
                      {{ track.icon }}
                    </div>
                    <div>
                      <h3 dir="auto">{{ track.name }}</h3>
                      <p dir="auto">{{ track.description }}</p>
                    </div>
                  </div>

                  <div class="path-meta">
                    {{ total }} lessons · {{ track.levels.length }} levels
                    @if (inProg) { · {{ inProg }} in progress }
                  </div>

                  <div>
                    <div class="path-progress">
                      <span>{{ done }} / {{ total }} completed</span>
                      <strong class="tabular">{{ pct }}%</strong>
                    </div>
                    <div class="progress-track" aria-hidden="true">
                      <div class="progress-fill" [style.width.%]="pct"></div>
                    </div>
                  </div>
                </button>

                <div class="custom-path-card-footer">
                  <button
                    type="button"
                    class="note-jump-btn"
                    (click)="store.navigateToSubject(track.id)"
                  >
                    Open Roadmap →
                  </button>
                  <button
                    type="button"
                    class="custom-delete-btn"
                    (click)="store.deleteCustomTrack(track.id)"
                  >
                    Delete
                  </button>
                </div>
              </article>
            }
          </div>
        } @else if (!addingTrack()) {
          <div class="custom-tracks-empty">
            <p dir="auto">
              مفيش خرائط تراكات مخصصة لسه — اضغط على <strong>+ Add Custom Roadmap</strong> فوق علشان تبني تراك كامل بمستوياته ودروسه ومصادره.
            </p>
          </div>
        }
      }
    </section>
  `,
})
export class DashboardCustomTracksComponent {
  readonly store = inject(TrackerStoreService);
  readonly accentPresets = ACCENT_PRESETS;
  readonly addingTrack = signal(false);

  readonly trackForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    roadmapUrl: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    accentColor: new FormControl('#2563eb', { nonNullable: true }),
  });

  submitTrack(): void {
    const newId = this.store.addCustomTrack(this.trackForm.getRawValue());
    if (newId) {
      this.trackForm.reset({
        name: '',
        roadmapUrl: '',
        description: '',
        accentColor: '#2563eb',
      });
      this.addingTrack.set(false);
      this.store.navigateToSubject(newId);
    }
  }

  trackTotalLessons(track: DashboardCustomTrack): number {
    return track.levels.reduce((sum, l) => sum + l.lessons.length, 0);
  }
}
