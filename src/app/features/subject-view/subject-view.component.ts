import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { LevelItem, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { LessonCardComponent } from '../lesson-card/lesson-card.component';
import { RoadmapTimelineComponent } from '../roadmap-timeline/roadmap-timeline.component';

@Component({
  selector: 'app-subject-view',
  standalone: true,
  imports: [FormsModule, LessonCardComponent, RoadmapTimelineComponent],
  template: `
    <section class="subject-page">
      <div class="subject-overview" [style.--track-color]="subject().accentColor">
        <div class="subject-overview-top">
          <div class="subject-title-row">
            <div class="path-icon path-icon-lg tabular" [style.--track-color]="subject().accentColor" aria-hidden="true">
              {{ subject().icon }}
            </div>
            <div>
              <h2>{{ subject().name }}</h2>
              <p>{{ subject().description }}</p>
            </div>
          </div>

          <div class="subject-mastery-pill tabular">
            <strong>{{ subjectProgress() }}%</strong>
            <span>{{ subjectCompleted() }}/{{ totalSubjectLessons() }} lessons</span>
          </div>
        </div>

        <div class="progress-track progress-track-lg" aria-hidden="true">
          <div class="progress-fill" [style.width.%]="subjectProgress()"></div>
        </div>
      </div>

      <div class="subject-milestones">
        <app-roadmap-timeline [subjectFilter]="subject().id" />
      </div>

      <div class="toolbar" role="search">
        <input
          type="search"
          [ngModel]="searchQuery()"
          (ngModelChange)="searchQuery.set($event)"
          placeholder="Search lessons by title, concept, or outcome..."
          aria-label="Filter lessons in current track"
        />
        <select
          [ngModel]="levelFilter()"
          (ngModelChange)="levelFilter.set($event)"
          aria-label="Filter by level"
        >
          <option value="all">All levels</option>
          @for (lvl of subject().levels; track lvl.id) {
            <option [value]="lvl.id">{{ lvl.name }}</option>
          }
        </select>
        <select
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event)"
          aria-label="Filter by completion status"
        >
          <option value="all">All statuses</option>
          <option value="not-started">Not Started</option>
          <option value="in-progress">In Progress</option>
          <option value="completed">Completed</option>
        </select>
        @if (hasActiveFilters()) {
          <button type="button" class="secondary-btn" (click)="resetFilters()">Reset</button>
        }
      </div>

      @if (filteredLevels().length) {
        @for (entry of filteredLevels(); track entry.level.id) {
          @let isCollapsed = collapsedLevels()[entry.level.id];
          @let lvlDone = levelDoneCount(entry.level);
          <section class="level-card">
            <button
              type="button"
              class="level-header"
              [attr.aria-expanded]="!isCollapsed"
              (click)="toggleLevel(entry.level.id)"
            >
              <div>
                <h3>{{ entry.level.name }}</h3>
                <p>{{ entry.level.description }}</p>
              </div>
              <div class="level-header-right">
                <strong class="tabular">{{ lvlDone }}/{{ entry.level.lessons.length }}</strong>
                <span class="chevron-icon" [class.rotated]="isCollapsed" aria-hidden="true">⌄</span>
              </div>
            </button>

            @if (!isCollapsed) {
              <div class="level-body">
                @for (lesson of entry.lessons; track lesson.id) {
                  <app-lesson-card
                    [lesson]="lesson"
                    [focused]="store.focusLessonId() === lesson.id"
                  />
                }
              </div>
            }
          </section>

          @if (entry.level.roadmapNote; as note) {
            @let noteDone = noteCompletedCount(note.required);
            @let unlocked = note.required.length > 0 && noteDone === note.required.length;
            <aside class="level-roadmap-note" [class.is-unlocked]="unlocked">
              <div class="level-note-header">
                <span class="level-note-kicker">ROADMAP NOTE · ملاحظة المسار</span>
                <span class="level-note-status tabular">
                  @if (unlocked) {
                    ✓ Unlocked ({{ noteDone }}/{{ note.required.length }})
                  } @else {
                    Progress: {{ noteDone }}/{{ note.required.length }} lessons
                  }
                </span>
              </div>
              <h4>{{ note.title }}</h4>
              <p dir="auto">{{ note.text }}</p>
              <div class="level-note-actions">
                @for (lnk of note.links; track lnk.label) {
                  <button
                    type="button"
                    class="note-jump-btn"
                    (click)="store.navigateToSubject(lnk.subjectId)"
                  >
                    {{ lnk.label }}
                  </button>
                }
              </div>
            </aside>
          }
        }
      } @else {
        <div class="empty-state">
          <p>No lessons match your current search or filter criteria.</p>
          <button type="button" class="secondary-btn" (click)="resetFilters()">Show All Lessons</button>
        </div>
      }
    </section>
  `,
})
export class SubjectViewComponent {
  readonly store = inject(TrackerStoreService);
  readonly subject = input.required<SubjectItem>();

  readonly searchQuery = signal('');
  readonly levelFilter = signal('all');
  readonly statusFilter = signal<'all' | 'not-started' | 'in-progress' | 'completed'>('all');
  readonly collapsedLevels = signal<Record<string, boolean>>({});

  constructor() {
    effect(() => {
      // Reset filters cleanly whenever the user switches to a different subject
      this.subject();
      this.searchQuery.set('');
      this.levelFilter.set('all');
      this.statusFilter.set('all');
    });

    effect(() => {
      const targetId = this.store.focusLessonId();
      if (!targetId) return;
      const parentLevel = this.subject().levels.find((lvl) =>
        lvl.lessons.some((les) => les.id === targetId),
      );
      if (parentLevel && this.collapsedLevels()[parentLevel.id]) {
        this.collapsedLevels.update((prev) => ({ ...prev, [parentLevel.id]: false }));
      }
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-lesson-card="${CSS.escape(targetId)}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  readonly subjectProgress = computed(() => this.store.getSubjectProgress(this.subject()));
  readonly subjectCompleted = computed(() => this.store.getSubjectCompletedCount(this.subject()));
  readonly totalSubjectLessons = computed(() =>
    this.subject().levels.reduce((acc, l) => acc + l.lessons.length, 0),
  );

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.levelFilter() !== 'all' ||
      this.statusFilter() !== 'all',
  );

  readonly filteredLevels = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const lvlFilter = this.levelFilter();
    const stFilter = this.statusFilter();

    return this.subject()
      .levels.filter((level) => lvlFilter === 'all' || level.id === lvlFilter)
      .map((level) => {
        const lessons = level.lessons.filter((item) => {
          const hay = [
            item.title,
            item.description,
            item.difficulty,
            ...item.keywords,
            ...item.learningOutcomes,
          ]
            .join(' ')
            .toLowerCase();

          const matchesSearch = !query || hay.includes(query);
          const status = this.store.getLessonStatus(item);
          const matchesStatus = stFilter === 'all' || stFilter === status;
          return matchesSearch && matchesStatus;
        });
        return { level, lessons };
      })
      .filter((entry) => entry.lessons.length > 0);
  });

  levelDoneCount(level: LevelItem): number {
    const map = this.store.state().lessons;
    return level.lessons.filter((l) => Boolean(map[l.id])).length;
  }

  noteCompletedCount(required: string[]): number {
    const map = this.store.state().lessons;
    return required.filter((id) => Boolean(map[id])).length;
  }

  toggleLevel(levelId: string): void {
    this.collapsedLevels.update((prev) => ({ ...prev, [levelId]: !prev[levelId] }));
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.levelFilter.set('all');
    this.statusFilter.set('all');
  }
}
