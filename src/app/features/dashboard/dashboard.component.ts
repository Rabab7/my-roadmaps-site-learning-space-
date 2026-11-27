import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LessonItem, LevelItem, SubjectId, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { DashboardCustomTracksComponent } from '../dashboard-custom-tracks/dashboard-custom-tracks.component';
import { RoadmapTimelineComponent } from '../roadmap-timeline/roadmap-timeline.component';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RoadmapTimelineComponent, DashboardCustomTracksComponent],
  template: `
    <section class="dashboard">
      <!-- Hero Command Grid -->
      <div class="hero-grid">
        <article class="welcome-card">
          <div class="welcome-body">
            <span class="welcome-kicker">Your Roadmap · خريطة التعلم</span>
            <h2>Learn step by step, without getting lost.</h2>
            <p dir="auto">
              كل درس هنا معاه أهداف واضحة، أفضل المصادر المختارة بالعربي والإنجليزي، وتمارين عملية بتحفظ تقدمك تلقائياً.
            </p>
            <div class="hero-actions">
              @if (store.isAuthenticated()) {
                @if (store.continueLearningTarget(); as target) {
                  <button
                    type="button"
                    class="primary-btn"
                    (click)="store.navigateToSubject(target.subjectId, target.lesson.id)"
                  >
                    {{ target.source === 'last-studied' || target.source === 'in-progress' ? 'Continue Learning →' : 'Continue Next Lesson →' }}
                  </button>
                }
                <a
                  routerLink="/my-roadmaps"
                  class="secondary-btn hero-link-btn"
                >
                  My Roadmaps
                </a>
              } @else {
                @if (store.nextRecommendedLesson(); as next) {
                  <button
                    type="button"
                    class="primary-btn"
                    (click)="store.navigateToSubject(next.subject.id, next.lesson.id)"
                  >
                    Continue Next Lesson →
                  </button>
                }
              }
              <button type="button" class="secondary-btn" (click)="scrollToRoadmap()">
                View Full Roadmap
              </button>
            </div>
          </div>

          <div class="hero-right-column">
            <!-- SVG Radial Mastery Gauge -->
            <div class="mastery-ring-card">
              <div class="ring-wrap" aria-hidden="true">
                <svg viewBox="0 0 120 120" class="mastery-svg">
                  <circle cx="60" cy="60" r="48" class="ring-track" />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    class="ring-fill"
                    [style.stroke-dasharray]="circumference"
                    [style.stroke-dashoffset]="ringOffset()"
                  />
                </svg>
                <div class="ring-center tabular">
                  <strong>{{ store.isAuthenticated() ? store.overallProgressPct() + '%' : store.guestPreviewLessonIds().size + ' Free' }}</strong>
                  <span>{{ store.isAuthenticated() ? 'Mastery' : 'Previews' }}</span>
                </div>
              </div>
              <div class="mastery-copy">
                <span class="focus-label">{{ store.isAuthenticated() ? 'Overall Journey' : 'Public Curriculum' }}</span>
                <strong class="tabular">
                  @if (store.isAuthenticated()) {
                    {{ store.completedLessonsCount() }} of {{ store.totalLessonsCount() }} lessons
                  } @else {
                    {{ store.totalLessonsCount() }} structured lessons
                  }
                </strong>
                <p>Across {{ store.subjects().length }} core software engineering tracks</p>
              </div>
            </div>

            <!-- Current Learning Focus Spotlight -->
            <div class="focus-panel">
              @if (store.isAuthenticated()) {
                @if (store.continueLearningTarget(); as focus) {
                  <span class="focus-label">
                    @if (focus.source === 'last-studied') {
                      Last Studied · آخر درس ذاكرته
                    } @else if (focus.source === 'in-progress') {
                      In Progress · استكمل درسك
                    } @else {
                      Current Learning Focus · الدرس التالي
                    }
                  </span>
                  <h3 class="focus-title" dir="auto">{{ focus.lesson.title }}</h3>
                  <div class="focus-meta" dir="auto">
                    {{ focus.subjectName }} · {{ focus.level.name }} · {{ focus.lesson.studyTime }}
                  </div>
                  <p class="focus-desc" dir="auto">{{ focus.lesson.description }}</p>
                  <button
                    type="button"
                    class="focus-btn"
                    (click)="store.navigateToSubject(focus.subjectId, focus.lesson.id)"
                  >
                    Open Lesson →
                  </button>
                } @else {
                  <span class="focus-label">All Core Tracks Completed!</span>
                  <h3 class="focus-title">
                    You finished all {{ store.totalLessonsCount() }} curriculum lessons.
                  </h3>
                  <p class="focus-desc">
                    Keep practicing mixed Problem Solving challenges and building real projects.
                  </p>
                }
              } @else {
                @if (store.nextRecommendedLesson(); as nextUp) {
                  <span class="focus-label">Free Guest Preview · ابدأ مجاناً</span>
                  <h3 class="focus-title">{{ nextUp.lesson.title }}</h3>
                  <div class="focus-meta">
                    {{ nextUp.subject.name }} · {{ nextUp.level.name }} · {{ nextUp.lesson.studyTime }}
                  </div>
                  <p class="focus-desc">{{ nextUp.lesson.description }}</p>
                  <button
                    type="button"
                    class="focus-btn"
                    (click)="store.navigateToSubject(nextUp.subject.id, nextUp.lesson.id)"
                  >
                    Try Free Preview Lesson →
                  </button>
                }
              }
            </div>
          </div>
        </article>
      </div>

      @if (store.isAuthenticated()) {
        <!-- Stat Cards (Student Workspace) -->
        <div class="stats-grid">
          <article class="stat-card">
            <span class="stat-label">Overall Progress</span>
            <strong class="tabular">{{ store.overallProgressPct() }}%</strong>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" [style.width.%]="store.overallProgressPct()"></div>
            </div>
            <span class="stat-note">
              {{ store.completedLessonsCount() }} of {{ store.totalLessonsCount() }} lessons completed
            </span>
          </article>

          <article class="stat-card">
            <span class="stat-label">Completed Lessons</span>
            <strong class="tabular">{{ store.completedLessonsCount() }}/{{ store.totalLessonsCount() }}</strong>
            <span class="stat-note">Across {{ store.subjects().length }} core tracks</span>
          </article>

          <article class="stat-card">
            <span class="stat-label">Resources Studied</span>
            <strong class="tabular">{{ store.completedResourcesCount() }}</strong>
            <span class="stat-note">Videos, docs &amp; visual tools</span>
          </article>

          <article class="stat-card">
            <span class="stat-label">Exercises Solved</span>
            <strong class="tabular">{{ store.completedExercisesCount() }}</strong>
            <span class="stat-note">Practical coding challenges</span>
          </article>
        </div>
      } @else {
        <aside class="guest-preview-banner" aria-label="Guest Preview Notice">
          <div class="guest-preview-copy">
            <span class="eyebrow">Guest Preview Mode · وضع الزائر المجاني</span>
            <h3>Explore all {{ store.subjects().length }} tracks &amp; try the first lesson of each track for free</h3>
            <p dir="auto">
              يمكنك تصفح كل المسارات والخريطة التعليمية وفتح أول درس من كل تراك مجاناً. سجّل دخولك أو أنشئ حساب طالب مجاني لفتح باقي الدروس، حفظ تقدمك على السحابة، وإنشاء خرائطك المخصصة.
            </p>
          </div>
          <div class="guest-preview-actions">
            <a routerLink="/login" class="secondary-btn">Sign In</a>
            <a routerLink="/register" class="primary-btn">Create Free Account</a>
          </div>
        </aside>
      }

      <!-- Tracks & Global Quick Search -->
      <div class="section-heading">
        <div>
          <p class="eyebrow">Tracks &amp; Quick Search</p>
          <h2>Learning Paths</h2>
        </div>
        <div class="dashboard-search-wrap">
          <input
            type="search"
            [value]="searchQuery()"
            (input)="searchQuery.set($any($event.target).value)"
            placeholder="Search any lesson across all tracks..."
            aria-label="Search lessons across all tracks"
          />
        </div>
      </div>

      @if (searchQuery().trim()) {
        <div class="search-results-panel">
          @if (searchResults().length) {
            <div class="search-results-header">
              <span>Found <strong class="tabular">{{ searchResults().length }}</strong> matching lessons</span>
              <button type="button" class="note-jump-btn" (click)="searchQuery.set('')">Clear</button>
            </div>
            <div class="search-results-list">
              @for (m of searchResults().slice(0, 12); track m.lesson.id) {
                <button
                  type="button"
                  class="search-result-item"
                  (click)="store.navigateToSubject(m.subject.id, m.lesson.id)"
                >
                  <div>
                    <strong>{{ m.lesson.title }}</strong>
                    <span>{{ m.subject.name }} · {{ m.level.name }} · {{ m.lesson.difficulty }}</span>
                  </div>
                  <span class="tabular">
                    @if (store.isAuthenticated()) {
                      {{ store.state().lessons[m.lesson.id] ? '✓ Done' : 'Open →' }}
                    } @else if (store.isFreePreviewLesson(m.lesson.id)) {
                      Free Preview →
                    } @else {
                      🔒 Student Lesson
                    }
                  </span>
                </button>
              }
            </div>
          } @else {
            <div class="empty-state">No lessons found for "{{ searchQuery() }}".</div>
          }
        </div>
      }

      <div class="path-grid">
        @for (subject of store.subjects(); track subject.id) {
          @let pct = store.getSubjectProgress(subject);
          @let total = subjectTotalLessons(subject);
          @let done = store.getSubjectCompletedCount(subject);
          @let inProg = store.getSubjectInProgressCount(subject);

          <button
            type="button"
            class="path-card"
            [style.--track-color]="subject.accentColor"
            (click)="store.navigateToSubject(subject.id)"
          >
            <div class="path-card-top">
              <div class="path-icon tabular" [style.--track-color]="subject.accentColor" aria-hidden="true">
                {{ subject.icon }}
              </div>
              <div>
                <h3>{{ subject.name }}</h3>
                <p>{{ subject.description }}</p>
              </div>
            </div>

            <div class="path-meta">
              {{ total }} lessons · {{ subject.levels.length }} levels
              @if (store.isAuthenticated()) {
                @if (inProg) { · {{ inProg }} in progress }
                @if (customStepsCount(subject.id); as customCount) {
                  · Custom roadmap: {{ customDoneCount(subject.id) }}/{{ customCount }}
                }
              } @else {
                · 1st lesson free preview
              }
            </div>

            @if (store.isAuthenticated()) {
              <div>
                <div class="path-progress">
                  <span>{{ done }} / {{ total }} completed</span>
                  <strong class="tabular">{{ pct }}%</strong>
                </div>
                <div class="progress-track" aria-hidden="true">
                  <div class="progress-fill" [style.width.%]="pct"></div>
                </div>
              </div>
            } @else {
              <div class="path-progress">
                <span>Preview first lesson free</span>
                <strong>Explore →</strong>
              </div>
            }
          </button>
        }
      </div>

      <!-- Full Custom Track Roadmaps on Dashboard -->
      <app-dashboard-custom-tracks />

      <!-- 4-Stage Consolidated Roadmap Timeline -->
      <section id="roadmapSection" class="roadmap-section">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Step-by-Step Guidance · خريطة المراحل</p>
            <h2>Learning Roadmap &amp; Milestones</h2>
            <p class="section-subcopy" dir="auto">
              اعرف تبدأ بإيه الأول، إيه المتطلبات الأساسية، وإيه اللي تقدر تذاكره بالتوازي من غير ما تعطل نفسك.
            </p>
          </div>
        </div>
        <app-roadmap-timeline />
      </section>
    </section>
  `,
})
export class DashboardComponent {
  readonly store = inject(TrackerStoreService);
  readonly searchQuery = signal('');

  readonly circumference = 2 * Math.PI * 48;
  readonly ringOffset = computed(
    () => this.circumference * (1 - this.store.overallProgressPct() / 100),
  );

  readonly searchResults = computed(() => {
    const clean = this.searchQuery().trim().toLowerCase();
    if (!clean) return [];

    const matches: Array<{
      subject: SubjectItem;
      level: LevelItem;
      lesson: LessonItem;
    }> = [];

    [...this.store.subjects(), ...this.store.state().customTracks].forEach((subject) => {
      subject.levels.forEach((level) => {
        level.lessons.forEach((item) => {
          const hay = [
            item.title,
            item.description,
            subject.name,
            level.name,
            ...item.keywords,
            ...item.learningOutcomes,
          ]
            .join(' ')
            .toLowerCase();
          if (hay.includes(clean)) {
            matches.push({ subject, level, lesson: item });
          }
        });
      });
    });

    return matches;
  });

  subjectTotalLessons(subject: SubjectItem): number {
    return subject.levels.reduce((sum, l) => sum + l.lessons.length, 0);
  }

  customStepsCount(subjectId: string): number {
    return this.store
      .getCustomRoadmap(subjectId as SubjectId)
      .levels.reduce((sum, lvl) => sum + lvl.lessons.length, 0);
  }

  customDoneCount(subjectId: string): number {
    const map = this.store.state().lessons;
    return this.store
      .getCustomRoadmap(subjectId as SubjectId)
      .levels.reduce((sum, lvl) => sum + lvl.lessons.filter((l) => Boolean(map[l.id])).length, 0);
  }

  scrollToRoadmap(): void {
    document.getElementById('roadmapSection')?.scrollIntoView({ behavior: 'smooth' });
  }
}
