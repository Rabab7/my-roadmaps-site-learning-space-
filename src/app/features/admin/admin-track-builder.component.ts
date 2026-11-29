import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  RESOURCE_CATEGORY_ORDER,
  type AdminCurriculumLesson,
  type AdminCurriculumLevel,
  type AdminCurriculumTrack,
  type ExerciseItem,
  type LessonDifficulty,
  type ResourceCategory,
  type ResourceItem,
} from '../../core/models/curriculum.models';
import { AdminApiError, AdminApiService } from '../../core/services/admin-api.service';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import {
  ACCENT_COLOR_PRESETS,
  buildAdminPreviewLesson,
  buildSlugPreview,
  countSavedVsUnsavedNodes,
  createEmptyLessonDraft,
  createEmptyLevelDraft,
  deriveShortName,
  deriveTrackIcon,
  saveNestedTrackDraft,
  validateTrackBuilderState,
  type DraftLessonNode,
  type DraftLevelNode,
  type DraftTrackBuilderState,
  type NestedSaveSummary,
} from './curriculum-builder.utils';

@Component({
  selector: 'app-admin-track-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  template: `
    <div
      class="admin-preview-backdrop"
      role="presentation"
      (click)="onBackdropClick($event)"
    >
      <section
        class="admin-preview-modal admin-cms-modal admin-builder-modal"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="draft().mode === 'create' ? 'Create New Track & Curriculum' : 'Edit Track & Curriculum'"
        [style.--track-color]="draft().accentColor || '#2563eb'"
        (click)="$event.stopPropagation()"
      >
        <header class="admin-builder-header">
          <div class="admin-builder-header-copy">
            <div class="admin-preview-kicker-row">
              <span class="eyebrow">Visual Nested Curriculum Builder</span>
              <span
                class="admin-badge"
                [class.is-ok]="counts().unsavedItems === 0 && counts().errorItems === 0"
                [class.is-warn]="counts().unsavedItems > 0 && counts().errorItems === 0"
                [class.is-danger]="counts().errorItems > 0"
              >
                @if (counts().errorItems > 0) {
                  Partial Save Error — Retry Ready
                } @else if (counts().unsavedItems > 0) {
                  Unsaved Local Changes ({{ counts().unsavedItems }})
                } @else {
                  Saved in Draft
                }
              </span>
              @if (publishedVersion(); as pubVer) {
                <span class="admin-badge">Live Published: v{{ pubVer }} (Unchanged Until Publish)</span>
              } @else {
                <span class="admin-badge">Draft Workspace (Isolated)</span>
              }
            </div>
            <h2 dir="auto">
              {{ draft().mode === 'create' ? 'Create New Track' : 'Edit Track: ' + (draft().name || 'Untitled Track') }}
            </h2>
            <p class="admin-builder-id-hint">
              System ID:
              <code>{{ resolvedTrackSlugPreview() }}</code>
              @if (draft().savedTrackId) {
                <span>· Immutable once created to preserve student progress</span>
              } @else {
                <span>· Generated automatically when saved</span>
              }
            </p>
          </div>

          <div class="admin-builder-header-actions">
            @if (draft().savedTrackId) {
              <button
                type="button"
                class="secondary-btn admin-danger-btn"
                [disabled]="saving() || busy()"
                (click)="deleteSavedTrack()"
              >
                Delete Track
              </button>
            }
            <button
              type="button"
              class="secondary-btn"
              [disabled]="saving() || busy()"
              (click)="addLevel()"
            >
              + Add Level
            </button>
            <button
              type="button"
              class="secondary-btn"
              [disabled]="saving()"
              (click)="requestClose()"
            >
              Close
            </button>
            <button
              type="button"
              class="primary-btn"
              [disabled]="saving() || busy()"
              (click)="saveAll()"
            >
              @if (saving()) {
                Saving Draft...
              } @else if (hasPartialFailure()) {
                Resume &amp; Retry Save
              } @else {
                Save Draft to CMS
              }
            </button>
          </div>
        </header>

        <div class="admin-builder-body">
          @if (validationErrors().length) {
            <div class="auth-error admin-builder-alert" role="alert">
              <strong>Please review the highlighted fields before saving:</strong>
              <ul>
                @for (err of validationErrors(); track $index) {
                  <li>{{ err }}</li>
                }
              </ul>
            </div>
          }

          @if (saveSummary(); as summary) {
            @if (summary.failedStep) {
              <div class="auth-error admin-builder-alert" role="alert">
                <strong>Partial Save Interrupted at {{ summary.failedStep }}</strong>
                <p>{{ summary.errorMessage }}</p>
                <div class="admin-builder-recovery-grid">
                  <div>
                    <span class="admin-badge is-ok">Saved ({{ summary.savedSteps.length }})</span>
                    @if (summary.savedSteps.length) {
                      <ul>
                        @for (step of summary.savedSteps; track $index) {
                          <li>{{ step }}</li>
                        }
                      </ul>
                    } @else {
                      <p class="admin-subcopy">No steps completed before this error.</p>
                    }
                  </div>
                  <div>
                    <span class="admin-badge is-warn">Pending ({{ summary.pendingSteps.length }})</span>
                    @if (summary.pendingSteps.length) {
                      <ul>
                        @for (step of summary.pendingSteps; track $index) {
                          <li>{{ step }}</li>
                        }
                      </ul>
                    } @else {
                      <p class="admin-subcopy">Only the failed step remains.</p>
                    }
                  </div>
                </div>
                <p class="admin-subcopy">
                  Your unsaved inputs remain intact below, and already-saved IDs are locked so clicking
                  <strong>Resume &amp; Retry Save</strong> will not create duplicates.
                </p>
              </div>
            }
          }

          <div class="admin-builder-top-grid">
            <section class="admin-builder-card" aria-label="Track Details">
              <div class="admin-panel-head">
                <div>
                  <h3>1. Track Details</h3>
                  <p class="admin-subcopy">Define how this track appears in student dashboards and roadmaps.</p>
                </div>
                <span class="admin-badge" [class.is-ok]="!draft().isDirty && !!draft().savedTrackId" [class.is-warn]="draft().isDirty || !draft().savedTrackId">
                  {{ draft().savedTrackId && !draft().isDirty ? 'Saved in Draft' : 'Unsaved Changes' }}
                </span>
              </div>

              <div class="admin-cms-form-grid">
                <label class="field-group">
                  <span>Track Name <strong class="admin-required-mark">*</strong></span>
                  <input
                    type="text"
                    [value]="draft().name"
                    (input)="updateTrackField('name', $any($event.target).value)"
                    placeholder="e.g. React & Next.js Mastery"
                  />
                </label>

                <label class="field-group">
                  <span>Short Name (optional)</span>
                  <input
                    type="text"
                    [value]="draft().shortName"
                    (input)="updateTrackField('shortName', $any($event.target).value)"
                    [placeholder]="previewShortName() || 'e.g. React'"
                  />
                </label>

                <label class="field-group">
                  <span>Icon Badge (optional)</span>
                  <input
                    type="text"
                    maxlength="8"
                    [value]="draft().icon"
                    (input)="updateTrackField('icon', $any($event.target).value)"
                    [placeholder]="previewIcon() + ' (auto)'"
                  />
                </label>

                <label class="field-group">
                  <span>External Roadmap URL (optional)</span>
                  <input
                    type="url"
                    [value]="draft().roadmapUrl"
                    (input)="updateTrackField('roadmapUrl', $any($event.target).value)"
                    placeholder="https://roadmap.sh/..."
                  />
                </label>
              </div>

              <div class="field-group">
                <span>Accent Color</span>
                <div class="admin-color-picker-row">
                  <div class="admin-color-swatches" role="group" aria-label="Preset track accent colors">
                    @for (preset of colorPresets; track preset.value) {
                      <button
                        type="button"
                        class="admin-color-swatch"
                        [class.active]="isSameHexColor(draft().accentColor, preset.value)"
                        [style.background]="preset.value"
                        [title]="preset.label + ' (' + preset.value + ')'"
                        [attr.aria-label]="'Select color ' + preset.label"
                        (click)="updateTrackField('accentColor', preset.value)"
                      ></button>
                    }
                  </div>
                  <input
                    type="color"
                    class="admin-color-native-input"
                    [value]="normalizedPickerHex()"
                    (input)="updateTrackField('accentColor', $any($event.target).value)"
                    aria-label="Custom color picker"
                  />
                  <input
                    type="text"
                    class="admin-color-hex-input"
                    [value]="draft().accentColor"
                    (input)="updateTrackField('accentColor', $any($event.target).value)"
                    placeholder="#2563eb"
                    aria-label="Accent color hex code"
                  />
                </div>
              </div>

              <label class="field-group">
                <span>Track Description</span>
                <textarea
                  rows="2"
                  dir="auto"
                  [value]="draft().description"
                  (input)="updateTrackField('description', $any($event.target).value)"
                  placeholder="Explain what skills and milestones students achieve in this track..."
                ></textarea>
              </label>
            </section>

            <aside class="admin-builder-card admin-builder-preview-card" aria-label="Live Track Card Preview">
              <span class="eyebrow">Live Student Card Preview</span>
              <div class="admin-builder-track-preview" [style.--track-color]="draft().accentColor || '#2563eb'">
                <div class="admin-curriculum-track-title">
                  <div class="path-icon tabular" [style.--track-color]="draft().accentColor || '#2563eb'">
                    {{ previewIcon() }}
                  </div>
                  <div>
                    <strong>{{ draft().name.trim() || 'New Track Title' }}</strong>
                    <span class="admin-builder-preview-sub">{{ previewShortName() || 'Track Summary' }}</span>
                  </div>
                </div>
                <p dir="auto">
                  {{ draft().description.trim() || 'Your track overview will appear here on the student dashboard.' }}
                </p>
                <div class="admin-builder-preview-metrics tabular">
                  <span class="admin-badge">{{ counts().totalLevels }} Levels</span>
                  <span class="admin-badge">{{ counts().totalLessons }} Lessons</span>
                  <span class="admin-badge is-ok">{{ totalExercisesCount() }} Exercises</span>
                </div>
              </div>
              <p class="admin-subcopy">
                Levels and lessons added below are saved sequentially inside this track without requiring manual IDs.
              </p>
            </aside>
          </div>

          <section class="admin-builder-levels-section" aria-label="Levels and Nested Lessons">
            <div class="admin-panel-head">
              <div>
                <h3>2. Levels &amp; Lessons ({{ draft().levels.length }})</h3>
                <p class="admin-subcopy">
                  Build the full track hierarchy: add levels, optional roadmap notes, lessons, resources, checklist items, and exercises.
                </p>
              </div>
              <button
                type="button"
                class="primary-btn"
                [disabled]="saving() || busy()"
                (click)="addLevel()"
              >
                + Add Level
              </button>
            </div>

            @if (!draft().levels.length) {
              <div class="empty-state admin-builder-empty">
                <p>No levels in this track yet. Add your first level to start organizing lessons.</p>
                <button type="button" class="primary-btn" (click)="addLevel()">
                  + Add First Level
                </button>
              </div>
            } @else {
              <div class="admin-builder-level-list">
                @for (lvl of draft().levels; track lvl.clientKey; let lIdx = $index; let lLast = $last) {
                  <article
                    class="admin-builder-level-card"
                    [class.is-archived]="lvl.isArchived"
                    [class.has-error]="lvl.saveState === 'error'"
                  >
                    <div class="admin-builder-level-head">
                      <div class="admin-builder-node-title">
                        <span class="admin-builder-order-pill tabular">Level {{ lIdx + 1 }}</span>
                        <strong dir="auto">{{ lvl.name.trim() || 'Untitled Level' }}</strong>
                        <span class="admin-badge tabular">{{ lvl.lessons.length }} lessons</span>
                        @if (lvl.roadmapNote.enabled) {
                          <span class="admin-badge is-ok">Roadmap Note</span>
                        }
                        @if (lvl.isArchived) {
                          <span class="admin-badge is-danger">Archived</span>
                        }
                        <span
                          class="admin-badge"
                          [class.is-ok]="lvl.saveState === 'saved' && !lvl.isDirty"
                          [class.is-warn]="lvl.saveState === 'unsaved' || lvl.isDirty || lvl.saveState === 'saving'"
                          [class.is-danger]="lvl.saveState === 'error'"
                        >
                          {{ nodeStatusLabel(lvl.saveState, lvl.isDirty, !!lvl.savedId) }}
                        </span>
                        @if (lvl.savedId) {
                          <code class="admin-curriculum-lesson-id">{{ lvl.savedId }}</code>
                        }
                      </div>

                      <div class="admin-row-actions">
                        <button
                          type="button"
                          class="step-mini-btn"
                          [disabled]="saving() || lIdx === 0"
                          (click)="moveLevel(lIdx, -1)"
                          title="Move level up"
                          aria-label="Move level up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          class="step-mini-btn"
                          [disabled]="saving() || lLast"
                          (click)="moveLevel(lIdx, 1)"
                          title="Move level down"
                          aria-label="Move level down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          class="secondary-btn"
                          (click)="toggleLevelExpanded(lIdx)"
                        >
                          {{ lvl.expanded ? 'Collapse' : 'Edit Level & Lessons' }}
                        </button>
                        <button
                          type="button"
                          class="step-mini-btn admin-danger-btn"
                          [disabled]="saving() || busy()"
                          (click)="removeOrDeleteLevel(lIdx)"
                          title="Delete this level"
                        >
                          Delete Level
                        </button>
                      </div>
                    </div>

                    @if (lvl.saveError) {
                      <div class="auth-error admin-builder-inline-error" role="alert">
                        {{ lvl.saveError }}
                      </div>
                    }

                    @if (lvl.expanded) {
                      <div class="admin-builder-level-body">
                        <div class="admin-cms-form-grid">
                          <label class="field-group">
                            <span>Level Name <strong class="admin-required-mark">*</strong></span>
                            <input
                              type="text"
                              dir="auto"
                              [value]="lvl.name"
                              (input)="updateLevelField(lIdx, 'name', $any($event.target).value)"
                              placeholder="e.g. Level 1: Core Foundations"
                            />
                          </label>
                          <label class="field-group">
                            <span>Level Description</span>
                            <input
                              type="text"
                              dir="auto"
                              [value]="lvl.description"
                              (input)="updateLevelField(lIdx, 'description', $any($event.target).value)"
                              placeholder="What students master before moving to the next level"
                            />
                          </label>
                        </div>

                        <div class="admin-builder-roadmap-note-box">
                          <div class="admin-panel-head">
                            <label class="admin-checkbox-row">
                              <input
                                type="checkbox"
                                [checked]="lvl.roadmapNote.enabled"
                                (change)="toggleLevelRoadmapNote(lIdx, $any($event.target).checked)"
                              />
                              <span><strong>Optional Roadmap Note</strong> (shown as an advisory banner inside this level)</span>
                            </label>
                          </div>

                          @if (lvl.roadmapNote.enabled) {
                            <div class="admin-builder-note-fields">
                              <div class="admin-cms-form-grid">
                                <label class="field-group">
                                  <span>Note Heading</span>
                                  <input
                                    type="text"
                                    dir="auto"
                                    [value]="lvl.roadmapNote.title"
                                    (input)="updateRoadmapNoteField(lIdx, 'title', $any($event.target).value)"
                                    placeholder="e.g. Complete JavaScript Foundations First"
                                  />
                                </label>
                                <label class="field-group">
                                  <span>Note Text</span>
                                  <input
                                    type="text"
                                    dir="auto"
                                    [value]="lvl.roadmapNote.text"
                                    (input)="updateRoadmapNoteField(lIdx, 'text', $any($event.target).value)"
                                    placeholder="Explain recommended prerequisite lessons or tracks..."
                                  />
                                </label>
                              </div>

                              <div class="admin-builder-subblock">
                                <span class="admin-sublabel">Required / Suggested Lessons (select from curriculum)</span>
                                @if (lvl.roadmapNote.required.length) {
                                  <div class="admin-chip-list">
                                    @for (reqId of lvl.roadmapNote.required; track reqId) {
                                      <span class="admin-chip">
                                        <span>{{ lessonLabelById(reqId) }}</span>
                                        <button
                                          type="button"
                                          class="admin-chip-remove"
                                          (click)="toggleRoadmapNoteRequiredLesson(lIdx, reqId)"
                                          aria-label="Remove required lesson"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    }
                                  </div>
                                }
                                <label class="field-group admin-field-sm">
                                  <span>Add Required Lesson</span>
                                  <select
                                    [value]="''"
                                    (change)="addRoadmapNoteRequiredFromSelect(lIdx, $any($event.target))"
                                    aria-label="Add required lesson to roadmap note"
                                  >
                                    <option value="">+ Pick a lesson from curriculum...</option>
                                    @for (opt of availableLessonOptions(); track opt.id) {
                                      <option [value]="opt.id">{{ opt.label }}</option>
                                    }
                                  </select>
                                </label>
                              </div>

                              <div class="admin-builder-subblock">
                                <div class="admin-panel-head">
                                  <span class="admin-sublabel">Related Track Links ({{ lvl.roadmapNote.links.length }})</span>
                                  <button type="button" class="step-mini-btn" (click)="addRoadmapNoteLink(lIdx)">
                                    + Add Track Link
                                  </button>
                                </div>
                                @for (lnk of lvl.roadmapNote.links; track $index; let linkIdx = $index) {
                                  <div class="admin-cms-inline-row">
                                    <input
                                      type="text"
                                      dir="auto"
                                      [value]="lnk.label"
                                      (input)="updateRoadmapNoteLink(lIdx, linkIdx, 'label', $any($event.target).value)"
                                      placeholder="Button label (e.g. Review TypeScript)"
                                      aria-label="Related track link label"
                                    />
                                    <select
                                      [value]="lnk.subjectId"
                                      (change)="updateRoadmapNoteLink(lIdx, linkIdx, 'subjectId', $any($event.target).value)"
                                      aria-label="Target track"
                                    >
                                      <option value="">Select target track...</option>
                                      @for (tr of allTracks(); track tr.trackId) {
                                        <option [value]="tr.trackId">{{ tr.trackName }}</option>
                                      }
                                    </select>
                                    <button
                                      type="button"
                                      class="step-mini-btn admin-danger-btn"
                                      (click)="removeRoadmapNoteLink(lIdx, linkIdx)"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                }
                              </div>
                            </div>
                          }
                        </div>

                        <div class="admin-builder-lessons-wrap">
                          <div class="admin-panel-head">
                            <h4>Lessons in {{ lvl.name.trim() || ('Level ' + (lIdx + 1)) }} ({{ lvl.lessons.length }})</h4>
                            <button
                              type="button"
                              class="secondary-btn"
                              [disabled]="saving() || busy()"
                              (click)="addLesson(lIdx)"
                            >
                              + Add Lesson
                            </button>
                          </div>

                          @if (!lvl.lessons.length) {
                            <div class="empty-state admin-builder-empty-sm">
                              <span>No lessons inside this level yet.</span>
                              <button type="button" class="step-mini-btn" (click)="addLesson(lIdx)">
                                + Add Lesson
                              </button>
                            </div>
                          } @else {
                            <div class="admin-builder-lesson-list">
                              @for (les of lvl.lessons; track les.clientKey; let lesIdx = $index; let lesLast = $last) {
                                <div
                                  class="admin-builder-lesson-card"
                                  [class.is-archived]="les.isArchived"
                                  [class.has-error]="les.saveState === 'error'"
                                >
                                  <div class="admin-builder-lesson-head">
                                    <div class="admin-builder-node-title">
                                      <span class="admin-builder-order-pill is-subtle tabular">{{ lIdx + 1 }}.{{ lesIdx + 1 }}</span>
                                      <strong dir="auto">{{ les.title.trim() || 'Untitled Lesson' }}</strong>
                                      <span class="admin-curriculum-diff-pill">{{ les.difficulty }}</span>
                                      <span class="admin-curriculum-time tabular">{{ les.studyTime || '45 min' }}</span>
                                      <span class="admin-badge tabular">
                                        {{ les.arResources.length }} AR · {{ les.enResources.length }} EN · {{ les.completionChecklist.length }} checks · {{ les.exercises.length }} ex
                                      </span>
                                      <span
                                        class="admin-badge"
                                        [class.is-ok]="les.saveState === 'saved' && !les.isDirty"
                                        [class.is-warn]="les.saveState === 'unsaved' || les.isDirty || les.saveState === 'saving'"
                                        [class.is-danger]="les.saveState === 'error'"
                                      >
                                        {{ nodeStatusLabel(les.saveState, les.isDirty, !!les.savedId) }}
                                      </span>
                                    </div>

                                    <div class="admin-row-actions">
                                      <button
                                        type="button"
                                        class="step-mini-btn"
                                        (click)="previewDraftLesson(lvl, les)"
                                      >
                                        Preview
                                      </button>
                                      <button
                                        type="button"
                                        class="step-mini-btn"
                                        [disabled]="saving() || lesIdx === 0"
                                        (click)="moveLesson(lIdx, lesIdx, -1)"
                                        title="Move lesson up"
                                      >
                                        ↑
                                      </button>
                                      <button
                                        type="button"
                                        class="step-mini-btn"
                                        [disabled]="saving() || lesLast"
                                        (click)="moveLesson(lIdx, lesIdx, 1)"
                                        title="Move lesson down"
                                      >
                                        ↓
                                      </button>
                                      <button
                                        type="button"
                                        class="secondary-btn"
                                        (click)="toggleLessonExpanded(lIdx, lesIdx)"
                                      >
                                        {{ les.expanded ? 'Collapse' : 'Edit Content' }}
                                      </button>
                                      <button
                                        type="button"
                                        class="step-mini-btn admin-danger-btn"
                                        [disabled]="saving() || busy()"
                                        (click)="removeOrDeleteLesson(lIdx, lesIdx)"
                                        title="Delete this lesson"
                                      >
                                        Delete Lesson
                                      </button>
                                    </div>
                                  </div>

                                  @if (les.saveError) {
                                    <div class="auth-error admin-builder-inline-error" role="alert">
                                      {{ les.saveError }}
                                    </div>
                                  }

                                  @if (les.expanded) {
                                    <div class="admin-builder-lesson-body">
                                      <div class="admin-cms-form-grid">
                                        <label class="field-group">
                                          <span>Lesson Title <strong class="admin-required-mark">*</strong></span>
                                          <input
                                            type="text"
                                            dir="auto"
                                            [value]="les.title"
                                            (input)="updateLessonField(lIdx, lesIdx, 'title', $any($event.target).value)"
                                            placeholder="e.g. Async/Await & Promises"
                                          />
                                        </label>
                                        <div class="admin-cms-form-grid">
                                          <label class="field-group">
                                            <span>Difficulty</span>
                                            <select
                                              [value]="les.difficulty"
                                              (change)="updateLessonField(lIdx, lesIdx, 'difficulty', $any($event.target).value)"
                                            >
                                              <option value="Beginner">Beginner</option>
                                              <option value="Intermediate">Intermediate</option>
                                              <option value="Advanced">Advanced</option>
                                            </select>
                                          </label>
                                          <label class="field-group">
                                            <span>Study Time</span>
                                            <input
                                              type="text"
                                              [value]="les.studyTime"
                                              (input)="updateLessonField(lIdx, lesIdx, 'studyTime', $any($event.target).value)"
                                              placeholder="45 min"
                                            />
                                          </label>
                                        </div>
                                      </div>

                                      <label class="field-group">
                                        <span>Lesson Description</span>
                                        <textarea
                                          rows="2"
                                          dir="auto"
                                          [value]="les.description"
                                          (input)="updateLessonField(lIdx, lesIdx, 'description', $any($event.target).value)"
                                          placeholder="Concise summary of what this lesson covers..."
                                        ></textarea>
                                      </label>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>Keywords ({{ les.keywords.length }})</h5>
                                            <p class="admin-subcopy">Used for student search and topic discovery.</p>
                                          </div>
                                        </div>
                                        @if (les.keywords.length) {
                                          <div class="admin-chip-list">
                                            @for (kw of les.keywords; track $index; let kIdx = $index) {
                                              <span class="admin-chip">
                                                <span>{{ kw }}</span>
                                                <button
                                                  type="button"
                                                  class="admin-chip-remove"
                                                  (click)="removeLessonKeyword(lIdx, lesIdx, kIdx)"
                                                  aria-label="Remove keyword"
                                                >
                                                  ×
                                                </button>
                                              </span>
                                            }
                                          </div>
                                        }
                                        <div class="admin-cms-inline-row">
                                          <input
                                            #kwInput
                                            type="text"
                                            dir="auto"
                                            placeholder="Type keyword and press Enter or Add..."
                                            (keydown.enter)="$event.preventDefault(); addLessonKeyword(lIdx, lesIdx, kwInput)"
                                          />
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addLessonKeyword(lIdx, lesIdx, kwInput)"
                                          >
                                            + Add Keyword
                                          </button>
                                        </div>
                                      </div>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>Learning Outcomes ({{ les.learningOutcomes.length }})</h5>
                                          </div>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addLessonOutcome(lIdx, lesIdx)"
                                          >
                                            + Add Outcome
                                          </button>
                                        </div>
                                        <div class="admin-cms-rows">
                                          @for (out of les.learningOutcomes; track $index; let oIdx = $index) {
                                            <div class="admin-cms-inline-row">
                                              <input
                                                type="text"
                                                dir="auto"
                                                [value]="out"
                                                (input)="updateLessonOutcome(lIdx, lesIdx, oIdx, $any($event.target).value)"
                                                placeholder="By the end of this lesson, you will..."
                                              />
                                              <button
                                                type="button"
                                                class="step-mini-btn admin-danger-btn"
                                                (click)="removeLessonOutcome(lIdx, lesIdx, oIdx)"
                                              >
                                                Remove
                                              </button>
                                            </div>
                                          }
                                        </div>
                                      </div>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>Completion Checklist ({{ les.completionChecklist.length }})</h5>
                                            <p class="admin-subcopy">Existing items keep immutable progress IDs and legacy keys.</p>
                                          </div>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addChecklistRow(lIdx, lesIdx)"
                                          >
                                            + Add Checklist Item
                                          </button>
                                        </div>
                                        <div class="admin-cms-rows">
                                          @for (chk of les.completionChecklist; track $index; let cIdx = $index) {
                                            <div class="admin-cms-inline-row">
                                              <input
                                                type="text"
                                                dir="auto"
                                                [value]="chk.text"
                                                (input)="updateChecklistText(lIdx, lesIdx, cIdx, $any($event.target).value)"
                                                placeholder="Actionable student checkpoint..."
                                              />
                                              <code class="admin-curriculum-lesson-id">{{ chk.id || 'auto-id' }}</code>
                                              <button
                                                type="button"
                                                class="step-mini-btn admin-danger-btn"
                                                (click)="removeChecklistRow(lIdx, lesIdx, cIdx)"
                                              >
                                                Remove
                                              </button>
                                            </div>
                                          }
                                        </div>
                                      </div>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>Arabic Resources ({{ les.arResources.length }})</h5>
                                            <p class="admin-subcopy">Curated Arabic videos, articles, or playlists.</p>
                                          </div>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addResourceRow(lIdx, lesIdx, 'ar')"
                                          >
                                            + Add Arabic Resource
                                          </button>
                                        </div>
                                        <div class="admin-cms-rows">
                                          @for (res of les.arResources; track $index; let rIdx = $index) {
                                            <div class="admin-cms-resource-card">
                                              <div class="admin-cms-form-grid">
                                                <label class="field-group admin-field-sm">
                                                  <span>Title <strong class="admin-required-mark">*</strong></span>
                                                  <input
                                                    type="text"
                                                    dir="auto"
                                                    [value]="res.title || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'title', $any($event.target).value)"
                                                    placeholder="Resource title *"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>URL <strong class="admin-required-mark">*</strong></span>
                                                  <input
                                                    type="url"
                                                    [value]="res.url || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'url', $any($event.target).value)"
                                                    placeholder="https://... *"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Category</span>
                                                  <select
                                                    [value]="res.type || 'Articles & Tutorials'"
                                                    (change)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'type', $any($event.target).value)"
                                                  >
                                                    @for (cat of resourceCategories; track cat) {
                                                      <option [value]="cat">{{ cat }}</option>
                                                    }
                                                  </select>
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Author / Channel</span>
                                                  <input
                                                    type="text"
                                                    dir="auto"
                                                    [value]="res.author || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'author', $any($event.target).value)"
                                                    placeholder="Author / Channel"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Format</span>
                                                  <input
                                                    type="text"
                                                    [value]="res.format || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'format', $any($event.target).value)"
                                                    placeholder="Format (Video, Article...)"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Duration</span>
                                                  <input
                                                    type="text"
                                                    [value]="res.duration || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'duration', $any($event.target).value)"
                                                    placeholder="Duration (optional, e.g. 25m)"
                                                  />
                                                </label>
                                              </div>
                                              <label class="field-group admin-field-sm">
                                                <span>Why It Helps</span>
                                                <input
                                                  type="text"
                                                  dir="auto"
                                                  [value]="res.why || ''"
                                                  (input)="updateResourceField(lIdx, lesIdx, 'ar', rIdx, 'why', $any($event.target).value)"
                                                  placeholder="Why this resource helps the student"
                                                />
                                              </label>
                                              <div class="admin-cms-row-meta">
                                                <code class="admin-curriculum-lesson-id">{{ res.id || 'auto-id' }}</code>
                                                <button
                                                  type="button"
                                                  class="step-mini-btn admin-danger-btn"
                                                  (click)="removeResourceRow(lIdx, lesIdx, 'ar', rIdx)"
                                                >
                                                  Delete Resource
                                                </button>
                                              </div>
                                            </div>
                                          }
                                        </div>
                                      </div>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>English Resources ({{ les.enResources.length }})</h5>
                                            <p class="admin-subcopy">Official documentation, interactive guides, or English tutorials.</p>
                                          </div>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addResourceRow(lIdx, lesIdx, 'en')"
                                          >
                                            + Add English Resource
                                          </button>
                                        </div>
                                        <div class="admin-cms-rows">
                                          @for (res of les.enResources; track $index; let rIdx = $index) {
                                            <div class="admin-cms-resource-card">
                                              <div class="admin-cms-form-grid">
                                                <label class="field-group admin-field-sm">
                                                  <span>Title <strong class="admin-required-mark">*</strong></span>
                                                  <input
                                                    type="text"
                                                    [value]="res.title || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'title', $any($event.target).value)"
                                                    placeholder="Resource title *"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>URL <strong class="admin-required-mark">*</strong></span>
                                                  <input
                                                    type="url"
                                                    [value]="res.url || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'url', $any($event.target).value)"
                                                    placeholder="https://... *"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Category</span>
                                                  <select
                                                    [value]="res.type || 'Official Documentation'"
                                                    (change)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'type', $any($event.target).value)"
                                                  >
                                                    @for (cat of resourceCategories; track cat) {
                                                      <option [value]="cat">{{ cat }}</option>
                                                    }
                                                  </select>
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Author / Site</span>
                                                  <input
                                                    type="text"
                                                    [value]="res.author || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'author', $any($event.target).value)"
                                                    placeholder="Author / Site"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Format</span>
                                                  <input
                                                    type="text"
                                                    [value]="res.format || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'format', $any($event.target).value)"
                                                    placeholder="Format (Docs, Video, Interactive...)"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Duration</span>
                                                  <input
                                                    type="text"
                                                    [value]="res.duration || ''"
                                                    (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'duration', $any($event.target).value)"
                                                    placeholder="Duration (optional, e.g. 20m)"
                                                  />
                                                </label>
                                              </div>
                                              <label class="field-group admin-field-sm">
                                                <span>Why It Helps</span>
                                                <input
                                                  type="text"
                                                  [value]="res.why || ''"
                                                  (input)="updateResourceField(lIdx, lesIdx, 'en', rIdx, 'why', $any($event.target).value)"
                                                  placeholder="Why this resource helps the student"
                                                />
                                              </label>
                                              <div class="admin-cms-row-meta">
                                                <code class="admin-curriculum-lesson-id">{{ res.id || 'auto-id' }}</code>
                                                <button
                                                  type="button"
                                                  class="step-mini-btn admin-danger-btn"
                                                  (click)="removeResourceRow(lIdx, lesIdx, 'en', rIdx)"
                                                >
                                                  Delete Resource
                                                </button>
                                              </div>
                                            </div>
                                          }
                                        </div>
                                      </div>

                                      <div class="admin-cms-subpanel">
                                        <div class="admin-panel-head">
                                          <div>
                                            <h5>Practical Exercises ({{ les.exercises.length }})</h5>
                                            <p class="admin-subcopy">Hands-on coding tasks linked directly to student exercise progress.</p>
                                          </div>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            (click)="addExerciseRow(lIdx, lesIdx)"
                                          >
                                            + Add Exercise
                                          </button>
                                        </div>
                                        <div class="admin-cms-rows">
                                          @for (ex of les.exercises; track $index; let eIdx = $index) {
                                            <div class="admin-cms-resource-card">
                                              <div class="admin-cms-form-grid">
                                                <label class="field-group admin-field-sm">
                                                  <span>Exercise Title <strong class="admin-required-mark">*</strong></span>
                                                  <input
                                                    type="text"
                                                    dir="auto"
                                                    [value]="ex.title || ''"
                                                    (input)="updateExerciseField(lIdx, lesIdx, eIdx, 'title', $any($event.target).value)"
                                                    placeholder="Exercise title *"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Level</span>
                                                  <select
                                                    [value]="ex.level || 'Easy'"
                                                    (change)="updateExerciseField(lIdx, lesIdx, eIdx, 'level', $any($event.target).value)"
                                                  >
                                                    <option value="Easy">Easy</option>
                                                    <option value="Medium">Medium</option>
                                                    <option value="Hard">Hard</option>
                                                  </select>
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Topic</span>
                                                  <input
                                                    type="text"
                                                    [value]="ex.topic || ''"
                                                    (input)="updateExerciseField(lIdx, lesIdx, eIdx, 'topic', $any($event.target).value)"
                                                    placeholder="Topic (e.g. Async JS)"
                                                  />
                                                </label>
                                                <label class="field-group admin-field-sm">
                                                  <span>Practice URL</span>
                                                  <input
                                                    type="url"
                                                    [value]="ex.url || ''"
                                                    (input)="updateExerciseField(lIdx, lesIdx, eIdx, 'url', $any($event.target).value)"
                                                    placeholder="https://... (optional)"
                                                  />
                                                </label>
                                              </div>
                                              <label class="field-group admin-field-sm">
                                                <span>Instructions &amp; Expected Output</span>
                                                <textarea
                                                  rows="2"
                                                  dir="auto"
                                                  [value]="ex.description || ''"
                                                  (input)="updateExerciseField(lIdx, lesIdx, eIdx, 'description', $any($event.target).value)"
                                                  placeholder="Exercise prompt and expected output..."
                                                ></textarea>
                                              </label>
                                              <div class="admin-cms-row-meta">
                                                <code class="admin-curriculum-lesson-id">{{ ex.id || 'auto-id' }}</code>
                                                <button
                                                  type="button"
                                                  class="step-mini-btn admin-danger-btn"
                                                  (click)="removeExerciseRow(lIdx, lesIdx, eIdx)"
                                                >
                                                  Delete Exercise
                                                </button>
                                              </div>
                                            </div>
                                          }
                                        </div>
                                      </div>
                                    </div>
                                  }
                                </div>
                              }
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </article>
                }
              </div>
            }
          </section>
        </div>

        <footer class="admin-builder-footer">
          <div class="admin-builder-footer-status tabular">
            <span>{{ counts().totalLevels }} levels · {{ counts().totalLessons }} lessons</span>
            <span>·</span>
            <span>{{ counts().unsavedItems }} unsaved item(s)</span>
          </div>
          <div class="admin-row-actions">
            <button type="button" class="secondary-btn" [disabled]="saving()" (click)="addLevel()">
              + Add Level
            </button>
            <button type="button" class="secondary-btn" [disabled]="saving()" (click)="requestClose()">
              Cancel
            </button>
            <button type="button" class="primary-btn" [disabled]="saving() || busy()" (click)="saveAll()">
              @if (saving()) {
                Saving Draft...
              } @else if (hasPartialFailure()) {
                Resume &amp; Retry Save
              } @else {
                Save Draft to CMS
              }
            </button>
          </div>
        </footer>
      </section>
    </div>
  `,
})
export class AdminTrackBuilderComponent {
  private readonly adminApi = inject(AdminApiService);
  private readonly store = inject(TrackerStoreService);

  readonly initialState = input.required<DraftTrackBuilderState>();
  readonly allTracks = input<readonly AdminCurriculumTrack[]>([]);
  readonly publishedVersion = input<number | null>(null);
  readonly busy = input(false);
  readonly previewOpen = input(false);

  readonly closed = output<void>();
  readonly savedDraftChanged = output<{ closeAfter: boolean }>();
  readonly previewLessonRequested = output<{
    track: AdminCurriculumTrack;
    level: AdminCurriculumLevel;
    lesson: AdminCurriculumLesson;
  }>();

  readonly colorPresets = ACCENT_COLOR_PRESETS;
  readonly resourceCategories = RESOURCE_CATEGORY_ORDER;

  readonly draft = linkedSignal<DraftTrackBuilderState>(() =>
    structuredClone(this.initialState()),
  );
  readonly saving = signal(false);
  readonly validationErrors = signal<string[]>([]);
  readonly saveSummary = signal<NestedSaveSummary | null>(null);

  readonly counts = computed(() => countSavedVsUnsavedNodes(this.draft()));

  readonly hasPartialFailure = computed(() => Boolean(this.saveSummary()?.failedStep));

  readonly resolvedTrackSlugPreview = computed(() => {
    const d = this.draft();
    if (d.savedTrackId) return d.savedTrackId;
    return buildSlugPreview(d.name, 'track');
  });

  readonly previewShortName = computed(() =>
    deriveShortName(this.draft().name, this.draft().shortName),
  );

  readonly previewIcon = computed(() =>
    deriveTrackIcon(this.draft().name, this.previewShortName(), this.draft().icon),
  );

  readonly normalizedPickerHex = computed(() => {
    const raw = (this.draft().accentColor || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#2563eb';
  });

  readonly totalExercisesCount = computed(() => {
    let total = 0;
    for (const lvl of this.draft().levels) {
      for (const les of lvl.lessons) {
        total += les.exercises.length;
      }
    }
    return total;
  });

  readonly availableLessonOptions = computed<Array<{ id: string; label: string }>>(() => {
    const options: Array<{ id: string; label: string }> = [];
    const seen = new Set<string>();
    const currentTrackName = this.draft().name.trim() || 'Current Track';

    for (const lvl of this.draft().levels) {
      for (const les of lvl.lessons) {
        if (les.savedId && !seen.has(les.savedId)) {
          seen.add(les.savedId);
          options.push({
            id: les.savedId,
            label: `${currentTrackName} · ${lvl.name || 'Level'} · ${les.title || les.savedId}`,
          });
        }
      }
    }

    for (const track of this.allTracks()) {
      for (const lvl of track.levels) {
        for (const les of lvl.lessons) {
          if (!seen.has(les.id)) {
            seen.add(les.id);
            options.push({
              id: les.id,
              label: `${track.shortName || track.trackName} · ${lvl.name} · ${les.title}`,
            });
          }
        }
      }
    }
    return options;
  });

  isSameHexColor(a: string, b: string): boolean {
    return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
  }

  nodeStatusLabel(saveState: DraftLevelNode['saveState'], isDirty: boolean, hasSavedId: boolean): string {
    if (saveState === 'saving') return 'Saving...';
    if (saveState === 'error') return 'Save Failed';
    if (!hasSavedId || isDirty) return 'Unsaved';
    return 'Saved in Draft';
  }

  lessonLabelById(id: string): string {
    const match = this.availableLessonOptions().find((o) => o.id === id);
    return match ? match.label : id;
  }

  onEscapeKey(): void {
    if (this.store.confirmDialog().open || this.previewOpen()) return;
    void this.requestClose();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      void this.requestClose();
    }
  }

  async requestClose(): Promise<void> {
    if (this.saving()) return;
    if (this.counts().unsavedItems > 0) {
      const ok = await this.store.askConfirm(
        'Discard Unsaved Builder Changes?',
        `You have ${this.counts().unsavedItems} unsaved item(s) in this curriculum builder. Closing now will discard local unsaved edits.`,
        'Discard & Close',
      );
      if (!ok) return;
    }
    this.closed.emit();
  }

  async deleteSavedTrack(): Promise<void> {
    const trackId = this.draft().savedTrackId;
    if (!trackId || this.saving() || this.busy()) return;
    const trackTitle = this.draft().name.trim() || trackId;
    const confirmed = await this.store.askConfirm(
      'Delete Draft Track?',
      `Permanently remove track "${trackTitle}" and its levels/lessons from the draft workspace? If it is already published or referenced by student progress or milestones, archiving will be offered instead.`,
      'Delete Track',
    );
    if (!confirmed) return;

    this.saving.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteTrack', { trackId }, 'PATCH');
      this.store.showToast('Unpublished draft track deleted.', 'success');
      this.savedDraftChanged.emit({ closeAfter: true });
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Track Instead?',
          `${err.message} Archive "${trackTitle}" instead so student progress stays safe?`,
          'Archive Track',
        );
        if (archiveOk) {
          await this.adminApi.mutateCurriculum('archiveTrack', { trackId }, 'PATCH');
          this.store.showToast('Track archived in draft.', 'success');
          this.savedDraftChanged.emit({ closeAfter: true });
        }
      } else {
        this.store.showToast(
          err instanceof Error ? err.message : 'Unable to delete track.',
          'error',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  updateTrackField(
    field: 'name' | 'shortName' | 'icon' | 'accentColor' | 'roadmapUrl' | 'description',
    value: string,
  ): void {
    this.draft.update((prev) => ({
      ...prev,
      [field]: value,
      isDirty: true,
      saveState: 'unsaved',
      saveError: undefined,
    }));
  }

  addLevel(): void {
    const newLevel = createEmptyLevelDraft({
      expanded: true,
      lessons: [],
    });
    this.draft.update((prev) => ({
      ...prev,
      levels: [...prev.levels, newLevel],
    }));
  }

  toggleLevelExpanded(levelIndex: number): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex ? { ...lvl, expanded: !lvl.expanded } : lvl,
      ),
    }));
  }

  moveLevel(levelIndex: number, delta: -1 | 1): void {
    const targetIndex = levelIndex + delta;
    this.draft.update((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.levels.length) return prev;
      const next = [...prev.levels];
      const [moved] = next.splice(levelIndex, 1);
      next.splice(targetIndex, 0, moved);
      return { ...prev, levels: next };
    });
  }

  updateLevelField(levelIndex: number, field: 'name' | 'description', value: string): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? { ...lvl, [field]: value, isDirty: true, saveState: 'unsaved', saveError: undefined }
          : lvl,
      ),
    }));
  }

  toggleLevelRoadmapNote(levelIndex: number, enabled: boolean): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? {
              ...lvl,
              isDirty: true,
              saveState: 'unsaved',
              roadmapNote: { ...lvl.roadmapNote, enabled },
            }
          : lvl,
      ),
    }));
  }

  updateRoadmapNoteField(levelIndex: number, field: 'title' | 'text', value: string): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? {
              ...lvl,
              isDirty: true,
              saveState: 'unsaved',
              roadmapNote: { ...lvl.roadmapNote, [field]: value },
            }
          : lvl,
      ),
    }));
  }

  addRoadmapNoteRequiredFromSelect(levelIndex: number, selectEl: HTMLSelectElement): void {
    const lessonId = (selectEl.value || '').trim();
    selectEl.value = '';
    if (!lessonId) return;
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) => {
        if (idx !== levelIndex) return lvl;
        if (lvl.roadmapNote.required.includes(lessonId)) return lvl;
        return {
          ...lvl,
          isDirty: true,
          saveState: 'unsaved',
          roadmapNote: {
            ...lvl.roadmapNote,
            required: [...lvl.roadmapNote.required, lessonId],
          },
        };
      }),
    }));
  }

  toggleRoadmapNoteRequiredLesson(levelIndex: number, lessonId: string): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) => {
        if (idx !== levelIndex) return lvl;
        const exists = lvl.roadmapNote.required.includes(lessonId);
        return {
          ...lvl,
          isDirty: true,
          saveState: 'unsaved',
          roadmapNote: {
            ...lvl.roadmapNote,
            required: exists
              ? lvl.roadmapNote.required.filter((id) => id !== lessonId)
              : [...lvl.roadmapNote.required, lessonId],
          },
        };
      }),
    }));
  }

  addRoadmapNoteLink(levelIndex: number): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? {
              ...lvl,
              isDirty: true,
              saveState: 'unsaved',
              roadmapNote: {
                ...lvl.roadmapNote,
                links: [...lvl.roadmapNote.links, { label: '', subjectId: '' }],
              },
            }
          : lvl,
      ),
    }));
  }

  updateRoadmapNoteLink(
    levelIndex: number,
    linkIndex: number,
    field: 'label' | 'subjectId',
    value: string,
  ): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? {
              ...lvl,
              isDirty: true,
              saveState: 'unsaved',
              roadmapNote: {
                ...lvl.roadmapNote,
                links: lvl.roadmapNote.links.map((lnk, i) =>
                  i === linkIndex ? { ...lnk, [field]: value } : lnk,
                ),
              },
            }
          : lvl,
      ),
    }));
  }

  removeRoadmapNoteLink(levelIndex: number, linkIndex: number): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? {
              ...lvl,
              isDirty: true,
              saveState: 'unsaved',
              roadmapNote: {
                ...lvl.roadmapNote,
                links: lvl.roadmapNote.links.filter((_, i) => i !== linkIndex),
              },
            }
          : lvl,
      ),
    }));
  }

  async removeOrDeleteLevel(levelIndex: number): Promise<void> {
    const lvl = this.draft().levels[levelIndex];
    if (!lvl) return;

    const hasContent =
      Boolean(lvl.savedId) || lvl.lessons.length > 0 || Boolean(lvl.name.trim());
    if (hasContent) {
      const ok = await this.store.askConfirm(
        lvl.savedId ? 'Remove Level from Draft Track?' : 'Delete Unsaved Level?',
        lvl.lessons.length > 0
          ? `Level "${lvl.name.trim() || `Level ${levelIndex + 1}`}" contains ${lvl.lessons.length} lesson(s). Removing it will also remove those lessons from this track.`
          : `Remove "${lvl.name.trim() || `Level ${levelIndex + 1}`}"?`,
        lvl.savedId ? 'Remove Level' : 'Delete Level',
      );
      if (!ok) return;
    }

    if (!lvl.savedId) {
      this.draft.update((prev) => ({
        ...prev,
        levels: prev.levels.filter((_, idx) => idx !== levelIndex),
      }));
      return;
    }

    this.saving.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteLevel', { levelId: lvl.savedId }, 'PATCH');
      this.draft.update((prev) => ({
        ...prev,
        levels: prev.levels.filter((_, idx) => idx !== levelIndex),
      }));
      this.savedDraftChanged.emit({ closeAfter: false });
      this.store.showToast('Unpublished draft level deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Level Instead?',
          `${err.message} Archive "${lvl.name}" instead so student progress stays safe?`,
          'Archive Level',
        );
        if (archiveOk) {
          await this.adminApi.mutateCurriculum('archiveLevel', { levelId: lvl.savedId }, 'PATCH');
          this.draft.update((prev) => ({
            ...prev,
            levels: prev.levels.map((entry, idx) =>
              idx === levelIndex ? { ...entry, isArchived: true } : entry,
            ),
          }));
          this.savedDraftChanged.emit({ closeAfter: false });
          this.store.showToast('Level archived in draft.', 'success');
        }
      } else {
        this.store.showToast(
          err instanceof Error ? err.message : 'Unable to delete level.',
          'error',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  addLesson(levelIndex: number): void {
    const newLesson = createEmptyLessonDraft({ expanded: true });
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, idx) =>
        idx === levelIndex
          ? { ...lvl, expanded: true, lessons: [...lvl.lessons, newLesson] }
          : lvl,
      ),
    }));
  }

  toggleLessonExpanded(levelIndex: number, lessonIndex: number): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, lIdx) =>
        lIdx === levelIndex
          ? {
              ...lvl,
              lessons: lvl.lessons.map((les, idx) =>
                idx === lessonIndex ? { ...les, expanded: !les.expanded } : les,
              ),
            }
          : lvl,
      ),
    }));
  }

  moveLesson(levelIndex: number, lessonIndex: number, delta: -1 | 1): void {
    const targetIndex = lessonIndex + delta;
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, lIdx) => {
        if (lIdx !== levelIndex) return lvl;
        if (targetIndex < 0 || targetIndex >= lvl.lessons.length) return lvl;
        const nextLessons = [...lvl.lessons];
        const [moved] = nextLessons.splice(lessonIndex, 1);
        nextLessons.splice(targetIndex, 0, moved);
        return { ...lvl, lessons: nextLessons };
      }),
    }));
  }

  private patchLesson(
    levelIndex: number,
    lessonIndex: number,
    transform: (les: DraftLessonNode) => DraftLessonNode,
  ): void {
    this.draft.update((prev) => ({
      ...prev,
      levels: prev.levels.map((lvl, lIdx) =>
        lIdx === levelIndex
          ? {
              ...lvl,
              lessons: lvl.lessons.map((les, idx) =>
                idx === lessonIndex
                  ? {
                      ...transform(les),
                      isDirty: true,
                      saveState: 'unsaved',
                      saveError: undefined,
                    }
                  : les,
              ),
            }
          : lvl,
      ),
    }));
  }

  updateLessonField(
    levelIndex: number,
    lessonIndex: number,
    field: 'title' | 'difficulty' | 'studyTime' | 'description',
    value: string,
  ): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      [field]:
        field === 'difficulty'
          ? (value as LessonDifficulty)
          : value,
    }));
  }

  addLessonKeyword(levelIndex: number, lessonIndex: number, inputEl: HTMLInputElement): void {
    const raw = (inputEl.value || '').trim();
    inputEl.value = '';
    if (!raw) return;
    const pieces = raw.split(',').map((k) => k.trim()).filter(Boolean);
    if (!pieces.length) return;
    this.patchLesson(levelIndex, lessonIndex, (les) => {
      const next = [...les.keywords];
      for (const kw of pieces) {
        if (!next.includes(kw)) next.push(kw);
      }
      return { ...les, keywords: next };
    });
  }

  removeLessonKeyword(levelIndex: number, lessonIndex: number, keywordIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      keywords: les.keywords.filter((_, idx) => idx !== keywordIndex),
    }));
  }

  addLessonOutcome(levelIndex: number, lessonIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      learningOutcomes: [...les.learningOutcomes, ''],
    }));
  }

  updateLessonOutcome(
    levelIndex: number,
    lessonIndex: number,
    outcomeIndex: number,
    value: string,
  ): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      learningOutcomes: les.learningOutcomes.map((item, idx) =>
        idx === outcomeIndex ? value : item,
      ),
    }));
  }

  removeLessonOutcome(levelIndex: number, lessonIndex: number, outcomeIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      learningOutcomes: les.learningOutcomes.filter((_, idx) => idx !== outcomeIndex),
    }));
  }

  addChecklistRow(levelIndex: number, lessonIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      completionChecklist: [...les.completionChecklist, { text: '' }],
    }));
  }

  updateChecklistText(
    levelIndex: number,
    lessonIndex: number,
    checkIndex: number,
    text: string,
  ): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      completionChecklist: les.completionChecklist.map((chk, idx) =>
        idx === checkIndex ? { ...chk, text } : chk,
      ),
    }));
  }

  removeChecklistRow(levelIndex: number, lessonIndex: number, checkIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      completionChecklist: les.completionChecklist.filter((_, idx) => idx !== checkIndex),
    }));
  }

  addResourceRow(levelIndex: number, lessonIndex: number, lang: 'ar' | 'en'): void {
    const blank: Partial<ResourceItem> = {
      legacyIds: [],
      title: '',
      author: 'Curated Resource',
      language: lang === 'ar' ? 'Arabic' : 'English',
      type: lang === 'ar' ? 'Articles & Tutorials' : 'Official Documentation',
      format: lang === 'ar' ? 'Article' : 'Documentation',
      duration: '',
      url: '',
      why: '',
      cta: 'Open Resource',
    };
    this.patchLesson(levelIndex, lessonIndex, (les) =>
      lang === 'ar'
        ? { ...les, arResources: [...les.arResources, blank] }
        : { ...les, enResources: [...les.enResources, blank] },
    );
  }

  updateResourceField(
    levelIndex: number,
    lessonIndex: number,
    lang: 'ar' | 'en',
    resIndex: number,
    field: keyof ResourceItem,
    value: string,
  ): void {
    const mapRows = (rows: Array<Partial<ResourceItem>>) =>
      rows.map((row, idx) =>
        idx === resIndex
          ? {
              ...row,
              [field]: field === 'type' ? (value as ResourceCategory) : value,
            }
          : row,
      );
    this.patchLesson(levelIndex, lessonIndex, (les) =>
      lang === 'ar'
        ? { ...les, arResources: mapRows(les.arResources) }
        : { ...les, enResources: mapRows(les.enResources) },
    );
  }

  removeResourceRow(
    levelIndex: number,
    lessonIndex: number,
    lang: 'ar' | 'en',
    resIndex: number,
  ): void {
    this.patchLesson(levelIndex, lessonIndex, (les) =>
      lang === 'ar'
        ? { ...les, arResources: les.arResources.filter((_, idx) => idx !== resIndex) }
        : { ...les, enResources: les.enResources.filter((_, idx) => idx !== resIndex) },
    );
  }

  addExerciseRow(levelIndex: number, lessonIndex: number): void {
    const blank: Partial<ExerciseItem> = {
      title: '',
      description: '',
      level: 'Easy',
      topic: 'Practice',
      url: '',
    };
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      exercises: [...les.exercises, blank],
    }));
  }

  updateExerciseField(
    levelIndex: number,
    lessonIndex: number,
    exIndex: number,
    field: keyof ExerciseItem,
    value: string,
  ): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      exercises: les.exercises.map((row, idx) =>
        idx === exIndex
          ? {
              ...row,
              [field]:
                field === 'level'
                  ? value === 'Medium' || value === 'Hard'
                    ? value
                    : 'Easy'
                  : value,
            }
          : row,
      ),
    }));
  }

  removeExerciseRow(levelIndex: number, lessonIndex: number, exIndex: number): void {
    this.patchLesson(levelIndex, lessonIndex, (les) => ({
      ...les,
      exercises: les.exercises.filter((_, idx) => idx !== exIndex),
    }));
  }

  async removeOrDeleteLesson(levelIndex: number, lessonIndex: number): Promise<void> {
    const lvl = this.draft().levels[levelIndex];
    const les = lvl?.lessons[lessonIndex];
    if (!lvl || !les) return;

    const hasContent =
      Boolean(les.savedId) ||
      Boolean(les.title.trim()) ||
      les.arResources.length > 0 ||
      les.enResources.length > 0 ||
      les.exercises.length > 0 ||
      les.completionChecklist.length > 0;

    if (hasContent) {
      const ok = await this.store.askConfirm(
        les.savedId ? 'Remove Lesson from Draft?' : 'Delete Unsaved Lesson?',
        `Remove lesson "${les.title.trim() || `Lesson ${levelIndex + 1}.${lessonIndex + 1}`}"?`,
        les.savedId ? 'Remove Lesson' : 'Delete Lesson',
      );
      if (!ok) return;
    }

    if (!les.savedId) {
      this.draft.update((prev) => ({
        ...prev,
        levels: prev.levels.map((item, idx) =>
          idx === levelIndex
            ? { ...item, lessons: item.lessons.filter((_, i) => i !== lessonIndex) }
            : item,
        ),
      }));
      return;
    }

    this.saving.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteLesson', { lessonId: les.savedId }, 'PATCH');
      this.draft.update((prev) => ({
        ...prev,
        levels: prev.levels.map((item, idx) =>
          idx === levelIndex
            ? { ...item, lessons: item.lessons.filter((_, i) => i !== lessonIndex) }
            : item,
        ),
      }));
      this.savedDraftChanged.emit({ closeAfter: false });
      this.store.showToast('Unpublished draft lesson deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Lesson Instead?',
          `${err.message} Archive "${les.title}" instead so student progress stays safe?`,
          'Archive Lesson',
        );
        if (archiveOk) {
          await this.adminApi.mutateCurriculum('archiveLesson', { lessonId: les.savedId }, 'PATCH');
          this.draft.update((prev) => ({
            ...prev,
            levels: prev.levels.map((item, idx) =>
              idx === levelIndex
                ? {
                    ...item,
                    lessons: item.lessons.map((entry, i) =>
                      i === lessonIndex ? { ...entry, isArchived: true } : entry,
                    ),
                  }
                : item,
            ),
          }));
          this.savedDraftChanged.emit({ closeAfter: false });
          this.store.showToast('Lesson archived in draft.', 'success');
        }
      } else {
        this.store.showToast(
          err instanceof Error ? err.message : 'Unable to delete lesson.',
          'error',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  previewDraftLesson(lvl: DraftLevelNode, les: DraftLessonNode): void {
    const d = this.draft();
    const previewLesson = buildAdminPreviewLesson(les);
    const previewTrack: AdminCurriculumTrack = {
      trackId: d.savedTrackId || 'draft-track',
      trackName: d.name.trim() || 'Draft Track',
      shortName: this.previewShortName(),
      icon: this.previewIcon(),
      accentColor: d.accentColor || '#2563eb',
      roadmapUrl: d.roadmapUrl.trim(),
      description: d.description.trim(),
      totalLevels: d.levels.length,
      totalLessons: this.counts().totalLessons,
      freePreviewCount: 0,
      protectedLessonsCount: this.counts().totalLessons,
      totalLessonCompletions: 0,
      studentsWithProgressCount: 0,
      averageCompletionPct: 0,
      customRoadmapsCount: 0,
      customResourcesCount: 0,
      levels: [],
    };
    const previewLevel: AdminCurriculumLevel = {
      id: lvl.savedId || 'draft-level',
      name: lvl.name.trim() || 'Draft Level',
      description: lvl.description.trim(),
      hasRoadmapNote: lvl.roadmapNote.enabled,
      totalLessons: lvl.lessons.length,
      freePreviewCount: 0,
      totalLessonCompletions: 0,
      averageCompletionPct: 0,
      lessons: [previewLesson],
    };
    this.previewLessonRequested.emit({
      track: previewTrack,
      level: previewLevel,
      lesson: previewLesson,
    });
  }

  async saveAll(): Promise<void> {
    if (this.saving()) return;
    const errors = validateTrackBuilderState(this.draft());
    this.validationErrors.set(errors);
    if (errors.length > 0) {
      return;
    }

    this.saving.set(true);
    this.saveSummary.set(null);

    try {
      const result = await saveNestedTrackDraft(
        this.draft(),
        (action, payload, method) => this.adminApi.mutateCurriculum(action, payload, method),
        (snapshot) => {
          this.draft.set(snapshot);
        },
      );

      this.draft.set(result.draft);
      this.saveSummary.set(result.summary);

      if (result.ok) {
        this.store.showToast(
          result.summary.savedSteps.length > 0
            ? `Draft saved (${result.summary.savedSteps.length} step(s) persisted).`
            : 'All builder items are already saved in draft.',
          'success',
        );
        this.savedDraftChanged.emit({ closeAfter: true });
      } else {
        if (result.summary.savedSteps.length > 0) {
          this.savedDraftChanged.emit({ closeAfter: false });
        }
        this.store.showToast(
          result.summary.errorMessage || 'Partial save interrupted. Review and retry.',
          'error',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }
}
