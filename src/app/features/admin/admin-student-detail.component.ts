import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { AdminStudentDetail } from '../../core/models/curriculum.models';
import { AdminApiService } from '../../core/services/admin-api.service';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-admin-student-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="admin-shell">
      <header class="admin-topbar">
        <div class="admin-brand">
          <div class="brand-icon" aria-hidden="true">R</div>
          <div>
            <strong>Rabab Tech — Super Admin</strong>
            <nav class="admin-breadcrumb" aria-label="Breadcrumb">
              <a routerLink="/admin" [queryParams]="{ tab: 'overview' }">Control Center</a>
              <span aria-hidden="true">/</span>
              <a routerLink="/admin" [queryParams]="{ tab: 'students' }">Students</a>
              <span aria-hidden="true">/</span>
              <span>{{ student()?.fullName || student()?.email || 'Student Details' }}</span>
            </nav>
          </div>
        </div>

        <div class="admin-topbar-actions">
          <a routerLink="/admin" [queryParams]="{ tab: 'students' }" class="secondary-btn">
            ← Back to Students
          </a>
          <a routerLink="/dashboard" class="secondary-btn">Student Workspace</a>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle theme"
            title="Toggle theme"
          >
            ◐
          </button>
          <button type="button" class="secondary-btn" (click)="signOut()">Sign Out</button>
        </div>
      </header>

      <main class="admin-main">
        @if (loading() && !student()) {
          <section class="admin-section" aria-label="Loading student details">
            <div class="admin-panel admin-skeleton-panel">
              <div class="admin-skeleton-row">
                <div class="admin-skeleton-avatar"></div>
                <div class="admin-skeleton-lines">
                  <div class="admin-skeleton-bar is-lg"></div>
                  <div class="admin-skeleton-bar is-md"></div>
                </div>
              </div>
              <div class="admin-skeleton-bar is-full"></div>
              <div class="admin-skeleton-bar is-full"></div>
            </div>
          </section>
        } @else if (error(); as err) {
          <section class="admin-section" aria-label="Student load error">
            <div class="auth-error" role="alert">{{ err }}</div>
            <div class="admin-row-actions">
              <button type="button" class="primary-btn" (click)="reload()">↻ Retry</button>
              <a routerLink="/admin" [queryParams]="{ tab: 'students' }" class="secondary-btn">
                ← Return to Student List
              </a>
            </div>
          </section>
        } @else if (student(); as st) {
          <section class="admin-section" aria-label="Student Profile and Learning Details">
            <!-- Identity & Account Controls -->
            <article class="admin-panel admin-student-hero">
              <div class="admin-student-hero-top">
                <div class="admin-student-identity">
                  <div class="admin-avatar-lg" aria-hidden="true">
                    @if (displayedAvatarUrl(); as avatarUrl) {
                      <img
                        [src]="avatarUrl"
                        [alt]="st.fullName || st.email"
                        referrerpolicy="no-referrer"
                        (error)="markAvatarBroken(avatarUrl)"
                      />
                    } @else {
                      <span>{{ getInitials(st.fullName, st.email) }}</span>
                    }
                  </div>

                  <div class="admin-student-identity-copy">
                    <div class="admin-student-title-row">
                      <h1 dir="auto">{{ st.fullName || 'Unnamed Student' }}</h1>
                      <span
                        class="admin-badge"
                        [class.is-danger]="st.suspended"
                        [class.is-ok]="!st.suspended && st.emailConfirmed"
                      >
                        {{
                          st.suspended
                            ? 'Suspended'
                            : st.emailConfirmed
                              ? 'Active'
                              : 'Pending Email Confirmation'
                        }}
                      </span>
                    </div>
                    <p class="admin-student-email">{{ st.email }}</p>
                    <p class="admin-student-uid">
                      User ID: <code>{{ st.id }}</code>
                    </p>
                  </div>
                </div>

                <div class="admin-row-actions">
                  <button
                    type="button"
                    class="secondary-btn"
                    [disabled]="loading()"
                    (click)="reload()"
                  >
                    {{ loading() ? 'Refreshing...' : '↻ Refresh' }}
                  </button>
                  <button
                    type="button"
                    [class]="st.suspended ? 'primary-btn' : 'step-mini-btn admin-danger-btn'"
                    [disabled]="updatingStatus()"
                    (click)="toggleSuspend(st)"
                  >
                    {{
                      updatingStatus()
                        ? 'Updating...'
                        : st.suspended
                          ? 'Reactivate Account'
                          : 'Suspend Account'
                    }}
                  </button>
                </div>
              </div>

              <div class="admin-student-facts">
                <div class="admin-fact-item">
                  <span>Registered</span>
                  <strong class="tabular">{{ formatDateTime(st.createdAt) }}</strong>
                </div>
                <div class="admin-fact-item">
                  <span>Last Sign In</span>
                  <strong class="tabular">
                    {{ st.lastSignInAt ? formatDateTime(st.lastSignInAt) : 'Never signed in' }}
                  </strong>
                </div>
                <div class="admin-fact-item">
                  <span>Email Confirmation</span>
                  <strong>{{ st.emailConfirmed ? 'Verified' : 'Unconfirmed' }}</strong>
                </div>
                <div class="admin-fact-item">
                  <span>Last Cloud Sync</span>
                  <strong class="tabular">
                    {{ st.progressUpdatedAt ? formatDateTime(st.progressUpdatedAt) : 'No progress synced yet' }}
                  </strong>
                </div>
                <div class="admin-fact-item">
                  <span>Preferred Theme</span>
                  <strong>{{ st.theme === 'dark' ? 'Dark Mode' : 'Light Mode' }}</strong>
                </div>
              </div>

              <form
                class="admin-student-rename-form"
                [formGroup]="profileEditForm"
                (ngSubmit)="saveStudentName(st.id)"
              >
                <label class="field-group">
                  <span>Student Display Name</span>
                  <div class="custom-two-inline">
                    <input
                      type="text"
                      formControlName="fullName"
                      maxlength="120"
                      placeholder="Student full name"
                    />
                    <button
                      type="submit"
                      class="primary-btn"
                      [disabled]="savingName() || profileEditForm.invalid"
                    >
                      {{ savingName() ? 'Saving...' : 'Save Name' }}
                    </button>
                  </div>
                </label>
              </form>
            </article>

            <!-- Learning Progress Summary KPIs -->
            <div class="stats-grid admin-student-kpis">
              <article class="stat-card">
                <span class="stat-label">Official Lessons</span>
                <strong class="tabular">
                  {{ st.completedLessonsCount }} / {{ totalOfficialLessons() }}
                </strong>
                <span class="stat-note tabular">{{ overallOfficialPct() }}% overall completion</span>
              </article>
              <article class="stat-card">
                <span class="stat-label">Exercises Completed</span>
                <strong class="tabular">{{ st.completedExercisesCount }}</strong>
                <span class="stat-note">Practiced coding problems</span>
              </article>
              <article class="stat-card">
                <span class="stat-label">Resources &amp; Checklists</span>
                <strong class="tabular">{{ st.completedResourcesCount }}</strong>
                <span class="stat-note tabular">
                  {{ st.completedChecklistsCount }} checklist items checked
                </span>
              </article>
              <article class="stat-card">
                <span class="stat-label">Custom Student Content</span>
                <strong class="tabular">{{ st.customRoadmapsCount }}</strong>
                <span class="stat-note tabular">
                  Custom roadmaps · {{ st.customResourcesCount }} custom links
                </span>
              </article>
            </div>

            @if (st.lastStudied; as lastStudied) {
              <div class="auth-notice" role="status">
                <strong>Last Studied Activity:</strong>
                Track <code>{{ lastStudied.subjectId }}</code> · Lesson
                <code>{{ lastStudied.lessonId }}</code> ({{ lastStudied.kind }})
                @if (lastStudied.updatedAt) {
                  · <span class="tabular">{{ formatDateTime(lastStudied.updatedAt) }}</span>
                }
              </div>
            }

            <!-- Available Learning Tracks Progress -->
            <article class="admin-panel">
              <div class="admin-panel-head">
                <div>
                  <h3>Available Learning Tracks &amp; Progress</h3>
                  <p class="admin-subcopy">
                    Completion across the {{ st.trackProgress.length }} official learning tracks and level milestones.
                  </p>
                </div>
              </div>

              <div class="admin-tracks-grid">
                @for (track of st.trackProgress; track track.trackId) {
                  <section class="admin-track-card" [style.--track-color]="track.accentColor">
                    <div class="admin-track-card-head">
                      <div class="admin-track-title">
                        <div class="path-icon tabular" [style.--track-color]="track.accentColor">
                          {{ track.icon }}
                        </div>
                        <div>
                          <h4>{{ track.trackName }}</h4>
                          <span>{{ track.totalLevels }} levels · {{ track.totalLessons }} lessons</span>
                        </div>
                      </div>
                      <div class="admin-track-score">
                        <strong class="tabular">{{ track.completionPct }}%</strong>
                        <small class="tabular">
                          {{ track.completedLessons }} / {{ track.totalLessons }}
                        </small>
                      </div>
                    </div>

                    <div class="progress-track" aria-hidden="true">
                      <div class="progress-fill" [style.width.%]="track.completionPct"></div>
                    </div>

                    @if (track.hasCustomRoadmap) {
                      <div class="admin-track-custom-flag">
                        Includes student custom roadmap for this track
                      </div>
                    }

                    <div class="admin-track-levels">
                      @for (lvl of track.levels; track lvl.id) {
                        <div class="admin-track-level-row">
                          <span class="admin-track-level-name">{{ lvl.name }}</span>
                          <span class="tabular admin-track-level-stat">
                            {{ lvl.completedLessons }}/{{ lvl.totalLessons }} ({{ lvl.completionPct }}%)
                          </span>
                        </div>
                      }
                    </div>
                  </section>
                }
              </div>
            </article>

            <!-- Custom Roadmaps & Custom Resources -->
            <div class="admin-two-col">
              <article class="admin-panel">
                <div class="admin-panel-head">
                  <div>
                    <h3>Custom Roadmaps ({{ st.customRoadmaps.length }})</h3>
                    <p class="admin-subcopy">
                      Personal tracks and track-level custom roadmaps built by this student.
                    </p>
                  </div>
                </div>

                @if (!st.customRoadmapsTableReady) {
                  <div class="auth-notice" dir="auto">
                    <code>public.custom_roadmaps</code> is not created yet (Migration 001 pending).
                  </div>
                } @else if (st.customRoadmaps.length) {
                  <div class="admin-sub-list">
                    @for (rm of st.customRoadmaps; track rm.id) {
                      <div class="admin-detail-list-card">
                        <div class="admin-detail-list-head">
                          <div>
                            <strong dir="auto">{{ rm.title }}</strong>
                            <span>
                              {{
                                rm.kind === 'custom_track'
                                  ? 'Standalone Custom Track'
                                  : 'Custom Roadmap for ' + (rm.subjectId || 'Official Track')
                              }}
                            </span>
                          </div>
                          <span class="tabular admin-badge is-ok">
                            {{ rm.completedLessonsCount }}/{{ rm.lessonsCount }} lessons
                          </span>
                        </div>

                        @if (rm.description) {
                          <p class="admin-detail-list-desc" dir="auto">{{ rm.description }}</p>
                        }

                        <div class="admin-detail-list-meta">
                          <span class="tabular">{{ rm.levelsCount }} levels</span>
                          @if (rm.updatedAt) {
                            <span class="tabular">Updated {{ formatDate(rm.updatedAt) }}</span>
                          }
                          @if (safeExternalUrl(rm.roadmapUrl); as safeHref) {
                            <a [href]="safeHref" target="_blank" rel="noopener noreferrer">
                              Open Roadmap Link ↗
                            </a>
                          }
                        </div>
                      </div>
                    }
                  </div>
                } @else {
                  <div class="empty-state">This student has not created any custom roadmaps yet.</div>
                }
              </article>

              <article class="admin-panel">
                <div class="admin-panel-head">
                  <div>
                    <h3>Custom Learning Resources ({{ st.customResources.length }})</h3>
                    <p class="admin-subcopy">
                      Personal study links added by this student inside lesson cards.
                    </p>
                  </div>
                </div>

                @if (st.customResources.length) {
                  <div class="admin-sub-list">
                    @for (resItem of st.customResources; track resItem.id) {
                      <div class="admin-detail-list-card">
                        <div class="admin-detail-list-head">
                          <div>
                            @if (safeExternalUrl(resItem.url); as safeUrl) {
                              <a
                                [href]="safeUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="admin-resource-link"
                                dir="auto"
                              >
                                {{ resItem.name }} ↗
                              </a>
                            } @else {
                              <strong dir="auto">{{ resItem.name }}</strong>
                            }
                            <span>
                              Lesson <code>{{ resItem.lessonId }}</code> · {{ resItem.type }} ·
                              {{ resItem.language }}
                            </span>
                          </div>
                          @if (resItem.createdAt) {
                            <small class="tabular">{{ formatDate(resItem.createdAt) }}</small>
                          }
                        </div>
                        @if (resItem.description) {
                          <p class="admin-detail-list-desc" dir="auto">{{ resItem.description }}</p>
                        }
                      </div>
                    }
                  </div>
                } @else {
                  <div class="empty-state">This student has not added any custom resources yet.</div>
                }
              </article>
            </div>
          </section>
        }
      </main>
    </div>
  `,
})
export class AdminStudentDetailComponent implements OnInit {
  readonly store = inject(TrackerStoreService);
  private readonly adminApi = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly studentId = signal('');
  readonly student = signal<AdminStudentDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly savingName = signal(false);
  readonly updatingStatus = signal(false);
  private readonly brokenAvatarUrls = signal<Set<string>>(new Set());

  readonly profileEditForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)],
    }),
  });

  readonly totalOfficialLessons = computed(() => this.store.totalLessonsCount());

  readonly overallOfficialPct = computed(() => {
    const st = this.student();
    const total = this.totalOfficialLessons();
    if (!st || !total) return 0;
    return Math.min(100, Math.round((st.completedLessonsCount / total) * 100));
  });

  readonly displayedAvatarUrl = computed(() => {
    const raw = this.student()?.avatarUrl?.trim() || null;
    if (!raw || this.brokenAvatarUrls().has(raw)) return null;
    return raw;
  });

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = (params.get('id') || '').trim();
        this.studentId.set(id);
        if (id) {
          void this.loadStudent(id);
        } else {
          this.error.set('Missing student identifier.');
        }
      });
  }

  reload(): void {
    const id = this.studentId();
    if (id) {
      void this.loadStudent(id);
    }
  }

  async loadStudent(userId: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const detail = await this.adminApi.fetchStudentDetail(userId);
      this.student.set(detail);
      this.profileEditForm.setValue({ fullName: detail.fullName || '' });
      this.profileEditForm.markAsPristine();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Unable to load student details.');
    } finally {
      this.loading.set(false);
    }
  }

  async saveStudentName(userId: string): Promise<void> {
    this.profileEditForm.markAllAsTouched();
    if (this.profileEditForm.invalid) return;

    const fullName = this.profileEditForm.controls.fullName.value.trim();
    if (fullName.length < 2) return;

    this.savingName.set(true);
    try {
      const res = await this.adminApi.updateStudentAccount(userId, 'updateProfile', fullName);
      this.store.showToast(
        res.auditLogged === false
          ? 'Student profile updated, but the audit log could not be recorded.'
          : 'Student profile updated.',
        res.auditLogged === false ? 'default' : 'success',
      );
      await this.loadStudent(userId);
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to update student name.',
        'error',
      );
    } finally {
      this.savingName.set(false);
    }
  }

  async toggleSuspend(student: AdminStudentDetail): Promise<void> {
    const action = student.suspended ? 'activate' : 'suspend';
    const confirmed = await this.store.askConfirm(
      student.suspended ? 'Reactivate Student Account' : 'Suspend Student Account',
      student.suspended
        ? `Restore access for ${student.email}?`
        : `Suspend ${student.email}? They will be blocked from signing in until reactivated.`,
      student.suspended ? 'Reactivate' : 'Suspend Account',
    );
    if (!confirmed) return;

    this.updatingStatus.set(true);
    try {
      const res = await this.adminApi.updateStudentAccount(student.id, action);
      const baseMsg = student.suspended ? 'Student account reactivated.' : 'Student account suspended.';
      this.store.showToast(
        res.auditLogged === false
          ? `${baseMsg} (Audit log could not be recorded.)`
          : baseMsg,
        res.auditLogged === false ? 'default' : 'success',
      );
      await this.loadStudent(student.id);
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to update account status.',
        'error',
      );
    } finally {
      this.updatingStatus.set(false);
    }
  }

  markAvatarBroken(url: string): void {
    this.brokenAvatarUrls.update((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  getInitials(fullName: string, email: string): string {
    const cleanName = fullName.trim();
    if (cleanName) {
      const parts = cleanName.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      }
      return cleanName.slice(0, 2).toUpperCase();
    }
    const local = email.split('@')[0] || 'ST';
    return local.slice(0, 2).toUpperCase();
  }

  safeExternalUrl(raw?: string | null): string | null {
    const val = (raw || '').trim();
    if (!val) return null;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  async signOut(): Promise<void> {
    await this.store.supabase.signOut();
    this.store.showToast('Signed out from Super Admin session.');
    await this.router.navigateByUrl('/admin/login');
  }

  formatDate(raw: string): string {
    if (!raw) return '—';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  formatDateTime(raw: string): string {
    if (!raw) return '—';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return '—';
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
