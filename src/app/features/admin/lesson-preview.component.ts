import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  RESOURCE_CATEGORY_ORDER,
  type AdminCurriculumLesson,
  type ChecklistEntry,
  type ExerciseItem,
  type ResourceCategory,
  type ResourceItem,
} from '../../core/models/curriculum.models';
import { CurriculumStoreService } from '../../core/services/curriculum-store.service';
import {
  getChecklistCanonicalId,
  getChecklistItemText,
  getExerciseCanonicalId,
} from '../../core/utils/progress-identity';

interface PreviewCategoryGroup {
  category: ResourceCategory;
  items: ResourceItem[];
}

export function sanitizePreviewHttpUrl(rawUrl: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '#';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

@Component({
  selector: 'app-admin-lesson-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  template: `
    <div
      class="admin-preview-backdrop"
      [class.is-elevated]="elevated()"
      role="presentation"
      (click)="onBackdropClick($event)"
    >
      <section
        class="admin-preview-modal"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="'Read-only preview of ' + item().title"
        [style.--track-color]="trackAccentColor()"
      >
        <header class="admin-preview-header">
          <div class="admin-preview-heading">
            <div class="admin-preview-kicker-row">
              <span class="eyebrow">Safe Read-Only Preview</span>
              <span class="admin-badge is-ok">Zero Mutations</span>
              <span class="tabular admin-preview-id">{{ item().id }}</span>
            </div>
            <h2 dir="auto">{{ item().title }}</h2>
            <p class="admin-preview-breadcrumbs">
              {{ trackName() }} · {{ levelName() }} · {{ item().difficulty }} ·
              <span class="tabular">{{ item().studyTime }}</span>
            </p>
          </div>

          <button
            type="button"
            class="icon-btn"
            aria-label="Close lesson preview"
            (click)="closed.emit()"
          >
            ✕
          </button>
        </header>

        <div class="admin-preview-toolbar">
          <div class="admin-preview-audience-toggle" role="group" aria-label="Preview audience mode">
            <button
              type="button"
              class="admin-status-chip"
              [class.active]="audience() === 'student'"
              (click)="setAudience('student')"
            >
              <span>Registered Student View</span>
            </button>
            <button
              type="button"
              class="admin-status-chip"
              [class.active]="audience() === 'guest'"
              (click)="setAudience('guest')"
            >
              <span>Guest View</span>
            </button>
          </div>

          <div class="admin-preview-policy-pills">
            @if (isGuestView()) {
              @if (!guestPreviewEnabled()) {
                <span class="admin-badge is-danger">Guest Preview Disabled</span>
              } @else if (item().guestPreviewEligible) {
                <span class="admin-badge is-ok">
                  Free Guest Preview ({{ freeLessonsPerTrack() }} / track)
                </span>
              } @else {
                <span class="admin-badge is-warn">Locked for Guests (Login Required)</span>
              }
            } @else {
              <span class="admin-badge is-ok">Full Student Access</span>
            }

            <span class="admin-preview-metric tabular">
              {{ item().completedStudentsCount }}/{{ totalStudents() }} completed ({{
                item().completionRatePct
              }}%)
            </span>
            @if (item().customResourcesCount > 0) {
              <span class="admin-preview-metric tabular">
                {{ item().customResourcesCount }} student custom links
              </span>
            }
          </div>
        </div>

        <div class="admin-preview-notice" role="status">
          <strong>Read-Only Sandbox:</strong>
          Previewing as
          <strong>{{ isGuestView() ? 'Unauthenticated Guest' : 'Registered Student' }}</strong>.
          Progress checkboxes, completion records, personal resources, and platform settings cannot be modified here.
        </div>

        <div class="admin-preview-body">
          <p class="admin-preview-desc" dir="auto">{{ item().description }}</p>

          @if (item().keywords.length) {
            <div class="admin-preview-keywords" aria-label="Lesson keywords">
              @for (kw of item().keywords; track kw) {
                <span class="admin-preview-keyword">{{ kw }}</span>
              }
            </div>
          }

          @if (isContentUnlocked()) {
            <div class="admin-preview-sections">
              <div class="lesson-learning-guide">
                <div class="learning-guide-column">
                  <h5>What You Will Learn ({{ lesson().learningOutcomes.length }})</h5>
                  @if (lesson().learningOutcomes.length) {
                    <ul class="outcomes-list">
                      @for (outcome of lesson().learningOutcomes; track $index) {
                        <li class="outcome-row-editable">
                          <span class="outcome-mark" aria-hidden="true">✓</span>
                          <span class="outcome-text" dir="auto">{{ outcome }}</span>
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="learning-guide-sub">No learning outcomes listed for this lesson.</p>
                  }
                </div>

                <div class="learning-guide-column">
                  <h5>Practical Checklist ({{ lesson().completionChecklist.length }} · Read-Only)</h5>
                  @if (lesson().completionChecklist.length) {
                    <ul class="checklist-interactive">
                      @for (checkItem of lesson().completionChecklist; track checklistTrackKey(lesson().id, checkItem, $index)) {
                        <li class="checklist-item admin-preview-checklist-item">
                          <span class="admin-preview-check-bullet" aria-hidden="true">☐</span>
                          <span dir="auto">{{ checklistText(checkItem) }}</span>
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="learning-guide-sub">No checklist items listed for this lesson.</p>
                  }
                </div>
              </div>

              <section class="main-recommended-section">
                <div class="resource-section-header">
                  <div>
                    <h4>Main Recommended Resources</h4>
                    <p>
                      {{ lesson().mainResources.ar.length }} Arabic ·
                      {{ lesson().mainResources.en.length }} English
                    </p>
                  </div>
                </div>

                @if (arabicGroups().length || englishGroups().length) {
                  <div class="lang-split-container">
                    @if (arabicGroups().length) {
                      <div class="lang-block lang-block-ar">
                        <div class="lang-block-header">
                          <h5 class="lang-block-title">المصادر العربية الأساسية · Arabic Resources</h5>
                          <span class="lang-block-count tabular">
                            {{ lesson().mainResources.ar.length }} resources
                          </span>
                        </div>
                        @for (group of arabicGroups(); track group.category) {
                          <div class="main-category-block">
                            <h6 class="main-category-title">
                              {{ group.category }} ({{ group.items.length }})
                            </h6>
                            <div class="main-recommended-grid">
                              @for (res of group.items; track res.id) {
                                <article class="resource-card">
                                  <div class="resource-card-meta">
                                    {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                                  </div>
                                  <h5 dir="auto">{{ res.title }}</h5>
                                  <div class="resource-card-author">{{ res.author }}</div>
                                  @if (res.why) {
                                    <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                                  }
                                  <div class="resource-card-actions">
                                    <a
                                      class="open-resource"
                                      [href]="safeUrl(res.url)"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {{ res.cta || 'Open Resource' }} ↗
                                    </a>
                                  </div>
                                </article>
                              }
                            </div>
                          </div>
                        }
                      </div>
                    }

                    @if (englishGroups().length) {
                      <div class="lang-block lang-block-en">
                        <div class="lang-block-header">
                          <h5 class="lang-block-title">English Resources · المصادر الإنجليزية</h5>
                          <span class="lang-block-count tabular">
                            {{ lesson().mainResources.en.length }} resources
                          </span>
                        </div>
                        @for (group of englishGroups(); track group.category) {
                          <div class="main-category-block">
                            <h6 class="main-category-title">
                              {{ group.category }} ({{ group.items.length }})
                            </h6>
                            <div class="main-recommended-grid">
                              @for (res of group.items; track res.id) {
                                <article class="resource-card">
                                  <div class="resource-card-meta">
                                    {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                                  </div>
                                  <h5 dir="auto">{{ res.title }}</h5>
                                  <div class="resource-card-author">{{ res.author }}</div>
                                  @if (res.why) {
                                    <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                                  }
                                  <div class="resource-card-actions">
                                    <a
                                      class="open-resource"
                                      [href]="safeUrl(res.url)"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {{ res.cta || 'Open Resource' }} ↗
                                    </a>
                                  </div>
                                </article>
                              }
                            </div>
                          </div>
                        }
                      </div>
                    }
                  </div>
                } @else {
                  <p class="learning-guide-sub">No main resources attached to this lesson.</p>
                }
              </section>

              @if (lesson().exercises.length) {
                <section class="practice-section">
                  <div class="practice-section-header">
                    <h5>Practical Exercises &amp; Challenges ({{ lesson().exercises.length }})</h5>
                  </div>
                  <div class="practice-grid">
                    @for (ex of lesson().exercises; track exerciseTrackKey(lesson().id, ex, $index)) {
                      <article class="practice-card">
                        <div class="practice-meta">
                          {{ ex.level }} · {{ ex.topic || item().title }}
                        </div>
                        <h6 dir="auto">{{ ex.title }}</h6>
                        <p dir="auto">{{ ex.description }}</p>
                        <div class="practice-actions">
                          @if (ex.url) {
                            <a
                              class="practice-link"
                              [href]="safeUrl(ex.url)"
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open Practice ↗
                            </a>
                          } @else {
                            <span>Local Drill</span>
                          }
                        </div>
                      </article>
                    }
                  </div>
                </section>
              }
            </div>
          } @else {
            <div class="locked-lesson-cta admin-preview-locked">
              <div class="locked-lesson-copy">
                <strong>
                  <span aria-hidden="true">🔒</span>
                  {{
                    guestPreviewEnabled()
                      ? 'Lesson content is locked for Guests under the active Guest Preview policy'
                      : 'Guest Preview is currently disabled across all tracks'
                  }}
                </strong>
                <span dir="auto">
                  في وضع الزائر (Guest View)، يظهر للزائر ملخص الدرس فقط مع مطالبته بتسجيل الدخول أو إنشاء حساب طالب مجاني لفتح المصادر العربية والإنجليزية والتمارين وحفظ التقدم.
                </span>
              </div>
              <button
                type="button"
                class="primary-btn"
                (click)="setAudience('student')"
              >
                Switch to Student View
              </button>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class LessonPreviewComponent {
  private readonly categoryOrder =
    inject(CurriculumStoreService, { optional: true })?.categoryOrder ?? RESOURCE_CATEGORY_ORDER;

  readonly item = input.required<AdminCurriculumLesson>();
  readonly trackName = input.required<string>();
  readonly trackAccentColor = input<string>('#1d4ed8');
  readonly levelName = input.required<string>();
  readonly totalStudents = input<number>(0);
  readonly guestPreviewEnabled = input<boolean>(true);
  readonly freeLessonsPerTrack = input<number>(1);
  readonly initialAudience = input<'student' | 'guest'>('student');
  readonly elevated = input(false);
  readonly suppressEscape = input(false);

  readonly closed = output<void>();

  private readonly previewKey = computed(() => `${this.item().id}|${this.initialAudience()}`);

  readonly audience = linkedSignal<string, 'student' | 'guest'>({
    source: this.previewKey,
    computation: () => this.initialAudience(),
  });

  readonly lesson = computed(() => this.item().lesson);
  readonly isGuestView = computed(() => this.audience() === 'guest');
  readonly isContentUnlocked = computed(
    () => !this.isGuestView() || (this.guestPreviewEnabled() && this.item().guestPreviewEligible),
  );

  readonly arabicGroups = computed<PreviewCategoryGroup[]>(() =>
    this.groupByCategory(this.lesson().mainResources?.ar || []),
  );

  readonly englishGroups = computed<PreviewCategoryGroup[]>(() =>
    this.groupByCategory(this.lesson().mainResources?.en || []),
  );

  setAudience(next: 'student' | 'guest'): void {
    this.audience.set(next);
  }

  safeUrl(url: string): string {
    return sanitizePreviewHttpUrl(url);
  }

  checklistText(entry: ChecklistEntry): string {
    return getChecklistItemText(entry);
  }

  checklistTrackKey(lessonId: string, entry: ChecklistEntry, index: number): string {
    return getChecklistCanonicalId(lessonId, entry, index);
  }

  exerciseTrackKey(lessonId: string, ex: ExerciseItem, index: number): string {
    return getExerciseCanonicalId(lessonId, ex, index);
  }

  onEscapeKey(): void {
    if (!this.suppressEscape()) {
      this.closed.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  private groupByCategory(items: ResourceItem[]): PreviewCategoryGroup[] {
    return this.categoryOrder
      .map((cat) => ({
        category: cat,
        items: items.filter((r) => r.type === cat),
      }))
      .filter((g) => g.items.length > 0);
  }
}
