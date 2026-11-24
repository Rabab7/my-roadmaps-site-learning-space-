import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FREE_PREVIEW_LESSON_IDS } from '../../core/config/access-policy';
import type {
  AdminAuditLogItem,
  AdminInfrastructureDiagnostics,
  AdminOverviewStats,
  AdminPlatformSettingItem,
  AdminStudentDetail,
  AdminStudentSummary,
  AnnouncementBannerConfig,
  GuestPreviewModeConfig,
  MaintenanceModeConfig,
  PlatformSettingKey,
} from '../../core/models/curriculum.models';
import { AdminApiService } from '../../core/services/admin-api.service';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

type AdminTab = 'overview' | 'students' | 'curriculum' | 'security';

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink],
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
            (click)="activeTab.set('curriculum')"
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
          <section class="admin-section" aria-label="Curriculum and Access Policy">
            <div class="section-heading">
              <div>
                <p class="eyebrow">Curriculum &amp; Guest Preview Control</p>
                <h2>Official Tracks &amp; Access Rules</h2>
              </div>
            </div>

            <div class="auth-notice" dir="auto">
              <strong>Current Mode (Approved Architecture):</strong>
              المحتوى التعليمي الرسمي محفوظ بأمان في <code>curriculum.data.ts</code> للحفاظ على جميع الـ IDs والتقدم الحالي، وسيتم تفعيل تعديل ونشر الدروس من الداشبورد بمجرد اعتماد خطة الـ Curriculum CMS لاحقاً.
            </div>

            <div class="path-grid">
              @for (subj of store.subjects; track subj.id) {
                @let firstLesson = subj.levels[0]?.lessons?.[0];
                @let total = trackLessonCount(subj.levels);
                <article class="path-card" [style.--track-color]="subj.accentColor">
                  <div class="path-card-top">
                    <div class="path-icon tabular" [style.--track-color]="subj.accentColor">
                      {{ subj.icon }}
                    </div>
                    <div>
                      <h3>{{ subj.name }}</h3>
                      <p>{{ subj.levels.length }} levels · {{ total }} lessons</p>
                    </div>
                  </div>
                  <div class="admin-access-note">
                    <strong>Free Guest Preview:</strong>
                    @if (firstLesson && freeLessonIds.has(firstLesson.id)) {
                      <span>{{ firstLesson.title }} (<code>{{ firstLesson.id }}</code>)</span>
                    } @else {
                      <span>None</span>
                    }
                  </div>
                  <div class="admin-access-note">
                    <strong>Protected Student Lessons:</strong>
                    <span>{{ MathMax(0, total - 1) }} lessons require Student Login</span>
                  </div>
                </article>
              }
            </div>
          </section>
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

  readonly freeLessonIds = FREE_PREVIEW_LESSON_IDS;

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

  readonly totalOfficialLessons = computed(() => this.store.totalLessonsCount());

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
          this.activeTab.set('curriculum');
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
      await Promise.all([
        this.loadSecuritySettings(),
        this.loadAuditLogs(1),
        this.store.supabase.refreshPublicSettings(),
      ]);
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

  trackLessonCount(levels: Array<{ lessons: unknown[] }>): number {
    return levels.reduce((sum, l) => sum + l.lessons.length, 0);
  }

  MathMax(a: number, b: number): number {
    return Math.max(a, b);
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
