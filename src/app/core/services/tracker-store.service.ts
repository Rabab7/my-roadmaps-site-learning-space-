import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  MILESTONES,
  OTHER_CATEGORY_ORDER,
  SUBJECTS,
  getOtherResourceSuggestions,
} from '../data/curriculum.data';
import type {
  ConfirmDialogState,
  CustomResource,
  CustomRoadmapOwner,
  CustomTrackRoadmap,
  DashboardCustomTrack,
  ExerciseItem,
  LearningTrackerState,
  LessonDifficulty,
  LessonItem,
  LessonStatus,
  LevelItem,
  MilestoneItem,
  MilestoneStatusInfo,
  ResourceCategory,
  ResourceItem,
  ResourceLanguage,
  SubjectId,
  SubjectItem,
  ThemeMode,
  ToastMessage,
  TrackedResourceItem,
} from '../models/curriculum.models';
import { SupabaseService, type CloudProgressPayload } from './supabase.service';

export const STORAGE_KEY = 'learningTracker_v2';
export const RECOVERY_KEY = `${STORAGE_KEY}_recovery`;
export const INTRO_DURATION_MS = 7000;

@Injectable({ providedIn: 'root' })
export class TrackerStoreService {
  private readonly doc = inject(DOCUMENT);
  readonly supabase = inject(SupabaseService);

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private introTimer: ReturnType<typeof setTimeout> | null = null;
  private toastCounter = 0;
  private confirmResolver: ((result: boolean) => void) | null = null;

  readonly subjects = SUBJECTS;
  readonly milestones = MILESTONES;

  // Core Persistent State
  readonly state = signal<LearningTrackerState>(this.createEmptyState());
  readonly hadCorruptedData = signal(false);

  // Navigation & UI State
  readonly activeView = signal<'dashboard' | string>('dashboard');
  readonly focusLessonId = signal<string | null>(null);
  readonly mobileMenuOpen = signal(false);

  // Intro Loading Scene State (7 seconds default)
  readonly introVisible = signal(false);
  readonly introLeaving = signal(false);
  readonly introRunKey = signal(0);

  // Toast & Accessible Confirmation Dialog State
  readonly toasts = signal<ToastMessage[]>([]);
  readonly confirmDialog = signal<ConfirmDialogState>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
  });

  // Computed Aggregates
  readonly allLessons = computed<LessonItem[]>(() =>
    this.subjects.flatMap((s) => s.levels.flatMap((l) => l.lessons)),
  );

  readonly totalLessonsCount = computed(() => this.allLessons().length);

  readonly completedLessonsCount = computed(() => {
    const lessonsMap = this.state().lessons;
    return this.allLessons().filter((l) => Boolean(lessonsMap[l.id])).length;
  });

  readonly overallProgressPct = computed(() => {
    const total = this.totalLessonsCount();
    const done = this.completedLessonsCount();
    return total ? Math.round((done / total) * 100) : 0;
  });

  readonly completedResourcesCount = computed(() => {
    const s = this.state();
    const countedKeys = new Set<string>();
    let count = 0;

    this.allLessons().forEach((item) => {
      const { ar, en } = this.getLessonMainResources(item);
      [...ar, ...en].forEach((r) => {
        if (this.isResourceChecked(r.trackId, r.legacyIds)) count++;
        countedKeys.add(r.trackId);
        r.legacyIds.forEach((lid) => countedKeys.add(lid));
      });

      const other = getOtherResourceSuggestions(item);
      const custom = s.customResources[item.id] || [];
      [...other, ...custom].forEach((r) => {
        const oid = `${item.id}-other-${r.id}`;
        if (s.resources[oid]) count++;
        countedKeys.add(oid);
      });
    });

    Object.entries(s.resources).forEach(([key, val]) => {
      if (val && !countedKeys.has(key)) count++;
    });

    return count;
  });

  readonly completedExercisesCount = computed(() =>
    Object.values(this.state().exercises).filter(Boolean).length,
  );

  readonly activeSubject = computed<SubjectItem | null>(() => {
    const view = this.activeView();
    if (view === 'dashboard') return null;
    return (
      this.subjects.find((s) => s.id === view) ??
      this.state().customTracks.find((t) => t.id === view) ??
      null
    );
  });

  readonly nextRecommendedLesson = computed<{
    subject: SubjectItem;
    level: LevelItem;
    lesson: LessonItem;
  } | null>(() => {
    const lessonsMap = this.state().lessons;
    for (const subject of this.subjects) {
      for (const level of subject.levels) {
        for (const lesson of level.lessons) {
          if (!lessonsMap[lesson.id]) {
            return { subject, level, lesson };
          }
        }
      }
    }
    return null;
  });

  readonly milestoneStatuses = computed(() =>
    this.milestones.map((m) => ({
      milestone: m,
      info: this.getMilestoneStatus(m),
    })),
  );

  constructor() {
    this.loadFromLocalStorage();
    this.applyTheme(this.state().theme);
    this.initIntro();
    this.initCloudSync();
  }

  private async initCloudSync(): Promise<void> {
    this.supabase.onAuthChange(async (user) => {
      if (!user) return;
      const cloud = await this.supabase.fetchCloudProgress(user.id);
      if (cloud) {
        this.mergeOrApplyCloudState(user.id, cloud);
      }
    });
    await this.supabase.initialize();
  }

  private mergeOrApplyCloudState(userId: string, cloud: CloudProgressPayload): void {
    const local = this.state();
    const cloudCount =
      Object.values(cloud.lessons).filter(Boolean).length +
      Object.values(cloud.resources).filter(Boolean).length +
      Object.values(cloud.exercises).filter(Boolean).length +
      Object.values(cloud.checklists).filter(Boolean).length +
      Object.values(cloud.customResources).reduce((acc, arr) => acc + arr.length, 0);

    const localCount =
      Object.values(local.lessons).filter(Boolean).length +
      Object.values(local.resources).filter(Boolean).length +
      Object.values(local.exercises).filter(Boolean).length +
      Object.values(local.checklists).filter(Boolean).length +
      Object.values(local.customResources).reduce((acc, arr) => acc + arr.length, 0);

    // Preserve local progress by union-merging with cloud when local data exists
    if (localCount > 0 && cloudCount === 0) {
      void this.pushLocalToCloud(userId, local);
      this.showToast('Synced your local progress to your Supabase account.', 'success');
      return;
    }

    const mergedCustom: Record<string, CustomResource[]> = { ...cloud.customResources };
    Object.entries(local.customResources).forEach(([lessonId, items]) => {
      const existing = mergedCustom[lessonId] || [];
      const seenIds = new Set(existing.map((c) => c.id));
      items.forEach((c) => {
        if (!seenIds.has(c.id)) existing.push(c);
      });
      if (existing.length) mergedCustom[lessonId] = existing;
    });

    const merged: LearningTrackerState = this.normalizeState({
      lessons: { ...local.lessons, ...cloud.lessons },
      resources: { ...local.resources, ...cloud.resources },
      exercises: { ...local.exercises, ...cloud.exercises },
      checklists: { ...local.checklists, ...cloud.checklists },
      customResources: mergedCustom,
      customRoadmaps: local.customRoadmaps,
      customTracks: local.customTracks,
      theme: cloudCount > 0 ? cloud.theme : local.theme,
    });

    this.state.set(merged);
    this.applyTheme(merged.theme);
    this.persistToLocalStorage(merged);
  }

  async syncNowToCloud(): Promise<void> {
    const user = this.supabase.user();
    if (!user) return;
    const ok = await this.pushLocalToCloud(user.id, this.state());
    if (ok) {
      this.showToast('All local progress synced to Supabase!', 'success');
    } else {
      this.showToast('Cloud sync failed. Check your connection or Supabase RLS setup.', 'error');
    }
  }

  private async pushLocalToCloud(userId: string, snapshot: LearningTrackerState): Promise<boolean> {
    const [okProgress, okCustom] = await Promise.all([
      this.supabase.upsertCloudProgress(userId, snapshot),
      this.supabase.syncAllCustomResources(userId, snapshot.customResources),
    ]);
    return okProgress && okCustom;
  }

  // ============================================
  // INTRO SCENE (7s default, Skip & Replay)
  // ============================================

  private initIntro(): void {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/supabase') || window.location.pathname.startsWith('/cloud'))
    ) {
      return;
    }
    try {
      const seen = sessionStorage.getItem('learningSpaceIntroSeen') === '1';
      if (!seen) {
        this.playIntroScene(false);
      }
    } catch {
      this.playIntroScene(false);
    }
  }

  playIntroScene(force = true): void {
    if (this.introTimer) clearTimeout(this.introTimer);
    if (force) {
      this.introRunKey.update((v) => v + 1);
    }
    this.introLeaving.set(false);
    this.introVisible.set(true);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reducedMotion ? 1200 : INTRO_DURATION_MS;

    this.introTimer = setTimeout(() => {
      this.dismissIntroScene();
    }, duration);
  }

  dismissIntroScene(): void {
    if (!this.introVisible() || this.introLeaving()) return;
    if (this.introTimer) {
      clearTimeout(this.introTimer);
      this.introTimer = null;
    }
    try {
      sessionStorage.setItem('learningSpaceIntroSeen', '1');
    } catch {
      // ignore sessionStorage error
    }
    this.introLeaving.set(true);
    setTimeout(() => {
      this.introVisible.set(false);
      this.introLeaving.set(false);
    }, 450);
  }

  // ============================================
  // NAVIGATION & THEME
  // ============================================

  navigateToDashboard(): void {
    this.activeView.set('dashboard');
    this.focusLessonId.set(null);
    this.mobileMenuOpen.set(false);
    this.scrollToTop();
  }

  navigateToSubject(subjectId: string, lessonId: string | null = null): void {
    this.activeView.set(subjectId);
    this.focusLessonId.set(lessonId);
    this.mobileMenuOpen.set(false);
    if (!lessonId) {
      this.scrollToTop();
    }
  }

  toggleMobileMenu(open?: boolean): void {
    this.mobileMenuOpen.set(typeof open === 'boolean' ? open : !this.mobileMenuOpen());
  }

  toggleTheme(): void {
    const nextTheme: ThemeMode = this.state().theme === 'dark' ? 'light' : 'dark';
    this.updateState((s) => ({ ...s, theme: nextTheme }));
    this.applyTheme(nextTheme);
    this.showToast(`Switched to ${nextTheme} mode.`);
  }

  private applyTheme(theme: ThemeMode): void {
    const isDark = theme === 'dark';
    this.doc.body.classList.toggle('dark', isDark);
    const metaTheme = this.doc.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#090e1a' : '#f5f7fb');
    }
  }

  private scrollToTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // ============================================
  // LESSON, RESOURCE, CHECKLIST & EXERCISE MUTATIONS
  // ============================================

  getSubjectProgress(subject: SubjectItem): number {
    const lessons = subject.levels.flatMap((l) => l.lessons);
    if (!lessons.length) return 0;
    const lessonsMap = this.state().lessons;
    const done = lessons.filter((l) => Boolean(lessonsMap[l.id])).length;
    return Math.round((done / lessons.length) * 100);
  }

  getSubjectCompletedCount(subject: SubjectItem): number {
    const lessonsMap = this.state().lessons;
    return subject.levels.flatMap((l) => l.lessons).filter((l) => Boolean(lessonsMap[l.id])).length;
  }

  getSubjectInProgressCount(subject: SubjectItem): number {
    return subject.levels
      .flatMap((l) => l.lessons)
      .filter((l) => this.getLessonStatus(l) === 'in-progress').length;
  }

  getLessonMainResources(item: LessonItem): {
    ar: TrackedResourceItem[];
    en: TrackedResourceItem[];
  } {
    const ar: TrackedResourceItem[] = (item.mainResources?.ar || []).map((r, i) => ({
      ...r,
      trackId: `${item.id}-main-ar-${r.id}`,
      legacyIds:
        i === 0 ? [`${item.id}-videos-ar-0`, `${item.id}-articles-ar-0`, `${item.id}-visual-ar-0`] : [],
    }));
    const en: TrackedResourceItem[] = (item.mainResources?.en || []).map((r, i) => ({
      ...r,
      trackId: `${item.id}-main-en-${r.id}`,
      legacyIds:
        i === 0
          ? [`${item.id}-articles-en-0`, `${item.id}-videos-en-0`]
          : i === 1
            ? [`${item.id}-visual-en-0`]
            : [],
    }));
    return { ar, en };
  }

  isResourceChecked(trackId: string, legacyIds: string[] = []): boolean {
    const resMap = this.state().resources;
    if (resMap[trackId]) return true;
    return legacyIds.some((lid) => Boolean(resMap[lid]));
  }

  getLessonStatus(item: LessonItem): LessonStatus {
    const s = this.state();
    if (s.lessons[item.id]) return 'completed';

    const { ar, en } = this.getLessonMainResources(item);
    if ([...ar, ...en].some((r) => this.isResourceChecked(r.trackId, r.legacyIds))) {
      return 'in-progress';
    }

    const other = getOtherResourceSuggestions(item);
    const custom = s.customResources[item.id] || [];
    if ([...other, ...custom].some((r) => Boolean(s.resources[`${item.id}-other-${r.id}`]))) {
      return 'in-progress';
    }

    if (item.exercises.some((_, idx) => Boolean(s.exercises[`${item.id}-exercise-${idx}`]))) {
      return 'in-progress';
    }

    if (item.completionChecklist.some((_, idx) => Boolean(s.checklists[`${item.id}-check-${idx}`]))) {
      return 'in-progress';
    }

    return 'not-started';
  }

  getMilestoneStatus(item: MilestoneItem): MilestoneStatusInfo {
    const lessonsMap = this.state().lessons;
    const completed = item.required.filter((id) => Boolean(lessonsMap[id])).length;
    const total = item.required.length;
    const progress = total ? Math.round((completed / total) * 100) : 0;

    if (progress === 100) {
      return { status: 'completed', label: 'Completed', progress, completed, total };
    }

    if (item.id === 'stage-1-foundations' || item.id === 'stage-5-ps') {
      return {
        status: completed > 0 ? 'progress' : 'ready',
        label: completed > 0 ? 'In Progress' : 'Ready to Start',
        progress,
        completed,
        total,
      };
    }

    if (completed > 0) {
      return { status: 'progress', label: 'In Progress', progress, completed, total };
    }

    const prereqReadyMap: Record<string, string[]> = {
      'start-dsa': ['js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6'],
      'node-ds': [
        'js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6',
        'js2-1', 'js2-2', 'js2-3', 'js2-4', 'js2-5', 'js2-6',
      ],
    };

    const gate = prereqReadyMap[item.id] || [];
    const gateMet = gate.length > 0 && gate.every((id) => Boolean(lessonsMap[id]));

    if (gateMet) {
      return { status: 'ready', label: 'Ready to Start', progress, completed, total };
    }

    return { status: 'locked', label: 'Locked', progress, completed, total };
  }

  toggleLesson(lessonId: string, checked: boolean): void {
    this.updateState((s) => ({
      ...s,
      lessons: { ...s.lessons, [lessonId]: checked },
    }));
  }

  toggleChecklist(checklistId: string, checked: boolean): void {
    this.updateState((s) => ({
      ...s,
      checklists: { ...s.checklists, [checklistId]: checked },
    }));
  }

  toggleResource(trackId: string, checked: boolean, legacyIds: string[] = []): void {
    this.updateState((s) => {
      const nextResources = { ...s.resources, [trackId]: checked };
      if (!checked) {
        legacyIds.forEach((lid) => {
          if (lid in nextResources) nextResources[lid] = false;
        });
      }
      return { ...s, resources: nextResources };
    });
  }

  toggleExercise(exerciseId: string, checked: boolean): void {
    this.updateState((s) => ({
      ...s,
      exercises: { ...s.exercises, [exerciseId]: checked },
    }));
  }

  addCustomResource(
    lessonId: string,
    payload: {
      name: string;
      url: string;
      language: ResourceLanguage;
      type: ResourceCategory;
      description: string;
    },
  ): boolean {
    const name = payload.name.trim();
    const url = payload.url.trim();
    if (!name) {
      this.showToast('Please enter a resource title.', 'error');
      return false;
    }
    if (!this.isValidHttpUrl(url)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    const newRes: CustomResource = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      url,
      language: payload.language,
      type: payload.type,
      description: payload.description.trim(),
    };

    this.updateState((s) => {
      const existing = s.customResources[lessonId] || [];
      return {
        ...s,
        customResources: {
          ...s.customResources,
          [lessonId]: [...existing, newRes],
        },
      };
    });

    const user = this.supabase.user();
    if (user) {
      void this.supabase.upsertCustomResource(user.id, lessonId, newRes);
    }

    this.showToast('Custom resource saved to Other Resources library.', 'success');
    return true;
  }

  async deleteCustomResource(lessonId: string, customId: string): Promise<void> {
    const ok = await this.askConfirm(
      'Remove Custom Resource',
      'Remove this personally added resource from this lesson?',
      'Remove',
    );
    if (!ok) return;

    this.updateState((s) => {
      const nextList = (s.customResources[lessonId] || []).filter((r) => r.id !== customId);
      const nextResources = { ...s.resources };
      delete nextResources[`${lessonId}-other-${customId}`];
      return {
        ...s,
        resources: nextResources,
        customResources: {
          ...s.customResources,
          [lessonId]: nextList,
        },
      };
    });

    const user = this.supabase.user();
    if (user) {
      void this.supabase.deleteCustomResource(user.id, customId);
    }

    this.showToast('Custom resource removed.');
  }

  // ============================================
  // PER-TRACK & DASHBOARD CUSTOM ROADMAPS
  // ============================================

  getCustomRoadmap(subjectId: SubjectId): CustomTrackRoadmap {
    return (
      this.state().customRoadmaps[subjectId] || {
        title: '',
        description: '',
        roadmapUrl: '',
        levels: [],
      }
    );
  }

  saveCustomRoadmapMeta(
    subjectId: SubjectId,
    payload: { title: string; description: string; roadmapUrl: string },
  ): boolean {
    const title = payload.title.trim();
    const description = payload.description.trim();
    const roadmapUrl = payload.roadmapUrl.trim();

    if (roadmapUrl && !this.isValidHttpUrl(roadmapUrl)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    this.updateState((s) => {
      const current = s.customRoadmaps[subjectId] || {
        title: '',
        description: '',
        roadmapUrl: '',
        levels: [],
      };
      return {
        ...s,
        customRoadmaps: {
          ...s.customRoadmaps,
          [subjectId]: {
            ...current,
            title,
            description,
            roadmapUrl,
          },
        },
      };
    });

    this.showToast('Custom roadmap details saved.', 'success');
    return true;
  }

  async clearCustomRoadmap(subjectId: SubjectId): Promise<void> {
    const ok = await this.askConfirm(
      'Reset Custom Roadmap',
      'Clear your custom roadmap title, link, and all custom levels/lessons for this track?',
      'Clear Roadmap',
    );
    if (!ok) return;

    this.updateState((s) => {
      const nextRoadmaps = { ...s.customRoadmaps };
      delete nextRoadmaps[subjectId];
      return {
        ...s,
        customRoadmaps: nextRoadmaps,
      };
    });

    this.showToast('Custom roadmap cleared for this track.');
  }

  addCustomTrack(payload: {
    name: string;
    description: string;
    roadmapUrl: string;
    accentColor: string;
  }): string | null {
    const name = payload.name.trim();
    const description = payload.description.trim();
    const roadmapUrl = payload.roadmapUrl.trim();

    if (!name) {
      this.showToast('Please enter a name for your custom roadmap.', 'error');
      return null;
    }
    if (roadmapUrl && !this.isValidHttpUrl(roadmapUrl)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return null;
    }

    const icon = this.buildMonogram(name);
    const track: DashboardCustomTrack = {
      id: `ctrack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      shortName: name.length > 18 ? `${name.slice(0, 16)}…` : name,
      icon,
      accentColor: payload.accentColor || '#2563eb',
      description: description || `Custom learning roadmap for ${name}.`,
      roadmapUrl,
      levels: [],
      isCustom: true,
    };

    this.updateState((s) => ({
      ...s,
      customTracks: [...s.customTracks, track],
    }));

    this.showToast(`Custom roadmap "${name}" created!`, 'success');
    return track.id;
  }

  updateCustomTrack(
    trackId: string,
    payload: {
      name: string;
      description: string;
      roadmapUrl: string;
      accentColor: string;
    },
  ): boolean {
    const name = payload.name.trim();
    const roadmapUrl = payload.roadmapUrl.trim();
    if (!name) {
      this.showToast('Roadmap name cannot be empty.', 'error');
      return false;
    }
    if (roadmapUrl && !this.isValidHttpUrl(roadmapUrl)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    const icon = this.buildMonogram(name);
    this.updateState((s) => ({
      ...s,
      customTracks: s.customTracks.map((t) =>
        t.id === trackId
          ? {
              ...t,
              name,
              shortName: name.length > 18 ? `${name.slice(0, 16)}…` : name,
              icon,
              description: payload.description.trim() || `Custom learning roadmap for ${name}.`,
              roadmapUrl,
              accentColor: payload.accentColor || t.accentColor,
            }
          : t,
      ),
    }));

    this.showToast('Custom roadmap updated.', 'success');
    return true;
  }

  async deleteCustomTrack(trackId: string): Promise<void> {
    const ok = await this.askConfirm(
      'Delete Custom Roadmap',
      'Delete this custom roadmap and all its levels and lessons?',
      'Delete Roadmap',
    );
    if (!ok) return;

    this.updateState((s) => ({
      ...s,
      customTracks: s.customTracks.filter((t) => t.id !== trackId),
    }));

    if (this.activeView() === trackId) {
      this.navigateToDashboard();
    }

    this.showToast('Custom roadmap removed.');
  }

  // Unified Levels & Lessons CRUD (works for both Dashboard custom tracks & per-track custom roadmaps)

  addRoadmapLevel(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    payload: { name: string; description: string },
  ): boolean {
    const name = payload.name.trim();
    if (!name) {
      this.showToast('Please enter a level name.', 'error');
      return false;
    }

    const newLevel: LevelItem = {
      id: `clvl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      description: payload.description.trim() || 'Custom level lessons and milestones',
      lessons: [],
    };

    this.updateLevelsForOwner(kind, ownerId, (levels) => [...levels, newLevel]);
    this.showToast(`Level "${name}" added.`, 'success');
    return true;
  }

  updateRoadmapLevel(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    levelId: string,
    payload: { name: string; description: string },
  ): boolean {
    const name = payload.name.trim();
    if (!name) {
      this.showToast('Level name cannot be empty.', 'error');
      return false;
    }

    this.updateLevelsForOwner(kind, ownerId, (levels) =>
      levels.map((lvl) =>
        lvl.id === levelId
          ? {
              ...lvl,
              name,
              description: payload.description.trim() || lvl.description,
            }
          : lvl,
      ),
    );
    this.showToast('Level updated.', 'success');
    return true;
  }

  moveRoadmapLevel(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    levelId: string,
    direction: -1 | 1,
  ): void {
    this.updateLevelsForOwner(kind, ownerId, (levels) => {
      const idx = levels.findIndex((l) => l.id === levelId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= levels.length) return levels;
      const next = [...levels];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  async deleteRoadmapLevel(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    levelId: string,
  ): Promise<void> {
    const ok = await this.askConfirm(
      'Delete Level',
      'Delete this level and all lessons inside it?',
      'Delete Level',
    );
    if (!ok) return;

    this.updateLevelsForOwner(kind, ownerId, (levels) => levels.filter((l) => l.id !== levelId));
    this.showToast('Level removed.');
  }

  addRoadmapLesson(
    owner: CustomRoadmapOwner,
    payload: {
      title: string;
      description: string;
      difficulty: LessonDifficulty;
      studyTime: string;
      outcomesText?: string;
      checklistText?: string;
    },
  ): boolean {
    const title = payload.title.trim();
    if (!title) {
      this.showToast('Please enter a lesson title.', 'error');
      return false;
    }

    const parseLines = (raw?: string): string[] =>
      String(raw || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    const newLesson: LessonItem = {
      id: `cles-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      description: payload.description.trim() || `Study notes and resources for ${title}.`,
      difficulty: payload.difficulty || 'Beginner',
      studyTime: payload.studyTime.trim() || '45 min',
      keywords: [title],
      learningOutcomes: parseLines(payload.outcomesText),
      completionChecklist: parseLines(payload.checklistText),
      mainResources: { ar: [], en: [] },
      exercises: [],
    };

    this.updateLevelsForOwner(owner.kind, owner.ownerId, (levels) =>
      levels.map((lvl) =>
        lvl.id === owner.levelId ? { ...lvl, lessons: [...lvl.lessons, newLesson] } : lvl,
      ),
    );
    this.showToast(`Lesson "${title}" added.`, 'success');
    return true;
  }

  updateRoadmapLesson(
    owner: CustomRoadmapOwner,
    lessonId: string,
    payload: {
      title: string;
      description: string;
      difficulty: LessonDifficulty;
      studyTime: string;
    },
  ): boolean {
    const title = payload.title.trim();
    if (!title) {
      this.showToast('Lesson title cannot be empty.', 'error');
      return false;
    }

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      title,
      description: payload.description.trim() || les.description,
      difficulty: payload.difficulty || les.difficulty,
      studyTime: payload.studyTime.trim() || les.studyTime,
    }));
    this.showToast('Lesson updated.', 'success');
    return true;
  }

  moveRoadmapLesson(
    owner: CustomRoadmapOwner,
    lessonId: string,
    direction: -1 | 1,
  ): void {
    this.updateLevelsForOwner(owner.kind, owner.ownerId, (levels) =>
      levels.map((lvl) => {
        if (lvl.id !== owner.levelId) return lvl;
        const idx = lvl.lessons.findIndex((les) => les.id === lessonId);
        const target = idx + direction;
        if (idx === -1 || target < 0 || target >= lvl.lessons.length) return lvl;
        const nextLessons = [...lvl.lessons];
        const [moved] = nextLessons.splice(idx, 1);
        nextLessons.splice(target, 0, moved);
        return { ...lvl, lessons: nextLessons };
      }),
    );
  }

  async deleteRoadmapLesson(owner: CustomRoadmapOwner, lessonId: string): Promise<void> {
    const ok = await this.askConfirm(
      'Delete Lesson',
      'Delete this lesson and its custom outcomes, resources, and exercises?',
      'Delete Lesson',
    );
    if (!ok) return;

    this.updateLevelsForOwner(owner.kind, owner.ownerId, (levels) =>
      levels.map((lvl) =>
        lvl.id === owner.levelId
          ? { ...lvl, lessons: lvl.lessons.filter((les) => les.id !== lessonId) }
          : lvl,
      ),
    );
    this.showToast('Lesson removed.');
  }

  addLessonOutcome(owner: CustomRoadmapOwner, lessonId: string, text: string): boolean {
    const clean = text.trim();
    if (!clean) {
      this.showToast('Please enter a learning outcome.', 'error');
      return false;
    }
    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      learningOutcomes: [...les.learningOutcomes, clean],
    }));
    this.showToast('Learning outcome added.', 'success');
    return true;
  }

  removeLessonOutcome(owner: CustomRoadmapOwner, lessonId: string, index: number): void {
    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      learningOutcomes: les.learningOutcomes.filter((_, i) => i !== index),
    }));
  }

  addLessonChecklistItem(owner: CustomRoadmapOwner, lessonId: string, text: string): boolean {
    const clean = text.trim();
    if (!clean) {
      this.showToast('Please enter a checklist item.', 'error');
      return false;
    }
    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      completionChecklist: [...les.completionChecklist, clean],
    }));
    this.showToast('Checklist skill added.', 'success');
    return true;
  }

  removeLessonChecklistItem(owner: CustomRoadmapOwner, lessonId: string, index: number): void {
    this.updateState((s) => {
      const nextChecklists = { ...s.checklists };
      // Re-index existing check keys for this lesson cleanly
      const prefix = `${lessonId}-check-`;
      const prevKeys = Object.keys(nextChecklists).filter((k) => k.startsWith(prefix));
      const oldValues: Record<number, boolean> = {};
      prevKeys.forEach((k) => {
        const idxNum = Number(k.slice(prefix.length));
        if (!Number.isNaN(idxNum)) {
          oldValues[idxNum] = Boolean(nextChecklists[k]);
        }
        delete nextChecklists[k];
      });
      Object.entries(oldValues).forEach(([idxStr, val]) => {
        const i = Number(idxStr);
        if (i < index) nextChecklists[`${prefix}${i}`] = val;
        else if (i > index) nextChecklists[`${prefix}${i - 1}`] = val;
      });

      const nextState = { ...s, checklists: nextChecklists };
      return this.applyLessonUpdate(nextState, owner, lessonId, (les) => ({
        ...les,
        completionChecklist: les.completionChecklist.filter((_, i) => i !== index),
      }));
    });
  }

  addLessonMainResource(
    owner: CustomRoadmapOwner,
    lessonId: string,
    payload: {
      title: string;
      author: string;
      language: ResourceLanguage;
      type: ResourceCategory;
      format: string;
      duration: string;
      url: string;
      why: string;
    },
  ): boolean {
    const title = payload.title.trim();
    const url = payload.url.trim();
    if (!title) {
      this.showToast('Please enter a resource title.', 'error');
      return false;
    }
    if (!this.isValidHttpUrl(url)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    const res: ResourceItem = {
      id: `cres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      author: payload.author.trim() || 'Curated Resource',
      language: payload.language,
      type: payload.type,
      format: payload.format.trim() || payload.type,
      duration: payload.duration.trim() || undefined,
      url,
      why: payload.why.trim() || 'Added to main recommended resources.',
      cta: 'Open Resource',
    };

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      mainResources: {
        ar: payload.language === 'Arabic' ? [...les.mainResources.ar, res] : les.mainResources.ar,
        en: payload.language === 'English' ? [...les.mainResources.en, res] : les.mainResources.en,
      },
    }));

    this.showToast('Main resource added.', 'success');
    return true;
  }

  async removeLessonMainResource(
    owner: CustomRoadmapOwner,
    lessonId: string,
    language: ResourceLanguage,
    resourceId: string,
  ): Promise<void> {
    const ok = await this.askConfirm(
      'Remove Resource',
      'Remove this resource from Main Recommended Resources?',
      'Remove',
    );
    if (!ok) return;

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      mainResources: {
        ar:
          language === 'Arabic'
            ? les.mainResources.ar.filter((r) => r.id !== resourceId)
            : les.mainResources.ar,
        en:
          language === 'English'
            ? les.mainResources.en.filter((r) => r.id !== resourceId)
            : les.mainResources.en,
      },
    }));
    this.showToast('Resource removed.');
  }

  addLessonExercise(
    owner: CustomRoadmapOwner,
    lessonId: string,
    payload: {
      title: string;
      description: string;
      level: 'Easy' | 'Medium' | 'Hard';
      topic: string;
      url: string;
    },
  ): boolean {
    const title = payload.title.trim();
    const url = payload.url.trim();
    if (!title) {
      this.showToast('Please enter an exercise title.', 'error');
      return false;
    }
    if (url && !this.isValidHttpUrl(url)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    const item: ExerciseItem = {
      title,
      description: payload.description.trim() || `Practice challenge for ${title}.`,
      level: payload.level || 'Easy',
      topic: payload.topic.trim() || 'Practice',
      url,
    };

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      exercises: [...les.exercises, item],
    }));

    this.showToast('Practice exercise added.', 'success');
    return true;
  }

  async removeLessonExercise(
    owner: CustomRoadmapOwner,
    lessonId: string,
    index: number,
  ): Promise<void> {
    const ok = await this.askConfirm(
      'Remove Exercise',
      'Remove this practice exercise from the lesson?',
      'Remove',
    );
    if (!ok) return;

    this.updateState((s) => {
      const nextExercises = { ...s.exercises };
      const prefix = `${lessonId}-exercise-`;
      const prevKeys = Object.keys(nextExercises).filter((k) => k.startsWith(prefix));
      const oldValues: Record<number, boolean> = {};
      prevKeys.forEach((k) => {
        const idxNum = Number(k.slice(prefix.length));
        if (!Number.isNaN(idxNum)) {
          oldValues[idxNum] = Boolean(nextExercises[k]);
        }
        delete nextExercises[k];
      });
      Object.entries(oldValues).forEach(([idxStr, val]) => {
        const i = Number(idxStr);
        if (i < index) nextExercises[`${prefix}${i}`] = val;
        else if (i > index) nextExercises[`${prefix}${i - 1}`] = val;
      });

      const nextState = { ...s, exercises: nextExercises };
      return this.applyLessonUpdate(nextState, owner, lessonId, (les) => ({
        ...les,
        exercises: les.exercises.filter((_, i) => i !== index),
      }));
    });
    this.showToast('Exercise removed.');
  }

  private updateLevelsForOwner(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    updater: (levels: LevelItem[]) => LevelItem[],
  ): void {
    this.updateState((s) => {
      if (kind === 'customTrack') {
        return {
          ...s,
          customTracks: s.customTracks.map((t) =>
            t.id === ownerId ? { ...t, levels: updater(t.levels) } : t,
          ),
        };
      }
      const subId = ownerId as SubjectId;
      const current = s.customRoadmaps[subId] || {
        title: '',
        description: '',
        roadmapUrl: '',
        levels: [],
      };
      return {
        ...s,
        customRoadmaps: {
          ...s.customRoadmaps,
          [subId]: {
            ...current,
            levels: updater(current.levels),
          },
        },
      };
    });
  }

  private mutateCustomLesson(
    owner: CustomRoadmapOwner,
    lessonId: string,
    updater: (lesson: LessonItem) => LessonItem,
  ): void {
    this.updateState((s) => this.applyLessonUpdate(s, owner, lessonId, updater));
  }

  private applyLessonUpdate(
    s: LearningTrackerState,
    owner: CustomRoadmapOwner,
    lessonId: string,
    updater: (lesson: LessonItem) => LessonItem,
  ): LearningTrackerState {
    const mapLevels = (levels: LevelItem[]): LevelItem[] =>
      levels.map((lvl) =>
        lvl.id === owner.levelId
          ? {
              ...lvl,
              lessons: lvl.lessons.map((les) => (les.id === lessonId ? updater(les) : les)),
            }
          : lvl,
      );

    if (owner.kind === 'customTrack') {
      return {
        ...s,
        customTracks: s.customTracks.map((t) =>
          t.id === owner.ownerId ? { ...t, levels: mapLevels(t.levels) } : t,
        ),
      };
    }

    const subId = owner.ownerId as SubjectId;
    const current = s.customRoadmaps[subId];
    if (!current) return s;
    return {
      ...s,
      customRoadmaps: {
        ...s.customRoadmaps,
        [subId]: {
          ...current,
          levels: mapLevels(current.levels),
        },
      },
    };
  }

  private buildMonogram(name: string): string {
    const cleaned = name.trim().replace(/[^a-zA-Z0-9\u0600-\u06FF ]+/g, '');
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return (words[0]?.slice(0, 2) || 'CR').toUpperCase();
  }

  // ============================================
  // EXPORT, IMPORT & SAFE STORAGE MIGRATION
  // ============================================

  exportJson(): void {
    const blob = new Blob([JSON.stringify(this.state(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.doc.createElement('a');
    link.href = url;
    link.download = `learning-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    this.showToast('Progress exported as JSON.', 'success');
  }

  async importJsonText(rawText: string): Promise<void> {
    try {
      const imported = JSON.parse(rawText) as Record<string, unknown>;
      if (!imported || typeof imported !== 'object' || Array.isArray(imported)) {
        throw new Error('File root must be a JSON object.');
      }

      const expectedMaps = [
        'lessons',
        'resources',
        'exercises',
        'customResources',
        'customRoadmaps',
        'checklists',
      ];
      const hasKnownField =
        expectedMaps.some((k) => k in imported) ||
        'customTracks' in imported ||
        'theme' in imported;
      if (!hasKnownField) {
        throw new Error('Missing recognized Learning Tracker fields.');
      }

      for (const key of expectedMaps) {
        const val = imported[key];
        if (val !== undefined && (!val || typeof val !== 'object' || Array.isArray(val))) {
          throw new Error(`Invalid format in "${key}".`);
        }
      }
      if (imported['customTracks'] !== undefined && !Array.isArray(imported['customTracks'])) {
        throw new Error('Invalid format in "customTracks".');
      }

      const confirmed = await this.askConfirm(
        'Import Learning Progress',
        'Importing this backup replaces your current progress and syncs to your account if signed in. Continue?',
        'Import Backup',
      );
      if (!confirmed) return;

      const normalized = this.normalizeState(imported as Partial<LearningTrackerState>);
      this.state.set(normalized);
      this.applyTheme(normalized.theme);
      this.persistToLocalStorage(normalized);

      const user = this.supabase.user();
      if (user) {
        await this.pushLocalToCloud(user.id, normalized);
      }

      this.showToast('Learning progress imported successfully.', 'success');
    } catch (err) {
      console.error('Import validation error:', err);
      this.showToast('Invalid backup file. Your existing progress was kept safe.', 'error');
    }
  }

  dismissRecoveryBanner(): void {
    this.hadCorruptedData.set(false);
  }

  // ============================================
  // TOASTS & ACCESSIBLE CONFIRMATION MODAL
  // ============================================

  showToast(text: string, variant: ToastMessage['variant'] = 'default'): void {
    const id = ++this.toastCounter;
    this.toasts.update((list) => [...list, { id, text, variant }]);
    setTimeout(() => {
      this.toasts.update((list) => list.filter((t) => t.id !== id));
    }, 3500);
  }

  askConfirm(title: string, message: string, confirmLabel = 'Confirm'): Promise<boolean> {
    this.confirmDialog.set({ open: true, title, message, confirmLabel });
    return new Promise((resolve) => {
      this.confirmResolver = resolve;
    });
  }

  resolveConfirm(result: boolean): void {
    this.confirmDialog.update((d) => ({ ...d, open: false }));
    if (this.confirmResolver) {
      this.confirmResolver(result);
      this.confirmResolver = null;
    }
  }

  // ============================================
  // INTERNAL HELPERS
  // ============================================

  isValidHttpUrl(val: string): boolean {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private updateState(updater: (current: LearningTrackerState) => LearningTrackerState): void {
    const next = updater(this.state());
    this.state.set(next);
    this.persistToLocalStorage(next);
    this.scheduleCloudUpsert(next);
  }

  private scheduleCloudUpsert(snapshot: LearningTrackerState): void {
    const user = this.supabase.user();
    if (!user) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      void this.supabase.upsertCloudProgress(user.id, snapshot);
    }, 450);
  }

  private createEmptyState(): LearningTrackerState {
    return {
      lessons: {},
      resources: {},
      exercises: {},
      checklists: {},
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      theme: 'light',
    };
  }

  private loadFromLocalStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.state.set(this.createEmptyState());
        return;
      }
      const parsed = JSON.parse(raw) as Partial<LearningTrackerState>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Saved state is not an object.');
      }
      this.state.set(this.normalizeState(parsed));
    } catch (err) {
      console.error('Failed to parse saved progress:', err);
      this.hadCorruptedData.set(true);
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) localStorage.setItem(RECOVERY_KEY, raw);
      } catch (backupErr) {
        console.error('Failed to store recovery backup:', backupErr);
      }
      this.state.set(this.createEmptyState());
    }
  }

  private persistToLocalStorage(snapshot: LearningTrackerState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (err) {
      console.error('Could not persist state:', err);
      this.showToast('Could not save progress. Check browser storage space.', 'error');
    }
  }

  private normalizeState(raw: Partial<LearningTrackerState>): LearningTrackerState {
    const base = this.createEmptyState();
    const safeMap = (val: unknown): Record<string, boolean> =>
      val && typeof val === 'object' && !Array.isArray(val)
        ? (val as Record<string, boolean>)
        : {};

    base.lessons = safeMap(raw.lessons);
    base.resources = safeMap(raw.resources);
    base.exercises = safeMap(raw.exercises);
    base.checklists = safeMap(raw.checklists);
    base.theme = raw.theme === 'dark' ? 'dark' : 'light';

    if (raw.customResources && typeof raw.customResources === 'object' && !Array.isArray(raw.customResources)) {
      Object.entries(raw.customResources).forEach(([lessonId, list]) => {
        if (Array.isArray(list)) {
          base.customResources[lessonId] = list
            .map((item) => this.normalizeCustomResource(item))
            .filter((item): item is CustomResource => Boolean(item));
        }
      });
    }

    const validSubjects: SubjectId[] = ['js', 'ts', 'ds', 'alg', 'ps'];
    if (raw.customRoadmaps && typeof raw.customRoadmaps === 'object' && !Array.isArray(raw.customRoadmaps)) {
      validSubjects.forEach((subjectId) => {
        const rawMap = (raw.customRoadmaps as Record<string, unknown>)[subjectId];
        const normalized = this.normalizeCustomTrackRoadmap(rawMap);
        if (normalized) {
          base.customRoadmaps[subjectId] = normalized;
        }
      });
    }

    if (Array.isArray(raw.customTracks)) {
      base.customTracks = raw.customTracks
        .map((t) => this.normalizeDashboardCustomTrack(t))
        .filter((t): t is DashboardCustomTrack => Boolean(t));
    }

    return base;
  }

  private normalizeCustomTrackRoadmap(raw: unknown): CustomTrackRoadmap | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const obj = raw as Record<string, unknown>;
    const title = String(obj['title'] || '').trim();
    const description = String(obj['description'] || '').trim();
    const rawUrl = String(obj['roadmapUrl'] || '').trim();
    const roadmapUrl = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';

    let levels = this.normalizeLevelsArray(obj['levels']);

    // Backward-compatible migration if `steps` from flat-step schema exist
    if (!levels.length && Array.isArray(obj['steps']) && obj['steps'].length) {
      const migratedLessons = this.migrateStepsToLessons(obj['steps']);
      if (migratedLessons.length) {
        levels = [
          {
            id: 'clvl-migrated-1',
            name: 'Level 1 — Custom Roadmap',
            description: 'Migrated from your saved custom roadmap steps',
            lessons: migratedLessons,
          },
        ];
      }
    }

    if (!title && !description && !roadmapUrl && !levels.length) {
      return null;
    }

    return { title, description, roadmapUrl, levels };
  }

  private normalizeDashboardCustomTrack(raw: unknown): DashboardCustomTrack | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const obj = raw as Record<string, unknown>;
    const name = String(obj['name'] || '').trim();
    if (!name) return null;
    const rawUrl = String(obj['roadmapUrl'] || '').trim();
    const roadmapUrl = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';

    let levels = this.normalizeLevelsArray(obj['levels']);
    if (!levels.length && Array.isArray(obj['steps']) && obj['steps'].length) {
      const migratedLessons = this.migrateStepsToLessons(obj['steps']);
      if (migratedLessons.length) {
        levels = [
          {
            id: `clvl-${Date.now()}-m1`,
            name: 'Level 1 — Core Path',
            description: 'Migrated from your saved track steps',
            lessons: migratedLessons,
          },
        ];
      }
    }

    return {
      id: String(obj['id'] || `ctrack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      name,
      shortName: String(obj['shortName'] || (name.length > 18 ? `${name.slice(0, 16)}…` : name)),
      icon: String(obj['icon'] || this.buildMonogram(name)),
      accentColor: String(obj['accentColor'] || '#2563eb').trim(),
      description: String(obj['description'] || `Custom learning roadmap for ${name}.`).trim(),
      roadmapUrl,
      levels,
      isCustom: true,
    };
  }

  private normalizeLevelsArray(rawLevels: unknown): LevelItem[] {
    if (!Array.isArray(rawLevels)) return [];
    return rawLevels
      .map((rawLvl) => {
        if (!rawLvl || typeof rawLvl !== 'object') return null;
        const lvlObj = rawLvl as Record<string, unknown>;
        const name = String(lvlObj['name'] || '').trim();
        if (!name) return null;

        const rawLessons = Array.isArray(lvlObj['lessons'])
          ? lvlObj['lessons']
          : Array.isArray(lvlObj['topics'])
            ? lvlObj['topics']
            : [];

        const lessons = rawLessons
          .map((rawLes) => this.normalizeLessonItem(rawLes))
          .filter((l): l is LessonItem => Boolean(l));

        return {
          id: String(lvlObj['id'] || `clvl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
          name,
          description: String(lvlObj['description'] || '').trim(),
          lessons,
        };
      })
      .filter((l): l is LevelItem => Boolean(l));
  }

  private normalizeLessonItem(raw: unknown): LessonItem | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const title = String(obj['title'] || '').trim();
    if (!title) return null;

    const difficulty: LessonDifficulty =
      obj['difficulty'] === 'Intermediate' || obj['difficulty'] === 'Advanced'
        ? obj['difficulty']
        : 'Beginner';

    const learningOutcomes = Array.isArray(obj['learningOutcomes'])
      ? obj['learningOutcomes'].map((x) => String(x || '').trim()).filter(Boolean)
      : Array.isArray(obj['outcomes'])
        ? obj['outcomes'].map((x) => String(x || '').trim()).filter(Boolean)
        : [];

    const completionChecklist = Array.isArray(obj['completionChecklist'])
      ? obj['completionChecklist'].map((x) => String(x || '').trim()).filter(Boolean)
      : Array.isArray(obj['checklist'])
        ? obj['checklist']
            .map((x) =>
              typeof x === 'string'
                ? x.trim()
                : x && typeof x === 'object'
                  ? String((x as Record<string, unknown>)['text'] || '').trim()
                  : '',
            )
            .filter(Boolean)
        : [];

    const normalizeResList = (arr: unknown, defaultLang: ResourceLanguage): ResourceItem[] => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((r) => {
          if (!r || typeof r !== 'object') return null;
          const rObj = r as Record<string, unknown>;
          const rTitle = String(rObj['title'] || '').trim();
          const rUrl = String(rObj['url'] || '').trim();
          if (!rTitle || !this.isValidHttpUrl(rUrl)) return null;
          const lang: ResourceLanguage =
            rObj['language'] === 'Arabic' || rObj['language'] === 'English'
              ? rObj['language']
              : defaultLang;
          const type: ResourceCategory = OTHER_CATEGORY_ORDER.includes(rObj['type'] as ResourceCategory)
            ? (rObj['type'] as ResourceCategory)
            : 'Articles & Tutorials';
          return {
            id: String(rObj['id'] || `cres-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
            title: rTitle,
            author: String(rObj['author'] || 'Curated Resource').trim(),
            language: lang,
            type,
            format: String(rObj['format'] || type).trim(),
            duration: rObj['duration'] ? String(rObj['duration']).trim() : undefined,
            url: rUrl,
            why: String(rObj['why'] || rObj['notes'] || '').trim(),
            cta: String(rObj['cta'] || 'Open Resource').trim(),
          } as ResourceItem;
        })
        .filter((x): x is ResourceItem => Boolean(x));
    };

    const mainResObj =
      obj['mainResources'] && typeof obj['mainResources'] === 'object'
        ? (obj['mainResources'] as Record<string, unknown>)
        : {};

    let arMain = normalizeResList(mainResObj['ar'], 'Arabic');
    let enMain = normalizeResList(mainResObj['en'], 'English');

    // Support intermediate flat `resources` array if present
    if (!arMain.length && !enMain.length && Array.isArray(obj['resources'])) {
      const mixed = normalizeResList(obj['resources'], 'English');
      arMain = mixed.filter((r) => r.language === 'Arabic');
      enMain = mixed.filter((r) => r.language === 'English');
    }

    const exercises: ExerciseItem[] = Array.isArray(obj['exercises'])
      ? obj['exercises']
          .map((e) => {
            if (!e || typeof e !== 'object') return null;
            const eObj = e as Record<string, unknown>;
            const eTitle = String(eObj['title'] || '').trim();
            if (!eTitle) return null;
            const rawExUrl = String(eObj['url'] || '').trim();
            const level: ExerciseItem['level'] =
              eObj['level'] === 'Medium' || eObj['level'] === 'Hard' ? eObj['level'] : 'Easy';
            return {
              title: eTitle,
              description: String(eObj['description'] || '').trim(),
              level,
              topic: String(eObj['topic'] || 'Practice').trim(),
              url: rawExUrl && this.isValidHttpUrl(rawExUrl) ? rawExUrl : '',
            } as ExerciseItem;
          })
          .filter((x): x is ExerciseItem => Boolean(x))
      : [];

    return {
      id: String(obj['id'] || `cles-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      title,
      description: String(obj['description'] || '').trim(),
      difficulty,
      studyTime: String(obj['studyTime'] || '45 min').trim(),
      keywords: Array.isArray(obj['keywords'])
        ? obj['keywords'].map((k) => String(k || '').trim()).filter(Boolean)
        : [title],
      learningOutcomes,
      completionChecklist,
      mainResources: { ar: arMain, en: enMain },
      exercises,
    };
  }

  private migrateStepsToLessons(rawSteps: unknown[]): LessonItem[] {
    return rawSteps
      .map((raw) => {
        if (!raw || typeof raw !== 'object') return null;
        const obj = raw as Record<string, unknown>;
        const title = String(obj['title'] || '').trim();
        if (!title) return null;
        const rawUrl = String(obj['url'] || '').trim();
        const url = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';
        const mainEn: ResourceItem[] = url
          ? [
              {
                id: `cres-mig-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                title: `${title} Resource`,
                author: 'Personal Link',
                language: 'English',
                type: 'Articles & Tutorials',
                format: 'Link',
                url,
                why: String(obj['notes'] || 'Migrated resource link.').trim(),
                cta: 'Open Resource',
              },
            ]
          : [];
        return {
          id: String(obj['id'] || `cles-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
          title,
          description: String(obj['notes'] || obj['phase'] || '').trim() || `Custom lesson: ${title}`,
          difficulty: 'Beginner' as LessonDifficulty,
          studyTime: String(obj['phase'] || '45 min').trim() || '45 min',
          keywords: [title],
          learningOutcomes: [],
          completionChecklist: [],
          mainResources: { ar: [], en: mainEn },
          exercises: [],
        } as LessonItem;
      })
      .filter((x): x is LessonItem => Boolean(x));
  }

  private normalizeCustomResource(raw: unknown): CustomResource | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const name = String(obj['name'] || obj['title'] || '').trim();
    const url = String(obj['url'] || '').trim();
    if (!name || !url || !this.isValidHttpUrl(url)) return null;

    const language: ResourceLanguage =
      obj['language'] === 'Arabic' || obj['language'] === 'English'
        ? obj['language']
        : /[\u0600-\u06FF]/.test(name)
          ? 'Arabic'
          : 'English';

    const type: ResourceCategory = OTHER_CATEGORY_ORDER.includes(obj['type'] as ResourceCategory)
      ? (obj['type'] as ResourceCategory)
      : 'Articles & Tutorials';

    return {
      id: String(obj['id'] || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
      name,
      url,
      language,
      type,
      description: String(obj['description'] || '').trim(),
    };
  }
}
