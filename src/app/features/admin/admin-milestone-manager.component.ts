import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  AdminCurriculumTrack,
  MilestoneItem,
} from '../../core/models/curriculum.models';
import { AdminApiError, AdminApiService } from '../../core/services/admin-api.service';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { validateMilestoneReferences } from '../../core/utils/milestone-validation';
import { buildSlugPreview } from './curriculum-builder.utils';

interface MilestoneEditorDraft {
  mode: 'create' | 'edit';
  milestoneId?: string;
  stage: string;
  title: string;
  target: string;
  secondaryTarget: string;
  next: string;
  description: string;
  required: string[];
  recommended: string[];
  prerequisites: string[];
  existingOwnPrerequisites: string[];
  skills: string[];
  parallel: string[];
}

export interface SelectableLessonOption {
  id: string;
  title: string;
  trackId: string;
  trackName: string;
  levelName: string;
  searchText: string;
}

@Component({
  selector: 'app-admin-milestone-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  template: `
    <section class="admin-panel admin-cms-milestones-panel" aria-label="Roadmap Milestones Manager">
      <div class="admin-panel-head">
        <div>
          <div class="admin-curriculum-lesson-top">
            <h3>Roadmap Milestones ({{ visibleMilestones().length }})</h3>
            @if (isDraftEditable()) {
              <span class="admin-badge is-ok">Interactive Selectors · Cycle Checked</span>
            } @else {
              <span class="admin-badge">Read-Only Snapshot (Switch to Draft Editor to Edit)</span>
            }
          </div>
          <p class="admin-subcopy">
            Define roadmap stages, target tracks, required lessons, skills, and prerequisite milestones.
          </p>
        </div>

        <button
          type="button"
          class="primary-btn"
          [disabled]="!canEditMilestones()"
          (click)="openNewMilestone()"
        >
          + Add Milestone
        </button>
      </div>

      @if (visibleMilestones().length) {
        <div class="admin-cms-milestone-list">
          @for (ms of visibleMilestones(); track ms.id; let idx = $index; let last = $last) {
            <article class="admin-milestone-row-card" [class.is-archived]="ms.isArchived">
              <div class="admin-milestone-row-main">
                <div class="admin-curriculum-lesson-top">
                  <span class="admin-builder-order-pill is-subtle tabular">{{ idx + 1 }}</span>
                  <strong dir="auto">{{ ms.stage }} · {{ ms.title }}</strong>
                  <code>{{ ms.id }}</code>
                  <span class="admin-badge">Track: {{ trackNameById(ms.target) }}</span>
                  @if (ms.secondaryTarget) {
                    <span class="admin-badge">+ {{ trackNameById(ms.secondaryTarget) }}</span>
                  }
                  @if (ms.isArchived) {
                    <span class="admin-badge is-danger">Archived</span>
                  }
                </div>
                <p class="admin-curriculum-lesson-desc" dir="auto">
                  {{ ms.description || 'No description provided.' }}
                </p>
                <div class="admin-curriculum-lesson-meta tabular">
                  <span>{{ ms.required.length }} required lessons</span>
                  <span>{{ ms.recommended.length }} recommended</span>
                  <span>{{ ms.prerequisites.length }} prerequisites</span>
                  <span>{{ ms.skills.length }} skills</span>
                </div>
              </div>

              @if (canEditMilestones()) {
                <div class="admin-row-actions">
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="working() || busy() || idx === 0"
                    (click)="reorderRequested.emit({ index: idx, delta: -1 })"
                    title="Move milestone up"
                    aria-label="Move milestone up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    [disabled]="working() || busy() || last"
                    (click)="reorderRequested.emit({ index: idx, delta: 1 })"
                    title="Move milestone down"
                    aria-label="Move milestone down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="secondary-btn"
                    [disabled]="working() || busy()"
                    (click)="openEditMilestone(ms)"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn"
                    [class.admin-warn-btn]="!ms.isArchived"
                    [disabled]="working() || busy()"
                    (click)="toggleArchive(ms)"
                  >
                    {{ ms.isArchived ? 'Restore' : 'Archive' }}
                  </button>
                  <button
                    type="button"
                    class="step-mini-btn admin-danger-btn"
                    [disabled]="working() || busy()"
                    (click)="deleteOrFallbackArchive(ms)"
                    title="Delete milestone"
                  >
                    Delete
                  </button>
                </div>
              }
            </article>
          }
        </div>
      } @else {
        <div class="empty-state admin-builder-empty">
          <p>No roadmap milestones found in this workspace yet.</p>
          @if (canEditMilestones()) {
            <button type="button" class="primary-btn" (click)="openNewMilestone()">
              + Add First Milestone
            </button>
          }
        </div>
      }
    </section>

    @if (editorDraft(); as draft) {
      <div class="admin-preview-backdrop" role="presentation" (click)="onBackdropClick($event)">
        <section
          class="admin-preview-modal admin-cms-modal is-wide"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="draft.mode === 'create' ? 'Add Milestone' : 'Edit Milestone'"
          (click)="$event.stopPropagation()"
        >
          <header class="admin-preview-header">
            <div class="admin-preview-heading">
              <div class="admin-preview-kicker-row">
                <span class="eyebrow">Roadmap Timeline CMS</span>
                <span class="admin-badge is-ok">Selector Validation Active</span>
              </div>
              <h2 dir="auto">
                {{ draft.mode === 'create' ? 'Add Roadmap Milestone' : 'Edit Milestone: ' + (draft.title || draft.milestoneId) }}
              </h2>
              <p class="admin-builder-id-hint">
                System ID:
                <code>{{ draft.milestoneId || previewMilestoneId() }}</code>
                <span>· {{ draft.milestoneId ? 'Immutable progress/timeline identifier' : 'Generated automatically when saved' }}</span>
              </p>
            </div>
            <button type="button" class="icon-btn" (click)="closeEditor()" aria-label="Close">✕</button>
          </header>

          <div class="admin-builder-body">
            @if (liveErrors().length && showValidationSummary()) {
              <div class="auth-error admin-builder-alert" role="alert">
                <strong>Please fix the following before saving:</strong>
                <ul>
                  @for (err of liveErrors(); track $index) {
                    <li>{{ err }}</li>
                  }
                </ul>
              </div>
            }

            @if (serverErrors().length) {
              <div class="auth-error admin-builder-alert" role="alert">
                <strong>Server Validation Notice:</strong>
                <ul>
                  @for (err of serverErrors(); track $index) {
                    <li>{{ err }}</li>
                  }
                </ul>
              </div>
            }

            <div class="admin-cms-form-grid">
              <label class="field-group">
                <span>Stage Label <strong class="admin-required-mark">*</strong></span>
                <input
                  type="text"
                  dir="auto"
                  [value]="draft.stage"
                  (input)="updateField('stage', $any($event.target).value)"
                  placeholder="e.g. Stage 7"
                />
              </label>

              <label class="field-group">
                <span>Milestone Title <strong class="admin-required-mark">*</strong></span>
                <input
                  type="text"
                  dir="auto"
                  [value]="draft.title"
                  (input)="updateField('title', $any($event.target).value)"
                  placeholder="e.g. React & Full-Stack Foundations"
                />
              </label>

              <label class="field-group">
                <span>Primary Target Track <strong class="admin-required-mark">*</strong></span>
                <select
                  [value]="draft.target"
                  (change)="updateTargetTrack($any($event.target).value)"
                >
                  <option value="">Select primary track...</option>
                  @for (tr of availableTracks(); track tr.trackId) {
                    <option [value]="tr.trackId">{{ tr.trackName }} ({{ tr.totalLessons }} lessons)</option>
                  }
                </select>
              </label>

              <label class="field-group">
                <span>Secondary Target Track (optional)</span>
                <select
                  [value]="draft.secondaryTarget"
                  (change)="updateField('secondaryTarget', $any($event.target).value)"
                >
                  <option value="">None</option>
                  @for (tr of secondaryTrackOptions(); track tr.trackId) {
                    <option [value]="tr.trackId">{{ tr.trackName }}</option>
                  }
                </select>
              </label>
            </div>

            <div class="admin-cms-form-grid">
              <label class="field-group">
                <span>Next Milestone / Stage Guidance</span>
                <select
                  [value]="isKnownMilestoneId(draft.next) ? draft.next : '__custom__'"
                  (change)="selectNextStage($any($event.target).value)"
                >
                  <option value="">None / Final Stage</option>
                  @for (opt of otherMilestoneOptions(); track opt.id) {
                    <option [value]="opt.id">{{ opt.stage }} — {{ opt.title }}</option>
                  }
                  <option value="__custom__">Custom Next Step Text...</option>
                </select>
              </label>

              @if (!isKnownMilestoneId(draft.next) && draft.next !== '') {
                <label class="field-group">
                  <span>Custom Next Stage Note</span>
                  <input
                    type="text"
                    dir="auto"
                    [value]="draft.next"
                    (input)="updateField('next', $any($event.target).value)"
                    placeholder="e.g. Build your capstone project"
                  />
                </label>
              } @else {
                <label class="field-group">
                  <span>Milestone Description</span>
                  <input
                    type="text"
                    dir="auto"
                    [value]="draft.description"
                    (input)="updateField('description', $any($event.target).value)"
                    placeholder="Clear summary shown in the student roadmap timeline"
                  />
                </label>
              }
            </div>

            @if (!isKnownMilestoneId(draft.next) && draft.next !== '') {
              <label class="field-group">
                <span>Milestone Description</span>
                <textarea
                  rows="2"
                  dir="auto"
                  [value]="draft.description"
                  (input)="updateField('description', $any($event.target).value)"
                  placeholder="Clear summary shown in the student roadmap timeline"
                ></textarea>
              </label>
            }

            <div class="admin-cms-subpanel">
              <div class="admin-panel-head">
                <div>
                  <h4>Required Lessons ({{ draft.required.length }})</h4>
                  <p class="admin-subcopy">Students must complete these lessons to unlock/complete this milestone.</p>
                </div>
              </div>
              @if (draft.required.length) {
                <div class="admin-chip-list">
                  @for (reqId of draft.required; track reqId) {
                    <span class="admin-chip">
                      <span>{{ lessonDisplayLabel(reqId) }}</span>
                      <button
                        type="button"
                        class="admin-chip-remove"
                        (click)="removeListItem('required', reqId)"
                        aria-label="Remove required lesson"
                      >
                        ×
                      </button>
                    </span>
                  }
                </div>
              }
              <div class="admin-selector-box">
                <label class="field-group admin-field-sm">
                  <span>Filter Required Lessons</span>
                  <input
                    type="search"
                    [value]="requiredSearch()"
                    (input)="requiredSearch.set($any($event.target).value)"
                    placeholder="Search lessons across tracks to add as required..."
                    aria-label="Search required lessons"
                  />
                </label>
                <div class="admin-selector-options">
                  @for (opt of filteredRequiredOptions(); track opt.id) {
                    <button
                      type="button"
                      class="admin-selector-opt"
                      (click)="addListItem('required', opt.id)"
                    >
                      <span>+ {{ opt.title }}</span>
                      <small>{{ opt.trackName }} · {{ opt.levelName }}</small>
                    </button>
                  } @empty {
                    <span class="admin-subcopy">No matching unselected lessons.</span>
                  }
                </div>
              </div>
            </div>

            <div class="admin-cms-subpanel">
              <div class="admin-panel-head">
                <div>
                  <h4>Recommended Lessons ({{ draft.recommended.length }})</h4>
                  <p class="admin-subcopy">Optional extra lessons highlighted for deeper mastery.</p>
                </div>
              </div>
              @if (draft.recommended.length) {
                <div class="admin-chip-list">
                  @for (recId of draft.recommended; track recId) {
                    <span class="admin-chip">
                      <span>{{ lessonDisplayLabel(recId) }}</span>
                      <button
                        type="button"
                        class="admin-chip-remove"
                        (click)="removeListItem('recommended', recId)"
                        aria-label="Remove recommended lesson"
                      >
                        ×
                      </button>
                    </span>
                  }
                </div>
              }
              <div class="admin-selector-box">
                <label class="field-group admin-field-sm">
                  <span>Filter Recommended Lessons</span>
                  <input
                    type="search"
                    [value]="recommendedSearch()"
                    (input)="recommendedSearch.set($any($event.target).value)"
                    placeholder="Search lessons to recommend..."
                    aria-label="Search recommended lessons"
                  />
                </label>
                <div class="admin-selector-options">
                  @for (opt of filteredRecommendedOptions(); track opt.id) {
                    <button
                      type="button"
                      class="admin-selector-opt"
                      (click)="addListItem('recommended', opt.id)"
                    >
                      <span>+ {{ opt.title }}</span>
                      <small>{{ opt.trackName }} · {{ opt.levelName }}</small>
                    </button>
                  } @empty {
                    <span class="admin-subcopy">No matching unselected lessons.</span>
                  }
                </div>
              </div>
            </div>

            <div class="admin-cms-subpanel">
              <div class="admin-panel-head">
                <div>
                  <h4>Prerequisites ({{ draft.prerequisites.length }})</h4>
                  <p class="admin-subcopy">
                    Pick prior milestones or lessons. Circular loops (e.g. A → B → A) are automatically prevented.
                  </p>
                </div>
              </div>

              @if (cycleWarning(); as cycleMsg) {
                <div class="auth-error" role="alert">{{ cycleMsg }}</div>
              }

              @if (draft.prerequisites.length) {
                <div class="admin-chip-list">
                  @for (prereq of draft.prerequisites; track prereq) {
                    <span class="admin-chip">
                      <span>{{ prerequisiteDisplayLabel(prereq) }}</span>
                      <button
                        type="button"
                        class="admin-chip-remove"
                        (click)="removeListItem('prerequisites', prereq)"
                        aria-label="Remove prerequisite"
                      >
                        ×
                      </button>
                    </span>
                  }
                </div>
              }

              <div class="admin-cms-form-grid">
                <div class="admin-selector-box">
                  <span class="admin-sublabel">Add Prerequisite Milestone</span>
                  <div class="admin-selector-options">
                    @for (msOpt of selectablePrerequisiteMilestones(); track msOpt.id) {
                      <button
                        type="button"
                        class="admin-selector-opt"
                        (click)="addListItem('prerequisites', msOpt.id)"
                      >
                        <span>+ {{ msOpt.stage }} · {{ msOpt.title }}</span>
                        <small>{{ msOpt.id }}</small>
                      </button>
                    } @empty {
                      <span class="admin-subcopy">No other milestones available to add.</span>
                    }
                  </div>
                </div>

                <div class="admin-selector-box">
                  <label class="field-group admin-field-sm">
                    <span>Or Add Prerequisite Lesson</span>
                    <input
                      type="search"
                      [value]="prereqLessonSearch()"
                      (input)="prereqLessonSearch.set($any($event.target).value)"
                      placeholder="Filter lessons..."
                      aria-label="Search prerequisite lessons"
                    />
                  </label>
                  <div class="admin-selector-options">
                    @for (opt of filteredPrereqLessonOptions(); track opt.id) {
                      <button
                        type="button"
                        class="admin-selector-opt"
                        (click)="addListItem('prerequisites', opt.id)"
                      >
                        <span>+ {{ opt.title }}</span>
                        <small>{{ opt.trackName }}</small>
                      </button>
                    } @empty {
                      <span class="admin-subcopy">No matching lessons.</span>
                    }
                  </div>
                </div>
              </div>
            </div>

            <div class="admin-cms-form-grid">
              <div class="admin-cms-subpanel">
                <div class="admin-panel-head">
                  <h4>Key Skills ({{ draft.skills.length }})</h4>
                </div>
                @if (draft.skills.length) {
                  <div class="admin-chip-list">
                    @for (sk of draft.skills; track $index; let skIdx = $index) {
                      <span class="admin-chip">
                        <span>{{ sk }}</span>
                        <button
                          type="button"
                          class="admin-chip-remove"
                          (click)="removeSkill(skIdx)"
                          aria-label="Remove skill"
                        >
                          ×
                        </button>
                      </span>
                    }
                  </div>
                }
                <div class="admin-cms-inline-row">
                  <input
                    #skillInput
                    type="text"
                    dir="auto"
                    placeholder="Add skill and press Enter..."
                    (keydown.enter)="$event.preventDefault(); addSkill(skillInput)"
                  />
                  <button type="button" class="step-mini-btn" (click)="addSkill(skillInput)">
                    + Add Skill
                  </button>
                </div>
              </div>

              <div class="admin-cms-subpanel">
                <div class="admin-panel-head">
                  <h4>Parallel Learning Items ({{ draft.parallel.length }})</h4>
                  <button type="button" class="step-mini-btn" (click)="addParallelRow()">
                    + Add Item
                  </button>
                </div>
                <div class="admin-cms-rows">
                  @for (par of draft.parallel; track $index; let pIdx = $index) {
                    <div class="admin-cms-inline-row">
                      <input
                        type="text"
                        dir="auto"
                        [value]="par"
                        (input)="updateParallelRow(pIdx, $any($event.target).value)"
                        placeholder="Parallel study track or tip..."
                      />
                      <button
                        type="button"
                        class="step-mini-btn admin-danger-btn"
                        (click)="removeParallelRow(pIdx)"
                      >
                        Remove
                      </button>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>

          <footer class="admin-builder-footer">
            <span class="admin-subcopy">Saved milestones stay in draft until Publish Draft Release.</span>
            <div class="admin-row-actions">
              @if (draft.mode === 'edit' && draft.milestoneId) {
                <button
                  type="button"
                  class="secondary-btn admin-danger-btn"
                  [disabled]="working() || busy()"
                  (click)="deleteCurrentMilestone()"
                >
                  Delete Milestone
                </button>
              }
              <button type="button" class="secondary-btn" [disabled]="working()" (click)="closeEditor()">
                Cancel
              </button>
              <button type="button" class="primary-btn" [disabled]="working() || busy()" (click)="saveMilestone()">
                {{ working() ? 'Saving...' : (draft.mode === 'create' ? 'Create Milestone' : 'Save Changes') }}
              </button>
            </div>
          </footer>
        </section>
      </div>
    }
  `,
})
export class AdminMilestoneManagerComponent {
  private readonly adminApi = inject(AdminApiService);
  private readonly store = inject(TrackerStoreService);

  readonly tracks = input<readonly AdminCurriculumTrack[]>([]);
  readonly milestones = input<readonly MilestoneItem[]>([]);
  readonly isDraftMode = input(false);
  readonly baselineReady = input(false);
  readonly showArchived = input(false);
  readonly busy = input(false);

  readonly mutated = output<void>();
  readonly reorderRequested = output<{ index: number; delta: -1 | 1 }>();

  readonly working = signal(false);
  readonly editorDraft = signal<MilestoneEditorDraft | null>(null);
  readonly showValidationSummary = signal(false);
  readonly serverErrors = signal<string[]>([]);
  readonly requiredSearch = signal('');
  readonly recommendedSearch = signal('');
  readonly prereqLessonSearch = signal('');

  readonly isDraftEditable = computed(() => this.isDraftMode() && this.baselineReady());
  readonly canEditMilestones = computed(() => this.isDraftEditable());

  readonly visibleMilestones = computed(() => {
    const list = this.milestones();
    return this.isDraftMode() && this.showArchived()
      ? list
      : list.filter((m) => !m.isArchived);
  });

  readonly availableTracks = computed(() =>
    this.tracks().filter((t) => !t.isArchived),
  );

  readonly allLessonOptions = computed<SelectableLessonOption[]>(() => {
    const out: SelectableLessonOption[] = [];
    for (const tr of this.tracks()) {
      for (const lvl of tr.levels) {
        for (const les of lvl.lessons) {
          if (les.isArchived) continue;
          out.push({
            id: les.id,
            title: les.title,
            trackId: tr.trackId,
            trackName: tr.shortName || tr.trackName,
            levelName: lvl.name,
            searchText: `${les.id} ${les.title} ${tr.trackName} ${tr.shortName} ${lvl.name}`.toLowerCase(),
          });
        }
      }
    }
    return out;
  });

  readonly previewMilestoneId = computed(() => {
    const d = this.editorDraft();
    if (!d) return '';
    return buildSlugPreview(d.stage || d.title, 'milestone');
  });

  readonly secondaryTrackOptions = computed(() => {
    const primary = this.editorDraft()?.target || '';
    return this.availableTracks().filter((t) => t.trackId !== primary);
  });

  readonly otherMilestoneOptions = computed(() => {
    const selfId = this.editorDraft()?.milestoneId || '';
    return this.milestones().filter((m) => m.id !== selfId && !m.isArchived);
  });

  readonly filteredRequiredOptions = computed(() => {
    const d = this.editorDraft();
    const selected = new Set(d?.required || []);
    const q = this.requiredSearch().trim().toLowerCase();
    return this.allLessonOptions()
      .filter((o) => !selected.has(o.id) && (!q || o.searchText.includes(q)))
      .slice(0, 14);
  });

  readonly filteredRecommendedOptions = computed(() => {
    const d = this.editorDraft();
    const selected = new Set(d?.recommended || []);
    const q = this.recommendedSearch().trim().toLowerCase();
    return this.allLessonOptions()
      .filter((o) => !selected.has(o.id) && (!q || o.searchText.includes(q)))
      .slice(0, 14);
  });

  readonly selectablePrerequisiteMilestones = computed(() => {
    const d = this.editorDraft();
    const selfId = d?.milestoneId || '';
    const selected = new Set(d?.prerequisites || []);
    return this.milestones().filter(
      (m) => m.id !== selfId && !selected.has(m.id) && !m.isArchived,
    );
  });

  readonly filteredPrereqLessonOptions = computed(() => {
    const d = this.editorDraft();
    const selected = new Set(d?.prerequisites || []);
    const q = this.prereqLessonSearch().trim().toLowerCase();
    return this.allLessonOptions()
      .filter((o) => !selected.has(o.id) && (!q || o.searchText.includes(q)))
      .slice(0, 10);
  });

  readonly liveErrors = computed<string[]>(() => {
    const d = this.editorDraft();
    if (!d) return [];
    const validTrackIds = new Set(this.tracks().map((t) => t.trackId));
    const validLessonIds = new Set(this.allLessonOptions().map((l) => l.id));
    for (const tr of this.tracks()) {
      for (const lvl of tr.levels) {
        for (const les of lvl.lessons) {
          validLessonIds.add(les.id);
        }
      }
    }
    return validateMilestoneReferences(
      {
        id: d.milestoneId || this.previewMilestoneId(),
        stage: d.stage,
        title: d.title,
        target: d.target,
        secondaryTarget: d.secondaryTarget,
        required: d.required,
        recommended: d.recommended,
        prerequisites: d.prerequisites,
        next: d.next,
      },
      {
        validTrackIds,
        validLessonIds,
        existingMilestones: this.milestones().map((m) => ({
          id: m.id,
          title: m.title,
          prerequisites: m.prerequisites || [],
        })),
        existingOwnPrerequisites: new Set(d.existingOwnPrerequisites),
        isCreate: d.mode === 'create',
      },
    );
  });

  readonly cycleWarning = computed(() =>
    this.liveErrors().find((err) => err.toLowerCase().includes('circular') || err.toLowerCase().includes('itself')) || '',
  );

  trackNameById(trackId: string): string {
    return this.tracks().find((t) => t.trackId === trackId)?.shortName ||
      this.tracks().find((t) => t.trackId === trackId)?.trackName ||
      trackId;
  }

  lessonDisplayLabel(lessonId: string): string {
    const opt = this.allLessonOptions().find((o) => o.id === lessonId);
    return opt ? `${opt.title} (${opt.trackName})` : lessonId;
  }

  prerequisiteDisplayLabel(prereq: string): string {
    const ms = this.milestones().find((m) => m.id === prereq);
    if (ms) return `${ms.stage}: ${ms.title}`;
    const les = this.allLessonOptions().find((o) => o.id === prereq);
    if (les) return `${les.title} (${les.trackName})`;
    return `Legacy note: ${prereq}`;
  }

  isKnownMilestoneId(id: string): boolean {
    if (!id) return true;
    return this.milestones().some((m) => m.id === id);
  }

  openNewMilestone(): void {
    const firstTrackId = this.availableTracks()[0]?.trackId || '';
    const nextStageNum = this.milestones().length + 1;
    this.requiredSearch.set('');
    this.recommendedSearch.set('');
    this.prereqLessonSearch.set('');
    this.showValidationSummary.set(false);
    this.serverErrors.set([]);
    this.editorDraft.set({
      mode: 'create',
      stage: `Stage ${nextStageNum}`,
      title: '',
      target: firstTrackId,
      secondaryTarget: '',
      next: '',
      description: '',
      required: [],
      recommended: [],
      prerequisites: [],
      existingOwnPrerequisites: [],
      skills: [],
      parallel: [],
    });
  }

  openEditMilestone(ms: MilestoneItem): void {
    this.requiredSearch.set('');
    this.recommendedSearch.set('');
    this.prereqLessonSearch.set('');
    this.showValidationSummary.set(false);
    this.serverErrors.set([]);
    this.editorDraft.set({
      mode: 'edit',
      milestoneId: ms.id,
      stage: ms.stage || '',
      title: ms.title || '',
      target: ms.target || '',
      secondaryTarget: ms.secondaryTarget || '',
      next: ms.next || '',
      description: ms.description || '',
      required: [...(ms.required || [])],
      recommended: [...(ms.recommended || [])],
      prerequisites: [...(ms.prerequisites || [])],
      existingOwnPrerequisites: [...(ms.prerequisites || [])],
      skills: [...(ms.skills || [])],
      parallel: [...(ms.parallel || [])],
    });
  }

  onEscapeKey(): void {
    if (this.store.confirmDialog().open || !this.editorDraft()) return;
    this.closeEditor();
  }

  closeEditor(): void {
    if (this.working()) return;
    this.editorDraft.set(null);
    this.serverErrors.set([]);
    this.showValidationSummary.set(false);
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeEditor();
    }
  }

  updateField(
    field: 'stage' | 'title' | 'secondaryTarget' | 'next' | 'description',
    value: string,
  ): void {
    this.editorDraft.update((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  updateTargetTrack(trackId: string): void {
    this.editorDraft.update((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        target: trackId,
        secondaryTarget: prev.secondaryTarget === trackId ? '' : prev.secondaryTarget,
      };
    });
  }

  selectNextStage(val: string): void {
    if (val === '__custom__') {
      this.editorDraft.update((prev) =>
        prev ? { ...prev, next: this.isKnownMilestoneId(prev.next) ? 'Custom next stage' : prev.next } : prev,
      );
      return;
    }
    this.updateField('next', val);
  }

  addListItem(field: 'required' | 'recommended' | 'prerequisites', value: string): void {
    this.editorDraft.update((prev) => {
      if (!prev) return prev;
      if (prev[field].includes(value)) return prev;
      return { ...prev, [field]: [...prev[field], value] };
    });
  }

  removeListItem(field: 'required' | 'recommended' | 'prerequisites', value: string): void {
    this.editorDraft.update((prev) => {
      if (!prev) return prev;
      return { ...prev, [field]: prev[field].filter((v) => v !== value) };
    });
  }

  addSkill(inputEl: HTMLInputElement): void {
    const raw = (inputEl.value || '').trim();
    inputEl.value = '';
    if (!raw) return;
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    this.editorDraft.update((prev) => {
      if (!prev) return prev;
      const next = [...prev.skills];
      for (const s of parts) {
        if (!next.includes(s)) next.push(s);
      }
      return { ...prev, skills: next };
    });
  }

  removeSkill(index: number): void {
    this.editorDraft.update((prev) =>
      prev ? { ...prev, skills: prev.skills.filter((_, idx) => idx !== index) } : prev,
    );
  }

  addParallelRow(): void {
    this.editorDraft.update((prev) =>
      prev ? { ...prev, parallel: [...prev.parallel, ''] } : prev,
    );
  }

  updateParallelRow(index: number, value: string): void {
    this.editorDraft.update((prev) =>
      prev
        ? { ...prev, parallel: prev.parallel.map((p, idx) => (idx === index ? value : p)) }
        : prev,
    );
  }

  removeParallelRow(index: number): void {
    this.editorDraft.update((prev) =>
      prev ? { ...prev, parallel: prev.parallel.filter((_, idx) => idx !== index) } : prev,
    );
  }

  async saveMilestone(): Promise<void> {
    const d = this.editorDraft();
    if (!d || this.working()) return;

    this.showValidationSummary.set(true);
    this.serverErrors.set([]);
    if (this.liveErrors().length > 0) {
      return;
    }

    const isCreate = d.mode === 'create';
    this.working.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        isCreate ? 'createMilestone' : 'updateMilestone',
        {
          ...(isCreate ? {} : { milestoneId: d.milestoneId }),
          stage: d.stage.trim(),
          title: d.title.trim(),
          target: d.target.trim(),
          secondaryTarget: d.secondaryTarget.trim(),
          next: d.next.trim(),
          description: d.description.trim(),
          required: d.required,
          recommended: d.recommended,
          prerequisites: d.prerequisites,
          skills: d.skills.map((s) => s.trim()).filter(Boolean),
          parallel: d.parallel.map((p) => p.trim()).filter(Boolean),
        },
        isCreate ? 'POST' : 'PATCH',
      );
      this.editorDraft.set(null);
      this.showValidationSummary.set(false);
      this.mutated.emit();
      this.store.showToast(
        isCreate ? 'Milestone created in draft.' : 'Milestone updated in draft.',
        'success',
      );
    } catch (err) {
      if (err instanceof AdminApiError && err.validationErrors?.length) {
        this.serverErrors.set(err.validationErrors);
      } else {
        this.serverErrors.set([
          err instanceof Error ? err.message : 'Failed to save milestone.',
        ]);
      }
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to save milestone.',
        'error',
      );
    } finally {
      this.working.set(false);
    }
  }

  async toggleArchive(ms: MilestoneItem): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        ms.isArchived ? 'restoreMilestone' : 'archiveMilestone',
        { milestoneId: ms.id },
        'PATCH',
      );
      this.mutated.emit();
      this.store.showToast(
        ms.isArchived ? 'Milestone restored in draft.' : 'Milestone archived in draft.',
        'success',
      );
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to update milestone archive state.',
        'error',
      );
    } finally {
      this.working.set(false);
    }
  }

  async deleteCurrentMilestone(): Promise<void> {
    const d = this.editorDraft();
    if (!d || d.mode !== 'edit' || !d.milestoneId) return;
    const ms =
      this.milestones().find((item) => item.id === d.milestoneId) ??
      ({
        id: d.milestoneId,
        stage: d.stage,
        title: d.title,
        description: d.description,
        target: d.target,
        secondaryTarget: d.secondaryTarget,
        next: d.next,
        required: d.required,
        recommended: d.recommended,
        prerequisites: d.prerequisites,
        skills: d.skills,
        parallel: d.parallel,
      } satisfies MilestoneItem);
    await this.deleteOrFallbackArchive(ms, true);
  }

  async deleteOrFallbackArchive(ms: MilestoneItem, closeModalOnSuccess = false): Promise<void> {
    if (this.working()) return;
    const confirmed = await this.store.askConfirm(
      'Delete Draft Milestone?',
      `Permanently remove "${ms.stage}: ${ms.title}" from the draft workspace? If this milestone is already published or referenced as a prerequisite, archiving will be offered instead.`,
      'Delete Milestone',
    );
    if (!confirmed) return;

    this.working.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteMilestone', { milestoneId: ms.id }, 'PATCH');
      if (closeModalOnSuccess) {
        this.editorDraft.set(null);
        this.showValidationSummary.set(false);
      }
      this.mutated.emit();
      this.store.showToast('Unpublished draft milestone deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Milestone Instead?',
          `${err.message} Would you like to archive "${ms.stage}: ${ms.title}" instead?`,
          'Archive Milestone',
        );
        if (archiveOk) {
          await this.adminApi.mutateCurriculum('archiveMilestone', { milestoneId: ms.id }, 'PATCH');
          if (closeModalOnSuccess) {
            this.editorDraft.set(null);
            this.showValidationSummary.set(false);
          }
          this.mutated.emit();
          this.store.showToast('Milestone archived in draft.', 'success');
        }
      } else {
        this.store.showToast(
          err instanceof Error ? err.message : 'Failed to delete milestone.',
          'error',
        );
      }
    } finally {
      this.working.set(false);
    }
  }
}
