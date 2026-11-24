import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { LessonDifficulty, LevelItem, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { CustomRoadmapComponent } from '../custom-roadmap/custom-roadmap.component';
import { LessonCardComponent } from '../lesson-card/lesson-card.component';

const ACCENT_PRESETS = [
  { label: 'Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Rose', value: '#e11d48' },
  { label: 'Cyan', value: '#0891b2' },
];

@Component({
  selector: 'app-subject-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, LessonCardComponent, CustomRoadmapComponent],
  template: `
    <section class="subject-page">
      <div class="subject-overview" [style.--track-color]="subject().accentColor">
        <div class="subject-overview-top">
          <div class="subject-title-row">
            <div class="path-icon path-icon-lg tabular" [style.--track-color]="subject().accentColor" aria-hidden="true">
              {{ subject().icon }}
            </div>
            <div>
              <h2 dir="auto">{{ subject().name }}</h2>
              <p dir="auto">{{ subject().description }}</p>
              @if (subject().isCustom && subject().roadmapUrl) {
                <div class="custom-roadmap-ext-row">
                  <a
                    class="open-resource"
                    [href]="safeUrl(subject().roadmapUrl!)"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open External Roadmap ↗
                  </a>
                </div>
              }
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

        @if (subject().isCustom) {
          <div class="custom-track-overview-actions">
            <div class="custom-track-overview-left">
              <button type="button" class="secondary-btn" (click)="store.navigateToDashboard()">
                ← Back to Dashboard
              </button>
              <button type="button" class="primary-btn" (click)="toggleAddLevel()">
                {{ addingLevel() ? 'Close Level Form' : '+ Add Level' }}
              </button>
              <button type="button" class="note-jump-btn" (click)="startEditRoadmap()">
                {{ editingRoadmap() ? 'Close Info' : 'Edit Roadmap Info' }}
              </button>
            </div>
            <button
              type="button"
              class="custom-delete-btn"
              (click)="store.deleteCustomTrack(subject().id)"
            >
              Delete Roadmap
            </button>
          </div>
        }
      </div>

      @if (subject().isCustom) {
        @if (editingRoadmap()) {
          <form class="custom-roadmap-meta-form custom-view-panel" [formGroup]="roadmapForm" (ngSubmit)="saveRoadmapEdit()">
            <h5>Edit Roadmap Info · تعديل بيانات الخريطة</h5>
            <div class="custom-form-grid">
              <input
                type="text"
                formControlName="name"
                placeholder="Roadmap name *"
                aria-label="Roadmap name"
              />
              <input
                type="url"
                formControlName="roadmapUrl"
                placeholder="External roadmap URL (optional, https://...)"
                aria-label="External roadmap URL"
              />
              <input
                class="custom-form-full"
                type="text"
                formControlName="description"
                placeholder="Roadmap description (optional)"
                aria-label="Roadmap description"
              />
              <div class="custom-form-full color-swatch-picker">
                <span class="color-picker-label">Accent Color:</span>
                <div class="color-swatch-row">
                  @for (color of accentPresets; track color.value) {
                    <button
                      type="button"
                      class="color-swatch"
                      [class.active]="roadmapForm.controls.accentColor.value === color.value"
                      [style.background]="color.value"
                      [attr.aria-label]="'Select ' + color.label + ' color'"
                      [title]="color.label"
                      (click)="roadmapForm.controls.accentColor.setValue(color.value)"
                    ></button>
                  }
                </div>
              </div>
              <div class="custom-form-full custom-roadmap-form-actions">
                <button type="submit" class="primary-btn">Save Roadmap</button>
                <button type="button" class="secondary-btn" (click)="editingRoadmap.set(false)">
                  Cancel
                </button>
              </div>
            </div>
          </form>
        }

        @if (addingLevel() || !subject().levels.length) {
          <form class="custom-roadmap-add-box custom-view-panel" [formGroup]="levelForm" (ngSubmit)="submitLevel()">
            <h5>Add Level to "{{ subject().name }}" · أضف مستوى جديد</h5>
            <div class="custom-form-grid">
              <input
                type="text"
                formControlName="name"
                placeholder="Level name (e.g. Level 1 — Core Foundations)"
                aria-label="Level name"
              />
              <input
                type="text"
                formControlName="description"
                placeholder="Level description (optional)"
                aria-label="Level description"
              />
              <div class="custom-form-full custom-roadmap-form-actions">
                <button type="submit" class="primary-btn">+ Create Level</button>
                @if (subject().levels.length) {
                  <button type="button" class="secondary-btn" (click)="addingLevel.set(false)">
                    Cancel
                  </button>
                }
              </div>
            </div>
          </form>
        }
      } @else {
        <app-custom-roadmap [subject]="subject()" />
      }

      @if (subject().levels.length) {
        <div class="toolbar" role="search">
          <input
            type="search"
            [value]="searchQuery()"
            (input)="searchQuery.set($any($event.target).value)"
            placeholder="Search lessons by title, concept, or outcome..."
            aria-label="Filter lessons in current track"
          />
          <select
            [value]="levelFilter()"
            (change)="levelFilter.set($any($event.target).value)"
            aria-label="Filter by level"
          >
            <option value="all">All levels</option>
            @for (lvl of subject().levels; track lvl.id) {
              <option [value]="lvl.id">{{ lvl.name }}</option>
            }
          </select>
          <select
            [value]="statusFilter()"
            (change)="statusFilter.set($any($event.target).value)"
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
      }

      @if (filteredLevels().length) {
        @for (entry of filteredLevels(); track entry.level.id; let lvlIdx = $index) {
          @let isCollapsed = collapsedLevels()[entry.level.id];
          @let lvlDone = levelDoneCount(entry.level);
          @let lvlPct = store.getLevelProgress(entry.level).pct;
          <section class="level-card">
            <button
              type="button"
              class="level-header"
              [attr.aria-expanded]="!isCollapsed"
              (click)="toggleLevel(entry.level.id)"
            >
              <div>
                <h3 dir="auto">{{ entry.level.name }}</h3>
                <p dir="auto">{{ entry.level.description }}</p>
              </div>
              <div class="level-header-right">
                <div class="level-progress-wrap">
                  <strong class="tabular">{{ lvlDone }}/{{ entry.level.lessons.length }} ({{ lvlPct }}%)</strong>
                  <div class="level-progress-mini" aria-hidden="true">
                    <div class="level-progress-mini-fill" [style.width.%]="lvlPct"></div>
                  </div>
                </div>
                <span class="chevron-icon" [class.rotated]="isCollapsed" aria-hidden="true">⌄</span>
              </div>
            </button>

            @if (subject().isCustom) {
              <div class="custom-level-bar">
                <button
                  type="button"
                  class="note-jump-btn"
                  (click)="toggleAddLesson(entry.level.id)"
                >
                  {{ activeLessonLevelId() === entry.level.id ? 'Close Lesson Form' : '+ Add Lesson / Topic' }}
                </button>
                <div class="custom-step-controls">
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="lvlIdx === 0"
                    (click)="store.moveRoadmapLevel('customTrack', subject().id, entry.level.id, -1)"
                    aria-label="Move level up"
                    title="Move level up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="lvlIdx === filteredLevels().length - 1"
                    (click)="store.moveRoadmapLevel('customTrack', subject().id, entry.level.id, 1)"
                    aria-label="Move level down"
                    title="Move level down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    (click)="startEditLevel(entry.level)"
                  >
                    Edit Level
                  </button>
                  <button
                    type="button"
                    class="custom-delete-btn"
                    (click)="store.deleteRoadmapLevel('customTrack', subject().id, entry.level.id)"
                  >
                    Delete Level
                  </button>
                </div>
              </div>

              @if (editingLevelId() === entry.level.id) {
                <form
                  class="custom-inline-level-edit"
                  [formGroup]="editLevelForm"
                  (ngSubmit)="saveLevelEdit(entry.level.id)"
                >
                  <div class="custom-form-grid">
                    <input
                      type="text"
                      formControlName="name"
                      placeholder="Level name *"
                      aria-label="Edit level name"
                    />
                    <input
                      type="text"
                      formControlName="description"
                      placeholder="Level description (optional)"
                      aria-label="Edit level description"
                    />
                    <div class="custom-form-full custom-roadmap-form-actions">
                      <button type="submit" class="primary-btn">Save Level</button>
                      <button type="button" class="secondary-btn" (click)="editingLevelId.set(null)">
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              }
            }

            @if (!isCollapsed) {
              <div class="level-body">
                @if (subject().isCustom && (activeLessonLevelId() === entry.level.id || !entry.level.lessons.length)) {
                  <form
                    class="custom-topic-add-form"
                    [formGroup]="lessonForm"
                    (ngSubmit)="submitLesson(entry.level.id)"
                  >
                    <h5>Add Lesson / Topic to "{{ entry.level.name }}" · أضف درس جديد</h5>
                    <div class="custom-form-grid">
                      <input
                        type="text"
                        formControlName="title"
                        placeholder="Lesson title (e.g. React Hooks & Effects)"
                        aria-label="Lesson title"
                      />
                      <div class="custom-two-inline">
                        <select formControlName="difficulty" aria-label="Lesson difficulty">
                          <option value="Beginner">Beginner</option>
                          <option value="Intermediate">Intermediate</option>
                          <option value="Advanced">Advanced</option>
                        </select>
                        <input
                          type="text"
                          formControlName="studyTime"
                          placeholder="Study time (e.g. 45 min)"
                          aria-label="Lesson study time"
                        />
                      </div>
                      <input
                        class="custom-form-full"
                        type="text"
                        formControlName="description"
                        placeholder="Short description of this lesson (optional)"
                        aria-label="Lesson description"
                      />
                      <textarea
                        class="custom-textarea"
                        rows="2"
                        formControlName="outcomesText"
                        placeholder="What You Will Learn (optional, one outcome per line)"
                        aria-label="Learning outcomes"
                      ></textarea>
                      <textarea
                        class="custom-textarea"
                        rows="2"
                        formControlName="checklistText"
                        placeholder="Practical Checklist skills (optional, one item per line)"
                        aria-label="Practical checklist items"
                      ></textarea>
                      <div class="custom-form-full custom-roadmap-form-actions">
                        <button type="submit" class="primary-btn">+ Add Lesson</button>
                        @if (entry.level.lessons.length) {
                          <button
                            type="button"
                            class="secondary-btn"
                            (click)="activeLessonLevelId.set(null)"
                          >
                            Cancel
                          </button>
                        }
                      </div>
                    </div>
                  </form>
                }

                @for (lesson of entry.lessons; track lesson.id; let lesIdx = $index) {
                  <app-lesson-card
                    [lesson]="lesson"
                    [focused]="store.focusLessonId() === lesson.id"
                    [customOwner]="subject().isCustom ? { kind: 'customTrack', ownerId: subject().id, levelId: entry.level.id } : null"
                    [canMoveUp]="lesIdx > 0"
                    [canMoveDown]="lesIdx < entry.lessons.length - 1"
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
      } @else if (!subject().isCustom || subject().levels.length) {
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
  readonly accentPresets = ACCENT_PRESETS;

  readonly searchQuery = signal('');
  readonly levelFilter = signal('all');
  readonly statusFilter = signal<'all' | 'not-started' | 'in-progress' | 'completed'>('all');
  readonly collapsedLevels = signal<Record<string, boolean>>({});

  readonly addingLevel = signal(false);
  readonly editingRoadmap = signal(false);
  readonly editingLevelId = signal<string | null>(null);
  readonly activeLessonLevelId = signal<string | null>(null);

  readonly roadmapForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    roadmapUrl: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    accentColor: new FormControl('#2563eb', { nonNullable: true }),
  });

  readonly levelForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly editLevelForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly lessonForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    difficulty: new FormControl<LessonDifficulty>('Beginner', { nonNullable: true }),
    studyTime: new FormControl('45 min', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    outcomesText: new FormControl('', { nonNullable: true }),
    checklistText: new FormControl('', { nonNullable: true }),
  });

  private lastSubjectId: string | null = null;

  constructor() {
    effect(() => {
      const current = this.subject();
      if (this.lastSubjectId !== current.id) {
        this.lastSubjectId = current.id;
        this.searchQuery.set('');
        this.levelFilter.set('all');
        this.statusFilter.set('all');
        this.addingLevel.set(Boolean(current.isCustom && current.levels.length === 0));
        this.editingRoadmap.set(false);
        this.editingLevelId.set(null);
        this.activeLessonLevelId.set(null);
      }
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
    const isCustom = Boolean(this.subject().isCustom);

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
      .filter((entry) => entry.lessons.length > 0 || (isCustom && !query && stFilter === 'all'));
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

  toggleAddLevel(): void {
    this.addingLevel.update((v) => !v);
  }

  startEditRoadmap(): void {
    const next = !this.editingRoadmap();
    if (next) {
      const sub = this.subject();
      this.roadmapForm.setValue({
        name: sub.name,
        roadmapUrl: sub.roadmapUrl || '',
        description: sub.description,
        accentColor: sub.accentColor || '#2563eb',
      });
    }
    this.editingRoadmap.set(next);
  }

  saveRoadmapEdit(): void {
    const ok = this.store.updateCustomTrack(this.subject().id, this.roadmapForm.getRawValue());
    if (ok) {
      this.editingRoadmap.set(false);
    }
  }

  submitLevel(): void {
    const ok = this.store.addRoadmapLevel(
      'customTrack',
      this.subject().id,
      this.levelForm.getRawValue(),
    );
    if (ok) {
      this.levelForm.reset({ name: '', description: '' });
      this.addingLevel.set(false);
    }
  }

  startEditLevel(lvl: LevelItem): void {
    this.editingLevelId.set(lvl.id);
    this.editLevelForm.setValue({
      name: lvl.name,
      description: lvl.description,
    });
  }

  saveLevelEdit(levelId: string): void {
    const ok = this.store.updateRoadmapLevel(
      'customTrack',
      this.subject().id,
      levelId,
      this.editLevelForm.getRawValue(),
    );
    if (ok) {
      this.editingLevelId.set(null);
    }
  }

  toggleAddLesson(levelId: string): void {
    this.activeLessonLevelId.update((cur) => (cur === levelId ? null : levelId));
    this.collapsedLevels.update((prev) => ({ ...prev, [levelId]: false }));
  }

  submitLesson(levelId: string): void {
    const ok = this.store.addRoadmapLesson(
      { kind: 'customTrack', ownerId: this.subject().id, levelId },
      this.lessonForm.getRawValue(),
    );
    if (ok) {
      this.lessonForm.reset({
        title: '',
        difficulty: 'Beginner',
        studyTime: '45 min',
        description: '',
        outcomesText: '',
        checklistText: '',
      });
      this.activeLessonLevelId.set(null);
    }
  }

  safeUrl(url: string): string {
    return this.store.isValidHttpUrl(url) ? url : '#';
  }
}
