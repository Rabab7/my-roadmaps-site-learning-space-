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
  LearningTrackerState,
  LessonItem,
  LessonStatus,
  LevelItem,
  MilestoneItem,
  MilestoneStatusInfo,
  ResourceCategory,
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

  // Navigation & Modal UI State
  readonly activeView = signal<'dashboard' | SubjectId>('dashboard');
  readonly focusLessonId = signal<string | null>(null);
  readonly mobileMenuOpen = signal(false);
  readonly authModalOpen = signal(false);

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
    return this.subjects.find((s) => s.id === view) ?? null;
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

  navigateToSubject(subjectId: SubjectId, lessonId: string | null = null): void {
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

  openAuthModal(): void {
    this.authModalOpen.set(true);
    this.mobileMenuOpen.set(false);
  }

  closeAuthModal(): void {
    this.authModalOpen.set(false);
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
      'start-node': [
        'js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6',
        'js2-1', 'js2-2', 'js2-3', 'js2-4', 'js2-5', 'js2-6',
      ],
      'node-ds': [
        'js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6',
        'js2-1', 'js2-2', 'js2-3', 'js2-4', 'js2-5', 'js2-6',
      ],
      'node-alg': ['ds1-1', 'ds1-2', 'ds1-3', 'ds2-1', 'ds2-2', 'ds2-3', 'ds2-4'],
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

      const expectedMaps = ['lessons', 'resources', 'exercises', 'customResources', 'checklists'];
      const hasKnownField = expectedMaps.some((k) => k in imported) || 'theme' in imported;
      if (!hasKnownField) {
        throw new Error('Missing recognized Learning Tracker fields.');
      }

      for (const key of expectedMaps) {
        const val = imported[key];
        if (val !== undefined && (!val || typeof val !== 'object' || Array.isArray(val))) {
          throw new Error(`Invalid format in "${key}".`);
        }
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

    return base;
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
