import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  RESOURCE_CATEGORY_ORDER,
  type AdminAuditLogItem,
  type AdminCurriculumDifficultyFilter,
  type AdminCurriculumLesson,
  type AdminCurriculumLevel,
  type AdminCurriculumPreviewFilter,
  type AdminCurriculumResponse,
  type AdminCurriculumTrack,
  type AdminInfrastructureDiagnostics,
  type AdminOverviewStats,
  type AdminPlatformSettingItem,
  type AdminStudentDetail,
  type AdminStudentSummary,
  type AnnouncementBannerConfig,
  type ChecklistItem,
  type ExerciseItem,
  type GuestPreviewModeConfig,
  type MaintenanceModeConfig,
  type MilestoneItem,
  type PlatformSettingKey,
  type ResourceCategory,
  type ResourceItem,
} from '../../core/models/curriculum.models';
import { AdminApiError, AdminApiService } from '../../core/services/admin-api.service';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { AdminMilestoneManagerComponent } from './admin-milestone-manager.component';
import { AdminTrackBuilderComponent } from './admin-track-builder.component';
import {
  createEmptyTrackBuilder,
  hydrateTrackBuilderFromTrack,
  type DraftTrackBuilderState,
} from './curriculum-builder.utils';
import { LessonPreviewComponent } from './lesson-preview.component';

type AdminTab = 'overview' | 'students' | 'curriculum' | 'security';

export function buildCompleteSiblingReorder(
  fullIds: readonly string[],
  visibleIds: readonly string[],
  visibleIndex: number,
  delta: -1 | 1,
): string[] | null {
  const nextVisibleIndex = visibleIndex + delta;
  if (visibleIndex < 0 || nextVisibleIndex < 0 || nextVisibleIndex >= visibleIds.length) {
    return null;
  }
  const fromId = visibleIds[visibleIndex];
  const toId = visibleIds[nextVisibleIndex];
  if (!fromId || !toId || fromId === toId) {
    return null;
  }
  const result = [...fullIds];
  const fromFullIdx = result.indexOf(fromId);
  const toFullIdx = result.indexOf(toId);
  if (fromFullIdx === -1 || toFullIdx === -1) {
    return null;
  }
  result[fromFullIdx] = toId;
  result[toFullIdx] = fromId;
  return result;
}

function isValidOptionalHttpUrl(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LessonPreviewComponent,
    AdminTrackBuilderComponent,
    AdminMilestoneManagerComponent,
  ],
  template: `
    <div class="admin-shell">
      <header class="admin-topbar">
        <div class="admin-brand">
          <div class="brand-icon" aria-hidden="true">R</div>
          <div>
            <strong>Rabab Tech — Super Admin</strong>
            <span>Platform Control Center</span>
          </div>
        </div>

        <nav class="admin-tabs" aria-label="Admin sections">
          <button
            type="button"
            class="admin-tab-btn"
            [class.active]="activeTab() === 'overview'"
            (click)="activeTab.set('overview')"
          >
            Overview
          </button>
          <button
            type="button"
            class="admin-tab-btn"
            [class.active]="activeTab() === 'students'"
            (click)="selectStudentsTab()"
          >
            Students
          </button>
          <button
            type="button"
            class="admin-tab-btn"
            [class.active]="activeTab() === 'curriculum'"
            (click)="selectCurriculumTab()"
          >
            Curriculum &amp; Access
          </button>
          <button
            type="button"
            class="admin-tab-btn"
            [class.active]="activeTab() === 'security'"
            (click)="selectSecurityTab()"
          >
            Security &amp; Setup
          </button>
        </nav>

        <div class="admin-topbar-actions">
          <span class="admin-owner-pill" title="Verified Super Admin">
            {{ store.supabase.user()?.email }}
          </span>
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
        @if (activeTab() === 'overview') {
          <section class="admin-section" aria-label="Platform Overview">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Real-Time Database Metrics</p>
                <h2>Platform Overview</h2>
              </div>
              <button
                type="button"
                class="secondary-btn"
                [disabled]="loadingOverview()"
                (click)="loadOverview()"
              >
                {{ loadingOverview() ? 'Refreshing...' : '↻ Refresh Stats' }}
              </button>
            </div>

            @if (overviewError(); as err) {
              <div class="auth-error" role="alert">{{ err }}</div>
            }

            @if (loadingOverview() && !overview()) {
              <div class="empty-state">Loading verified platform analytics...</div>
            } @else if (overview(); as stats) {
              @if (!stats.customRoadmapsTableReady) {
                <div class="auth-notice" role="status" dir="auto">
                  <strong>Migration 001 Pending:</strong> الجدول <code>public.custom_roadmaps</code> لسه متنفذش في قاعدة البيانات الحية — باقي الإحصائيات شغالة بشكل طبيعي، وبعد تشغيل ملف <code>001_custom_roadmaps.sql</code> هيظهر عداد خرائط الطلاب تلقائياً.
                </div>
              }

              <div class="stats-grid">
                <article class="stat-card">
                  <span class="stat-label">Registered Students</span>
                  <strong class="tabular">{{ stats.totalStudents }}</strong>
                  <span class="stat-note">
                    {{ stats.confirmedStudents }} email confirmed · {{ stats.suspendedStudents }} suspended
                  </span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Active (Last 7 Days)</span>
                  <strong class="tabular">{{ stats.activeStudents7d }}</strong>
                  <span class="stat-note">{{ stats.newRegistrations7d }} new signups in 7d</span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Lessons Completed</span>
                  <strong class="tabular">{{ stats.totalCompletedLessons }}</strong>
                  <span class="stat-note">
                    {{ stats.totalCompletedExercises }} exercises · {{ stats.totalCompletedResources }} resources
                  </span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Student Creations</span>
                  <strong class="tabular">{{ stats.totalCustomRoadmaps }}</strong>
                  <span class="stat-note">
                    Custom roadmaps · {{ stats.totalCustomResources }} custom links
                  </span>
                </article>
              </div>

              <div class="admin-two-col">
                <section class="admin-panel">
                  <h3>Track Engagement</h3>
                  <div class="admin-engagement-list">
                    @for (item of stats.trackEngagement; track item.trackId) {
                      <div class="admin-engagement-row">
                        <div class="path-progress">
                          <span>{{ item.trackName }} ({{ item.totalLessons }} lessons)</span>
                          <strong class="tabular">
                            {{ item.averagePct }}% avg ({{ item.totalCompletions }} completions)
                          </strong>
                        </div>
                        <div class="progress-track" aria-hidden="true">
                          <div class="progress-fill" [style.width.%]="item.averagePct"></div>
                        </div>
                      </div>
                    }
                  </div>
                </section>

                <section class="admin-panel">
                  <h3>Recent Student Registrations</h3>
                  @if (stats.recentRegistrations.length) {
                    <div class="admin-recent-list">
                      @for (reg of stats.recentRegistrations; track reg.id) {
                        <a [routerLink]="['/admin/students', reg.id]" class="admin-recent-item admin-recent-link">
                          <div>
                            <strong>{{ reg.fullName || 'Unnamed Student' }}</strong>
                            <span>{{ reg.email }}</span>
                          </div>
                          <div class="admin-recent-meta">
                            <span
                              class="admin-badge"
                              [class.is-danger]="reg.suspended"
                              [class.is-ok]="!reg.suspended && reg.confirmed"
                            >
                              {{ reg.suspended ? 'Suspended' : reg.confirmed ? 'Active' : 'Pending Email' }}
                            </span>
                            <small class="tabular">{{ formatDate(reg.createdAt) }}</small>
                          </div>
                        </a>
                      }
                    </div>
                  } @else {
                    <div class="empty-state">No students registered yet.</div>
                  }
                </section>
              </div>
            }
          </section>
        } @else if (activeTab() === 'students') {
          <section class="admin-section" aria-label="Student Management">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Server-Authorized Directory</p>
                <h2>Student Management</h2>
              </div>
              <button
                type="button"
                class="secondary-btn"
                [disabled]="loadingStudents()"
                (click)="loadStudents(studentPage())"
              >
                {{ loadingStudents() ? 'Loading...' : '↻ Refresh List' }}
              </button>
            </div>

            <div class="admin-status-chips" role="group" aria-label="Filter students by status">
              <button
                type="button"
                class="admin-status-chip"
                [class.active]="studentStatusFilter() === 'all'"
                (click)="setStudentStatusFilter('all')"
              >
                <span>All</span>
                <strong class="tabular">{{ studentStatusCounts().all }}</strong>
              </button>
              <button
                type="button"
                class="admin-status-chip"
                [class.active]="studentStatusFilter() === 'active'"
                (click)="setStudentStatusFilter('active')"
              >
                <span>Active</span>
                <strong class="tabular">{{ studentStatusCounts().active }}</strong>
              </button>
              <button
                type="button"
                class="admin-status-chip"
                [class.active]="studentStatusFilter() === 'unconfirmed'"
                (click)="setStudentStatusFilter('unconfirmed')"
              >
                <span>Pending Email</span>
                <strong class="tabular">{{ studentStatusCounts().unconfirmed }}</strong>
              </button>
              <button
                type="button"
                class="admin-status-chip"
                [class.active]="studentStatusFilter() === 'suspended'"
                (click)="setStudentStatusFilter('suspended')"
              >
                <span>Suspended</span>
                <strong class="tabular">{{ studentStatusCounts().suspended }}</strong>
              </button>
            </div>

            <div class="toolbar">
              <input
                type="search"
                [value]="studentSearch()"
                (input)="studentSearch.set($any($event.target).value)"
                (keydown.enter)="loadStudents(1)"
                placeholder="Search by name, email, or user ID..."
                aria-label="Search registered students"
              />
              <select
                [value]="studentStatusFilter()"
                (change)="setStudentStatusFilter($any($event.target).value)"
                aria-label="Filter by account status"
              >
                <option value="all">All Accounts</option>
                <option value="active">Active &amp; Confirmed</option>
                <option value="unconfirmed">Pending Email Confirmation</option>
                <option value="suspended">Suspended</option>
              </select>
              <button type="button" class="primary-btn" (click)="loadStudents(1)">Search</button>
              @if (studentSearch().trim() || studentStatusFilter() !== 'all') {
                <button type="button" class="secondary-btn" (click)="resetStudentFilters()">Clear</button>
              }
            </div>

            @if (studentsError(); as err) {
              <div class="auth-error" role="alert">
                {{ err }}
                <div class="admin-error-retry">
                  <button type="button" class="secondary-btn" (click)="loadStudents(studentPage())">
                    ↻ Retry
                  </button>
                </div>
              </div>
            }

            @if (loadingStudents() && !students().length) {
              <div class="admin-panel admin-skeleton-panel" aria-label="Loading registered students">
                @for (row of [1, 2, 3, 4, 5]; track row) {
                  <div class="admin-skeleton-row">
                    <div class="admin-skeleton-avatar is-sm"></div>
                    <div class="admin-skeleton-lines">
                      <div class="admin-skeleton-bar is-md"></div>
                      <div class="admin-skeleton-bar is-lg"></div>
                    </div>
                  </div>
                }
              </div>
            } @else if (students().length) {
              <div class="admin-students-layout" [class.has-detail]="selectedStudent() !== null">
                <div class="admin-panel admin-table-wrap">
                  <table class="admin-table admin-students-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Status</th>
                        <th>Progress</th>
                        <th>Custom</th>
                        <th>Joined</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (st of students(); track st.id) {
                        <tr [class.is-selected]="selectedStudent()?.id === st.id">
                          <td data-label="Student">
                            <div class="admin-student-identity-cell">
                              <div class="user-avatar" aria-hidden="true">
                                @if (studentAvatarUrl(st.avatarUrl); as avatarUrl) {
                                  <img
                                    [src]="avatarUrl"
                                    [alt]="st.fullName || st.email"
                                    referrerpolicy="no-referrer"
                                    (error)="markAvatarBroken(avatarUrl)"
                                  />
                                } @else {
                                  <span>{{ getStudentInitials(st.fullName, st.email) }}</span>
                                }
                              </div>
                              <div class="admin-student-cell">
                                <a [routerLink]="['/admin/students', st.id]" class="admin-student-name-link">
                                  {{ st.fullName || 'Unnamed Student' }}
                                </a>
                                <span>{{ st.email }}</span>
                              </div>
                            </div>
                          </td>
                          <td data-label="Status">
                            <span
                              class="admin-badge"
                              [class.is-danger]="st.suspended"
                              [class.is-ok]="!st.suspended && st.emailConfirmed"
                            >
                              {{ st.suspended ? 'Suspended' : st.emailConfirmed ? 'Active' : 'Pending Email' }}
                            </span>
                          </td>
                          <td data-label="Progress" class="tabular">
                            {{ st.completedLessonsCount }} lessons · {{ st.completedExercisesCount }} ex
                          </td>
                          <td data-label="Custom" class="tabular">
                            {{ st.customRoadmapsCount }} maps · {{ st.customResourcesCount }} links
                          </td>
                          <td data-label="Joined" class="tabular">{{ formatDate(st.createdAt) }}</td>
                          <td data-label="Actions">
                            <div class="admin-row-actions">
                              <a [routerLink]="['/admin/students', st.id]" class="note-jump-btn admin-link-btn">
                                Details
                              </a>
                              <button
                                type="button"
                                class="step-mini-btn"
                                (click)="inspectStudent(st.id)"
                              >
                                Quick View
                              </button>
                              <button
                                type="button"
                                class="step-mini-btn"
                                (click)="toggleSuspend(st)"
                              >
                                {{ st.suspended ? 'Activate' : 'Suspend' }}
                              </button>
                            </div>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>

                  <div class="admin-pagination admin-table-pagination">
                    <span class="tabular">
                      Page {{ studentPage() }} of {{ studentTotalPages() }} ·
                      Showing {{ studentRangeStart() }}–{{ studentRangeEnd() }} of {{ studentTotalCount() }} students
                    </span>
                    <div class="admin-row-actions">
                      <button
                        type="button"
                        class="secondary-btn"
                        [disabled]="studentPage() <= 1 || loadingStudents()"
                        (click)="loadStudents(studentPage() - 1)"
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        class="secondary-btn"
                        [disabled]="studentPage() >= studentTotalPages() || loadingStudents()"
                        (click)="loadStudents(studentPage() + 1)"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                </div>

                @if (selectedStudent(); as detail) {
                  <aside class="admin-panel admin-detail-panel" aria-label="Student Quick Inspector">
                    <div class="admin-detail-head">
                      <div class="admin-student-identity-cell">
                        <div class="user-avatar" aria-hidden="true">
                          @if (studentAvatarUrl(detail.avatarUrl); as avatarUrl) {
                            <img
                              [src]="avatarUrl"
                              [alt]="detail.fullName || detail.email"
                              referrerpolicy="no-referrer"
                              (error)="markAvatarBroken(avatarUrl)"
                            />
                          } @else {
                            <span>{{ getStudentInitials(detail.fullName, detail.email) }}</span>
                          }
                        </div>
                        <div>
                          <span class="eyebrow">Quick Inspector</span>
                          <h3>{{ detail.fullName || 'Unnamed Student' }}</h3>
                          <p>{{ detail.email }}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        class="icon-btn"
                        (click)="selectedStudent.set(null)"
                        aria-label="Close inspector"
                      >
                        ✕
                      </button>
                    </div>

                    <div class="admin-detail-meta">
                      <div><strong>User ID:</strong> <code>{{ detail.id }}</code></div>
                      <div><strong>Registered:</strong> <span class="tabular">{{ formatDate(detail.createdAt) }}</span></div>
                      <div>
                        <strong>Last Sign In:</strong>
                        <span class="tabular">{{ detail.lastSignInAt ? formatDate(detail.lastSignInAt) : 'Never' }}</span>
                      </div>
                      <div><strong>Theme:</strong> {{ detail.theme }}</div>
                    </div>

                    <form class="admin-inline-edit" [formGroup]="profileEditForm" (ngSubmit)="saveStudentName(detail.id)">
                      <label class="field-group">
                        <span>Update Student Name</span>
                        <div class="custom-two-inline">
                          <input type="text" formControlName="fullName" placeholder="Student full name" />
                          <button type="submit" class="primary-btn">Save</button>
                        </div>
                      </label>
                    </form>

                    <div class="admin-detail-stats">
                      <span class="tabular"><strong>{{ detail.completedLessonsCount }}</strong> lessons</span>
                      <span class="tabular"><strong>{{ detail.completedResourcesCount }}</strong> resources</span>
                      <span class="tabular"><strong>{{ detail.completedExercisesCount }}</strong> exercises</span>
                      <span class="tabular"><strong>{{ detail.customRoadmapsCount }}</strong> roadmaps</span>
                    </div>

                    @if (detail.customRoadmaps.length) {
                      <div class="admin-sub-list">
                        <h4>Custom Roadmaps ({{ detail.customRoadmaps.length }})</h4>
                        @for (rm of detail.customRoadmaps; track rm.id) {
                          <div class="admin-sub-item">
                            <strong>{{ rm.title }}</strong>
                            <span class="tabular">{{ rm.levelsCount }} levels · {{ rm.lessonsCount }} lessons</span>
                          </div>
                        }
                      </div>
                    }

                    <a [routerLink]="['/admin/students', detail.id]" class="primary-btn admin-full-details-btn">
                      Open Full Student Details →
                    </a>
                  </aside>
                }
              </div>
            } @else {
              <div class="empty-state admin-empty-students">
                <p>No students match the current search or status filter.</p>
                @if (studentSearch().trim() || studentStatusFilter() !== 'all') {
                  <button type="button" class="secondary-btn" (click)="resetStudentFilters()">
                    Reset Filters
                  </button>
                }
              </div>
            }
          </section>
        } @else if (activeTab() === 'curriculum') {
          <section class="admin-section" aria-label="Curriculum Explorer, CMS &amp; Engagement Analytics">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Dynamic Curriculum CMS &amp; Engagement Explorer</p>
                <h2>Tracks, Lessons, Milestones &amp; Publishing</h2>
              </div>
              <div class="admin-row-actions">
                <div class="admin-cms-mode-switch" role="group" aria-label="Curriculum workspace mode">
                  <button
                    type="button"
                    class="admin-tab-btn"
                    [class.active]="curriculumMode() === 'published'"
                    (click)="setCurriculumMode('published')"
                  >
                    Published Snapshot
                  </button>
                  <button
                    type="button"
                    class="admin-tab-btn"
                    [class.active]="curriculumMode() === 'draft'"
                    (click)="setCurriculumMode('draft')"
                  >
                    Draft Editor
                  </button>
                </div>
                <button
                  type="button"
                  class="secondary-btn"
                  (click)="selectSecurityTab()"
                >
                  Guest Policy Settings
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  [disabled]="loadingCurriculum()"
                  (click)="loadCurriculum()"
                >
                  {{ loadingCurriculum() ? 'Loading...' : '↻ Refresh Curriculum' }}
                </button>
              </div>
            </div>

            @if (curriculumError(); as err) {
              <div class="auth-error" role="alert">
                {{ err }}
                <div class="admin-error-retry">
                  <button type="button" class="secondary-btn" (click)="loadCurriculum()">
                    ↻ Retry
                  </button>
                </div>
              </div>
            }

            @if (loadingCurriculum() && !curriculum()) {
              <div class="empty-state">Loading curriculum structure, release status, and student engagement...</div>
            } @else if (curriculum(); as curr) {
              <div class="admin-curriculum-policy-bar admin-cms-workflow-bar">
                <div class="admin-curriculum-policy-copy">
                  <div class="admin-curriculum-policy-title">
                    <strong>Curriculum Release:</strong>
                    <span
                      class="admin-badge"
                      [class.is-ok]="curr.curriculumSource === 'database'"
                      [class.is-warn]="curr.curriculumSource !== 'database'"
                    >
                      {{
                        curr.publishedVersion
                          ? 'Published v' + curr.publishedVersion + ' (DB)'
                          : curr.curriculumSource === 'database'
                            ? 'Database Active'
                            : 'Static Fallback'
                      }}
                    </span>
                    <span
                      class="admin-badge"
                      [class.is-ok]="curr.draftMode === 'published'"
                      [class.is-warn]="curr.draftMode === 'draft'"
                    >
                      {{ curr.draftMode === 'draft' ? 'Viewing Draft Workspace' : 'Viewing Published Snapshot' }}
                    </span>
                    @if (curr.hasUnpublishedDraftChanges) {
                      <span class="admin-badge is-warn">Unpublished Draft Changes</span>
                    }
                    <span
                      class="admin-badge"
                      [class.is-ok]="curr.guestPreviewPolicy.enabled"
                      [class.is-danger]="!curr.guestPreviewPolicy.enabled"
                    >
                      {{
                        curr.guestPreviewPolicy.enabled
                          ? 'Guest Preview: ' + curr.guestPreviewPolicy.freeLessonsPerTrack + ' / track'
                          : 'Guest Preview Disabled'
                      }}
                    </span>
                  </div>
                  <p>
                    @if (curr.publishedAt) {
                      Last published {{ formatDateTime(curr.publishedAt) }} ·
                    }
                    Showing {{ curr.totals.tracksCount }} active tracks and {{ curr.totals.lessonsCount }} lessons.
                  </p>
                </div>
                <div class="admin-row-actions">
                  @if (curr.migrationsReady?.curriculumTablesReady) {
                    <button
                      type="button"
                      class="secondary-btn"
                      [disabled]="cmsBusy()"
                      (click)="seedCurriculumBaseline()"
                    >
                      Seed Official Baseline
                    </button>
                    @if (isBaselineReady()) {
                      <button
                        type="button"
                        class="secondary-btn"
                        [disabled]="cmsBusy()"
                        (click)="syncCurriculumBaselineResources()"
                      >
                        Sync Official Resources
                      </button>
                    }
                    @if (curriculumMode() === 'draft') {
                      <button
                        type="button"
                        class="secondary-btn"
                        [disabled]="cmsBusy() || !isBaselineReady()"
                        (click)="openNewTrackEditor()"
                      >
                        + New Track
                      </button>
                      <button
                        type="button"
                        class="secondary-btn"
                        [disabled]="!isBaselineReady()"
                        (click)="showMilestonesEditor.set(!showMilestonesEditor())"
                      >
                        {{ showMilestonesEditor() ? 'Hide Milestones' : 'Milestones (' + (curr.milestones?.length || 0) + ')' }}
                      </button>
                    }
                    <button
                      type="button"
                      class="primary-btn"
                      [disabled]="cmsBusy() || !isBaselineReady()"
                      (click)="publishCurriculumDraft()"
                    >
                      Publish Draft Release
                    </button>
                  }
                  <button type="button" class="secondary-btn" (click)="expandAllCurriculum()">
                    Expand All
                  </button>
                  <button type="button" class="secondary-btn" (click)="collapseAllCurriculum()">
                    Collapse All
                  </button>
                </div>
              </div>

              @if (!curr.migrationsReady?.curriculumTablesReady) {
                <div class="auth-notice" role="status" dir="auto">
                  <strong>Pending Migration 006 (Dynamic Curriculum CMS):</strong>
                  جداول المنهج الديناميكي (<code>curriculum_tracks</code>، <code>curriculum_levels</code>، <code>curriculum_lessons</code>، <code>curriculum_milestones</code>، <code>curriculum_releases</code>) لم يتم تطبيقها بعد على Supabase. الاستعراض الحالي يعمل بالمنهج الثابت الآمن، وسيتم تفعيل التعديل والنشر فور تنفيذ ملف <code>supabase/migrations/006_dynamic_curriculum.sql</code>.
                </div>
              } @else if (!isBaselineReady()) {
                <div class="auth-notice" role="status">
                  <strong>Official Baseline Seeding Required:</strong>
                  Dynamic curriculum tables are ready, but the official baseline tracks, levels, lessons, and milestones are not completely seeded yet. Click <strong>Seed Official Baseline</strong> before creating, editing, reordering, or publishing curriculum items.
                </div>
              }

              @if (curriculumMode() === 'draft' && curr.migrationsReady?.curriculumTablesReady) {
                <div class="admin-cms-draft-bar">
                  <span>
                    Draft edits stay isolated in draft tables until you click <strong>Publish Draft Release</strong>.
                  </span>
                  <label class="admin-checkbox-row">
                    <input
                      type="checkbox"
                      [checked]="showArchivedInDraft()"
                      (change)="showArchivedInDraft.set($any($event.target).checked)"
                    />
                    <span>
                      Show archived items
                      ({{ (curr.archivedCounts?.tracks || 0) + (curr.archivedCounts?.levels || 0) + (curr.archivedCounts?.lessons || 0) + (curr.archivedCounts?.milestones || 0) }})
                    </span>
                  </label>
                </div>
              }

              @if (!curr.dataStatus.engagementDataReady) {
                <div class="auth-notice" role="status">
                  <strong>Engagement Data Unavailable:</strong>
                  Student progress metrics could not be loaded right now; curriculum structure and guest access rules remain active.
                </div>
              }

              @if (showMilestonesEditor() && curr.migrationsReady?.curriculumTablesReady && isBaselineReady()) {
                <app-admin-milestone-manager
                  [tracks]="curr.tracks"
                  [milestones]="curr.milestones || []"
                  [isDraftMode]="curriculumMode() === 'draft'"
                  [baselineReady]="isBaselineReady()"
                  [showArchived]="showArchivedInDraft()"
                  [busy]="cmsBusy()"
                  (mutated)="loadCurriculum()"
                  (reorderRequested)="moveMilestoneOrder($event.index, $event.delta)"
                />
              }

              <div class="stats-grid admin-curriculum-stats">
                <article class="stat-card">
                  <span class="stat-label">Official Structure</span>
                  <strong class="tabular">{{ curr.totals.lessonsCount }}</strong>
                  <span class="stat-note">
                    {{ curr.totals.tracksCount }} tracks · {{ curr.totals.levelsCount }} levels
                  </span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Free Guest Previews</span>
                  <strong class="tabular">{{ curr.totals.freePreviewLessonsCount }}</strong>
                  <span class="stat-note">
                    {{ curr.totals.protectedLessonsCount }} lessons require student login
                  </span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Student Completions</span>
                  <strong class="tabular">{{ curr.totals.totalLessonCompletions }}</strong>
                  <span class="stat-note">
                    Across {{ curr.studentsWithProgressCount }} active of {{ curr.totalStudents }} students
                  </span>
                </article>
                <article class="stat-card">
                  <span class="stat-label">Explorer View</span>
                  <strong class="tabular">{{ filteredCurriculumSummary().lessonsCount }}</strong>
                  <span class="stat-note">
                    {{ filteredCurriculumSummary().tracksCount }} tracks ·
                    {{ filteredCurriculumSummary().levelsCount }} levels matching
                  </span>
                </article>
              </div>

              <div class="toolbar admin-curriculum-filters">
                <input
                  type="search"
                  [value]="curriculumSearch()"
                  (input)="curriculumSearch.set($any($event.target).value)"
                  placeholder="Search tracks, levels, lesson titles, IDs, or keywords..."
                  aria-label="Search curriculum lessons"
                />
                <select
                  [value]="curriculumTrackFilter()"
                  (change)="curriculumTrackFilter.set($any($event.target).value)"
                  aria-label="Filter by official track"
                >
                  <option value="all">All Tracks</option>
                  @for (track of curr.tracks; track track.trackId) {
                    <option [value]="track.trackId">{{ track.trackName }}</option>
                  }
                </select>
                <select
                  [value]="curriculumDifficultyFilter()"
                  (change)="setCurriculumDifficultyFilter($any($event.target).value)"
                  aria-label="Filter by difficulty"
                >
                  <option value="all">All Difficulties</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
                <select
                  [value]="curriculumPreviewFilter()"
                  (change)="setCurriculumPreviewFilter($any($event.target).value)"
                  aria-label="Filter by guest preview availability"
                >
                  <option value="all">All Access Levels</option>
                  <option value="free">Free Guest Preview</option>
                  <option value="protected">Protected Student Lesson</option>
                </select>
                @if (hasCurriculumFilters()) {
                  <button type="button" class="secondary-btn" (click)="resetCurriculumFilters()">
                    Clear Filters
                  </button>
                }
              </div>

              @if (filteredCurriculumTracks().length) {
                <div class="admin-curriculum-track-list">
                  @for (track of filteredCurriculumTracks(); track track.trackId; let tIdx = $index; let tLast = $last) {
                    @let trackOpen = isCurriculumTrackExpanded(track.trackId);
                    <article
                      class="admin-curriculum-track-card"
                      [class.is-archived]="track.isArchived"
                      [style.--track-color]="track.accentColor"
                    >
                      <button
                        type="button"
                        class="admin-curriculum-track-header"
                        [attr.aria-expanded]="trackOpen"
                        (click)="toggleCurriculumTrack(track.trackId)"
                      >
                        <div class="admin-curriculum-track-title">
                          <div class="path-icon tabular" [style.--track-color]="track.accentColor">
                            {{ track.icon }}
                          </div>
                          <div>
                            <div class="admin-curriculum-track-heading-row">
                              <h3>{{ track.trackName }}</h3>
                              @if (track.isArchived) {
                                <span class="admin-badge is-danger">Archived</span>
                              }
                              <span class="admin-badge is-ok tabular">
                                {{ track.freePreviewCount }} Free Preview
                              </span>
                              <span class="admin-badge tabular">
                                {{ track.protectedLessonsCount }} Protected
                              </span>
                            </div>
                            <p>{{ track.description }}</p>
                          </div>
                        </div>

                        <div class="admin-curriculum-track-metrics">
                          <div class="admin-curriculum-metric-block tabular">
                            <strong>{{ track.averageCompletionPct }}%</strong>
                            <span>avg completion</span>
                          </div>
                          <div class="admin-curriculum-metric-block tabular">
                            <strong>{{ track.totalLessonCompletions }}</strong>
                            <span>completions</span>
                          </div>
                          <div class="admin-curriculum-metric-block tabular">
                            <strong>{{ track.studentsWithProgressCount }}/{{ curr.totalStudents }}</strong>
                            <span>active students</span>
                          </div>
                          <span class="chevron-icon" [class.rotated]="!trackOpen" aria-hidden="true">▾</span>
                        </div>
                      </button>

                      @if (trackOpen) {
                        <div class="admin-curriculum-track-body">
                          <div class="admin-curriculum-track-subbar tabular">
                            <span>{{ track.totalLevels }} levels · {{ track.totalLessons }} official lessons</span>
                            @if (curr.dataStatus.customRoadmapsTableReady) {
                              <span>{{ track.customRoadmapsCount }} student custom roadmaps</span>
                            }
                            @if (curr.dataStatus.customResourcesTableReady) {
                              <span>{{ track.customResourcesCount }} student custom resources</span>
                            }
                            @if (curriculumMode() === 'draft' && curr.migrationsReady?.curriculumTablesReady && isBaselineReady()) {
                              <div class="admin-cms-inline-actions">
                                <button
                                  type="button"
                                  class="step-mini-btn"
                                  [disabled]="cmsBusy() || tIdx === 0"
                                  (click)="moveTrackOrder(tIdx, -1)"
                                >
                                  ↑ Move Track
                                </button>
                                <button
                                  type="button"
                                  class="step-mini-btn"
                                  [disabled]="cmsBusy() || tLast"
                                  (click)="moveTrackOrder(tIdx, 1)"
                                >
                                  ↓ Move Track
                                </button>
                                <button type="button" class="secondary-btn" (click)="openEditTrackEditor(track)">
                                  Edit Track &amp; Content
                                </button>
                                <button type="button" class="secondary-btn" (click)="openNewLevelEditor(track.trackId)">
                                  + Add Level
                                </button>
                                <button
                                  type="button"
                                  class="step-mini-btn"
                                  [class.admin-warn-btn]="!track.isArchived"
                                  [disabled]="cmsBusy()"
                                  (click)="toggleTrackArchive(track)"
                                >
                                  {{ track.isArchived ? 'Restore Track' : 'Archive Track' }}
                                </button>
                                <button
                                  type="button"
                                  class="step-mini-btn admin-danger-btn"
                                  [disabled]="cmsBusy()"
                                  (click)="deleteCurriculumTrack(track)"
                                  title="Delete track"
                                >
                                  Delete Track
                                </button>
                              </div>
                            }
                          </div>

                          @for (lvl of track.levels; track lvl.id; let lIdx = $index; let lLast = $last) {
                            @let levelOpen = isCurriculumLevelExpanded(lvl.id);
                            <div class="admin-curriculum-level-card" [class.is-archived]="lvl.isArchived">
                              <button
                                type="button"
                                class="admin-curriculum-level-header"
                                [attr.aria-expanded]="levelOpen"
                                (click)="toggleCurriculumLevel(lvl.id)"
                              >
                                <div>
                                  <div class="admin-curriculum-level-title-row">
                                    <h4>{{ lvl.name }}</h4>
                                    @if (lvl.isArchived) {
                                      <span class="admin-badge is-danger">Archived</span>
                                    }
                                    @if (lvl.hasRoadmapNote) {
                                      <span class="admin-badge is-ok">Roadmap Note</span>
                                    }
                                    @if (lvl.freePreviewCount > 0) {
                                      <span class="admin-badge is-ok tabular">
                                        {{ lvl.freePreviewCount }} Free Preview
                                      </span>
                                    }
                                  </div>
                                  <p>{{ lvl.description }}</p>
                                </div>

                                <div class="admin-curriculum-level-stats tabular">
                                  <span>{{ lvl.lessons.length }} shown / {{ lvl.totalLessons }} lessons</span>
                                  <span>{{ lvl.averageCompletionPct }}% avg · {{ lvl.totalLessonCompletions }} completions</span>
                                  <span class="chevron-icon" [class.rotated]="!levelOpen" aria-hidden="true">▾</span>
                                </div>
                              </button>

                              @if (levelOpen) {
                                @if (curriculumMode() === 'draft' && curr.migrationsReady?.curriculumTablesReady && isBaselineReady()) {
                                  <div class="admin-cms-level-actions">
                                    <button
                                      type="button"
                                      class="step-mini-btn"
                                      [disabled]="cmsBusy() || lIdx === 0"
                                      (click)="moveLevelOrder(track, lIdx, -1)"
                                    >
                                      ↑ Level
                                    </button>
                                    <button
                                      type="button"
                                      class="step-mini-btn"
                                      [disabled]="cmsBusy() || lLast"
                                      (click)="moveLevelOrder(track, lIdx, 1)"
                                    >
                                      ↓ Level
                                    </button>
                                    <button type="button" class="step-mini-btn" (click)="openEditLevelEditor(track.trackId, lvl)">
                                      Edit Level
                                    </button>
                                    <button type="button" class="step-mini-btn" (click)="openNewLessonEditor(track.trackId, lvl.id)">
                                      + Add Lesson
                                    </button>
                                    <button
                                      type="button"
                                      class="step-mini-btn"
                                      [class.admin-warn-btn]="!lvl.isArchived"
                                      [disabled]="cmsBusy()"
                                      (click)="toggleLevelArchive(lvl)"
                                    >
                                      {{ lvl.isArchived ? 'Restore Level' : 'Archive Level' }}
                                    </button>
                                    <button
                                      type="button"
                                      class="step-mini-btn admin-danger-btn"
                                      [disabled]="cmsBusy()"
                                      (click)="deleteCurriculumLevel(lvl)"
                                      title="Delete level"
                                    >
                                      Delete Level
                                    </button>
                                  </div>
                                }
                                <div class="admin-curriculum-lessons-list">
                                  @for (les of lvl.lessons; track les.id; let lesIdx = $index; let lesLast = $last) {
                                    <div class="admin-curriculum-lesson-row" [class.is-archived]="les.isArchived">
                                      <div class="admin-curriculum-lesson-main">
                                        <div class="admin-curriculum-lesson-top">
                                          <strong dir="auto">{{ les.title }}</strong>
                                          <code class="admin-curriculum-lesson-id">{{ les.id }}</code>
                                          <span class="admin-curriculum-diff-pill">{{ les.difficulty }}</span>
                                          <span class="admin-curriculum-time tabular">{{ les.studyTime }}</span>
                                          @if (les.isArchived) {
                                            <span class="admin-badge is-danger">Archived</span>
                                          }
                                          @if (les.guestPreviewEligible) {
                                            <span class="admin-badge is-ok">Free Guest Preview</span>
                                          } @else {
                                            <span class="admin-badge">Student Lesson</span>
                                          }
                                        </div>

                                        <p class="admin-curriculum-lesson-desc" dir="auto">
                                          {{ les.description }}
                                        </p>

                                        <div class="admin-curriculum-lesson-meta tabular">
                                          <span>{{ les.learningOutcomesCount }} outcomes</span>
                                          <span>{{ les.checklistCount }} checklist items</span>
                                          <span>
                                            {{ les.arabicResourcesCount }} AR + {{ les.englishResourcesCount }} EN resources
                                          </span>
                                          <span>{{ les.exercisesCount }} exercises</span>
                                          <span>
                                            <strong>{{ les.completedStudentsCount }}</strong>/{{ curr.totalStudents }}
                                            students completed ({{ les.completionRatePct }}%)
                                          </span>
                                          @if (les.customResourcesCount > 0) {
                                            <span>{{ les.customResourcesCount }} custom student links</span>
                                          }
                                        </div>
                                      </div>

                                      <div class="admin-curriculum-lesson-actions">
                                        <button
                                          type="button"
                                          class="secondary-btn"
                                          (click)="openLessonPreview(track, lvl, les, 'student')"
                                        >
                                          Student Preview
                                        </button>
                                        <button
                                          type="button"
                                          class="step-mini-btn"
                                          (click)="openLessonPreview(track, lvl, les, 'guest')"
                                        >
                                          Guest Preview
                                        </button>
                                        @if (curriculumMode() === 'draft' && curr.migrationsReady?.curriculumTablesReady && isBaselineReady()) {
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            [disabled]="cmsBusy() || lesIdx === 0"
                                            (click)="moveLessonOrder(track.trackId, lvl, lesIdx, -1)"
                                          >
                                            ↑
                                          </button>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            [disabled]="cmsBusy() || lesLast"
                                            (click)="moveLessonOrder(track.trackId, lvl, lesIdx, 1)"
                                          >
                                            ↓
                                          </button>
                                          <button
                                            type="button"
                                            class="secondary-btn"
                                            (click)="openEditLessonEditor(track.trackId, lvl.id, les)"
                                          >
                                            Edit
                                          </button>
                                          <button
                                            type="button"
                                            class="step-mini-btn"
                                            [class.admin-warn-btn]="!les.isArchived"
                                            [disabled]="cmsBusy()"
                                            (click)="toggleLessonArchive(les)"
                                          >
                                            {{ les.isArchived ? 'Restore' : 'Archive' }}
                                          </button>
                                          <button
                                            type="button"
                                            class="step-mini-btn admin-danger-btn"
                                            [disabled]="cmsBusy()"
                                            (click)="deleteCurriculumLesson(les)"
                                            title="Delete lesson"
                                          >
                                            Delete
                                          </button>
                                        }
                                      </div>
                                    </div>
                                  }
                                </div>
                              }
                            </div>
                          }
                        </div>
                      }
                    </article>
                  }
                </div>
              } @else {
                <div class="empty-state admin-empty-students">
                  <p>No tracks or lessons match the current curriculum filters.</p>
                  <button type="button" class="secondary-btn" (click)="resetCurriculumFilters()">
                    Clear Filters
                  </button>
                </div>
              }
            }
          </section>

          @if (trackEditorOpen()) {
            <div class="admin-preview-backdrop" role="presentation" (click)="closeTrackEditor()">
              <div
                class="admin-preview-modal admin-cms-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Track Editor"
                (click)="$event.stopPropagation()"
              >
                <div class="admin-preview-header">
                  <div>
                    <p class="eyebrow">Draft Curriculum CMS</p>
                    <h2>{{ trackEditorMode() === 'create' ? 'Create New Track' : 'Edit Track' }}</h2>
                  </div>
                  <button type="button" class="icon-btn" (click)="closeTrackEditor()" aria-label="Close">✕</button>
                </div>
                <form class="admin-cms-form" [formGroup]="trackForm" (ngSubmit)="saveTrackEditor()">
                  @if (trackEditorError(); as tErr) {
                    <div class="auth-error" role="alert">{{ tErr }}</div>
                  }
                  <div class="admin-cms-form-grid">
                    <label class="field-group">
                      <span>Track ID (slug)</span>
                      <input type="text" formControlName="id" placeholder="e.g. react-mastery" />
                    </label>
                    <label class="field-group">
                      <span>Track Name</span>
                      <input type="text" formControlName="name" placeholder="e.g. React & Next.js" />
                    </label>
                    <label class="field-group">
                      <span>Short Name</span>
                      <input type="text" formControlName="shortName" placeholder="e.g. React" />
                    </label>
                    <label class="field-group">
                      <span>Icon Badge (2–4 chars)</span>
                      <input type="text" formControlName="icon" placeholder="e.g. RE" maxlength="8" />
                    </label>
                    <label class="field-group">
                      <span>Accent Color (#Hex)</span>
                      <input type="text" formControlName="accentColor" placeholder="#2563eb" />
                    </label>
                    <label class="field-group">
                      <span>Optional External Roadmap URL</span>
                      <input type="url" formControlName="roadmapUrl" placeholder="https://roadmap.sh/..." />
                    </label>
                  </div>
                  <label class="field-group">
                    <span>Description</span>
                    <textarea rows="3" formControlName="description" placeholder="Concise overview of this track"></textarea>
                  </label>
                  <div class="admin-cms-modal-footer">
                    <button type="button" class="secondary-btn" (click)="closeTrackEditor()">Cancel</button>
                    <button type="submit" class="primary-btn" [disabled]="cmsBusy()">
                      {{ cmsBusy() ? 'Saving...' : 'Save Track' }}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          }

          @if (levelEditorOpen()) {
            <div class="admin-preview-backdrop" role="presentation" (click)="closeLevelEditor()">
              <div
                class="admin-preview-modal admin-cms-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Level Editor"
                (click)="$event.stopPropagation()"
              >
                <div class="admin-preview-header">
                  <div>
                    <p class="eyebrow">Draft Curriculum CMS</p>
                    <h2>{{ levelEditorMode() === 'create' ? 'Add Level' : 'Edit Level' }}</h2>
                  </div>
                  <button type="button" class="icon-btn" (click)="closeLevelEditor()" aria-label="Close">✕</button>
                </div>
                <form class="admin-cms-form" [formGroup]="levelForm" (ngSubmit)="saveLevelEditor()">
                  <div class="admin-cms-form-grid">
                    <label class="field-group">
                      <span>Level ID (slug)</span>
                      <input type="text" formControlName="id" placeholder="e.g. js-l4" />
                    </label>
                    <label class="field-group">
                      <span>Level Name</span>
                      <input type="text" formControlName="name" placeholder="e.g. Level 4: Architecture" />
                    </label>
                  </div>
                  <label class="field-group">
                    <span>Description</span>
                    <textarea rows="3" formControlName="description" placeholder="What students learn in this level"></textarea>
                  </label>
                  <div class="admin-cms-modal-footer">
                    <button type="button" class="secondary-btn" (click)="closeLevelEditor()">Cancel</button>
                    <button type="submit" class="primary-btn" [disabled]="cmsBusy() || levelForm.invalid">
                      {{ cmsBusy() ? 'Saving...' : 'Save Level' }}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          }

          @if (milestoneEditorOpen()) {
            <div class="admin-preview-backdrop" role="presentation" (click)="closeMilestoneEditor()">
              <div
                class="admin-preview-modal admin-cms-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Milestone Editor"
                (click)="$event.stopPropagation()"
              >
                <div class="admin-preview-header">
                  <div>
                    <p class="eyebrow">Roadmap Timeline CMS</p>
                    <h2>{{ milestoneEditorMode() === 'create' ? 'Add Milestone' : 'Edit Milestone' }}</h2>
                  </div>
                  <button type="button" class="icon-btn" (click)="closeMilestoneEditor()" aria-label="Close">✕</button>
                </div>
                <form class="admin-cms-form" [formGroup]="milestoneForm" (ngSubmit)="saveMilestoneEditor()">
                  <div class="admin-cms-form-grid">
                    <label class="field-group">
                      <span>Milestone ID</span>
                      <input type="text" formControlName="id" placeholder="e.g. stage-7" />
                    </label>
                    <label class="field-group">
                      <span>Stage Label</span>
                      <input type="text" formControlName="stage" placeholder="e.g. Stage 7" />
                    </label>
                    <label class="field-group">
                      <span>Title</span>
                      <input type="text" formControlName="title" placeholder="Milestone heading" />
                    </label>
                    <label class="field-group">
                      <span>Primary Target Track ID</span>
                      <input type="text" formControlName="target" placeholder="e.g. js" />
                    </label>
                    <label class="field-group">
                      <span>Secondary Target Track ID (optional)</span>
                      <input type="text" formControlName="secondaryTarget" placeholder="e.g. ts" />
                    </label>
                    <label class="field-group">
                      <span>Next Stage ID (optional)</span>
                      <input type="text" formControlName="next" placeholder="e.g. stage-8" />
                    </label>
                    <label class="field-group">
                      <span>Required Lesson IDs (comma-separated)</span>
                      <input type="text" formControlName="requiredText" placeholder="js1-1, js1-2" />
                    </label>
                    <label class="field-group">
                      <span>Recommended Lesson IDs (comma-separated)</span>
                      <input type="text" formControlName="recommendedText" placeholder="ts1-1" />
                    </label>
                    <label class="field-group">
                      <span>Prerequisite Milestone IDs (comma-separated)</span>
                      <input type="text" formControlName="prerequisitesText" placeholder="stage-1" />
                    </label>
                    <label class="field-group">
                      <span>Skills (comma-separated)</span>
                      <input type="text" formControlName="skillsText" placeholder="Closures, Async JS" />
                    </label>
                  </div>
                  <label class="field-group">
                    <span>Parallel Recommendations (one per line)</span>
                    <textarea rows="2" formControlName="parallelText" placeholder="One parallel track or recommendation per line"></textarea>
                  </label>
                  <label class="field-group">
                    <span>Description</span>
                    <textarea rows="3" formControlName="description" placeholder="Milestone summary"></textarea>
                  </label>
                  <div class="admin-cms-modal-footer">
                    <button type="button" class="secondary-btn" (click)="closeMilestoneEditor()">Cancel</button>
                    <button type="submit" class="primary-btn" [disabled]="cmsBusy() || milestoneForm.invalid">
                      {{ cmsBusy() ? 'Saving...' : 'Save Milestone' }}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          }

          @if (lessonEditorOpen()) {
            <div class="admin-preview-backdrop" role="presentation" (click)="closeLessonEditor()">
              <div
                class="admin-preview-modal admin-cms-modal is-wide"
                role="dialog"
                aria-modal="true"
                aria-label="Lesson Editor"
                (click)="$event.stopPropagation()"
              >
                <div class="admin-preview-header">
                  <div>
                    <p class="eyebrow">Draft Lesson CMS (Preserves Stable Progress IDs)</p>
                    <h2>{{ lessonEditorMode() === 'create' ? 'Create Lesson' : 'Edit Lesson' }}</h2>
                  </div>
                  <div class="admin-row-actions">
                    <button type="button" class="secondary-btn" (click)="previewEditedLesson()">
                      Preview Draft Lesson
                    </button>
                    <button type="button" class="icon-btn" (click)="closeLessonEditor()" aria-label="Close">✕</button>
                  </div>
                </div>

                <form class="admin-cms-form admin-cms-scroll-body" [formGroup]="lessonForm" (ngSubmit)="saveLessonEditor()">
                  <div class="admin-cms-form-grid">
                    <label class="field-group">
                      <span>Lesson ID (immutable once created)</span>
                      <input type="text" formControlName="id" placeholder="e.g. js1-15" />
                    </label>
                    <label class="field-group">
                      <span>Lesson Title</span>
                      <input type="text" formControlName="title" placeholder="Lesson title" />
                    </label>
                    <label class="field-group">
                      <span>Difficulty</span>
                      <select formControlName="difficulty">
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>
                    </label>
                    <label class="field-group">
                      <span>Estimated Study Time</span>
                      <input type="text" formControlName="studyTime" placeholder="e.g. 45 min" />
                    </label>
                  </div>

                  <label class="field-group">
                    <span>Description</span>
                    <textarea rows="2" formControlName="description" dir="auto"></textarea>
                  </label>

                  <div class="admin-cms-form-grid">
                    <label class="field-group">
                      <span>Keywords (comma-separated)</span>
                      <input type="text" formControlName="keywordsText" placeholder="closures, scope, functions" />
                    </label>
                    <label class="field-group">
                      <span>Learning Outcomes (one per line)</span>
                      <textarea rows="3" formControlName="learningOutcomesText" dir="auto"></textarea>
                    </label>
                  </div>

                  <div class="admin-cms-subpanel">
                    <div class="admin-panel-head">
                      <div>
                        <h4>Completion Checklist ({{ lessonChecklistDraft().length }})</h4>
                        <p class="admin-subcopy">Existing items keep their canonical progress IDs.</p>
                      </div>
                      <button type="button" class="step-mini-btn" (click)="addDraftChecklistRow()">
                        + Add Checklist Item
                      </button>
                    </div>
                    <div class="admin-cms-rows">
                      @for (chk of lessonChecklistDraft(); track $index) {
                        <div class="admin-cms-inline-row">
                          <input
                            type="text"
                            [value]="chk.text"
                            dir="auto"
                            placeholder="Checklist step..."
                            (input)="updateDraftChecklistText($index, $any($event.target).value)"
                          />
                          <code class="admin-curriculum-lesson-id">{{ chk.id || 'new-id' }}</code>
                          <button
                            type="button"
                            class="step-mini-btn admin-danger-btn"
                            (click)="removeDraftChecklistRow($index)"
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
                        <h4>Arabic Resources ({{ lessonArResourcesDraft().length }})</h4>
                        <p class="admin-subcopy">New resources receive explicit empty legacy aliases so positional keys never collide.</p>
                      </div>
                      <button type="button" class="step-mini-btn" (click)="addDraftResourceRow('ar')">
                        + Add Arabic Resource
                      </button>
                    </div>
                    <div class="admin-cms-rows">
                      @for (res of lessonArResourcesDraft(); track $index) {
                        <div class="admin-cms-resource-card">
                          <div class="admin-cms-form-grid">
                            <input
                              type="text"
                              [value]="res.title || ''"
                              dir="auto"
                              placeholder="Resource title"
                              (input)="updateDraftResourceField('ar', $index, 'title', $any($event.target).value)"
                            />
                            <input
                              type="url"
                              [value]="res.url || ''"
                              placeholder="https://..."
                              (input)="updateDraftResourceField('ar', $index, 'url', $any($event.target).value)"
                            />
                            <input
                              type="text"
                              [value]="res.author || ''"
                              placeholder="Author / Channel"
                              (input)="updateDraftResourceField('ar', $index, 'author', $any($event.target).value)"
                            />
                            <select
                              [value]="res.type || 'Articles & Tutorials'"
                              (change)="updateDraftResourceField('ar', $index, 'type', $any($event.target).value)"
                            >
                              @for (cat of resourceCategories; track cat) {
                                <option [value]="cat">{{ cat }}</option>
                              }
                            </select>
                            <input
                              type="text"
                              [value]="res.format || ''"
                              placeholder="Format (Video, Article...)"
                              (input)="updateDraftResourceField('ar', $index, 'format', $any($event.target).value)"
                            />
                            <input
                              type="text"
                              [value]="res.why || ''"
                              dir="auto"
                              placeholder="Why this resource helps"
                              (input)="updateDraftResourceField('ar', $index, 'why', $any($event.target).value)"
                            />
                          </div>
                          <div class="admin-cms-row-meta">
                            <code class="admin-curriculum-lesson-id">{{ res.id || 'new-resource-id' }}</code>
                            <button
                              type="button"
                              class="step-mini-btn admin-danger-btn"
                              (click)="removeDraftResourceRow('ar', $index)"
                            >
                              Remove Resource
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>

                  <div class="admin-cms-subpanel">
                    <div class="admin-panel-head">
                      <div>
                        <h4>English Resources ({{ lessonEnResourcesDraft().length }})</h4>
                      </div>
                      <button type="button" class="step-mini-btn" (click)="addDraftResourceRow('en')">
                        + Add English Resource
                      </button>
                    </div>
                    <div class="admin-cms-rows">
                      @for (res of lessonEnResourcesDraft(); track $index) {
                        <div class="admin-cms-resource-card">
                          <div class="admin-cms-form-grid">
                            <input
                              type="text"
                              [value]="res.title || ''"
                              placeholder="Resource title"
                              (input)="updateDraftResourceField('en', $index, 'title', $any($event.target).value)"
                            />
                            <input
                              type="url"
                              [value]="res.url || ''"
                              placeholder="https://..."
                              (input)="updateDraftResourceField('en', $index, 'url', $any($event.target).value)"
                            />
                            <input
                              type="text"
                              [value]="res.author || ''"
                              placeholder="Author / Site"
                              (input)="updateDraftResourceField('en', $index, 'author', $any($event.target).value)"
                            />
                            <select
                              [value]="res.type || 'Official Documentation'"
                              (change)="updateDraftResourceField('en', $index, 'type', $any($event.target).value)"
                            >
                              @for (cat of resourceCategories; track cat) {
                                <option [value]="cat">{{ cat }}</option>
                              }
                            </select>
                            <input
                              type="text"
                              [value]="res.format || ''"
                              placeholder="Format (Docs, Guide...)"
                              (input)="updateDraftResourceField('en', $index, 'format', $any($event.target).value)"
                            />
                            <input
                              type="text"
                              [value]="res.why || ''"
                              placeholder="Why this resource helps"
                              (input)="updateDraftResourceField('en', $index, 'why', $any($event.target).value)"
                            />
                          </div>
                          <div class="admin-cms-row-meta">
                            <code class="admin-curriculum-lesson-id">{{ res.id || 'new-resource-id' }}</code>
                            <button
                              type="button"
                              class="step-mini-btn admin-danger-btn"
                              (click)="removeDraftResourceRow('en', $index)"
                            >
                              Remove Resource
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>

                  <div class="admin-cms-subpanel">
                    <div class="admin-panel-head">
                      <div>
                        <h4>Exercises ({{ lessonExercisesDraft().length }})</h4>
                      </div>
                      <button type="button" class="step-mini-btn" (click)="addDraftExerciseRow()">
                        + Add Exercise
                      </button>
                    </div>
                    <div class="admin-cms-rows">
                      @for (ex of lessonExercisesDraft(); track $index) {
                        <div class="admin-cms-resource-card">
                          <div class="admin-cms-form-grid">
                            <input
                              type="text"
                              [value]="ex.title || ''"
                              placeholder="Exercise title"
                              (input)="updateDraftExerciseField($index, 'title', $any($event.target).value)"
                            />
                            <select
                              [value]="ex.level || 'Easy'"
                              (change)="updateDraftExerciseField($index, 'level', $any($event.target).value)"
                            >
                              <option value="Easy">Easy</option>
                              <option value="Medium">Medium</option>
                              <option value="Hard">Hard</option>
                            </select>
                            <input
                              type="text"
                              [value]="ex.topic || ''"
                              placeholder="Topic"
                              (input)="updateDraftExerciseField($index, 'topic', $any($event.target).value)"
                            />
                            <input
                              type="url"
                              [value]="ex.url || ''"
                              placeholder="https://... (optional)"
                              (input)="updateDraftExerciseField($index, 'url', $any($event.target).value)"
                            />
                          </div>
                          <textarea
                            rows="2"
                            [value]="ex.description || ''"
                            dir="auto"
                            placeholder="Exercise instructions"
                            (input)="updateDraftExerciseField($index, 'description', $any($event.target).value)"
                          ></textarea>
                          <div class="admin-cms-row-meta">
                            <code class="admin-curriculum-lesson-id">{{ ex.id || 'new-exercise-id' }}</code>
                            <button
                              type="button"
                              class="step-mini-btn admin-danger-btn"
                              (click)="removeDraftExerciseRow($index)"
                            >
                              Remove Exercise
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>

                  @if (lessonEditorErrors().length) {
                    <div class="auth-error" role="alert">
                      <strong>Please fix the following before saving:</strong>
                      <ul>
                        @for (err of lessonEditorErrors(); track $index) {
                          <li>{{ err }}</li>
                        }
                      </ul>
                    </div>
                  }

                  <div class="admin-cms-modal-footer">
                    <button type="button" class="secondary-btn" (click)="closeLessonEditor()">Cancel</button>
                    <button type="submit" class="primary-btn" [disabled]="cmsBusy()">
                      {{ cmsBusy() ? 'Saving...' : 'Save Lesson to Draft' }}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          }

          @if (nestedTrackBuilderState(); as builderInitial) {
            <app-admin-track-builder
              [initialState]="builderInitial"
              [allTracks]="curriculum()?.tracks || []"
              [publishedVersion]="curriculum()?.publishedVersion ?? null"
              [busy]="cmsBusy()"
              [previewOpen]="!!previewTarget()"
              (closed)="closeNestedTrackBuilder()"
              (savedDraftChanged)="onNestedBuilderSaved($event)"
              (previewLessonRequested)="openNestedLessonPreview($event)"
            />
          }

          @if (previewTarget(); as target) {
            <app-admin-lesson-preview
              [item]="target.lesson"
              [trackName]="target.track.trackName"
              [trackAccentColor]="target.track.accentColor"
              [levelName]="target.level.name"
              [totalStudents]="curriculum()?.totalStudents || 0"
              [guestPreviewEnabled]="curriculum()?.guestPreviewPolicy?.enabled ?? true"
              [freeLessonsPerTrack]="curriculum()?.guestPreviewPolicy?.freeLessonsPerTrack ?? 1"
              [initialAudience]="target.audience"
              [elevated]="!!nestedTrackBuilderState()"
              [suppressEscape]="store.confirmDialog().open"
              (closed)="closeLessonPreview()"
            />
          }
        } @else {
          <section class="admin-section" aria-label="Security, Diagnostics, and Platform Settings">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Real-Time Verification &amp; Governance</p>
                <h2>Security, Diagnostics &amp; Setup</h2>
              </div>
              <button
                type="button"
                class="secondary-btn"
                [disabled]="loadingSecurity() || loadingAuditLogs()"
                (click)="refreshSecuritySection()"
              >
                {{ loadingSecurity() ? 'Checking...' : '↻ Run Server Check' }}
              </button>
            </div>

            @if (securityError(); as err) {
              <div class="auth-error" role="alert">{{ err }}</div>
            }

            @if (loadingSecurity() && !diagnostics()) {
              <div class="empty-state">Running live server diagnostics...</div>
            } @else if (diagnostics(); as diag) {
              @if (!settingsTableReady() || !auditTableReady()) {
                <div class="auth-notice" role="status" dir="auto">
                  <strong>Pending Migration 003:</strong>
                  جداول <code>public.platform_settings</code> و <code>public.admin_audit_logs</code> لم يتم تطبيقها بعد على Supabase. تعرض الإعدادات حالياً القيم الافتراضية الآمنة، وسيتم تفعيل الحفظ الدائم وسجل المراجعة فور اعتماد وتشغيل ملف <code>supabase/migrations/003_platform_settings_and_audit_logs.sql</code>.
                </div>
              }

              @if (!(diag.database.migration005ProgressCasReady && diag.database.migration005CustomRoadmapsTombstoneReady) || !diag.database.migration006CurriculumTablesReady) {
                <div class="auth-notice" role="status" dir="auto">
                  <strong>Pending Phase 2B.2b Migrations (005 / 006):</strong>
                  @if (!(diag.database.migration005ProgressCasReady && diag.database.migration005CustomRoadmapsTombstoneReady)) {
                    <span>
                      ملف <code>supabase/migrations/005_progress_sync_and_tombstones.sql</code> غير مطبق بعد (المزامنة تعمل بالوضع التوافقي الآمن حتى التشغيل).
                    </span>
                  }
                  @if (!diag.database.migration006CurriculumTablesReady) {
                    <span>
                      ملف <code>supabase/migrations/006_dynamic_curriculum.sql</code> غير مطبق بعد (المنهج يستخدم النسخة الثابتة الاحتياطية حتى التشغيل).
                    </span>
                  }
                </div>
              }

              <div class="admin-two-col">
                <article class="admin-panel">
                  <div class="admin-panel-head">
                    <h3>Server Environment &amp; Database</h3>
                    <small class="admin-checked-at">Checked {{ formatDateTime(diag.checkedAt) }}</small>
                  </div>
                  <div class="admin-diag-list">
                    <div class="admin-diag-row">
                      <div>
                        <strong>SUPABASE_URL</strong>
                        <span>Public API endpoint configuration</span>
                      </div>
                      <span class="admin-badge" [class.is-ok]="diag.environment.supabaseUrlConfigured" [class.is-danger]="!diag.environment.supabaseUrlConfigured">
                        {{ diag.environment.supabaseUrlConfigured ? 'Verified' : 'Missing' }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>SUPABASE_ANON_KEY</strong>
                        <span>Client authentication key</span>
                      </div>
                      <span class="admin-badge" [class.is-ok]="diag.environment.supabaseAnonKeyConfigured" [class.is-danger]="!diag.environment.supabaseAnonKeyConfigured">
                        {{ diag.environment.supabaseAnonKeyConfigured ? 'Verified' : 'Missing' }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>SUPABASE_SERVICE_ROLE_KEY</strong>
                        <span>Server-only admin verification key</span>
                      </div>
                      <span class="admin-badge" [class.is-ok]="diag.environment.serviceRoleKeyConfigured" [class.is-danger]="!diag.environment.serviceRoleKeyConfigured">
                        {{ diag.environment.serviceRoleKeyConfigured ? 'Verified' : 'Missing' }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Database &amp; platform_admins</strong>
                        <span>
                          {{
                            diag.database.platformAdminsCount !== null
                              ? diag.database.platformAdminsCount + ' registered admin row(s)'
                              : 'Unable to query platform_admins'
                          }}
                        </span>
                      </div>
                      <span class="admin-badge" [class.is-ok]="diag.database.connected" [class.is-danger]="!diag.database.connected">
                        {{ diag.database.connected ? 'Verified' : 'Unavailable' }}
                      </span>
                    </div>
                  </div>
                </article>

                <article class="admin-panel">
                  <h3>Migrations &amp; Private Storage Readiness</h3>
                  <div class="admin-diag-list">
                    <div class="admin-diag-row">
                      <div>
                        <strong>Migration 001 (custom_roadmaps)</strong>
                        <span>Cloud-synced student custom roadmaps</span>
                      </div>
                      <span class="admin-badge" [class.is-ok]="diag.database.migration001Ready" [class.is-warn]="!diag.database.migration001Ready">
                        {{ diag.database.migration001Ready ? 'Verified' : 'Pending / Missing' }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Migration 002 (Profile &amp; Last Studied)</strong>
                        <span><code>profiles.avatar_path</code> &amp; <code>user_progress.last_lesson_id</code></span>
                      </div>
                      <span
                        class="admin-badge"
                        [class.is-ok]="diag.database.migration002ProfilesReady && diag.database.migration002ProgressReady"
                        [class.is-warn]="!(diag.database.migration002ProfilesReady && diag.database.migration002ProgressReady)"
                      >
                        {{
                          diag.database.migration002ProfilesReady && diag.database.migration002ProgressReady
                            ? 'Verified'
                            : 'Pending Migration 002'
                        }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Private Avatars Bucket</strong>
                        <span>
                          @if (diag.storage.avatarsBucketExists) {
                            {{ diag.storage.avatarsBucketPrivate ? 'Bucket exists (public = false)' : 'Bucket exists (WARNING: public = true)' }}
                          } @else {
                            Bucket "avatars" does not exist yet
                          }
                        </span>
                      </div>
                      <span
                        class="admin-badge"
                        [class.is-ok]="diag.storage.avatarsBucketExists && diag.storage.avatarsBucketPrivate === true"
                        [class.is-danger]="diag.storage.avatarsBucketExists && diag.storage.avatarsBucketPrivate === false"
                        [class.is-warn]="!diag.storage.avatarsBucketExists"
                      >
                        @if (diag.storage.avatarsBucketExists && diag.storage.avatarsBucketPrivate === true) {
                          Verified Private
                        } @else if (diag.storage.avatarsBucketExists && diag.storage.avatarsBucketPrivate === false) {
                          Public Risk
                        } @else {
                          Unavailable
                        }
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Migration 003 (Settings &amp; Audit Logs)</strong>
                        <span><code>platform_settings</code> &amp; <code>admin_audit_logs</code></span>
                      </div>
                      <span
                        class="admin-badge"
                        [class.is-ok]="diag.database.migration003SettingsReady && diag.database.migration003AuditLogsReady"
                        [class.is-warn]="!(diag.database.migration003SettingsReady && diag.database.migration003AuditLogsReady)"
                      >
                        {{
                          diag.database.migration003SettingsReady && diag.database.migration003AuditLogsReady
                            ? 'Verified'
                            : 'Pending Migration 003'
                        }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Migration 005 (CAS Sync &amp; Tombstones)</strong>
                        <span><code>user_progress.sync_version</code>, <code>tombstones</code> &amp; <code>custom_roadmaps.deleted_at</code></span>
                      </div>
                      <span
                        class="admin-badge"
                        [class.is-ok]="diag.database.migration005ProgressCasReady && diag.database.migration005CustomRoadmapsTombstoneReady"
                        [class.is-warn]="!(diag.database.migration005ProgressCasReady && diag.database.migration005CustomRoadmapsTombstoneReady)"
                      >
                        {{
                          diag.database.migration005ProgressCasReady && diag.database.migration005CustomRoadmapsTombstoneReady
                            ? 'Verified'
                            : 'Pending Migration 005'
                        }}
                      </span>
                    </div>

                    <div class="admin-diag-row">
                      <div>
                        <strong>Migration 006 (Dynamic Curriculum CMS)</strong>
                        <span><code>curriculum_tracks</code>, <code>curriculum_levels</code>, <code>curriculum_lessons</code>, <code>curriculum_releases</code></span>
                      </div>
                      <span
                        class="admin-badge"
                        [class.is-ok]="diag.database.migration006CurriculumTablesReady"
                        [class.is-warn]="!diag.database.migration006CurriculumTablesReady"
                      >
                        {{ diag.database.migration006CurriculumTablesReady ? 'Verified' : 'Pending Migration 006' }}
                      </span>
                    </div>
                  </div>
                </article>
              </div>
            }

            <div class="admin-panel admin-settings-panel">
              <div class="admin-panel-head">
                <div>
                  <h3>Platform Settings &amp; Policies</h3>
                  <p class="admin-subcopy">
                    Manage student registration, workspace banners, maintenance notices, and guest preview access.
                  </p>
                </div>
                <span class="admin-badge" [class.is-ok]="settingsTableReady()" [class.is-warn]="!settingsTableReady()">
                  {{ settingsTableReady() ? 'Database Active' : 'Defaults (Pending Migration 003)' }}
                </span>
              </div>

              <div class="admin-settings-grid">
                <article class="admin-setting-card">
                  <div class="admin-setting-head">
                    <div>
                      <strong>Student Registration</strong>
                      <p>Enforced on both <code>/register</code> and <code>POST /api/auth/register</code>.</p>
                    </div>
                    <span class="admin-badge" [class.is-ok]="regEnabledDraft()" [class.is-danger]="!regEnabledDraft()">
                      {{ regEnabledDraft() ? 'Open' : 'Closed' }}
                    </span>
                  </div>
                  <label class="admin-checkbox-row">
                    <input
                      type="checkbox"
                      [checked]="regEnabledDraft()"
                      (change)="regEnabledDraft.set($any($event.target).checked)"
                    />
                    <span>Allow new student account registration</span>
                  </label>
                  <div class="admin-setting-actions">
                    <button
                      type="button"
                      class="primary-btn"
                      [disabled]="savingKey() === 'registration_enabled' || !settingsTableReady()"
                      (click)="saveRegistrationSetting()"
                    >
                      {{ savingKey() === 'registration_enabled' ? 'Saving...' : 'Save Registration Policy' }}
                    </button>
                    <small>{{ formatSettingStatus('registration_enabled') }}</small>
                  </div>
                </article>

                <article class="admin-setting-card">
                  <div class="admin-setting-head">
                    <div>
                      <strong>Guest Preview Policy</strong>
                      <p>Controls free preview lessons visible to unauthenticated visitors.</p>
                    </div>
                    <span class="admin-badge" [class.is-ok]="guestEnabledDraft()" [class.is-warn]="!guestEnabledDraft()">
                      {{ guestEnabledDraft() ? guestLessonsDraft() + ' / track' : 'Disabled' }}
                    </span>
                  </div>
                  <label class="admin-checkbox-row">
                    <input
                      type="checkbox"
                      [checked]="guestEnabledDraft()"
                      (change)="guestEnabledDraft.set($any($event.target).checked)"
                    />
                    <span>Enable unauthenticated Guest Preview mode</span>
                  </label>
                  <label class="field-group">
                    <span>Free preview lessons per track (1–3)</span>
                    <select
                      [value]="guestLessonsDraft()"
                      [disabled]="!guestEnabledDraft()"
                      (change)="guestLessonsDraft.set(+$any($event.target).value)"
                    >
                      <option value="1">1 lesson per track (Default)</option>
                      <option value="2">2 lessons per track</option>
                      <option value="3">3 lessons per track</option>
                    </select>
                  </label>
                  <div class="admin-setting-actions">
                    <button
                      type="button"
                      class="primary-btn"
                      [disabled]="savingKey() === 'guest_preview_mode' || !settingsTableReady()"
                      (click)="saveGuestPreviewSetting()"
                    >
                      {{ savingKey() === 'guest_preview_mode' ? 'Saving...' : 'Save Guest Preview' }}
                    </button>
                    <small>{{ formatSettingStatus('guest_preview_mode') }}</small>
                  </div>
                </article>

                <article class="admin-setting-card">
                  <div class="admin-setting-head">
                    <div>
                      <strong>Announcement Banner</strong>
                      <p>Shows a dismiss-free notice bar across the student workspace.</p>
                    </div>
                    <span class="admin-badge" [class.is-ok]="bannerEnabledDraft()">
                      {{ bannerEnabledDraft() ? 'Visible' : 'Hidden' }}
                    </span>
                  </div>
                  <label class="admin-checkbox-row">
                    <input
                      type="checkbox"
                      [checked]="bannerEnabledDraft()"
                      (change)="bannerEnabledDraft.set($any($event.target).checked)"
                    />
                    <span>Display announcement banner</span>
                  </label>
                  <div class="custom-two-inline">
                    <label class="field-group">
                      <span>Banner Tone</span>
                      <select
                        [value]="bannerVariantDraft()"
                        (change)="bannerVariantDraft.set($any($event.target).value === 'warning' ? 'warning' : 'info')"
                      >
                        <option value="info">Info (Blue)</option>
                        <option value="warning">Warning (Amber)</option>
                      </select>
                    </label>
                    <label class="field-group">
                      <span>Message (max 280 chars)</span>
                      <input
                        type="text"
                        maxlength="280"
                        [value]="bannerMessageDraft()"
                        (input)="bannerMessageDraft.set($any($event.target).value)"
                        placeholder="e.g., New TypeScript exercises added!"
                      />
                    </label>
                  </div>
                  <div class="admin-setting-actions">
                    <button
                      type="button"
                      class="primary-btn"
                      [disabled]="savingKey() === 'announcement_banner' || !settingsTableReady()"
                      (click)="saveBannerSetting()"
                    >
                      {{ savingKey() === 'announcement_banner' ? 'Saving...' : 'Save Announcement' }}
                    </button>
                    <small>{{ formatSettingStatus('announcement_banner') }}</small>
                  </div>
                </article>

                <article class="admin-setting-card">
                  <div class="admin-setting-head">
                    <div>
                      <strong>Maintenance Mode Notice</strong>
                      <p>Shows a non-blocking maintenance banner without locking out admins.</p>
                    </div>
                    <span class="admin-badge" [class.is-warn]="maintenanceEnabledDraft()">
                      {{ maintenanceEnabledDraft() ? 'Active' : 'Inactive' }}
                    </span>
                  </div>
                  <label class="admin-checkbox-row">
                    <input
                      type="checkbox"
                      [checked]="maintenanceEnabledDraft()"
                      (change)="maintenanceEnabledDraft.set($any($event.target).checked)"
                    />
                    <span>Enable scheduled maintenance notice</span>
                  </label>
                  <label class="field-group">
                    <span>Maintenance Notice Message</span>
                    <input
                      type="text"
                      maxlength="280"
                      [value]="maintenanceMessageDraft()"
                      (input)="maintenanceMessageDraft.set($any($event.target).value)"
                      placeholder="Optional maintenance window note..."
                    />
                  </label>
                  <div class="admin-setting-actions">
                    <button
                      type="button"
                      class="primary-btn"
                      [disabled]="savingKey() === 'maintenance_mode' || !settingsTableReady()"
                      (click)="saveMaintenanceSetting()"
                    >
                      {{ savingKey() === 'maintenance_mode' ? 'Saving...' : 'Save Maintenance Notice' }}
                    </button>
                    <small>{{ formatSettingStatus('maintenance_mode') }}</small>
                  </div>
                </article>
              </div>
            </div>

            <div class="admin-panel">
              <div class="admin-panel-head">
                <div>
                  <h3>Admin Audit Log</h3>
                  <p class="admin-subcopy">
                    Chronological history of administrative actions recorded server-side.
                  </p>
                </div>
                <button
                  type="button"
                  class="secondary-btn"
                  [disabled]="loadingAuditLogs()"
                  (click)="loadAuditLogs(1)"
                >
                  {{ loadingAuditLogs() ? 'Loading...' : '↻ Refresh Logs' }}
                </button>
              </div>

              <div class="toolbar admin-audit-filters">
                <select
                  [value]="auditActionFilter()"
                  (change)="auditActionFilter.set($any($event.target).value); loadAuditLogs(1)"
                  aria-label="Filter audit logs by action"
                >
                  <option value="">All Actions</option>
                  @for (act of auditAvailableActions(); track act) {
                    <option [value]="act">{{ act }}</option>
                  }
                </select>
                <input
                  type="date"
                  [value]="auditDateFrom()"
                  (change)="auditDateFrom.set($any($event.target).value)"
                  aria-label="Audit logs start date"
                />
                <input
                  type="date"
                  [value]="auditDateTo()"
                  (change)="auditDateTo.set($any($event.target).value)"
                  aria-label="Audit logs end date"
                />
                <button type="button" class="primary-btn" (click)="loadAuditLogs(1)">Apply Filters</button>
                <button type="button" class="secondary-btn" (click)="resetAuditFilters()">Clear</button>
              </div>

              @if (auditError(); as err) {
                <div class="auth-error" role="alert">{{ err }}</div>
              }

              @if (!auditTableReady()) {
                <div class="empty-state">
                  Audit logging is ready in code and waiting for <code>public.admin_audit_logs</code> (Migration 003 pending).
                </div>
              } @else if (loadingAuditLogs() && !auditLogs().length) {
                <div class="empty-state">Loading audit history...</div>
              } @else if (auditLogs().length) {
                <div class="admin-table-wrap">
                  <table class="admin-table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Action</th>
                        <th>Target</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (log of auditLogs(); track log.id) {
                        <tr>
                          <td class="tabular">{{ formatDateTime(log.createdAt) }}</td>
                          <td><code>{{ log.action }}</code></td>
                          <td>
                            <span>{{ log.targetType }}</span>
                            @if (log.targetId) {
                              <small class="admin-audit-target-id"> · <code>{{ log.targetId }}</code></small>
                            }
                          </td>
                          <td><code class="admin-audit-meta">{{ formatAuditMetadata(log.metadata) }}</code></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>

                <div class="admin-pagination">
                  <span class="tabular">
                    Page {{ auditPage() }} · Showing {{ auditLogs().length }} of {{ auditTotalCount() }} entries
                  </span>
                  <div class="admin-row-actions">
                    <button
                      type="button"
                      class="secondary-btn"
                      [disabled]="auditPage() <= 1 || loadingAuditLogs()"
                      (click)="loadAuditLogs(auditPage() - 1)"
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      class="secondary-btn"
                      [disabled]="auditPage() * auditPageSize >= auditTotalCount() || loadingAuditLogs()"
                      (click)="loadAuditLogs(auditPage() + 1)"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              } @else {
                <div class="empty-state">No audit log entries match the selected filters.</div>
              }
            </div>
          </section>
        }
      </main>
    </div>
  `,
})
export class AdminDashboardComponent implements OnInit {
  readonly store = inject(TrackerStoreService);
  private readonly adminApi = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeTab = signal<AdminTab>('overview');
  readonly overview = signal<AdminOverviewStats | null>(null);
  readonly loadingOverview = signal(false);
  readonly overviewError = signal('');

  readonly students = signal<AdminStudentSummary[]>([]);
  readonly loadingStudents = signal(false);
  readonly studentsError = signal('');
  readonly studentSearch = signal('');
  readonly studentStatusFilter = signal('all');
  readonly studentPage = signal(1);
  readonly studentPageSize = 12;
  readonly studentTotalCount = signal(0);
  readonly studentTotalPages = signal(1);
  readonly studentStatusCounts = signal({
    all: 0,
    active: 0,
    unconfirmed: 0,
    suspended: 0,
  });
  readonly selectedStudent = signal<AdminStudentDetail | null>(null);
  private readonly brokenAvatarUrls = signal<Set<string>>(new Set());

  // Phase 2B.2a & 2B.2b-B4: Curriculum Explorer, Draft CMS & Publishing
  readonly curriculum = signal<AdminCurriculumResponse | null>(null);
  readonly loadingCurriculum = signal(false);
  readonly curriculumError = signal('');
  readonly curriculumMode = signal<'published' | 'draft'>('published');
  readonly showArchivedInDraft = signal(false);
  readonly showMilestonesEditor = signal(true);
  readonly cmsBusy = signal(false);
  readonly curriculumSearch = signal('');
  readonly curriculumTrackFilter = signal('all');
  readonly curriculumDifficultyFilter = signal<AdminCurriculumDifficultyFilter>('all');
  readonly curriculumPreviewFilter = signal<AdminCurriculumPreviewFilter>('all');
  readonly expandedCurriculumTrackIds = signal<Set<string>>(new Set());
  readonly expandedCurriculumLevelIds = signal<Set<string>>(new Set());
  readonly previewTarget = signal<{
    track: AdminCurriculumTrack;
    level: AdminCurriculumLevel;
    lesson: AdminCurriculumLesson;
    audience: 'student' | 'guest';
  } | null>(null);

  readonly resourceCategories = RESOURCE_CATEGORY_ORDER;
  readonly nestedTrackBuilderState = signal<DraftTrackBuilderState | null>(null);
  readonly trackEditorOpen = signal(false);
  readonly trackEditorMode = signal<'create' | 'edit'>('create');
  readonly trackEditorError = signal('');
  readonly levelEditorOpen = signal(false);
  readonly levelEditorMode = signal<'create' | 'edit'>('create');
  readonly levelEditorTrackId = signal('');
  readonly milestoneEditorOpen = signal(false);
  readonly milestoneEditorMode = signal<'create' | 'edit'>('create');
  readonly lessonEditorOpen = signal(false);
  readonly lessonEditorMode = signal<'create' | 'edit'>('create');
  readonly lessonEditorTrackId = signal('');
  readonly lessonEditorLevelId = signal('');
  readonly lessonEditorErrors = signal<string[]>([]);
  readonly lessonChecklistDraft = signal<Array<{ id?: string; legacyKey?: string; text: string }>>([]);
  readonly lessonArResourcesDraft = signal<Array<Partial<ResourceItem>>>([]);
  readonly lessonEnResourcesDraft = signal<Array<Partial<ResourceItem>>>([]);
  readonly lessonExercisesDraft = signal<Array<Partial<ExerciseItem>>>([]);

  readonly trackForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    shortName: new FormControl('', { nonNullable: true }),
    icon: new FormControl('', { nonNullable: true }),
    accentColor: new FormControl('#2563eb', { nonNullable: true }),
    roadmapUrl: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly levelForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly milestoneForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    stage: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    target: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    secondaryTarget: new FormControl('', { nonNullable: true }),
    next: new FormControl('', { nonNullable: true }),
    requiredText: new FormControl('', { nonNullable: true }),
    recommendedText: new FormControl('', { nonNullable: true }),
    prerequisitesText: new FormControl('', { nonNullable: true }),
    skillsText: new FormControl('', { nonNullable: true }),
    parallelText: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
  });

  readonly lessonForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    difficulty: new FormControl<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner', {
      nonNullable: true,
    }),
    studyTime: new FormControl('45 min', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    keywordsText: new FormControl('', { nonNullable: true }),
    learningOutcomesText: new FormControl('', { nonNullable: true }),
  });

  // Phase 2A: Security, Diagnostics, Platform Settings & Audit Logs
  readonly diagnostics = signal<AdminInfrastructureDiagnostics | null>(null);
  readonly settingsList = signal<AdminPlatformSettingItem[]>([]);
  readonly settingsTableReady = signal(false);
  readonly loadingSecurity = signal(false);
  readonly securityError = signal('');
  readonly savingKey = signal<PlatformSettingKey | null>(null);

  readonly regEnabledDraft = signal(true);
  readonly bannerEnabledDraft = signal(false);
  readonly bannerVariantDraft = signal<'info' | 'warning'>('info');
  readonly bannerMessageDraft = signal('');
  readonly maintenanceEnabledDraft = signal(false);
  readonly maintenanceMessageDraft = signal('');
  readonly guestEnabledDraft = signal(true);
  readonly guestLessonsDraft = signal(1);

  readonly auditTableReady = signal(true);
  readonly auditLogs = signal<AdminAuditLogItem[]>([]);
  readonly auditAvailableActions = signal<string[]>([]);
  readonly auditPage = signal(1);
  readonly auditPageSize = 15;
  readonly auditTotalCount = signal(0);
  readonly loadingAuditLogs = signal(false);
  readonly auditError = signal('');
  readonly auditActionFilter = signal('');
  readonly auditDateFrom = signal('');
  readonly auditDateTo = signal('');

  readonly profileEditForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly isBaselineReady = computed(() => {
    const curr = this.curriculum();
    return Boolean(curr?.baselineReady ?? curr?.seeded);
  });

  readonly visibleMilestones = computed<MilestoneItem[]>(() => {
    const curr = this.curriculum();
    const list = curr?.milestones || [];
    const includeArchived = this.curriculumMode() === 'draft' && this.showArchivedInDraft();
    return includeArchived ? list : list.filter((m) => !m.isArchived);
  });

  readonly hasCurriculumFilters = computed(
    () =>
      Boolean(this.curriculumSearch().trim()) ||
      this.curriculumTrackFilter() !== 'all' ||
      this.curriculumDifficultyFilter() !== 'all' ||
      this.curriculumPreviewFilter() !== 'all',
  );

  readonly filteredCurriculumTracks = computed<AdminCurriculumTrack[]>(() => {
    const curr = this.curriculum();
    if (!curr) return [];

    const q = this.curriculumSearch().trim().toLowerCase();
    const trackFilter = this.curriculumTrackFilter();
    const diffFilter = this.curriculumDifficultyFilter();
    const previewFilter = this.curriculumPreviewFilter();
    const isDraft = this.curriculumMode() === 'draft';
    const includeArchived = isDraft && this.showArchivedInDraft();

    const out: AdminCurriculumTrack[] = [];
    for (const track of curr.tracks) {
      if (!includeArchived && track.isArchived) continue;
      if (trackFilter !== 'all' && track.trackId !== trackFilter) continue;

      const filteredLevels: AdminCurriculumLevel[] = [];
      for (const lvl of track.levels) {
        if (!includeArchived && lvl.isArchived) continue;
        const matchingLessons = lvl.lessons.filter((les) => {
          if (!includeArchived && les.isArchived) return false;
          if (diffFilter !== 'all' && les.difficulty !== diffFilter) return false;
          if (previewFilter === 'free' && !les.guestPreviewEligible) return false;
          if (previewFilter === 'protected' && les.guestPreviewEligible) return false;
          if (!q) return true;
          const hay = [
            track.trackId,
            track.trackName,
            track.shortName,
            lvl.id,
            lvl.name,
            les.id,
            les.title,
            les.description,
            ...les.keywords,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });

        const keepEmptyDraftLevel = isDraft && !q && diffFilter === 'all' && previewFilter === 'all';
        if (matchingLessons.length > 0 || keepEmptyDraftLevel) {
          filteredLevels.push({
            ...lvl,
            lessons: matchingLessons,
          });
        }
      }

      const keepEmptyDraftTrack = isDraft && !q && diffFilter === 'all' && previewFilter === 'all';
      if (filteredLevels.length > 0 || keepEmptyDraftTrack) {
        out.push({
          ...track,
          levels: filteredLevels,
        });
      }
    }
    return out;
  });

  readonly filteredCurriculumSummary = computed(() => {
    const tracks = this.filteredCurriculumTracks();
    let levelsCount = 0;
    let lessonsCount = 0;
    for (const t of tracks) {
      levelsCount += t.levels.length;
      for (const l of t.levels) {
        lessonsCount += l.lessons.length;
      }
    }
    return {
      tracksCount: tracks.length,
      levelsCount,
      lessonsCount,
    };
  });

  readonly studentRangeStart = computed(() => {
    const total = this.studentTotalCount();
    if (!total || !this.students().length) return 0;
    return (this.studentPage() - 1) * this.studentPageSize + 1;
  });

  readonly studentRangeEnd = computed(() => {
    const start = this.studentRangeStart();
    if (!start) return 0;
    return start + this.students().length - 1;
  });

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tab = params.get('tab');
        if (tab === 'students') {
          this.selectStudentsTab();
        } else if (tab === 'curriculum') {
          this.selectCurriculumTab();
        } else if (tab === 'security') {
          this.selectSecurityTab();
        } else if (tab === 'overview') {
          this.activeTab.set('overview');
        }
      });

    void this.loadOverview();
  }

  async loadOverview(): Promise<void> {
    this.loadingOverview.set(true);
    this.overviewError.set('');
    try {
      const data = await this.adminApi.fetchOverview();
      this.overview.set(data);
    } catch (err) {
      this.overviewError.set(err instanceof Error ? err.message : 'Unable to load platform overview.');
    } finally {
      this.loadingOverview.set(false);
    }
  }

  selectStudentsTab(): void {
    this.activeTab.set('students');
    if (!this.students().length && !this.loadingStudents()) {
      void this.loadStudents(1);
    }
  }

  setStudentStatusFilter(status: string): void {
    this.studentStatusFilter.set(status);
    void this.loadStudents(1);
  }

  resetStudentFilters(): void {
    this.studentSearch.set('');
    this.studentStatusFilter.set('all');
    void this.loadStudents(1);
  }

  async loadStudents(page = 1): Promise<void> {
    this.loadingStudents.set(true);
    this.studentsError.set('');
    try {
      const res = await this.adminApi.fetchStudentsPage({
        search: this.studentSearch(),
        status: this.studentStatusFilter(),
        page,
        pageSize: this.studentPageSize,
      });
      this.students.set(res.students || []);
      this.studentPage.set(res.page || 1);
      this.studentTotalCount.set(res.totalCount || 0);
      this.studentTotalPages.set(res.totalPages || 1);
      if (res.statusCounts) {
        this.studentStatusCounts.set(res.statusCounts);
      }
    } catch (err) {
      this.studentsError.set(err instanceof Error ? err.message : 'Failed to load student accounts.');
    } finally {
      this.loadingStudents.set(false);
    }
  }

  studentAvatarUrl(raw?: string | null): string | null {
    const clean = (raw || '').trim();
    if (!clean || this.brokenAvatarUrls().has(clean)) return null;
    return clean;
  }

  markAvatarBroken(url: string): void {
    this.brokenAvatarUrls.update((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  getStudentInitials(fullName: string, email: string): string {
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

  async inspectStudent(userId: string): Promise<void> {
    try {
      const detail = await this.adminApi.fetchStudentDetail(userId);
      this.selectedStudent.set(detail);
      this.profileEditForm.setValue({ fullName: detail.fullName || '' });
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Unable to load student details.',
        'error',
      );
    }
  }

  async saveStudentName(userId: string): Promise<void> {
    const fullName = this.profileEditForm.controls.fullName.value.trim();
    if (!fullName) return;

    try {
      const res = await this.adminApi.updateStudentAccount(userId, 'updateProfile', fullName);
      this.store.showToast(
        res.auditLogged === false
          ? 'Student profile updated, but the audit log could not be recorded.'
          : 'Student profile updated.',
        res.auditLogged === false ? 'default' : 'success',
      );
      await Promise.all([this.loadStudents(this.studentPage()), this.inspectStudent(userId)]);
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to update student name.',
        'error',
      );
    }
  }

  async toggleSuspend(student: AdminStudentSummary): Promise<void> {
    const action = student.suspended ? 'activate' : 'suspend';
    const confirmed = await this.store.askConfirm(
      student.suspended ? 'Reactivate Student Account' : 'Suspend Student Account',
      student.suspended
        ? `Restore access for ${student.email}?`
        : `Suspend ${student.email}? They will be blocked from signing in until reactivated.`,
      student.suspended ? 'Reactivate' : 'Suspend Account',
    );
    if (!confirmed) return;

    try {
      const res = await this.adminApi.updateStudentAccount(student.id, action);
      const baseMsg = student.suspended ? 'Student account reactivated.' : 'Student account suspended.';
      this.store.showToast(
        res.auditLogged === false
          ? `${baseMsg} (Audit log could not be recorded.)`
          : baseMsg,
        res.auditLogged === false ? 'default' : 'success',
      );
      await this.loadStudents(this.studentPage());
      if (this.selectedStudent()?.id === student.id) {
        await this.inspectStudent(student.id);
      }
      await this.loadOverview();
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : 'Failed to update account status.',
        'error',
      );
    }
  }

  selectCurriculumTab(): void {
    this.activeTab.set('curriculum');
    if (!this.curriculum() && !this.loadingCurriculum()) {
      void this.loadCurriculum();
    }
  }

  setCurriculumMode(mode: 'published' | 'draft'): void {
    if (this.curriculumMode() === mode) return;
    this.curriculumMode.set(mode);
    void this.loadCurriculum();
  }

  async loadCurriculum(): Promise<void> {
    this.loadingCurriculum.set(true);
    this.curriculumError.set('');
    try {
      const data = await this.adminApi.fetchCurriculum({ mode: this.curriculumMode() });
      this.curriculum.set(data);
      if (this.expandedCurriculumTrackIds().size === 0 && data.tracks.length > 0) {
        const firstTrack = data.tracks[0];
        this.expandedCurriculumTrackIds.set(new Set([firstTrack.trackId]));
        if (firstTrack.levels.length > 0) {
          this.expandedCurriculumLevelIds.set(new Set([firstTrack.levels[0].id]));
        }
      }
    } catch (err) {
      this.curriculumError.set(
        err instanceof Error ? err.message : 'Unable to load curriculum explorer.',
      );
    } finally {
      this.loadingCurriculum.set(false);
    }
  }

  private handleCmsError(err: unknown, fallback: string): void {
    if (err instanceof AdminApiError && err.code === 'MIGRATION_006_REQUIRED') {
      this.store.showToast(
        'Migration 006 is required before editing or publishing curriculum content.',
        'error',
      );
      return;
    }
    this.store.showToast(err instanceof Error ? err.message : fallback, 'error');
  }

  async seedCurriculumBaseline(): Promise<void> {
    const confirmed = await this.store.askConfirm(
      'Seed Official Curriculum Baseline',
      'Import missing tracks, levels, lessons, and milestones from the static baseline into draft CMS tables? Existing database edits are preserved idempotently.',
      'Seed Baseline',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      const res = await this.adminApi.mutateCurriculum('seedBaseline');
      this.curriculumMode.set('draft');
      await Promise.all([this.loadCurriculum(), this.store.curriculumStore.hydrateFromApi(undefined, true)]);
      this.store.showToast(
        `Baseline seeded (${res.seededTracks ?? 0} tracks, ${res.seededLessons ?? 0} lessons).`,
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to seed curriculum baseline.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async syncCurriculumBaselineResources(): Promise<void> {
    const confirmed = await this.store.askConfirm(
      'Sync Official Lesson Resources & Practice',
      'Update official baseline lessons in the draft workspace with the latest topic-specific Arabic/English resources and no-login exercises? Custom lessons, sort order, archive states, and student progress stay untouched. Click Publish Draft Release afterward to push updates live.',
      'Sync Resources',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      const res = await this.adminApi.mutateCurriculum('syncBaselineResources');
      this.curriculumMode.set('draft');
      await this.loadCurriculum();
      this.store.showToast(
        `Synced official resources across ${res.updatedLessons ?? 0} lessons (${res.insertedMissingLessons ?? 0} missing added) in draft. Click Publish Draft Release to push live.`,
        res.auditLogged === false ? 'default' : 'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to sync official lesson resources.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async publishCurriculumDraft(): Promise<void> {
    const confirmed = await this.store.askConfirm(
      'Publish Curriculum Draft Release',
      'Publish the active draft workspace (excluding archived items) to live students? Student progress maps remain untouched.',
      'Publish Release',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      const res = await this.adminApi.mutateCurriculum('publishDraft', {
        notes: `Published from Super Admin Console`,
      });
      await Promise.all([
        this.loadCurriculum(),
        this.store.curriculumStore.hydrateFromApi(undefined, true),
        this.loadOverview(),
      ]);
      this.store.showToast(
        `Published curriculum release v${res.version ?? '?'}.`,
        res.auditLogged === false ? 'default' : 'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to publish draft curriculum.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  openNewTrackEditor(): void {
    this.trackEditorError.set('');
    this.trackEditorOpen.set(false);
    this.nestedTrackBuilderState.set(createEmptyTrackBuilder());
  }

  openEditTrackEditor(track: AdminCurriculumTrack): void {
    this.trackEditorError.set('');
    this.trackEditorOpen.set(false);
    this.nestedTrackBuilderState.set(hydrateTrackBuilderFromTrack(track));
  }

  closeNestedTrackBuilder(): void {
    this.nestedTrackBuilderState.set(null);
  }

  async onNestedBuilderSaved(event: { closeAfter: boolean }): Promise<void> {
    await this.loadCurriculum();
    if (event.closeAfter) {
      this.nestedTrackBuilderState.set(null);
    }
  }

  openNestedLessonPreview(event: {
    track: AdminCurriculumTrack;
    level: AdminCurriculumLevel;
    lesson: AdminCurriculumLesson;
  }): void {
    this.previewTarget.set({ ...event, audience: 'student' });
  }

  closeTrackEditor(): void {
    this.trackEditorError.set('');
    this.trackEditorOpen.set(false);
  }

  async saveTrackEditor(): Promise<void> {
    this.trackEditorError.set('');
    const raw = this.trackForm.getRawValue();
    if (raw.name.trim().length < 2) {
      this.trackEditorError.set('Track name must be at least 2 characters.');
      return;
    }
    if (!isValidOptionalHttpUrl(raw.roadmapUrl)) {
      this.trackEditorError.set('Roadmap URL must start with http:// or https://.');
      return;
    }
    const isCreate = this.trackEditorMode() === 'create';
    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        isCreate ? 'createTrack' : 'updateTrack',
        isCreate
          ? {
              id: raw.id.trim(),
              name: raw.name.trim(),
              shortName: raw.shortName.trim(),
              icon: raw.icon.trim(),
              accentColor: raw.accentColor.trim(),
              roadmapUrl: raw.roadmapUrl.trim(),
              description: raw.description.trim(),
            }
          : {
              trackId: raw.id.trim(),
              name: raw.name.trim(),
              shortName: raw.shortName.trim(),
              icon: raw.icon.trim(),
              accentColor: raw.accentColor.trim(),
              roadmapUrl: raw.roadmapUrl.trim(),
              description: raw.description.trim(),
            },
        isCreate ? 'POST' : 'PATCH',
      );
      this.trackEditorOpen.set(false);
      await this.loadCurriculum();
      this.store.showToast(isCreate ? 'Track added to draft.' : 'Track updated in draft.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save track.';
      this.trackEditorError.set(msg);
      this.handleCmsError(err, 'Failed to save track.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async moveTrackOrder(index: number, delta: -1 | 1): Promise<void> {
    const fullIds = (this.curriculum()?.tracks || []).map((t) => t.trackId);
    const visibleIds = this.filteredCurriculumTracks().map((t) => t.trackId);
    const orderedIds = buildCompleteSiblingReorder(fullIds, visibleIds, index, delta);
    if (!orderedIds) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum('reorderTracks', { orderedIds }, 'PATCH');
      await this.loadCurriculum();
    } catch (err) {
      this.handleCmsError(err, 'Failed to reorder tracks.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async toggleTrackArchive(track: AdminCurriculumTrack): Promise<void> {
    if (!track.isArchived) {
      this.cmsBusy.set(true);
      let impactMsg = `Archive track "${track.trackName}" in the draft workspace?`;
      try {
        const impact = await this.adminApi.checkCurriculumImpact('track', track.trackId);
        if (impact.studentsWithProgressCount > 0 || impact.customResourcesCount > 0) {
          impactMsg = `Warning: ${impact.studentsWithProgressCount} student(s) have completed progress across ${impact.affectedLessonsCount} lesson(s) and ${impact.customResourcesCount} custom resource(s) exist in "${track.trackName}". Archiving hides it from future releases without deleting historical progress. Continue?`;
        }
      } catch {
        // Fallback confirmation copy
      } finally {
        this.cmsBusy.set(false);
      }
      const ok = await this.store.askConfirm('Archive Official Track', impactMsg, 'Archive Track');
      if (!ok) return;
    }

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        track.isArchived ? 'restoreTrack' : 'archiveTrack',
        { trackId: track.trackId },
        'PATCH',
      );
      await this.loadCurriculum();
      this.store.showToast(
        track.isArchived ? 'Track restored in draft.' : 'Track archived in draft.',
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to update track archive state.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async deleteCurriculumTrack(track: AdminCurriculumTrack): Promise<void> {
    if (this.cmsBusy()) return;
    const confirmed = await this.store.askConfirm(
      'Delete Draft Track?',
      `Permanently remove "${track.trackName}" and its levels/lessons from the draft workspace? If this track is already published or referenced by student progress or milestones, archiving will be offered instead.`,
      'Delete Track',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteTrack', { trackId: track.trackId }, 'PATCH');
      await this.loadCurriculum();
      this.store.showToast('Unpublished draft track deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Track Instead?',
          `${err.message} Archive "${track.trackName}" instead so student progress stays safe?`,
          'Archive Track',
        );
        if (archiveOk) {
          try {
            await this.adminApi.mutateCurriculum('archiveTrack', { trackId: track.trackId }, 'PATCH');
            await this.loadCurriculum();
            this.store.showToast('Track archived in draft.', 'success');
          } catch (archiveErr) {
            this.handleCmsError(archiveErr, 'Failed to archive track.');
          }
        }
      } else {
        this.handleCmsError(err, 'Failed to delete track.');
      }
    } finally {
      this.cmsBusy.set(false);
    }
  }

  openNewLevelEditor(trackId: string): void {
    this.levelEditorMode.set('create');
    this.levelEditorTrackId.set(trackId);
    this.levelForm.controls.id.enable();
    this.levelForm.setValue({ id: '', name: '', description: '' });
    this.levelEditorOpen.set(true);
  }

  openEditLevelEditor(trackId: string, level: AdminCurriculumLevel): void {
    this.levelEditorMode.set('edit');
    this.levelEditorTrackId.set(trackId);
    this.levelForm.controls.id.disable();
    this.levelForm.setValue({
      id: level.id,
      name: level.name,
      description: level.description || '',
    });
    this.levelEditorOpen.set(true);
  }

  closeLevelEditor(): void {
    this.levelEditorOpen.set(false);
  }

  async saveLevelEditor(): Promise<void> {
    if (this.levelForm.invalid) return;
    const raw = this.levelForm.getRawValue();
    const isCreate = this.levelEditorMode() === 'create';
    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        isCreate ? 'createLevel' : 'updateLevel',
        isCreate
          ? {
              trackId: this.levelEditorTrackId(),
              id: raw.id.trim(),
              name: raw.name.trim(),
              description: raw.description.trim(),
            }
          : {
              levelId: raw.id.trim(),
              name: raw.name.trim(),
              description: raw.description.trim(),
            },
        isCreate ? 'POST' : 'PATCH',
      );
      this.levelEditorOpen.set(false);
      await this.loadCurriculum();
      this.store.showToast(isCreate ? 'Level created in draft.' : 'Level updated in draft.', 'success');
    } catch (err) {
      this.handleCmsError(err, 'Failed to save level.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async moveLevelOrder(track: AdminCurriculumTrack, index: number, delta: -1 | 1): Promise<void> {
    const fullTrack = this.curriculum()?.tracks.find((t) => t.trackId === track.trackId) ?? track;
    const fullIds = fullTrack.levels.map((l) => l.id);
    const visibleIds = track.levels.map((l) => l.id);
    const orderedIds = buildCompleteSiblingReorder(fullIds, visibleIds, index, delta);
    if (!orderedIds) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        'reorderLevels',
        { trackId: track.trackId, orderedIds },
        'PATCH',
      );
      await this.loadCurriculum();
    } catch (err) {
      this.handleCmsError(err, 'Failed to reorder levels.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async toggleLevelArchive(level: AdminCurriculumLevel): Promise<void> {
    if (!level.isArchived) {
      this.cmsBusy.set(true);
      let impactMsg = `Archive level "${level.name}" in the draft workspace?`;
      try {
        const impact = await this.adminApi.checkCurriculumImpact('level', level.id);
        if (impact.studentsWithProgressCount > 0 || impact.customResourcesCount > 0) {
          impactMsg = `Warning: ${impact.studentsWithProgressCount} student(s) have completed progress and ${impact.customResourcesCount} custom resource(s) exist inside "${level.name}". Archiving preserves existing student progress safely. Continue?`;
        }
      } catch {
        // Fallback confirmation copy
      } finally {
        this.cmsBusy.set(false);
      }
      const ok = await this.store.askConfirm('Archive Curriculum Level', impactMsg, 'Archive Level');
      if (!ok) return;
    }

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        level.isArchived ? 'restoreLevel' : 'archiveLevel',
        { levelId: level.id },
        'PATCH',
      );
      await this.loadCurriculum();
      this.store.showToast(
        level.isArchived ? 'Level restored in draft.' : 'Level archived in draft.',
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to update level archive state.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async deleteCurriculumLevel(level: AdminCurriculumLevel): Promise<void> {
    if (this.cmsBusy()) return;
    const confirmed = await this.store.askConfirm(
      'Delete Draft Level?',
      `Permanently remove "${level.name}" and its draft lessons from the draft workspace? If it is already published or referenced by student progress or milestones, archiving will be offered instead.`,
      'Delete Level',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteLevel', { levelId: level.id }, 'PATCH');
      await this.loadCurriculum();
      this.store.showToast('Unpublished draft level deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Level Instead?',
          `${err.message} Archive "${level.name}" instead so student progress stays safe?`,
          'Archive Level',
        );
        if (archiveOk) {
          try {
            await this.adminApi.mutateCurriculum('archiveLevel', { levelId: level.id }, 'PATCH');
            await this.loadCurriculum();
            this.store.showToast('Level archived in draft.', 'success');
          } catch (archiveErr) {
            this.handleCmsError(archiveErr, 'Failed to archive level.');
          }
        }
      } else {
        this.handleCmsError(err, 'Failed to delete level.');
      }
    } finally {
      this.cmsBusy.set(false);
    }
  }

  openNewLessonEditor(trackId: string, levelId: string): void {
    this.lessonEditorErrors.set([]);
    this.lessonEditorMode.set('create');
    this.lessonEditorTrackId.set(trackId);
    this.lessonEditorLevelId.set(levelId);
    this.lessonForm.controls.id.enable();
    this.lessonForm.setValue({
      id: '',
      title: '',
      difficulty: 'Beginner',
      studyTime: '45 min',
      description: '',
      keywordsText: '',
      learningOutcomesText: '',
    });
    this.lessonChecklistDraft.set([]);
    this.lessonArResourcesDraft.set([]);
    this.lessonEnResourcesDraft.set([]);
    this.lessonExercisesDraft.set([]);
    this.lessonEditorOpen.set(true);
  }

  openEditLessonEditor(trackId: string, levelId: string, item: AdminCurriculumLesson): void {
    const les = item.lesson;
    this.lessonEditorErrors.set([]);
    this.lessonEditorMode.set('edit');
    this.lessonEditorTrackId.set(trackId);
    this.lessonEditorLevelId.set(levelId);
    this.lessonForm.controls.id.disable();
    this.lessonForm.setValue({
      id: les.id,
      title: les.title,
      difficulty: les.difficulty,
      studyTime: les.studyTime || '45 min',
      description: les.description || '',
      keywordsText: (les.keywords || []).join(', '),
      learningOutcomesText: (les.learningOutcomes || []).join('\n'),
    });
    this.lessonChecklistDraft.set(
      (les.completionChecklist || []).map((entry) =>
        typeof entry === 'string'
          ? { text: entry }
          : { id: entry.id, legacyKey: entry.legacyKey, text: entry.text },
      ),
    );
    this.lessonArResourcesDraft.set(
      (les.mainResources?.ar || []).map((r) => ({ ...r, legacyIds: [...(r.legacyIds || [])] })),
    );
    this.lessonEnResourcesDraft.set(
      (les.mainResources?.en || []).map((r) => ({ ...r, legacyIds: [...(r.legacyIds || [])] })),
    );
    this.lessonExercisesDraft.set((les.exercises || []).map((ex) => ({ ...ex })));
    this.lessonEditorOpen.set(true);
  }

  closeLessonEditor(): void {
    this.lessonEditorErrors.set([]);
    this.lessonEditorOpen.set(false);
  }

  addDraftChecklistRow(): void {
    this.lessonChecklistDraft.update((prev) => [...prev, { text: '' }]);
  }

  updateDraftChecklistText(index: number, text: string): void {
    this.lessonChecklistDraft.update((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, text } : row)),
    );
  }

  removeDraftChecklistRow(index: number): void {
    this.lessonChecklistDraft.update((prev) => prev.filter((_, idx) => idx !== index));
  }

  addDraftResourceRow(lang: 'ar' | 'en'): void {
    const blank: Partial<ResourceItem> = {
      legacyIds: [],
      title: '',
      author: 'Curated Resource',
      language: lang === 'ar' ? 'Arabic' : 'English',
      type: lang === 'ar' ? 'Articles & Tutorials' : 'Official Documentation',
      format: lang === 'ar' ? 'Article' : 'Documentation',
      url: '',
      why: '',
      cta: 'Open Resource',
    };
    if (lang === 'ar') {
      this.lessonArResourcesDraft.update((prev) => [...prev, blank]);
    } else {
      this.lessonEnResourcesDraft.update((prev) => [...prev, blank]);
    }
  }

  updateDraftResourceField(
    lang: 'ar' | 'en',
    index: number,
    field: keyof ResourceItem,
    value: string,
  ): void {
    const updater = (prev: Array<Partial<ResourceItem>>) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              ...row,
              [field]: field === 'type' ? (value as ResourceCategory) : value,
            }
          : row,
      );
    if (lang === 'ar') {
      this.lessonArResourcesDraft.update(updater);
    } else {
      this.lessonEnResourcesDraft.update(updater);
    }
  }

  removeDraftResourceRow(lang: 'ar' | 'en', index: number): void {
    if (lang === 'ar') {
      this.lessonArResourcesDraft.update((prev) => prev.filter((_, idx) => idx !== index));
    } else {
      this.lessonEnResourcesDraft.update((prev) => prev.filter((_, idx) => idx !== index));
    }
  }

  addDraftExerciseRow(): void {
    this.lessonExercisesDraft.update((prev) => [
      ...prev,
      { title: '', description: '', level: 'Easy', topic: 'Practice', url: '' },
    ]);
  }

  updateDraftExerciseField(index: number, field: keyof ExerciseItem, value: string): void {
    this.lessonExercisesDraft.update((prev) =>
      prev.map((row, idx) =>
        idx === index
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
    );
  }

  removeDraftExerciseRow(index: number): void {
    this.lessonExercisesDraft.update((prev) => prev.filter((_, idx) => idx !== index));
  }

  previewEditedLesson(): void {
    const raw = this.lessonForm.getRawValue();
    const track = this.curriculum()?.tracks.find((t) => t.trackId === this.lessonEditorTrackId());
    const level = track?.levels.find((l) => l.id === this.lessonEditorLevelId());
    if (!track || !level) return;

    const checklist: ChecklistItem[] = this.lessonChecklistDraft()
      .filter((c) => c.text.trim())
      .map((c, idx) => ({
        id: c.id || `preview-chk-${idx}`,
        text: c.text.trim(),
        ...(c.legacyKey ? { legacyKey: c.legacyKey } : {}),
      }));

    const mapResources = (rows: Array<Partial<ResourceItem>>, lang: 'ar' | 'en'): ResourceItem[] =>
      rows
        .filter((r) => r.title?.trim() && r.url?.trim())
        .map((r, idx) => ({
          id: r.id || `preview-res-${lang}-${idx}`,
          legacyIds: Array.isArray(r.legacyIds) ? r.legacyIds : [],
          title: (r.title || '').trim(),
          author: (r.author || 'Curated Resource').trim(),
          language: lang === 'ar' ? 'Arabic' : 'English',
          type: (r.type as ResourceCategory) || 'Articles & Tutorials',
          format: (r.format || 'Guide').trim(),
          url: (r.url || '').trim(),
          why: (r.why || '').trim(),
          cta: (r.cta || 'Open Resource').trim(),
        }));

    const exercises: ExerciseItem[] = this.lessonExercisesDraft()
      .filter((ex) => ex.title?.trim())
      .map((ex, idx) => ({
        id: ex.id || `preview-ex-${idx}`,
        ...(ex.legacyKey ? { legacyKey: ex.legacyKey } : {}),
        title: (ex.title || '').trim(),
        description: (ex.description || '').trim(),
        level: ex.level === 'Medium' || ex.level === 'Hard' ? ex.level : 'Easy',
        topic: (ex.topic || 'Practice').trim(),
        url: (ex.url || '').trim(),
      }));

    const ar = mapResources(this.lessonArResourcesDraft(), 'ar');
    const en = mapResources(this.lessonEnResourcesDraft(), 'en');
    const keywords = raw.keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    const outcomes = raw.learningOutcomesText
      .split('\n')
      .map((k) => k.trim())
      .filter(Boolean);

    const previewLesson: AdminCurriculumLesson = {
      id: raw.id.trim() || 'draft-lesson',
      title: raw.title.trim() || 'Untitled Draft Lesson',
      description: raw.description.trim(),
      difficulty: raw.difficulty,
      studyTime: raw.studyTime.trim() || '45 min',
      keywords,
      learningOutcomesCount: outcomes.length,
      checklistCount: checklist.length,
      arabicResourcesCount: ar.length,
      englishResourcesCount: en.length,
      exercisesCount: exercises.length,
      guestPreviewEligible: false,
      completedStudentsCount: 0,
      completionRatePct: 0,
      customResourcesCount: 0,
      lesson: {
        id: raw.id.trim() || 'draft-lesson',
        title: raw.title.trim() || 'Untitled Draft Lesson',
        description: raw.description.trim(),
        difficulty: raw.difficulty,
        studyTime: raw.studyTime.trim() || '45 min',
        keywords,
        learningOutcomes: outcomes,
        completionChecklist: checklist,
        mainResources: { ar, en },
        exercises,
      },
    };

    this.previewTarget.set({ track, level, lesson: previewLesson, audience: 'student' });
  }

  validateLessonEditorDraft(): string[] {
    const errors: string[] = [];
    const raw = this.lessonForm.getRawValue();
    if (raw.title.trim().length < 2) {
      errors.push('Lesson title must be at least 2 characters.');
    }

    this.lessonChecklistDraft().forEach((c, idx) => {
      if (!c.text.trim()) {
        errors.push(`Checklist item #${idx + 1}: text is required.`);
      }
    });

    const checkResources = (list: Array<Partial<ResourceItem>>, label: string) => {
      list.forEach((r, idx) => {
        const rowNum = idx + 1;
        if (!(r.title || '').trim()) {
          errors.push(`${label} #${rowNum}: title is required.`);
        }
        const url = (r.url || '').trim();
        if (!url) {
          errors.push(`${label} #${rowNum}: URL is required.`);
        } else if (!isValidOptionalHttpUrl(url)) {
          errors.push(`${label} #${rowNum}: URL must start with http:// or https://.`);
        }
      });
    };

    checkResources(this.lessonArResourcesDraft(), 'Arabic Resource');
    checkResources(this.lessonEnResourcesDraft(), 'English Resource');

    this.lessonExercisesDraft().forEach((ex, idx) => {
      const rowNum = idx + 1;
      if (!(ex.title || '').trim()) {
        errors.push(`Exercise #${rowNum}: title is required.`);
      }
      const url = (ex.url || '').trim();
      if (url && !isValidOptionalHttpUrl(url)) {
        errors.push(`Exercise #${rowNum}: URL must start with http:// or https://.`);
      }
    });

    return errors;
  }

  async saveLessonEditor(): Promise<void> {
    const validationErrors = this.validateLessonEditorDraft();
    this.lessonEditorErrors.set(validationErrors);
    if (validationErrors.length > 0) {
      return;
    }

    const raw = this.lessonForm.getRawValue();
    const isCreate = this.lessonEditorMode() === 'create';

    const keywords = raw.keywordsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const learningOutcomes = raw.learningOutcomesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const completionChecklist = this.lessonChecklistDraft().map((c) => ({
      ...(c.id ? { id: c.id } : {}),
      ...(c.legacyKey ? { legacyKey: c.legacyKey } : {}),
      text: c.text.trim(),
    }));

    const mainResources = {
      ar: this.lessonArResourcesDraft().map((r) => ({ ...r })),
      en: this.lessonEnResourcesDraft().map((r) => ({ ...r })),
    };
    const exercises = this.lessonExercisesDraft().map((e) => ({ ...e }));

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        isCreate ? 'createLesson' : 'updateLesson',
        {
          ...(isCreate
            ? {
                id: raw.id.trim(),
                trackId: this.lessonEditorTrackId(),
                levelId: this.lessonEditorLevelId(),
              }
            : { lessonId: raw.id.trim() }),
          title: raw.title.trim(),
          difficulty: raw.difficulty,
          studyTime: raw.studyTime.trim() || '45 min',
          description: raw.description.trim(),
          keywords,
          learningOutcomes,
          completionChecklist,
          mainResources,
          exercises,
        },
        isCreate ? 'POST' : 'PATCH',
      );
      this.lessonEditorErrors.set([]);
      this.lessonEditorOpen.set(false);
      await this.loadCurriculum();
      this.store.showToast(isCreate ? 'Lesson created in draft.' : 'Lesson updated in draft.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.validationErrors?.length) {
        this.lessonEditorErrors.set(err.validationErrors);
      } else if (err instanceof Error) {
        this.lessonEditorErrors.set([err.message]);
      }
      this.handleCmsError(err, 'Failed to save lesson.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async moveLessonOrder(
    trackId: string,
    level: AdminCurriculumLevel,
    index: number,
    delta: -1 | 1,
  ): Promise<void> {
    const fullTrack = this.curriculum()?.tracks.find((t) => t.trackId === trackId);
    const fullLevel = fullTrack?.levels.find((l) => l.id === level.id) ?? level;
    const fullIds = fullLevel.lessons.map((l) => l.id);
    const visibleIds = level.lessons.map((l) => l.id);
    const orderedIds = buildCompleteSiblingReorder(fullIds, visibleIds, index, delta);
    if (!orderedIds) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        'reorderLessons',
        { levelId: level.id, orderedIds },
        'PATCH',
      );
      await this.loadCurriculum();
    } catch (err) {
      this.handleCmsError(err, 'Failed to reorder lessons.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async toggleLessonArchive(lesson: AdminCurriculumLesson): Promise<void> {
    if (!lesson.isArchived) {
      this.cmsBusy.set(true);
      let impactMsg = `Archive lesson "${lesson.title}" in the draft workspace?`;
      try {
        const impact = await this.adminApi.checkCurriculumImpact('lesson', lesson.id);
        if (impact.studentsWithProgressCount > 0 || impact.customResourcesCount > 0) {
          impactMsg = `Warning: ${impact.studentsWithProgressCount} student(s) completed "${lesson.title}" and ${impact.customResourcesCount} custom resource(s) are linked to it. Archiving keeps historical student progress intact while hiding it from future releases. Continue?`;
        }
      } catch {
        // Fallback copy
      } finally {
        this.cmsBusy.set(false);
      }
      const ok = await this.store.askConfirm('Archive Lesson', impactMsg, 'Archive Lesson');
      if (!ok) return;
    }

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        lesson.isArchived ? 'restoreLesson' : 'archiveLesson',
        { lessonId: lesson.id },
        'PATCH',
      );
      await this.loadCurriculum();
      this.store.showToast(
        lesson.isArchived ? 'Lesson restored in draft.' : 'Lesson archived in draft.',
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to update lesson archive state.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async deleteCurriculumLesson(lesson: AdminCurriculumLesson): Promise<void> {
    if (this.cmsBusy()) return;
    const confirmed = await this.store.askConfirm(
      'Delete Draft Lesson?',
      `Permanently remove "${lesson.title}" from the draft workspace? If it is already published or referenced by student progress, custom resources, or milestones, archiving will be offered instead.`,
      'Delete Lesson',
    );
    if (!confirmed) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum('deleteLesson', { lessonId: lesson.id }, 'PATCH');
      await this.loadCurriculum();
      this.store.showToast('Unpublished draft lesson deleted.', 'success');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'ARCHIVE_REQUIRED') {
        const archiveOk = await this.store.askConfirm(
          'Archive Lesson Instead?',
          `${err.message} Archive "${lesson.title}" instead so student progress stays safe?`,
          'Archive Lesson',
        );
        if (archiveOk) {
          try {
            await this.adminApi.mutateCurriculum('archiveLesson', { lessonId: lesson.id }, 'PATCH');
            await this.loadCurriculum();
            this.store.showToast('Lesson archived in draft.', 'success');
          } catch (archiveErr) {
            this.handleCmsError(archiveErr, 'Failed to archive lesson.');
          }
        }
      } else {
        this.handleCmsError(err, 'Failed to delete lesson.');
      }
    } finally {
      this.cmsBusy.set(false);
    }
  }

  openNewMilestoneEditor(): void {
    this.milestoneEditorMode.set('create');
    this.milestoneForm.controls.id.enable();
    this.milestoneForm.setValue({
      id: '',
      stage: '',
      title: '',
      target: '',
      secondaryTarget: '',
      next: '',
      requiredText: '',
      recommendedText: '',
      prerequisitesText: '',
      skillsText: '',
      parallelText: '',
      description: '',
    });
    this.milestoneEditorOpen.set(true);
  }

  openEditMilestoneEditor(ms: MilestoneItem): void {
    this.milestoneEditorMode.set('edit');
    this.milestoneForm.controls.id.disable();
    this.milestoneForm.setValue({
      id: ms.id,
      stage: ms.stage,
      title: ms.title,
      target: ms.target,
      secondaryTarget: ms.secondaryTarget || '',
      next: ms.next || '',
      requiredText: (ms.required || []).join(', '),
      recommendedText: (ms.recommended || []).join(', '),
      prerequisitesText: (ms.prerequisites || []).join(', '),
      skillsText: (ms.skills || []).join(', '),
      parallelText: (ms.parallel || []).join('\n'),
      description: ms.description || '',
    });
    this.milestoneEditorOpen.set(true);
  }

  closeMilestoneEditor(): void {
    this.milestoneEditorOpen.set(false);
  }

  private splitCsvList(raw: string): string[] {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  private splitLinesList(raw: string): string[] {
    return raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async saveMilestoneEditor(): Promise<void> {
    if (this.milestoneForm.invalid) return;
    const raw = this.milestoneForm.getRawValue();
    const isCreate = this.milestoneEditorMode() === 'create';

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        isCreate ? 'createMilestone' : 'updateMilestone',
        {
          ...(isCreate ? { id: raw.id.trim() } : { milestoneId: raw.id.trim() }),
          stage: raw.stage.trim(),
          title: raw.title.trim(),
          target: raw.target.trim(),
          secondaryTarget: raw.secondaryTarget.trim(),
          next: raw.next.trim(),
          required: this.splitCsvList(raw.requiredText),
          recommended: this.splitCsvList(raw.recommendedText),
          prerequisites: this.splitCsvList(raw.prerequisitesText),
          skills: this.splitCsvList(raw.skillsText),
          parallel: this.splitLinesList(raw.parallelText),
          description: raw.description.trim(),
        },
        isCreate ? 'POST' : 'PATCH',
      );
      this.milestoneEditorOpen.set(false);
      await this.loadCurriculum();
      this.store.showToast(
        isCreate ? 'Milestone added to draft.' : 'Milestone updated in draft.',
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to save milestone.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async moveMilestoneOrder(index: number, delta: -1 | 1): Promise<void> {
    const fullIds = (this.curriculum()?.milestones || []).map((m) => m.id);
    const visibleIds = this.visibleMilestones().map((m) => m.id);
    const orderedIds = buildCompleteSiblingReorder(fullIds, visibleIds, index, delta);
    if (!orderedIds) return;

    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum('reorderMilestones', { orderedIds }, 'PATCH');
      await this.loadCurriculum();
    } catch (err) {
      this.handleCmsError(err, 'Failed to reorder milestones.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  async toggleMilestoneArchive(ms: MilestoneItem): Promise<void> {
    this.cmsBusy.set(true);
    try {
      await this.adminApi.mutateCurriculum(
        ms.isArchived ? 'restoreMilestone' : 'archiveMilestone',
        { milestoneId: ms.id },
        'PATCH',
      );
      await this.loadCurriculum();
      this.store.showToast(
        ms.isArchived ? 'Milestone restored in draft.' : 'Milestone archived in draft.',
        'success',
      );
    } catch (err) {
      this.handleCmsError(err, 'Failed to update milestone archive state.');
    } finally {
      this.cmsBusy.set(false);
    }
  }

  setCurriculumDifficultyFilter(raw: string): void {
    const normalized: AdminCurriculumDifficultyFilter =
      raw === 'Beginner' || raw === 'Intermediate' || raw === 'Advanced' ? raw : 'all';
    this.curriculumDifficultyFilter.set(normalized);
  }

  setCurriculumPreviewFilter(raw: string): void {
    const normalized: AdminCurriculumPreviewFilter =
      raw === 'free' || raw === 'protected' ? raw : 'all';
    this.curriculumPreviewFilter.set(normalized);
  }

  resetCurriculumFilters(): void {
    this.curriculumSearch.set('');
    this.curriculumTrackFilter.set('all');
    this.curriculumDifficultyFilter.set('all');
    this.curriculumPreviewFilter.set('all');
  }

  isCurriculumTrackExpanded(trackId: string): boolean {
    return this.hasCurriculumFilters() || this.expandedCurriculumTrackIds().has(trackId);
  }

  isCurriculumLevelExpanded(levelId: string): boolean {
    return this.hasCurriculumFilters() || this.expandedCurriculumLevelIds().has(levelId);
  }

  toggleCurriculumTrack(trackId: string): void {
    this.expandedCurriculumTrackIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
      }
      return next;
    });
  }

  toggleCurriculumLevel(levelId: string): void {
    this.expandedCurriculumLevelIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(levelId)) {
        next.delete(levelId);
      } else {
        next.add(levelId);
      }
      return next;
    });
  }

  expandAllCurriculum(): void {
    const curr = this.curriculum();
    if (!curr) return;
    const trackIds = new Set<string>();
    const levelIds = new Set<string>();
    for (const track of curr.tracks) {
      trackIds.add(track.trackId);
      for (const lvl of track.levels) {
        levelIds.add(lvl.id);
      }
    }
    this.expandedCurriculumTrackIds.set(trackIds);
    this.expandedCurriculumLevelIds.set(levelIds);
  }

  collapseAllCurriculum(): void {
    this.expandedCurriculumTrackIds.set(new Set());
    this.expandedCurriculumLevelIds.set(new Set());
  }

  openLessonPreview(
    track: AdminCurriculumTrack,
    level: AdminCurriculumLevel,
    lesson: AdminCurriculumLesson,
    audience: 'student' | 'guest',
  ): void {
    this.previewTarget.set({ track, level, lesson, audience });
  }

  closeLessonPreview(): void {
    this.previewTarget.set(null);
  }

  selectSecurityTab(): void {
    this.activeTab.set('security');
    if (!this.diagnostics() && !this.loadingSecurity()) {
      void this.refreshSecuritySection();
    }
  }

  async refreshSecuritySection(): Promise<void> {
    await Promise.all([this.loadSecuritySettings(), this.loadAuditLogs(this.auditPage())]);
  }

  async loadSecuritySettings(): Promise<void> {
    this.loadingSecurity.set(true);
    this.securityError.set('');
    try {
      const res = await this.adminApi.fetchSecuritySettings();
      this.diagnostics.set(res.diagnostics);
      this.settingsTableReady.set(res.settingsTableReady);
      this.settingsList.set(res.settings || []);

      for (const item of res.settings || []) {
        if (item.key === 'registration_enabled') {
          this.regEnabledDraft.set(item.value !== false);
        } else if (item.key === 'announcement_banner' && item.value && typeof item.value === 'object') {
          const val = item.value as AnnouncementBannerConfig;
          this.bannerEnabledDraft.set(Boolean(val.enabled));
          this.bannerVariantDraft.set(val.variant === 'warning' ? 'warning' : 'info');
          this.bannerMessageDraft.set(String(val.message || ''));
        } else if (item.key === 'maintenance_mode' && item.value && typeof item.value === 'object') {
          const val = item.value as MaintenanceModeConfig;
          this.maintenanceEnabledDraft.set(Boolean(val.enabled));
          this.maintenanceMessageDraft.set(String(val.message || ''));
        } else if (item.key === 'guest_preview_mode' && item.value && typeof item.value === 'object') {
          const val = item.value as GuestPreviewModeConfig;
          this.guestEnabledDraft.set(val.enabled !== false);
          const count = Number(val.freeLessonsPerTrack);
          this.guestLessonsDraft.set(Number.isInteger(count) && count >= 1 && count <= 3 ? count : 1);
        }
      }
    } catch (err) {
      this.securityError.set(
        err instanceof Error ? err.message : 'Unable to load server security diagnostics.',
      );
    } finally {
      this.loadingSecurity.set(false);
    }
  }

  private async persistSetting(key: PlatformSettingKey, value: unknown, label: string): Promise<void> {
    this.savingKey.set(key);
    try {
      const res = await this.adminApi.updatePlatformSetting(key, value);
      this.store.showToast(
        res.auditLogged === false
          ? `${label} saved, but the audit log could not be recorded.`
          : `${label} saved.`,
        res.auditLogged === false ? 'default' : 'success',
      );
      const tasks: Array<Promise<unknown>> = [
        this.loadSecuritySettings(),
        this.loadAuditLogs(1),
        this.store.supabase.refreshPublicSettings(),
      ];
      if (key === 'guest_preview_mode' && this.curriculum()) {
        tasks.push(this.loadCurriculum());
      }
      await Promise.all(tasks);
    } catch (err) {
      this.store.showToast(
        err instanceof Error ? err.message : `Failed to save ${label}.`,
        'error',
      );
    } finally {
      this.savingKey.set(null);
    }
  }

  saveRegistrationSetting(): Promise<void> {
    return this.persistSetting(
      'registration_enabled',
      this.regEnabledDraft(),
      'Student registration policy',
    );
  }

  saveGuestPreviewSetting(): Promise<void> {
    const enabled = this.guestEnabledDraft();
    const freeLessonsPerTrack = enabled ? Math.max(1, Math.min(3, this.guestLessonsDraft())) : 0;
    return this.persistSetting(
      'guest_preview_mode',
      { enabled, freeLessonsPerTrack },
      'Guest preview policy',
    );
  }

  saveBannerSetting(): Promise<void> {
    const enabled = this.bannerEnabledDraft();
    const message = this.bannerMessageDraft().trim();
    if (enabled && !message) {
      this.store.showToast('Please enter a message before enabling the announcement banner.', 'error');
      return Promise.resolve();
    }
    return this.persistSetting(
      'announcement_banner',
      {
        enabled,
        message,
        variant: this.bannerVariantDraft(),
      },
      'Announcement banner',
    );
  }

  saveMaintenanceSetting(): Promise<void> {
    return this.persistSetting(
      'maintenance_mode',
      {
        enabled: this.maintenanceEnabledDraft(),
        message: this.maintenanceMessageDraft().trim(),
      },
      'Maintenance notice',
    );
  }

  async loadAuditLogs(page = 1): Promise<void> {
    this.loadingAuditLogs.set(true);
    this.auditError.set('');
    try {
      const res = await this.adminApi.fetchAuditLogs({
        page,
        pageSize: this.auditPageSize,
        action: this.auditActionFilter(),
        dateFrom: this.auditDateFrom(),
        dateTo: this.auditDateTo(),
      });
      this.auditTableReady.set(res.tableReady);
      this.auditLogs.set(res.logs || []);
      this.auditPage.set(res.page || page);
      this.auditTotalCount.set(res.totalCount || 0);
      this.auditAvailableActions.set(res.availableActions || []);
    } catch (err) {
      this.auditError.set(
        err instanceof Error ? err.message : 'Unable to load admin audit logs.',
      );
    } finally {
      this.loadingAuditLogs.set(false);
    }
  }

  resetAuditFilters(): void {
    this.auditActionFilter.set('');
    this.auditDateFrom.set('');
    this.auditDateTo.set('');
    void this.loadAuditLogs(1);
  }

  formatSettingStatus(key: PlatformSettingKey): string {
    const item = this.settingsList().find((s) => s.key === key);
    if (!item || item.source === 'default') {
      return 'Default value (not persisted yet)';
    }
    return item.updatedAt ? `Saved ${this.formatDateTime(item.updatedAt)}` : 'Saved in DB';
  }

  formatAuditMetadata(meta: Record<string, unknown>): string {
    if (!meta || !Object.keys(meta).length) return '—';
    try {
      const str = JSON.stringify(meta);
      return str.length > 140 ? `${str.slice(0, 137)}...` : str;
    } catch {
      return '—';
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
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
