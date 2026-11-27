import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { SubjectId } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-roadmap-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <div class="roadmap-timeline">
        @for (entry of items(); track entry.milestone.id; let idx = $index) {
          <article class="milestone-card" [class]="'milestone-card status-' + entry.info.status">
            <div class="milestone-node" aria-hidden="true">
              @if (entry.info.status === 'completed') {
                ✓
              } @else if (entry.info.status === 'ready') {
                →
              } @else if (entry.info.status === 'progress') {
                ◐
              } @else {
                {{ idx + 1 }}
              }
            </div>

            <div class="milestone-card-top">
              <span class="milestone-stage-label">{{ entry.milestone.stage }}</span>
              <span class="milestone-status-text">
                {{ entry.info.label }} · <span class="tabular">{{ entry.info.progress }}%</span>
              </span>
            </div>

            <h3 dir="auto">{{ entry.milestone.title }}</h3>
            <p class="milestone-bilingual-desc" dir="auto">{{ entry.milestone.description }}</p>

            <div class="milestone-progress-row">
              <span>{{ entry.info.completed }} / {{ entry.info.total }} required lessons completed</span>
              <strong class="tabular">{{ entry.info.progress }}%</strong>
            </div>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" [style.width.%]="entry.info.progress"></div>
            </div>

            <div class="milestone-footer-row">
              <button
                type="button"
                class="note-jump-btn"
                (click)="store.navigateToSubject(entry.milestone.target)"
              >
                Open {{ trackLabel(entry.milestone.target) }} Track →
              </button>
              @if (entry.milestone.secondaryTarget; as secTarget) {
                <button
                  type="button"
                  class="note-jump-btn"
                  (click)="store.navigateToSubject(secTarget)"
                >
                  Open {{ trackLabel(secTarget) }} Track →
                </button>
              }
            </div>

            <details class="milestone-details-toggle">
              <summary>Prerequisites, Skills &amp; Parallel Path Details</summary>
              <div class="milestone-details-grid">
                <div class="milestone-subblock">
                  <h4>Required Prerequisites</h4>
                  <ul>
                    @for (p of entry.milestone.prerequisites; track $index) {
                      <li dir="auto">{{ p }}</li>
                    }
                  </ul>
                </div>
                <div class="milestone-subblock">
                  <h4>Required Skills</h4>
                  <ul>
                    @for (s of entry.milestone.skills; track $index) {
                      <li dir="auto">{{ s }}</li>
                    }
                  </ul>
                </div>
                <div class="milestone-subblock">
                  <h4>What to Study Next</h4>
                  <p dir="auto">{{ entry.milestone.next }}</p>
                </div>
                <div class="milestone-subblock">
                  <h4>Can Be Studied in Parallel</h4>
                  <ul>
                    @for (par of entry.milestone.parallel; track $index) {
                      <li dir="auto">{{ par }}</li>
                    }
                  </ul>
                </div>
              </div>
            </details>
          </article>
        }
      </div>
    }
  `,
})
export class RoadmapTimelineComponent {
  readonly store = inject(TrackerStoreService);
  readonly subjectFilter = input<SubjectId | null>(null);

  readonly items = computed(() => {
    const target = this.subjectFilter();
    return this.store
      .milestoneStatuses()
      .filter(
        (entry) =>
          !target ||
          entry.milestone.target === target ||
          entry.milestone.secondaryTarget === target,
      );
  });

  trackLabel(trackId: string): string {
    return this.store.curriculumStore.getSubjectById(trackId)?.shortName || trackId.toUpperCase();
  }
}
