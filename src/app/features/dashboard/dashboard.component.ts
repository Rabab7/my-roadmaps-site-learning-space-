import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { LessonItem, LevelItem, SubjectItem } from '../../core/models/curriculum.models';
import { TrackerStoreService } from '../../core/services/tracker-store.service';
import { RoadmapTimelineComponent } from '../roadmap-timeline/roadmap-timeline.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FormsModule, RoadmapTimelineComponent],
  template: `
    <section class="dashboard">
      <!-- Cloud Sync Banner -->
      <div class="sync-strip">
        <div class="sync-strip-info">
          <span
            class="sync-indicator-dot"
            [class.is-cloud]="!!store.supabase.user()"
            aria-hidden="true"
          ></span>
          @if (store.supabase.user(); as user) {
            <span>
              Cloud Sync Active (<strong>{{ user.email }}</strong>) · {{ store.supabase.syncStatus() }}
            </span>
          } @else if (store.supabase.configured()) {
            <span>Local Mode · Sign in to sync progress across devices via Supabase</span>
          } @else {
            <span>Local Storage Mode (<code>learningTracker_v2</code>) · Export/Import JSON or connect Supabase for multi-device sync</span>
          }
        </div>
        <div class="sync-strip-actions">
          @if (store.supabase.user()) {
            <button type="button" class="note-jump-btn" (click)="store.syncNowToCloud()">
              Sync Now
            </button>
          }
          <button type="button" class="note-jump-btn" (click)="store.openAuthModal()">
            {{ store.supabase.user() ? 'Account' : 'Cloud Sync' }}
          </button>
        </div>
      </div>

      <!-- Hero Command Grid -->
      <div class="hero-grid">
        <article class="welcome-card">
          <div class="welcome-body">
            <span class="welcome-kicker">Your Roadmap · خريطة التعلم</span>
            <h2>Learn step by step, without getting lost.</h2>
            <p dir="auto">
              كل درس هنا معاه أهداف واضحة، أفضل المصادر المختارة بالعربي والإنجليزي، وتمارين عملية تحفظ تقدمك تلقائياً وتزامنه مع حسابك.
            </p>
            <div class="hero-actions">
              @if (store.nextRecommendedLesson(); as next) {
                <button
                  type="button"
                  class="primary-btn"
                  (click)="store.navigateToSubject(next.subject.id, next.lesson.id)"
                >
                  Continue Next Lesson →
                </button>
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
                  <strong>{{ store.overallProgressPct() }}%</strong>
                  <span>Mastery</span>
                </div>
              </div>
              <div class="mastery-copy">
                <span class="focus-label">Overall Journey</span>
                <strong class="tabular">
                  {{ store.completedLessonsCount() }} of {{ store.totalLessonsCount() }} lessons
                </strong>
                <p>Across 5 core software engineering tracks</p>
              </div>
            </div>

            <!-- Current Learning Focus Spotlight -->
            <div class="focus-panel">
              @if (store.nextRecommendedLesson(); as nextUp) {
                <span class="focus-label">Current Learning Focus · الدرس التالي</span>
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
            </div>
          </div>
        </article>
      </div>

      <!-- Stat Cards -->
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
          <span class="stat-note">Across 5 core tracks</span>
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

      <!-- Tracks & Global Quick Search -->
      <div class="section-heading">
        <div>
          <p class="eyebrow">Tracks &amp; Quick Search</p>
          <h2>Learning Paths</h2>
        </div>
        <div class="dashboard-search-wrap">
          <input
            type="search"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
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
                    {{ store.state().lessons[m.lesson.id] ? '✓ Done' : 'Open →' }}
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
        @for (subject of store.subjects; track subject.id) {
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
              @if (inProg) { · {{ inProg }} in progress }
            </div>

            <div>
              <div class="path-progress">
                <span>{{ done }} / {{ total }} completed</span>
                <strong class="tabular">{{ pct }}%</strong>
              </div>
              <div class="progress-track" aria-hidden="true">
                <div class="progress-fill" [style.width.%]="pct"></div>
              </div>
            </div>
          </button>
        }
      </div>

      <!-- 5-Stage Roadmap Timeline -->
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

    this.store.subjects.forEach((subject) => {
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

  scrollToRoadmap(): void {
    document.getElementById('roadmapSection')?.scrollIntoView({ behavior: 'smooth' });
  }
}
