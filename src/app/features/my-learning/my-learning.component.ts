import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CustomTrackRoadmap, LevelItem, SubjectId, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { UserMenuComponent } from '../shared/user-menu.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

interface RoadmapCardItem {
  id: string;
  ownerId: string;
  kind: 'official' | 'customTrack' | 'trackCustom';
  title: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  levels: LevelItem[];
  done: number;
  inProgress: number;
  notStarted: number;
  total: number;
  pct: number;
  continueInfo: ReturnType<TrackerStoreService['getRoadmapContinueLesson']>;
}

@Component({
  selector: 'app-my-learning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SidebarComponent, UserMenuComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <div class="app-shell">
      <header class="mobile-header">
        <div class="mobile-brand">
          <div class="brand-icon" aria-hidden="true">R</div>
          <div class="mobile-brand-copy">
            <strong>Rabab Tech · Learning Space</strong>
            <span>My Roadmaps</span>
          </div>
        </div>

        <div class="mobile-header-actions">
          <app-user-menu [compact]="true" placement="mobile" />
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleTheme()"
            aria-label="Toggle light or dark theme"
            title="Toggle theme"
          >
            <span aria-hidden="true">◐</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            (click)="store.toggleMobileMenu()"
            [attr.aria-expanded]="store.mobileMenuOpen()"
            aria-label="Open navigation menu"
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </header>

      <app-sidebar />

      <main class="main-content">
        <header class="topbar">
          <div class="topbar-title-group">
            <p class="eyebrow">Rabab Tech · Progress &amp; Roadmaps</p>
            <h1>My Roadmaps &amp; Learning Progress</h1>
            <p>
              Track every official path, your custom tracks, and per-level completion percentages in one focused view.
            </p>
          </div>

          <div class="topbar-meta">
            <div class="topbar-auth-strip">
              <span
                class="sync-pill"
                [class.is-synced]="store.supabase.syncStatus() === 'synced'"
                [class.is-unsaved]="store.supabase.syncStatus() === 'unsaved' || store.supabase.syncStatus() === 'syncing' || store.supabase.syncStatus() === 'loading'"
                [class.is-offline]="store.supabase.syncStatus() === 'offline'"
                [class.is-error]="store.supabase.syncStatus() === 'error'"
              >
                {{ syncStatusLabel() }}
              </span>
              <app-user-menu placement="topbar" />
            </div>
          </div>
        </header>

        <section class="my-learning-page" aria-label="Detailed Roadmap Progress">
          <!-- Combined Summary + Continue Learning Spotlight -->
          <div class="my-learning-hero">
            <article class="my-learning-summary-card">
              <div class="my-learning-summary-head">
                <div>
                  <span class="eyebrow">Combined Progress · التقدم الكلي</span>
                  <h2>All Official &amp; Custom Roadmaps</h2>
                </div>
                <strong class="my-learning-big-pct tabular">{{ stats().overallPct }}%</strong>
              </div>

              <div class="progress-track progress-track-lg" aria-hidden="true">
                <div class="progress-fill" [style.width.%]="stats().overallPct"></div>
              </div>

              <div class="my-learning-counts-grid">
                <div class="my-learning-count-pill is-done">
                  <strong class="tabular">{{ stats().completedLessons }}</strong>
                  <span>Completed</span>
                </div>
                <div class="my-learning-count-pill is-progress">
                  <strong class="tabular">{{ stats().inProgressLessons }}</strong>
                  <span>In Progress</span>
                </div>
                <div class="my-learning-count-pill">
                  <strong class="tabular">{{ stats().notStartedLessons }}</strong>
                  <span>Not Started</span>
                </div>
                <div class="my-learning-count-pill">
                  <strong class="tabular">{{ stats().totalLessons }}</strong>
                  <span>Total Lessons</span>
                </div>
              </div>

              <p class="my-learning-breakdown tabular">
                Official curriculum: {{ stats().officialCompleted }}/{{ stats().officialTotal }} completed
                @if (stats().customTotal > 0 || stats().customRoadmapsCount > 0) {
                  · Custom roadmaps: {{ stats().customCompleted }}/{{ stats().customTotal }} completed
                }
              </p>
            </article>

            <article class="my-learning-continue-card">
              @if (store.continueLearningTarget(); as target) {
                <span class="focus-label">
                  @if (target.source === 'last-studied') {
                    Last Studied Lesson · آخر درس ذاكرته
                  } @else if (target.source === 'in-progress') {
                    Resume In-Progress Lesson · استكمل درسك الحالي
                  } @else {
                    Next Recommended Lesson · الخطوة التالية
                  }
                </span>
                <h3 dir="auto">{{ target.lesson.title }}</h3>
                <p class="my-learning-continue-meta" dir="auto">
                  {{ target.subjectName }} · {{ target.level.name }} · {{ target.lesson.studyTime }}
                </p>
                <p class="my-learning-continue-desc" dir="auto">{{ target.lesson.description }}</p>
                <div class="my-learning-continue-actions">
                  <button
                    type="button"
                    class="primary-btn"
                    (click)="store.navigateToSubject(target.subjectId, target.lesson.id)"
                  >
                    Continue Learning →
                  </button>
                  <button
                    type="button"
                    class="secondary-btn"
                    (click)="store.navigateToSubject(target.subjectId)"
                  >
                    Open Track
                  </button>
                </div>
              } @else {
                <span class="focus-label">Curriculum Milestone Reached</span>
                <h3>All Available Lessons Completed</h3>
                <p class="my-learning-continue-desc">
                  You completed every lesson across your official and custom roadmaps. Create a new custom roadmap from the Dashboard to keep tracking new topics.
                </p>
                <div class="my-learning-continue-actions">
                  <a routerLink="/dashboard" class="primary-btn profile-link-btn" (click)="store.activeView.set('dashboard')">
                    Back to Dashboard
                  </a>
                </div>
              }
            </article>
          </div>

          <!-- Section 1: Official Roadmaps -->
          <div class="section-heading">
            <div>
              <p class="eyebrow">Official Tracks · المسارات الأساسية</p>
              <h2>Official Curriculum Roadmaps (5)</h2>
            </div>
          </div>

          <div class="roadmap-cards-grid">
            @for (card of officialCards(); track card.id) {
              <article class="roadmap-detail-card" [style.--track-color]="card.accentColor">
                <div class="roadmap-detail-head">
                  <div class="roadmap-detail-title">
                    <div class="path-icon tabular" [style.--track-color]="card.accentColor" aria-hidden="true">
                      {{ card.icon }}
                    </div>
                    <div>
                      <h3 dir="auto">{{ card.title }}</h3>
                      <p dir="auto">{{ card.subtitle }}</p>
                    </div>
                  </div>
                  <strong class="roadmap-detail-pct tabular">{{ card.pct }}%</strong>
                </div>

                <div class="progress-track" aria-hidden="true">
                  <div class="progress-fill" [style.width.%]="card.pct"></div>
                </div>

                <div class="roadmap-status-row tabular">
                  <span class="status-chip is-done">{{ card.done }} Completed</span>
                  <span class="status-chip is-progress">{{ card.inProgress }} In Progress</span>
                  <span class="status-chip">{{ card.notStarted }} Not Started</span>
                </div>

                <!-- Per-level Progress Breakdown -->
                <div class="roadmap-levels-list">
                  @for (lvl of card.levels; track lvl.id) {
                    @let lp = store.getLevelProgress(lvl);
                    <div class="roadmap-level-row">
                      <div class="roadmap-level-row-top">
                        <span class="roadmap-level-name" dir="auto">{{ lvl.name }}</span>
                        <span class="roadmap-level-stat tabular">
                          {{ lp.done }}/{{ lp.total }} ({{ lp.pct }}%)
                        </span>
                      </div>
                      <div class="level-progress-mini" aria-hidden="true">
                        <div class="level-progress-mini-fill" [style.width.%]="lp.pct"></div>
                      </div>
                    </div>
                  }
                </div>

                <div class="roadmap-detail-footer">
                  @if (card.continueInfo; as cont) {
                    <div class="roadmap-last-studied">
                      <span>
                        {{ cont.isLastStudied ? 'Last studied:' : cont.isInProgress ? 'In progress:' : 'Start with:' }}
                      </span>
                      <strong dir="auto">{{ cont.lesson.title }}</strong>
                    </div>
                    <button
                      type="button"
                      class="primary-btn"
                      (click)="store.navigateToSubject(card.ownerId, cont.lesson.id)"
                    >
                      {{ card.done === 0 && card.inProgress === 0 ? 'Start Track →' : 'Continue Learning →' }}
                    </button>
                  } @else {
                    <div class="roadmap-last-studied">
                      <span>Status:</span>
                      <strong>All {{ card.total }} lessons completed</strong>
                    </div>
                    <button
                      type="button"
                      class="secondary-btn"
                      (click)="store.navigateToSubject(card.ownerId)"
                    >
                      Review Track
                    </button>
                  }
                </div>
              </article>
            }
          </div>

          <!-- Section 2: Student Custom Roadmaps -->
          <div class="section-heading">
            <div>
              <p class="eyebrow">Personal Roadmaps · خرائطك المخصصة</p>
              <h2>My Custom Roadmaps ({{ customCards().length }})</h2>
            </div>
            <a
              routerLink="/dashboard"
              class="secondary-btn profile-link-btn"
              (click)="store.activeView.set('dashboard')"
            >
              + Manage Custom Tracks on Dashboard
            </a>
          </div>

          @if (customCards().length) {
            <div class="roadmap-cards-grid">
              @for (card of customCards(); track card.id) {
                <article class="roadmap-detail-card is-custom" [style.--track-color]="card.accentColor">
                  <div class="roadmap-detail-head">
                    <div class="roadmap-detail-title">
                      <div class="path-icon tabular" [style.--track-color]="card.accentColor" aria-hidden="true">
                        {{ card.icon }}
                      </div>
                      <div>
                        <div class="roadmap-custom-tag-row">
                          <span class="roadmap-kind-badge">
                            {{ card.kind === 'customTrack' ? 'Custom Track' : 'Track Extension' }}
                          </span>
                        </div>
                        <h3 dir="auto">{{ card.title }}</h3>
                        <p dir="auto">{{ card.subtitle }}</p>
                      </div>
                    </div>
                    <strong class="roadmap-detail-pct tabular">{{ card.pct }}%</strong>
                  </div>

                  <div class="progress-track" aria-hidden="true">
                    <div class="progress-fill" [style.width.%]="card.pct"></div>
                  </div>

                  <div class="roadmap-status-row tabular">
                    <span class="status-chip is-done">{{ card.done }} Completed</span>
                    <span class="status-chip is-progress">{{ card.inProgress }} In Progress</span>
                    <span class="status-chip">{{ card.notStarted }} Not Started</span>
                  </div>

                  @if (card.levels.length) {
                    <div class="roadmap-levels-list">
                      @for (lvl of card.levels; track lvl.id) {
                        @let lp = store.getLevelProgress(lvl);
                        <div class="roadmap-level-row">
                          <div class="roadmap-level-row-top">
                            <span class="roadmap-level-name" dir="auto">{{ lvl.name }}</span>
                            <span class="roadmap-level-stat tabular">
                              {{ lp.done }}/{{ lp.total }} ({{ lp.pct }}%)
                            </span>
                          </div>
                          <div class="level-progress-mini" aria-hidden="true">
                            <div class="level-progress-mini-fill" [style.width.%]="lp.pct"></div>
                          </div>
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="roadmap-empty-inline">
                      No levels or lessons added yet. Open this roadmap to add your first level and lessons.
                    </div>
                  }

                  <div class="roadmap-detail-footer">
                    @if (card.continueInfo; as cont) {
                      <div class="roadmap-last-studied">
                        <span>
                          {{ cont.isLastStudied ? 'Last studied:' : cont.isInProgress ? 'In progress:' : 'Next lesson:' }}
                        </span>
                        <strong dir="auto">{{ cont.lesson.title }}</strong>
                      </div>
                      <button
                        type="button"
                        class="primary-btn"
                        (click)="store.navigateToSubject(card.ownerId, cont.lesson.id)"
                      >
                        Continue Learning →
                      </button>
                    } @else {
                      <div class="roadmap-last-studied">
                        <span>{{ card.total ? 'Completed' : 'Ready to build' }}</span>
                        <strong>{{ card.total ? 'All custom lessons done' : 'Add lessons to begin tracking' }}</strong>
                      </div>
                      <button
                        type="button"
                        class="secondary-btn"
                        (click)="store.navigateToSubject(card.ownerId)"
                      >
                        Open Roadmap →
                      </button>
                    }
                  </div>
                </article>
              }
            </div>
          } @else {
            <div class="empty-state">
              <p>
                You have not created any custom roadmaps yet. You can create a standalone custom track on the Dashboard or add a custom roadmap inside any official track.
              </p>
              <a
                routerLink="/dashboard"
                class="primary-btn profile-link-btn"
                (click)="store.activeView.set('dashboard')"
              >
                Create Custom Roadmap on Dashboard
              </a>
            </div>
          }
        </section>
      </main>
    </div>
  `,
})
export class MyLearningComponent {
  readonly store = inject(TrackerStoreService);

  readonly stats = this.store.combinedLearningStats;

  readonly officialCards = computed<RoadmapCardItem[]>(() =>
    this.store.subjects.map((subj) => this.buildSubjectCard(subj, 'official')),
  );

  readonly customCards = computed<RoadmapCardItem[]>(() => {
    const state = this.store.state();
    const cards: RoadmapCardItem[] = [];

    for (const track of state.customTracks) {
      cards.push(this.buildSubjectCard(track, 'customTrack'));
    }

    for (const subj of this.store.subjects) {
      const rm = state.customRoadmaps[subj.id as SubjectId];
      if (!rm) continue;
      const hasAny = rm.levels.length > 0 || Boolean(rm.title || rm.description || rm.roadmapUrl);
      if (!hasAny) continue;
      cards.push(this.buildTrackExtensionCard(subj, rm));
    }

    return cards;
  });

  syncStatusLabel(): string {
    switch (this.store.supabase.syncStatus()) {
      case 'loading':
        return 'Loading cloud...';
      case 'syncing':
        return 'Syncing...';
      case 'synced':
        return 'Synced to cloud';
      case 'unsaved':
        return 'Unsaved changes';
      case 'offline':
        return 'Offline (queued)';
      case 'error':
        return 'Sync failed';
      default:
        return 'Local';
    }
  }

  onEscape(): void {
    if (this.store.mobileMenuOpen()) {
      this.store.toggleMobileMenu(false);
    }
  }

  private buildSubjectCard(
    subj: SubjectItem,
    kind: 'official' | 'customTrack',
  ): RoadmapCardItem {
    const counts = this.store.getLevelsStatusCounts(subj.levels);
    return {
      id: `${kind}:${subj.id}`,
      ownerId: subj.id,
      kind,
      title: subj.name,
      subtitle: subj.description || `${subj.levels.length} levels`,
      icon: subj.icon,
      accentColor: subj.accentColor,
      levels: subj.levels,
      done: counts.done,
      inProgress: counts.inProgress,
      notStarted: counts.notStarted,
      total: counts.total,
      pct: counts.pct,
      continueInfo: this.store.getRoadmapContinueLesson(kind, subj.id, subj.levels),
    };
  }

  private buildTrackExtensionCard(
    subj: SubjectItem,
    rm: CustomTrackRoadmap,
  ): RoadmapCardItem {
    const counts = this.store.getLevelsStatusCounts(rm.levels);
    return {
      id: `trackCustom:${subj.id}`,
      ownerId: subj.id,
      kind: 'trackCustom',
      title: rm.title || `${subj.name} — Custom Roadmap`,
      subtitle: rm.description || `Personal roadmap extension for ${subj.name}`,
      icon: subj.icon,
      accentColor: subj.accentColor,
      levels: rm.levels,
      done: counts.done,
      inProgress: counts.inProgress,
      notStarted: counts.notStarted,
      total: counts.total,
      pct: counts.pct,
      continueInfo: this.store.getRoadmapContinueLesson('trackCustom', subj.id, rm.levels),
    };
  }
}
