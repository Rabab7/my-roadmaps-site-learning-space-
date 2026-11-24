import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { LessonDifficulty, LevelItem, SubjectId, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { LessonCardComponent } from '../lesson-card/lesson-card.component';

@Component({
  selector: 'app-custom-roadmap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, LessonCardComponent],
  template: `
    <section
      class="custom-roadmap-panel"
      [style.--track-color]="subject().accentColor"
      [attr.aria-label]="'Custom roadmap for ' + subject().name"
    >
      <div class="custom-roadmap-header">
        <div class="custom-roadmap-heading">
          <span class="custom-roadmap-kicker">CUSTOM ROADMAP · خريطتك المخصصة</span>
          <h3 dir="auto">{{ displayTitle() }}</h3>
          <p dir="auto">{{ displayDescription() }}</p>

          @if (roadmap().roadmapUrl) {
            <div class="custom-roadmap-ext-row">
              <a
                class="open-resource"
                [href]="safeUrl(roadmap().roadmapUrl)"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open External Roadmap ↗
              </a>
            </div>
          }
        </div>

        <div class="custom-roadmap-header-actions">
          @if (totalLessonsCount()) {
            <span class="custom-roadmap-stat tabular">
              {{ levels().length }} levels · {{ completedLessonsCount() }}/{{ totalLessonsCount() }} lessons ({{ progressPct() }}%)
            </span>
          } @else if (levels().length) {
            <span class="custom-roadmap-stat tabular">{{ levels().length }} levels · 0 lessons</span>
          } @else {
            <span class="custom-roadmap-stat">No custom levels yet</span>
          }

          <button
            type="button"
            class="secondary-btn"
            [attr.aria-expanded]="store.isAuthenticated() && expanded()"
            (click)="toggleExpanded()"
          >
            @if (!store.isAuthenticated()) {
              🔒 + Create Custom Roadmap
            } @else if (expanded()) {
              Hide Custom Roadmap
            } @else if (hasAnyData()) {
              Open Custom Roadmap ({{ levels().length }} levels)
            } @else {
              + Create Custom Roadmap
            }
          </button>
        </div>
      </div>

      @if (store.isAuthenticated() && totalLessonsCount()) {
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" [style.width.%]="progressPct()"></div>
        </div>
      }

      @if (store.isAuthenticated() && expanded()) {
        <div class="custom-roadmap-body">
          <div class="custom-roadmap-toolbar">
            <div class="custom-roadmap-toolbar-left">
              <button type="button" class="primary-btn" (click)="addingLevel.set(!addingLevel())">
                {{ addingLevel() ? 'Close Level Form' : '+ Add Level' }}
              </button>
              <button type="button" class="note-jump-btn" (click)="toggleMetaEditor()">
                {{ editingMeta() ? 'Close Roadmap Info' : hasMeta() ? 'Edit Roadmap Name & Link' : '+ Set Roadmap Name & Link' }}
              </button>
            </div>

            @if (hasAnyData()) {
              <button
                type="button"
                class="custom-delete-btn"
                (click)="store.clearCustomRoadmap(asSubjectId())"
              >
                Clear Track Custom Roadmap
              </button>
            }
          </div>

          @if (editingMeta()) {
            <form class="custom-roadmap-meta-form" [formGroup]="metaForm" (ngSubmit)="saveMeta()">
              <h5>Custom Roadmap Details · اسم ووصف الخريطة</h5>
              <div class="custom-form-grid">
                <input
                  type="text"
                  formControlName="title"
                  placeholder="Roadmap name (e.g. خطتي لتعلم الـ TypeScript)"
                  aria-label="Custom roadmap title"
                />
                <input
                  type="url"
                  formControlName="roadmapUrl"
                  placeholder="External roadmap URL (optional, e.g. https://roadmap.sh/...)"
                  aria-label="External roadmap URL"
                />
                <input
                  class="custom-form-full"
                  type="text"
                  formControlName="description"
                  placeholder="Short goal or description (optional)"
                  aria-label="Custom roadmap description"
                />
                <div class="custom-form-full custom-roadmap-form-actions">
                  <button type="submit" class="primary-btn">Save Info</button>
                  <button type="button" class="secondary-btn" (click)="editingMeta.set(false)">
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          }

          @if (addingLevel() || !levels().length) {
            <form class="custom-roadmap-add-box" [formGroup]="levelForm" (ngSubmit)="submitLevel()">
              <h5>Add Level to Your Custom Roadmap · أضف مستوى جديد</h5>
              <div class="custom-form-grid">
                <input
                  type="text"
                  formControlName="name"
                  placeholder="Level name (e.g. Level 1 — Core Foundations)"
                  aria-label="Custom level name"
                />
                <input
                  type="text"
                  formControlName="description"
                  placeholder="Level description (optional)"
                  aria-label="Custom level description"
                />
                <div class="custom-form-full custom-roadmap-form-actions">
                  <button type="submit" class="primary-btn">+ Create Level</button>
                  @if (levels().length) {
                    <button type="button" class="secondary-btn" (click)="addingLevel.set(false)">
                      Cancel
                    </button>
                  }
                </div>
              </div>
            </form>
          }

          @for (lvl of levels(); track lvl.id; let lvlIdx = $index) {
            @let isCollapsed = collapsedLevels()[lvl.id];
            @let lvlDone = levelDoneCount(lvl);
            @let lvlPct = store.getLevelProgress(lvl).pct;

            <section class="level-card">
              <button
                type="button"
                class="level-header"
                [attr.aria-expanded]="!isCollapsed"
                (click)="toggleLevelCollapse(lvl.id)"
              >
                <div>
                  <h3 dir="auto">{{ lvl.name }}</h3>
                  <p dir="auto">{{ lvl.description || 'Custom level lessons and milestones' }}</p>
                </div>
                <div class="level-header-right">
                  <div class="level-progress-wrap">
                    <strong class="tabular">{{ lvlDone }}/{{ lvl.lessons.length }} ({{ lvlPct }}%)</strong>
                    <div class="level-progress-mini" aria-hidden="true">
                      <div class="level-progress-mini-fill" [style.width.%]="lvlPct"></div>
                    </div>
                  </div>
                  <span class="chevron-icon" [class.rotated]="isCollapsed" aria-hidden="true">⌄</span>
                </div>
              </button>

              <div class="custom-level-bar">
                <button
                  type="button"
                  class="note-jump-btn"
                  (click)="toggleAddLesson(lvl.id)"
                >
                  {{ activeLessonLevelId() === lvl.id ? 'Close Lesson Form' : '+ Add Lesson / Topic' }}
                </button>

                <div class="custom-step-controls">
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="lvlIdx === 0"
                    (click)="store.moveRoadmapLevel('trackCustom', subject().id, lvl.id, -1)"
                    aria-label="Move level up"
                    title="Move level up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="lvlIdx === levels().length - 1"
                    (click)="store.moveRoadmapLevel('trackCustom', subject().id, lvl.id, 1)"
                    aria-label="Move level down"
                    title="Move level down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    (click)="startEditLevel(lvl)"
                  >
                    Edit Level
                  </button>
                  <button
                    type="button"
                    class="custom-delete-btn"
                    (click)="store.deleteRoadmapLevel('trackCustom', subject().id, lvl.id)"
                  >
                    Delete Level
                  </button>
                </div>
              </div>

              @if (editingLevelId() === lvl.id) {
                <form
                  class="custom-inline-level-edit"
                  [formGroup]="editLevelForm"
                  (ngSubmit)="saveLevelEdit(lvl.id)"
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

              @if (!isCollapsed) {
                <div class="level-body">
                  @if (activeLessonLevelId() === lvl.id || !lvl.lessons.length) {
                    <form
                      class="custom-topic-add-form"
                      [formGroup]="lessonForm"
                      (ngSubmit)="submitLesson(lvl.id)"
                    >
                      <h5>Add Lesson / Topic to "{{ lvl.name }}" · أضف درس جديد</h5>
                      <div class="custom-form-grid">
                        <input
                          type="text"
                          formControlName="title"
                          placeholder="Lesson title (e.g. Execution Context & Closures)"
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
                          @if (lvl.lessons.length) {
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

                  @for (lesson of lvl.lessons; track lesson.id; let lesIdx = $index) {
                    <app-lesson-card
                      [lesson]="lesson"
                      [focused]="store.focusLessonId() === lesson.id"
                      [customOwner]="{ kind: 'trackCustom', ownerId: subject().id, levelId: lvl.id }"
                      [canMoveUp]="lesIdx > 0"
                      [canMoveDown]="lesIdx < lvl.lessons.length - 1"
                    />
                  }
                </div>
              }
            </section>
          }
        </div>
      }
    </section>
  `,
})
export class CustomRoadmapComponent {
  readonly store = inject(TrackerStoreService);
  readonly subject = input.required<SubjectItem>();

  readonly expanded = signal(false);
  readonly editingMeta = signal(false);
  readonly addingLevel = signal(false);
  readonly editingLevelId = signal<string | null>(null);
  readonly activeLessonLevelId = signal<string | null>(null);
  readonly collapsedLevels = signal<Record<string, boolean>>({});

  readonly asSubjectId = computed(() => this.subject().id as SubjectId);
  readonly roadmap = computed(() => this.store.getCustomRoadmap(this.asSubjectId()));
  readonly levels = computed(() => this.roadmap().levels);

  readonly totalLessonsCount = computed(() =>
    this.levels().reduce((sum, lvl) => sum + lvl.lessons.length, 0),
  );

  readonly completedLessonsCount = computed(() => {
    const map = this.store.state().lessons;
    return this.levels().reduce(
      (sum, lvl) => sum + lvl.lessons.filter((les) => Boolean(map[les.id])).length,
      0,
    );
  });

  readonly progressPct = computed(() => {
    const total = this.totalLessonsCount();
    return total ? Math.round((this.completedLessonsCount() / total) * 100) : 0;
  });

  readonly hasMeta = computed(() => {
    const rm = this.roadmap();
    return Boolean(rm.title || rm.description || rm.roadmapUrl);
  });

  readonly hasAnyData = computed(() => this.levels().length > 0 || this.hasMeta());

  readonly displayTitle = computed(
    () => this.roadmap().title || `My Custom ${this.subject().name} Roadmap`,
  );

  readonly displayDescription = computed(
    () =>
      this.roadmap().description ||
      `أضف خريطة المذاكرة الخاصة بك لتراك ${this.subject().name} بنفس نظام المستويات والدروس والمصادر والتمارين.`,
  );

  readonly metaForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    roadmapUrl: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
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
      const subId = this.asSubjectId();
      if (this.lastSubjectId !== subId) {
        this.lastSubjectId = subId;
        const rm = this.store.getCustomRoadmap(subId);
        this.expanded.set(rm.levels.length > 0 || Boolean(rm.title || rm.description || rm.roadmapUrl));
        this.editingMeta.set(false);
        this.addingLevel.set(false);
        this.editingLevelId.set(null);
        this.activeLessonLevelId.set(null);
      }
    });

    effect(() => {
      const targetId = this.store.focusLessonId();
      if (!targetId) return;
      const parentLevel = this.levels().find((lvl) =>
        lvl.lessons.some((les) => les.id === targetId),
      );
      if (parentLevel) {
        this.expanded.set(true);
        if (this.collapsedLevels()[parentLevel.id]) {
          this.collapsedLevels.update((prev) => ({ ...prev, [parentLevel.id]: false }));
        }
        requestAnimationFrame(() => {
          const el = document.querySelector(`[data-lesson-card="${CSS.escape(targetId)}"]`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    });
  }

  toggleExpanded(): void {
    if (
      !this.store.requireAuth(
        'Sign In to Build Your Custom Roadmap',
        `Custom roadmaps for ${this.subject().name} are saved privately to your student account.`,
        '/dashboard',
      )
    ) {
      return;
    }
    this.expanded.update((v) => !v);
  }

  toggleMetaEditor(): void {
    const next = !this.editingMeta();
    if (next) {
      const rm = this.roadmap();
      this.metaForm.setValue({
        title: rm.title,
        roadmapUrl: rm.roadmapUrl,
        description: rm.description,
      });
    }
    this.editingMeta.set(next);
  }

  saveMeta(): void {
    const ok = this.store.saveCustomRoadmapMeta(this.asSubjectId(), this.metaForm.getRawValue());
    if (ok) {
      this.editingMeta.set(false);
    }
  }

  submitLevel(): void {
    const ok = this.store.addRoadmapLevel(
      'trackCustom',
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
      'trackCustom',
      this.subject().id,
      levelId,
      this.editLevelForm.getRawValue(),
    );
    if (ok) {
      this.editingLevelId.set(null);
    }
  }

  toggleLevelCollapse(levelId: string): void {
    this.collapsedLevels.update((prev) => ({ ...prev, [levelId]: !prev[levelId] }));
  }

  toggleAddLesson(levelId: string): void {
    this.activeLessonLevelId.update((cur) => (cur === levelId ? null : levelId));
    this.collapsedLevels.update((prev) => ({ ...prev, [levelId]: false }));
  }

  submitLesson(levelId: string): void {
    const ok = this.store.addRoadmapLesson(
      { kind: 'trackCustom', ownerId: this.subject().id, levelId },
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

  levelDoneCount(level: LevelItem): number {
    const map = this.store.state().lessons;
    return level.lessons.filter((l) => Boolean(map[l.id])).length;
  }

  safeUrl(url: string): string {
    return this.store.isValidHttpUrl(url) ? url : '#';
  }
}
