import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type {
  CustomRoadmapOwner,
  LessonDifficulty,
  LessonItem,
  ResourceCategory,
  ResourceLanguage,
  TrackedResourceItem,
} from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

interface CategoryGroup {
  category: ResourceCategory;
  items: TrackedResourceItem[];
}

@Component({
  selector: 'app-lesson-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <article
      class="lesson-card"
      [class.completed]="isCompleted()"
      [class.is-focused]="focused()"
      [class.is-locked]="!isAccessible()"
      [attr.data-lesson-card]="lesson().id"
    >
      <div class="lesson-heading">
        @if (!editingLesson() && isAccessible()) {
          <input
            class="lesson-check"
            type="checkbox"
            [checked]="isCompleted()"
            [attr.aria-label]="'Mark ' + lesson().title + ' as completed'"
            (change)="store.toggleLesson(lesson().id, $any($event.target).checked)"
          />
        } @else if (!isAccessible()) {
          <span class="lesson-lock-glyph" aria-hidden="true" title="Login required">🔒</span>
        }

        <div class="lesson-main">
          @if (editingLesson() && customOwner(); as owner) {
            <form
              class="custom-inline-lesson-form"
              [formGroup]="editLessonForm"
              (ngSubmit)="saveLessonEdit(owner)"
            >
              <div class="custom-form-grid">
                <input
                  type="text"
                  formControlName="title"
                  placeholder="Lesson title *"
                  aria-label="Edit lesson title"
                />
                <div class="custom-two-inline">
                  <select formControlName="difficulty" aria-label="Edit lesson difficulty">
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                  <input
                    type="text"
                    formControlName="studyTime"
                    placeholder="Study time (e.g. 45 min)"
                    aria-label="Edit study time"
                  />
                </div>
                <input
                  class="custom-form-full"
                  type="text"
                  formControlName="description"
                  placeholder="Lesson description"
                  aria-label="Edit lesson description"
                />
                <div class="custom-form-full custom-roadmap-form-actions">
                  <button type="submit" class="primary-btn">Save Lesson</button>
                  <button type="button" class="secondary-btn" (click)="editingLesson.set(false)">
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          } @else {
            <div class="lesson-title-line">
              <div class="lesson-title-badges">
                <h4 dir="auto">{{ lesson().title }}</h4>
                @if (!store.isAuthenticated() && isFreePreview()) {
                  <span class="lesson-access-badge is-free">Free Preview</span>
                } @else if (!isAccessible()) {
                  <span class="lesson-access-badge is-locked">Student Lesson</span>
                }
              </div>
              <span class="lesson-meta-line">
                {{ lesson().difficulty }} · <span class="tabular">{{ lesson().studyTime }}</span>
              </span>
            </div>
            <p dir="auto">{{ lesson().description }}</p>

            <div class="lesson-status-bar">
              <div>
                @if (isAccessible() && status() === 'completed') {
                  <div class="lesson-status-line is-done">✓ Lesson completed</div>
                } @else if (isAccessible() && status() === 'in-progress') {
                  <div class="lesson-status-line is-active">◐ In progress</div>
                }
              </div>

              @if (customOwner(); as owner) {
                <div class="custom-step-controls">
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="!canMoveUp()"
                    (click)="store.moveRoadmapLesson(owner, lesson().id, -1)"
                    aria-label="Move lesson up"
                    title="Move lesson up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="!canMoveDown()"
                    (click)="store.moveRoadmapLesson(owner, lesson().id, 1)"
                    aria-label="Move lesson down"
                    title="Move lesson down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    (click)="startEditLesson()"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="custom-delete-btn"
                    (click)="store.deleteRoadmapLesson(owner, lesson().id)"
                  >
                    Delete
                  </button>
                </div>
              }
            </div>
          }
        </div>
      </div>

      @if (isAccessible()) {
      <div class="lesson-details">
        <details
          class="lesson-accordion"
          [open]="guideOpen()"
          (toggle)="guideOpen.set($any($event.target).open)"
        >
          <summary>
            What You Will Learn &amp; Practical Checklist ({{ lesson().learningOutcomes.length }} outcomes)
          </summary>
          <div class="lesson-learning-guide">
            <div class="learning-guide-column">
              <h5>What You Will Learn (الأهداف التعليمية)</h5>
              <p class="learning-guide-sub">Core concepts and skills covered in this lesson:</p>
              @if (lesson().learningOutcomes.length) {
                <ul class="outcomes-list">
                  @for (outcome of lesson().learningOutcomes; track $index) {
                    <li class="outcome-row-editable">
                      <span class="outcome-mark" aria-hidden="true">✓</span>
                      <span class="outcome-text" dir="auto">{{ outcome }}</span>
                      @if (customOwner(); as owner) {
                        <button
                          type="button"
                          class="custom-delete-btn"
                          (click)="store.removeLessonOutcome(owner, lesson().id, $index)"
                          aria-label="Remove outcome"
                          title="Remove outcome"
                        >
                          ✕
                        </button>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="learning-guide-sub">No learning outcomes added yet.</p>
              }

              @if (customOwner(); as owner) {
                <form
                  class="custom-inline-add-row"
                  [formGroup]="outcomeForm"
                  (ngSubmit)="submitOutcome(owner)"
                >
                  <input
                    type="text"
                    formControlName="text"
                    placeholder="+ Add learning outcome..."
                    aria-label="Add learning outcome"
                  />
                  <button type="submit" class="step-mini-btn">Add</button>
                </form>
              }
            </div>

            <div class="learning-guide-column">
              <h5>By the End of This Lesson (تقدر تعمل إيه بعد الدرس؟)</h5>
              <p class="learning-guide-sub">Check off each skill as you verify it:</p>
              @if (lesson().completionChecklist.length) {
                <ul class="checklist-interactive">
                  @for (checkItem of lesson().completionChecklist; track store.getChecklistCanonicalId(lesson().id, checkItem, $index)) {
                    @let cid = store.getChecklistCanonicalId(lesson().id, checkItem, $index);
                    @let legacyCids = store.getChecklistLegacyIds(lesson().id, checkItem, $index);
                    @let checked = store.isChecklistChecked(cid, legacyCids);
                    <li class="checklist-item checklist-row-editable" [class.is-checked]="checked">
                      <label>
                        <input
                          type="checkbox"
                          [checked]="checked"
                          (change)="store.toggleChecklist(cid, $any($event.target).checked, legacyCids)"
                        />
                        <span dir="auto">{{ store.getChecklistText(checkItem) }}</span>
                      </label>
                      @if (customOwner(); as owner) {
                        <button
                          type="button"
                          class="custom-delete-btn"
                          (click)="store.removeLessonChecklistItem(owner, lesson().id, $index)"
                          aria-label="Remove checklist item"
                          title="Remove checklist item"
                        >
                          ✕
                        </button>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="learning-guide-sub">No checklist skills added yet.</p>
              }

              @if (customOwner(); as owner) {
                <form
                  class="custom-inline-add-row"
                  [formGroup]="checklistForm"
                  (ngSubmit)="submitChecklist(owner)"
                >
                  <input
                    type="text"
                    formControlName="text"
                    placeholder="+ Add checklist skill..."
                    aria-label="Add checklist skill"
                  />
                  <button type="submit" class="step-mini-btn">Add</button>
                </form>
              }
            </div>
          </div>
        </details>

        <details
          class="lesson-accordion"
          [open]="resourcesOpen()"
          (toggle)="resourcesOpen.set($any($event.target).open)"
        >
          <summary>Resources (Arabic &amp; English) &amp; Practice Exercises</summary>

          <!-- Main Recommended Resources -->
          <section class="main-recommended-section">
            <div class="resource-section-header">
              <div>
                <h4>Main Recommended Resources</h4>
                <p dir="auto">أفضل المصادر المباشرة المختارة خصيصاً للدرس ده — مقسمة بين العربي والإنجليزي وبحسب نوع المصدر.</p>
              </div>
              <div class="resource-section-header-right">
                <span class="resource-count-text tabular">
                  {{ mainResources().ar.length + mainResources().en.length }} curated picks
                </span>
                @if (customOwner()) {
                  <button
                    type="button"
                    class="step-mini-btn"
                    (click)="addingMainResource.set(!addingMainResource())"
                  >
                    {{ addingMainResource() ? 'Close' : '+ Add Main Resource' }}
                  </button>
                }
              </div>
            </div>

            @if (addingMainResource() && customOwner(); as owner) {
              <form
                class="custom-sub-add-box"
                [formGroup]="mainResourceForm"
                (ngSubmit)="submitMainResource(owner)"
              >
                <h5>Add Main Recommended Resource (Arabic or English)</h5>
                <div class="custom-form-grid">
                  <input
                    type="text"
                    formControlName="title"
                    placeholder="Resource title *"
                    aria-label="Main resource title"
                  />
                  <input
                    type="url"
                    formControlName="url"
                    placeholder="https://..."
                    aria-label="Main resource URL"
                  />
                  <select formControlName="language" aria-label="Main resource language">
                    <option value="Arabic">Arabic · عربي</option>
                    <option value="English">English · إنجليزي</option>
                  </select>
                  <select formControlName="type" aria-label="Main resource category">
                    @for (cat of categoryOrder; track cat) {
                      <option [value]="cat">{{ cat }}</option>
                    }
                  </select>
                  <input
                    type="text"
                    formControlName="author"
                    placeholder="Author / Channel / Platform (optional)"
                    aria-label="Main resource author"
                  />
                  <div class="custom-two-inline">
                    <input
                      type="text"
                      formControlName="format"
                      placeholder="Format (Video, Docs, Repo...)"
                      aria-label="Main resource format"
                    />
                    <input
                      type="text"
                      formControlName="duration"
                      placeholder="Duration (optional, e.g. 25 min)"
                      aria-label="Main resource duration"
                    />
                  </div>
                  <input
                    class="custom-form-full"
                    type="text"
                    formControlName="why"
                    placeholder="Why this resource helps (optional)"
                    aria-label="Main resource note"
                  />
                  <div class="custom-form-full custom-roadmap-form-actions">
                    <button type="submit" class="primary-btn">+ Save Main Resource</button>
                    <button
                      type="button"
                      class="secondary-btn"
                      (click)="addingMainResource.set(false)"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            }

            @if (arabicMainGroups().length || englishMainGroups().length) {
              <div class="lang-split-container">
                @if (arabicMainGroups().length) {
                  <div class="lang-block lang-block-ar">
                    <div class="lang-block-header">
                      <h5 class="lang-block-title">المصادر العربية الأساسية · Arabic Resources</h5>
                      <span class="lang-block-count tabular">{{ mainResources().ar.length }} resources</span>
                    </div>
                    @for (group of arabicMainGroups(); track group.category) {
                      <div class="main-category-block">
                        <h6 class="main-category-title">{{ group.category }} ({{ group.items.length }})</h6>
                        <div class="main-recommended-grid">
                          @for (res of group.items; track res.trackId) {
                            @let done = store.isResourceChecked(res.trackId, res.legacyIds);
                            <article class="resource-card" [class.completed]="done">
                              <div class="resource-card-meta">
                                {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                              </div>
                              <h5 dir="auto">{{ res.title }}</h5>
                              <div class="resource-card-author">{{ res.author }}</div>
                              @if (res.why) {
                                <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                              }
                              <div class="resource-card-actions">
                                <a class="open-resource" [href]="safeUrl(res.url)" target="_blank" rel="noopener noreferrer">
                                  {{ res.cta || 'Open Resource' }} ↗
                                </a>
                                <label class="resource-completion">
                                  <input
                                    type="checkbox"
                                    [checked]="done"
                                    (change)="store.toggleResource(res.trackId, $any($event.target).checked, res.legacyIds)"
                                  />
                                  <span>{{ done ? 'Completed' : 'Mark done' }}</span>
                                </label>
                                @if (customOwner(); as owner) {
                                  <button
                                    type="button"
                                    class="custom-delete-btn"
                                    (click)="store.removeLessonMainResource(owner, lesson().id, 'Arabic', res.id)"
                                  >
                                    Delete
                                  </button>
                                }
                              </div>
                            </article>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }

                @if (englishMainGroups().length) {
                  <div class="lang-block lang-block-en">
                    <div class="lang-block-header">
                      <h5 class="lang-block-title">English Resources · المصادر الإنجليزية</h5>
                      <span class="lang-block-count tabular">{{ mainResources().en.length }} resources</span>
                    </div>
                    @for (group of englishMainGroups(); track group.category) {
                      <div class="main-category-block">
                        <h6 class="main-category-title">{{ group.category }} ({{ group.items.length }})</h6>
                        <div class="main-recommended-grid">
                          @for (res of group.items; track res.trackId) {
                            @let done = store.isResourceChecked(res.trackId, res.legacyIds);
                            <article class="resource-card" [class.completed]="done">
                              <div class="resource-card-meta">
                                {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                              </div>
                              <h5 dir="auto">{{ res.title }}</h5>
                              <div class="resource-card-author">{{ res.author }}</div>
                              @if (res.why) {
                                <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                              }
                              <div class="resource-card-actions">
                                <a class="open-resource" [href]="safeUrl(res.url)" target="_blank" rel="noopener noreferrer">
                                  {{ res.cta || 'Open Resource' }} ↗
                                </a>
                                <label class="resource-completion">
                                  <input
                                    type="checkbox"
                                    [checked]="done"
                                    (change)="store.toggleResource(res.trackId, $any($event.target).checked, res.legacyIds)"
                                  />
                                  <span>{{ done ? 'Completed' : 'Mark done' }}</span>
                                </label>
                                @if (customOwner(); as owner) {
                                  <button
                                    type="button"
                                    class="custom-delete-btn"
                                    (click)="store.removeLessonMainResource(owner, lesson().id, 'English', res.id)"
                                  >
                                    Delete
                                  </button>
                                }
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
              <p class="learning-guide-sub">No main recommended resources added for this lesson yet.</p>
            }
          </section>

          <!-- Other Resources Library -->
          <details
            class="other-resources-section"
            [open]="otherOpen()"
            (toggle)="otherOpen.set($any($event.target).open)"
          >
            <summary>
              <span>Other Resources Library · مكتبة المصادر الإضافية ({{ allOtherItems().length }})</span>
              <span class="tabular">{{ otherCompletedCount() }}/{{ allOtherItems().length }} done</span>
            </summary>

            <div class="other-resources-content">
              <div class="other-resources-controls">
                <div class="other-controls-row">
                  <input
                    type="search"
                    [value]="otherSearch()"
                    (input)="otherSearch.set($any($event.target).value)"
                    placeholder="Search resource title, author, or keyword..."
                    [attr.aria-label]="'Search other resources for ' + lesson().title"
                  />
                  <select
                    [value]="otherLang()"
                    (change)="otherLang.set($any($event.target).value)"
                    aria-label="Filter other resources by language"
                  >
                    <option value="All">All Languages</option>
                    <option value="Arabic">Arabic Only</option>
                    <option value="English">English Only</option>
                  </select>
                  <select
                    [value]="otherStatus()"
                    (change)="otherStatus.set($any($event.target).value)"
                    aria-label="Filter other resources by completion status"
                  >
                    <option value="All">All Statuses</option>
                    <option value="incomplete">Not Completed</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div class="other-type-tabs" role="tablist" aria-label="Resource categories">
                  <button
                    type="button"
                    class="other-filter-btn"
                    [class.active]="otherType() === 'All'"
                    (click)="otherType.set('All')"
                  >
                    All Categories
                  </button>
                  @for (cat of activeOtherCategories(); track cat) {
                    <button
                      type="button"
                      class="other-filter-btn"
                      [class.active]="otherType() === cat"
                      (click)="otherType.set(cat)"
                    >
                      {{ cat }}
                    </button>
                  }
                </div>
              </div>

              @if (arabicOtherGroups().length) {
                <div class="other-lang-group">
                  <h5 class="other-lang-heading">المصادر العربية الإضافية · Arabic Collection</h5>
                  @for (group of arabicOtherGroups(); track group.category) {
                    <div class="other-category-block">
                      <h6 class="other-category-title">{{ group.category }} ({{ group.items.length }})</h6>
                      <div class="other-resources-grid">
                        @for (res of group.items; track res.trackId) {
                          @let done = store.isResourceChecked(res.trackId);
                          <article class="resource-card" [class.completed]="done">
                            <div class="resource-card-meta">
                              {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                            </div>
                            <h5 dir="auto">{{ res.title }}</h5>
                            <div class="resource-card-author">{{ res.author }}</div>
                            @if (res.why) {
                              <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                            }
                            <div class="resource-card-actions">
                              <a class="open-resource" [href]="safeUrl(res.url)" target="_blank" rel="noopener noreferrer">
                                {{ res.cta || 'Open Resource' }} ↗
                              </a>
                              <label class="resource-completion">
                                <input
                                  type="checkbox"
                                  [checked]="done"
                                  (change)="store.toggleResource(res.trackId, $any($event.target).checked)"
                                />
                                <span>{{ done ? 'Completed' : 'Mark done' }}</span>
                              </label>
                              @if (res.isCustom) {
                                <button
                                  type="button"
                                  class="custom-delete-btn"
                                  (click)="store.deleteCustomResource(lesson().id, res.id)"
                                >
                                  Delete
                                </button>
                              }
                            </div>
                          </article>
                        }
                      </div>
                    </div>
                  }
                </div>
              }

              @if (englishOtherGroups().length) {
                <div class="other-lang-group">
                  <h5 class="other-lang-heading">English Collection · المصادر الإنجليزية الإضافية</h5>
                  @for (group of englishOtherGroups(); track group.category) {
                    <div class="other-category-block">
                      <h6 class="other-category-title">{{ group.category }} ({{ group.items.length }})</h6>
                      <div class="other-resources-grid">
                        @for (res of group.items; track res.trackId) {
                          @let done = store.isResourceChecked(res.trackId);
                          <article class="resource-card" [class.completed]="done">
                            <div class="resource-card-meta">
                              {{ res.language }} · {{ res.format || res.type }}@if (res.duration) { · {{ res.duration }} }
                            </div>
                            <h5 dir="auto">{{ res.title }}</h5>
                            <div class="resource-card-author">{{ res.author }}</div>
                            @if (res.why) {
                              <p class="resource-card-why" dir="auto">{{ res.why }}</p>
                            }
                            <div class="resource-card-actions">
                              <a class="open-resource" [href]="safeUrl(res.url)" target="_blank" rel="noopener noreferrer">
                                {{ res.cta || 'Open Resource' }} ↗
                              </a>
                              <label class="resource-completion">
                                <input
                                  type="checkbox"
                                  [checked]="done"
                                  (change)="store.toggleResource(res.trackId, $any($event.target).checked)"
                                />
                                <span>{{ done ? 'Completed' : 'Mark done' }}</span>
                              </label>
                              @if (res.isCustom) {
                                <button
                                  type="button"
                                  class="custom-delete-btn"
                                  (click)="store.deleteCustomResource(lesson().id, res.id)"
                                >
                                  Delete
                                </button>
                              }
                            </div>
                          </article>
                        }
                      </div>
                    </div>
                  }
                </div>
              }

              @if (!arabicOtherGroups().length && !englishOtherGroups().length) {
                <div class="empty-state">No resources match the selected filters.</div>
              }
            </div>
          </details>

          <!-- Add Personal Resource -->
          <div class="custom-resource">
            <h5>Add a Personal Resource</h5>
            <form class="custom-form-grid" [formGroup]="customForm" (ngSubmit)="submitCustomResource()">
              <input
                type="text"
                formControlName="name"
                placeholder="Resource title (e.g. Closures Article / GitHub Repo)"
                aria-label="Resource title"
              />
              <input
                type="url"
                formControlName="url"
                placeholder="https://example.com/guide"
                aria-label="Resource URL"
              />
              <select formControlName="language" aria-label="Resource language">
                <option value="Arabic">Arabic</option>
                <option value="English">English</option>
              </select>
              <select formControlName="type" aria-label="Resource category">
                @for (cat of categoryOrder; track cat) {
                  <option [value]="cat">{{ cat }}</option>
                }
              </select>
              <input
                class="custom-form-full"
                type="text"
                formControlName="description"
                placeholder="Optional note: why is this resource helpful?"
                aria-label="Optional description"
              />
              <div class="custom-form-full">
                <button type="submit" class="primary-btn">+ Save Custom Resource</button>
              </div>
            </form>
          </div>

          <!-- Practical Exercises -->
          @if (lesson().exercises.length || customOwner()) {
            <div class="practice-section">
              <div class="practice-section-header">
                <h5>Practical Exercises &amp; Challenges ({{ lesson().exercises.length }})</h5>
                @if (customOwner()) {
                  <button
                    type="button"
                    class="step-mini-btn"
                    (click)="addingExercise.set(!addingExercise())"
                  >
                    {{ addingExercise() ? 'Close' : '+ Add Exercise' }}
                  </button>
                }
              </div>

              @if (addingExercise() && customOwner(); as owner) {
                <form
                  class="custom-sub-add-box"
                  [formGroup]="exerciseForm"
                  (ngSubmit)="submitExercise(owner)"
                >
                  <div class="custom-form-grid">
                    <input
                      type="text"
                      formControlName="title"
                      placeholder="Exercise title *"
                      aria-label="Exercise title"
                    />
                    <div class="custom-two-inline">
                      <select formControlName="level" aria-label="Exercise difficulty">
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <input
                        type="text"
                        formControlName="topic"
                        placeholder="Topic (e.g. State, Arrays)"
                        aria-label="Exercise topic"
                      />
                    </div>
                    <input
                      type="url"
                      formControlName="url"
                      placeholder="Practice URL (optional, LeetCode / CodePen / GitHub...)"
                      aria-label="Exercise URL"
                    />
                    <input
                      type="text"
                      formControlName="description"
                      placeholder="Short prompt or description (optional)"
                      aria-label="Exercise description"
                    />
                    <div class="custom-form-full custom-roadmap-form-actions">
                      <button type="submit" class="primary-btn">+ Save Exercise</button>
                      <button
                        type="button"
                        class="secondary-btn"
                        (click)="addingExercise.set(false)"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              }

              @if (lesson().exercises.length) {
                <div class="practice-grid">
                  @for (ex of lesson().exercises; track store.getExerciseCanonicalId(lesson().id, ex, $index)) {
                    @let eid = store.getExerciseCanonicalId(lesson().id, ex, $index);
                    @let legacyEids = store.getExerciseLegacyIds(lesson().id, ex, $index);
                    @let solved = store.isExerciseChecked(eid, legacyEids);
                    <article class="practice-card" [class.completed]="solved">
                      <div class="practice-meta">{{ ex.level }} · {{ ex.topic || lesson().title }}</div>
                      <h6 dir="auto">{{ ex.title }}</h6>
                      <p dir="auto">{{ ex.description }}</p>
                      <div class="practice-actions">
                        @if (ex.url) {
                          <a class="practice-link" [href]="safeUrl(ex.url)" target="_blank" rel="noopener noreferrer">
                            Open Practice ↗
                          </a>
                        } @else {
                          <span>Local Drill</span>
                        }
                        <label class="resource-completion">
                          <input
                            type="checkbox"
                            [checked]="solved"
                            (change)="store.toggleExercise(eid, $any($event.target).checked, legacyEids)"
                          />
                          <span>{{ solved ? 'Solved' : 'Mark solved' }}</span>
                        </label>
                        @if (customOwner(); as owner) {
                          <button
                            type="button"
                            class="custom-delete-btn"
                            (click)="store.removeLessonExercise(owner, lesson().id, $index)"
                          >
                            Delete
                          </button>
                        }
                      </div>
                    </article>
                  }
                </div>
              } @else {
                <p class="learning-guide-sub">No practice exercises added yet.</p>
              }
            </div>
          }
        </details>
      </div>
      } @else {
        <div class="locked-lesson-cta">
          <div class="locked-lesson-copy">
            <strong>Full lesson resources, checklists &amp; practice exercises are locked for Guests</strong>
            <span dir="auto">
              سجّل دخولك أو أنشئ حساب طالب مجاني لفتح أهداف الدرس، المصادر العربية والإنجليزية، والتمارين العملية وحفظ تقدمك.
            </span>
          </div>
          <button type="button" class="primary-btn" (click)="promptUnlock()">
            Unlock Lesson →
          </button>
        </div>
      }
    </article>
  `,
})
export class LessonCardComponent {
  readonly store = inject(TrackerStoreService);
  readonly lesson = input.required<LessonItem>();
  readonly focused = input<boolean>(false);
  readonly customOwner = input<CustomRoadmapOwner | null>(null);
  readonly canMoveUp = input<boolean>(false);
  readonly canMoveDown = input<boolean>(false);

  readonly categoryOrder = this.store.curriculumStore.categoryOrder;

  readonly guideOpen = signal(false);
  readonly resourcesOpen = signal(false);
  readonly otherOpen = signal(false);

  readonly editingLesson = signal(false);
  readonly addingMainResource = signal(false);
  readonly addingExercise = signal(false);

  readonly otherSearch = signal('');
  readonly otherLang = signal<'All' | ResourceLanguage>('All');
  readonly otherStatus = signal<'All' | 'completed' | 'incomplete'>('All');
  readonly otherType = signal<'All' | ResourceCategory>('All');

  readonly editLessonForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    difficulty: new FormControl<LessonDifficulty>('Beginner', { nonNullable: true }),
    studyTime: new FormControl('45 min', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly outcomeForm = new FormGroup({
    text: new FormControl('', { nonNullable: true }),
  });

  readonly checklistForm = new FormGroup({
    text: new FormControl('', { nonNullable: true }),
  });

  readonly mainResourceForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    url: new FormControl('', { nonNullable: true }),
    language: new FormControl<ResourceLanguage>('Arabic', { nonNullable: true }),
    type: new FormControl<ResourceCategory>('Videos & Courses', { nonNullable: true }),
    author: new FormControl('', { nonNullable: true }),
    format: new FormControl('', { nonNullable: true }),
    duration: new FormControl('', { nonNullable: true }),
    why: new FormControl('', { nonNullable: true }),
  });

  readonly exerciseForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    level: new FormControl<'Easy' | 'Medium' | 'Hard'>('Easy', { nonNullable: true }),
    topic: new FormControl('', { nonNullable: true }),
    url: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly customForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    url: new FormControl('', { nonNullable: true }),
    language: new FormControl<ResourceLanguage>('English', { nonNullable: true }),
    type: new FormControl<ResourceCategory>('Articles & Tutorials', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      if (this.focused()) {
        this.resourcesOpen.set(true);
      }
    });
  }

  readonly isAccessible = computed(() => this.store.canViewLesson(this.lesson().id));
  readonly isFreePreview = computed(() => this.store.isFreePreviewLesson(this.lesson().id));
  readonly isCompleted = computed(() => Boolean(this.store.state().lessons[this.lesson().id]));
  readonly status = computed(() => this.store.getLessonStatus(this.lesson()));
  readonly mainResources = computed(() => this.store.getLessonMainResources(this.lesson()));

  promptUnlock(): void {
    this.store.requireAuth(
      `Unlock "${this.lesson().title}"`,
      'Guests can preview the first lesson of each track for free. Sign in or create a free student account to unlock this lesson and save your progress.',
      '/dashboard',
    );
  }

  readonly arabicMainGroups = computed<CategoryGroup[]>(() =>
    this.groupMainByCategory(this.mainResources().ar),
  );
  readonly englishMainGroups = computed<CategoryGroup[]>(() =>
    this.groupMainByCategory(this.mainResources().en),
  );

  readonly allOtherItems = computed<TrackedResourceItem[]>(() => {
    const les = this.lesson();
    const suggestions = this.customOwner()
      ? []
      : this.store.curriculumStore.getOtherResourceSuggestions(les).map((r) => ({
          ...r,
          trackId: `${les.id}-other-${r.id}`,
          legacyIds: [],
          isCustom: false,
        }));

    const custom = (this.store.state().customResources[les.id] || []).map((c) => ({
      id: c.id,
      title: c.name,
      author: 'Personal Resource',
      language: c.language,
      type: c.type,
      format: 'Custom Link',
      url: c.url,
      why: c.description || 'Added personally to this lesson.',
      cta: 'Open Link',
      trackId: `${les.id}-other-${c.id}`,
      legacyIds: [],
      isCustom: true,
    }));

    return [...suggestions, ...custom];
  });

  readonly otherCompletedCount = computed(() =>
    this.allOtherItems().filter((r) => Boolean(this.store.state().resources[r.trackId])).length,
  );

  readonly activeOtherCategories = computed(() => {
    const items = this.allOtherItems();
    return this.categoryOrder.filter((cat) => items.some((r) => r.type === cat));
  });

  private readonly filteredOtherItems = computed(() => {
    const q = this.otherSearch().trim().toLowerCase();
    const lang = this.otherLang();
    const status = this.otherStatus();
    const type = this.otherType();
    const resMap = this.store.state().resources;

    return this.allOtherItems().filter((item) => {
      const hay = `${item.title} ${item.author} ${item.why}`.toLowerCase();
      const matchesQ = !q || hay.includes(q);
      const matchesLang = lang === 'All' || item.language === lang;
      const matchesType = type === 'All' || item.type === type;
      const isDone = Boolean(resMap[item.trackId]);
      const matchesStatus =
        status === 'All' || (status === 'completed' ? isDone : !isDone);
      return matchesQ && matchesLang && matchesType && matchesStatus;
    });
  });

  readonly arabicOtherGroups = computed<CategoryGroup[]>(() => this.groupByCategory('Arabic'));
  readonly englishOtherGroups = computed<CategoryGroup[]>(() => this.groupByCategory('English'));

  private groupMainByCategory(items: TrackedResourceItem[]): CategoryGroup[] {
    return this.categoryOrder.map((cat) => ({
      category: cat,
      items: items.filter((r) => r.type === cat),
    })).filter((g) => g.items.length > 0);
  }

  private groupByCategory(lang: ResourceLanguage): CategoryGroup[] {
    const list = this.filteredOtherItems().filter((r) => r.language === lang);
    return this.categoryOrder.map((cat) => ({
      category: cat,
      items: list.filter((r) => r.type === cat),
    })).filter((g) => g.items.length > 0);
  }

  safeUrl(url: string): string {
    return this.store.isValidHttpUrl(url) ? url : '#';
  }

  startEditLesson(): void {
    const les = this.lesson();
    this.editLessonForm.setValue({
      title: les.title,
      difficulty: les.difficulty,
      studyTime: les.studyTime,
      description: les.description,
    });
    this.editingLesson.set(true);
  }

  saveLessonEdit(owner: CustomRoadmapOwner): void {
    const ok = this.store.updateRoadmapLesson(
      owner,
      this.lesson().id,
      this.editLessonForm.getRawValue(),
    );
    if (ok) {
      this.editingLesson.set(false);
    }
  }

  submitOutcome(owner: CustomRoadmapOwner): void {
    const text = this.outcomeForm.controls.text.value;
    if (this.store.addLessonOutcome(owner, this.lesson().id, text)) {
      this.outcomeForm.reset({ text: '' });
    }
  }

  submitChecklist(owner: CustomRoadmapOwner): void {
    const text = this.checklistForm.controls.text.value;
    if (this.store.addLessonChecklistItem(owner, this.lesson().id, text)) {
      this.checklistForm.reset({ text: '' });
    }
  }

  submitMainResource(owner: CustomRoadmapOwner): void {
    const ok = this.store.addLessonMainResource(
      owner,
      this.lesson().id,
      this.mainResourceForm.getRawValue(),
    );
    if (ok) {
      this.mainResourceForm.reset({
        title: '',
        url: '',
        language: 'Arabic',
        type: 'Videos & Courses',
        author: '',
        format: '',
        duration: '',
        why: '',
      });
      this.addingMainResource.set(false);
    }
  }

  submitExercise(owner: CustomRoadmapOwner): void {
    const ok = this.store.addLessonExercise(
      owner,
      this.lesson().id,
      this.exerciseForm.getRawValue(),
    );
    if (ok) {
      this.exerciseForm.reset({
        title: '',
        level: 'Easy',
        topic: '',
        url: '',
        description: '',
      });
      this.addingExercise.set(false);
    }
  }

  submitCustomResource(): void {
    const val = this.customForm.getRawValue();
    const ok = this.store.addCustomResource(this.lesson().id, val);
    if (ok) {
      this.customForm.patchValue({ name: '', url: '', description: '' });
      this.otherOpen.set(true);
    }
  }
}
