import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  buildFreePreviewLessonIds,
  canAccessLesson,
  isLessonFreeForGuest,
} from '../config/access-policy';
import { CurriculumStoreService } from './curriculum-store.service';
import type {
  AuthPromptState,
  ChecklistEntry,
  ChecklistItem,
  ConfirmDialogState,
  CustomResource,
  CustomRoadmapOwner,
  CustomTrackRoadmap,
  DashboardCustomTrack,
  ExerciseItem,
  LastStudiedEntry,
  LearningTrackerState,
  LegacyMigrationPromptState,
  LessonDifficulty,
  LessonItem,
  LessonStatus,
  LevelItem,
  MilestoneItem,
  MilestoneStatusInfo,
  ProgressTombstones,
  ResourceCategory,
  ResourceItem,
  ResourceLanguage,
  SubjectId,
  SubjectItem,
  ThemeMode,
  ToastMessage,
  TombstoneCategory,
  TrackedResourceItem,
} from '../models/curriculum.models';
import {
  buildDeterministicLegacyChecklistId,
  buildDeterministicLegacyCustomResourceId,
  buildDeterministicLegacyCustomTrackId,
  buildDeterministicLegacyExerciseId,
  buildDeterministicLegacyLessonId,
  buildDeterministicLegacyLevelId,
  buildDeterministicLegacyResourceId,
  countCanonicalChecklists,
  countCanonicalExercises,
  countCanonicalResources,
  createUniqueCustomChecklistId,
  createUniqueCustomExerciseId,
  getChecklistCanonicalId,
  getChecklistItemText,
  getChecklistLegacyIds,
  getExerciseCanonicalId,
  getExerciseLegacyIds,
  getMainResourceLegacyIds,
  isChecklistItemObject,
  isKeyGroupCompleted,
} from '../utils/progress-identity';
import {
  createEmptyTombstones,
  normalizeProgressTombstones,
  SupabaseService,
  type CasProgressSyncResult,
  type CloudProgressPayload,
} from './supabase.service';

export const STORAGE_KEY = 'learningTracker_v2';
export const RECOVERY_KEY = `${STORAGE_KEY}_recovery`;
const LEGACY_CLAIMED_KEY = `${STORAGE_KEY}_migrated_by`;
const GUEST_THEME_KEY = 'learningSpace_guest_theme';
const SYNC_CHANNEL_NAME = 'learning_space_sync_v2';
const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 30000;
const MAX_SYNC_RETRIES = 5;
const MAX_CONFLICT_RETRIES = 3;
export const INTRO_DURATION_MS = 7000;

export interface ContinueLearningTarget {
  subjectId: string;
  subjectName: string;
  level: LevelItem;
  lesson: LessonItem;
  kind: 'official' | 'customTrack' | 'trackCustom';
  source: 'last-studied' | 'in-progress' | 'recommended';
  updatedAt?: string;
}

interface LocalSyncMetadata {
  syncVersion: number;
  tombstones: ProgressTombstones;
  deletedRoadmapIds: string[];
  pendingMutationId: string;
}

@Injectable({ providedIn: 'root' })
export class TrackerStoreService {
  private readonly doc = inject(DOCUMENT);
  private readonly router = inject(Router);
  readonly supabase = inject(SupabaseService);
  readonly curriculumStore = inject(CurriculumStoreService);

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private introTimer: ReturnType<typeof setTimeout> | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private toastCounter = 0;
  private confirmResolver: ((result: boolean) => void) | null = null;
  private activeSessionUserId: string | null = null;
  private pendingProgressSync = false;
  private pendingRoadmapsSync = false;
  private pendingMutationId = '';
  private currentSyncVersion = 1;
  private currentTombstones: ProgressTombstones = createEmptyTombstones();
  private deletedCustomRoadmapIds = new Set<string>();
  private sessionRecheckedKeys: Record<TombstoneCategory, Set<string>> = {
    lessons: new Set<string>(),
    resources: new Set<string>(),
    exercises: new Set<string>(),
    checklists: new Set<string>(),
    customResources: new Set<string>(),
  };
  private normalizedIdsNeedPersist = false;
  private syncInFlight = false;
  private syncQueuedAfterFlight = false;
  private lastLegacyCandidateRaw: LearningTrackerState | null = null;

  readonly subjects = this.curriculumStore.subjects;
  readonly milestones = this.curriculumStore.milestones;

  // Core Persistent State
  readonly state = signal<LearningTrackerState>(this.createEmptyState());
  readonly hadCorruptedData = signal(false);
  readonly syncAttempts = signal(0);
  readonly syncVersion = signal(1);

  readonly syncStatusTone = computed(() => {
    const status = this.supabase.syncStatus ? this.supabase.syncStatus() : 'local';
    if (status === 'error' && this.syncAttempts() > 0 && this.syncAttempts() < MAX_SYNC_RETRIES) {
      return 'retrying';
    }
    return status;
  });

  readonly syncStatusLabel = computed(() => {
    const status = this.supabase.syncStatus ? this.supabase.syncStatus() : 'local';
    switch (status) {
      case 'synced':
        return 'Saved';
      case 'syncing':
      case 'unsaved':
        return 'Saving...';
      case 'reconciling':
        return 'Sync conflict · reconciling';
      case 'offline':
        return 'Offline · waiting for connection';
      case 'error':
        return this.syncAttempts() > 0 && this.syncAttempts() < MAX_SYNC_RETRIES
          ? 'Save failed · retrying'
          : 'Save failed · retry';
      case 'loading':
        return 'Loading cloud...';
      case 'local':
      default:
        return 'Local';
    }
  });

  // Navigation & UI State
  readonly activeView = signal<'dashboard' | string>('dashboard');
  readonly focusLessonId = signal<string | null>(null);
  readonly mobileMenuOpen = signal(false);

  // Intro Loading Scene State (7 seconds default)
  readonly introVisible = signal(false);
  readonly introLeaving = signal(false);
  readonly introRunKey = signal(0);

  // Toast, Confirmation & Auth Prompt Dialog State
  readonly toasts = signal<ToastMessage[]>([]);
  readonly confirmDialog = signal<ConfirmDialogState>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
  });
  readonly authPrompt = signal<AuthPromptState>({
    open: false,
    title: '',
    message: '',
    returnUrl: '/dashboard',
  });
  readonly legacyMigrationPrompt = signal<LegacyMigrationPromptState>({
    open: false,
    lessonsCount: 0,
    customTracksCount: 0,
    customResourcesCount: 0,
  });

  // Auth & Access Computed Flags
  readonly isAuthenticated = computed(() => Boolean(this.supabase.user()));
  readonly guestPreviewLessonIds = computed(() => {
    const cfg = this.supabase.guestPreviewMode();
    return buildFreePreviewLessonIds(
      cfg.freeLessonsPerTrack,
      cfg.enabled,
      this.curriculumStore.subjects(),
    );
  });

  // Computed Aggregates
  readonly allLessons = computed<LessonItem[]>(() =>
    this.subjects().flatMap((s) => s.levels.flatMap((l) => l.lessons)),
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

  readonly allCustomLessons = computed<LessonItem[]>(() => {
    const s = this.state();
    const fromTracks = s.customTracks.flatMap((t) => t.levels.flatMap((l) => l.lessons));
    const fromRoadmaps = Object.values(s.customRoadmaps).flatMap((rm) =>
      rm ? rm.levels.flatMap((l) => l.lessons) : [],
    );
    return [...fromTracks, ...fromRoadmaps];
  });

  readonly completedResourcesCount = computed(() => {
    const s = this.state();
    return countCanonicalResources(
      s.resources,
      [...this.allLessons(), ...this.allCustomLessons()],
      (item) => this.curriculumStore.getOtherResourceSuggestions(item),
      s.customResources,
    );
  });

  readonly completedExercisesCount = computed(() =>
    countCanonicalExercises(this.state().exercises, [
      ...this.allLessons(),
      ...this.allCustomLessons(),
    ]),
  );

  readonly completedChecklistsCount = computed(() =>
    countCanonicalChecklists(this.state().checklists, [
      ...this.allLessons(),
      ...this.allCustomLessons(),
    ]),
  );

  readonly activeSubject = computed<SubjectItem | null>(() => {
    const view = this.activeView();
    if (view === 'dashboard') return null;
    const builtIn = this.subjects().find((s) => s.id === view);
    if (builtIn) return builtIn;
    if (!this.isAuthenticated()) return null;
    return this.state().customTracks.find((t) => t.id === view) ?? null;
  });

  readonly nextRecommendedLesson = computed<{
    subject: SubjectItem;
    level: LevelItem;
    lesson: LessonItem;
  } | null>(() => {
    const lessonsMap = this.state().lessons;
    for (const subject of this.subjects()) {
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

  readonly combinedLearningStats = computed(() => {
    const state = this.state();
    const officialCounts = this.getLevelsStatusCounts(this.subjects().flatMap((s) => s.levels));

    let customLevels: LevelItem[] = state.customTracks.flatMap((t) => t.levels);
    const customRoadmapsList = Object.values(state.customRoadmaps).filter(
      (rm): rm is CustomTrackRoadmap => Boolean(rm),
    );
    customLevels = customLevels.concat(customRoadmapsList.flatMap((rm) => rm.levels));

    const customCounts = this.getLevelsStatusCounts(customLevels);
    const totalLessons = officialCounts.total + customCounts.total;
    const completedLessons = officialCounts.done + customCounts.done;
    const inProgressLessons = officialCounts.inProgress + customCounts.inProgress;
    const notStartedLessons = officialCounts.notStarted + customCounts.notStarted;
    const overallPct = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;

    return {
      totalLessons,
      completedLessons,
      inProgressLessons,
      notStartedLessons,
      overallPct,
      officialTotal: officialCounts.total,
      officialCompleted: officialCounts.done,
      customTotal: customCounts.total,
      customCompleted: customCounts.done,
      customRoadmapsCount:
        state.customTracks.length +
        customRoadmapsList.filter((rm) => rm.levels.length > 0 || Boolean(rm.title)).length,
    };
  });

  readonly continueLearningTarget = computed<ContinueLearningTarget | null>(() => {
    const state = this.state();
    if (this.isAuthenticated() && state.lastStudied?.lessonId) {
      const resolved = this.findLessonLocation(
        state.lastStudied.lessonId,
        state.lastStudied.subjectId,
      );
      if (resolved) {
        return {
          ...resolved,
          source: 'last-studied',
          updatedAt: state.lastStudied.updatedAt,
        };
      }
    }

    if (this.isAuthenticated()) {
      for (const subject of [...this.subjects(), ...state.customTracks]) {
        for (const level of subject.levels) {
          for (const lesson of level.lessons) {
            if (this.getLessonStatus(lesson) === 'in-progress') {
              return {
                subjectId: subject.id,
                subjectName: subject.name,
                level,
                lesson,
                kind: subject.isCustom ? 'customTrack' : 'official',
                source: 'in-progress',
              };
            }
          }
        }
      }

      for (const subject of this.subjects()) {
        const rm = state.customRoadmaps[subject.id as SubjectId];
        if (!rm) continue;
        for (const level of rm.levels) {
          for (const lesson of level.lessons) {
            if (this.getLessonStatus(lesson) === 'in-progress') {
              return {
                subjectId: subject.id,
                subjectName: rm.title || `${subject.name} (Custom Roadmap)`,
                level,
                lesson,
                kind: 'trackCustom',
                source: 'in-progress',
              };
            }
          }
        }
      }
    }

    const nextOfficial = this.nextRecommendedLesson();
    if (nextOfficial) {
      return {
        subjectId: nextOfficial.subject.id,
        subjectName: nextOfficial.subject.name,
        level: nextOfficial.level,
        lesson: nextOfficial.lesson,
        kind: 'official',
        source: 'recommended',
      };
    }

    if (this.isAuthenticated()) {
      const lessonsMap = state.lessons;
      for (const track of state.customTracks) {
        for (const level of track.levels) {
          for (const lesson of level.lessons) {
            if (!lessonsMap[lesson.id]) {
              return {
                subjectId: track.id,
                subjectName: track.name,
                level,
                lesson,
                kind: 'customTrack',
                source: 'recommended',
              };
            }
          }
        }
      }
    }

    return null;
  });

  readonly milestoneStatuses = computed(() =>
    this.milestones().map((m) => ({
      milestone: m,
      info: this.getMilestoneStatus(m),
    })),
  );

  constructor() {
    this.applyGuestTheme();
    this.initIntro();
    this.initMultiTabListener();
    this.initLifecycleSyncListeners();
    this.initCloudSync();
  }

  // ============================================
  // CENTRALIZED ACCESS CHECKS & AUTH PROMPTS
  // ============================================

  canViewLesson(lessonId: string): boolean {
    return canAccessLesson(lessonId, this.isAuthenticated(), this.guestPreviewLessonIds());
  }

  isFreePreviewLesson(lessonId: string): boolean {
    return isLessonFreeForGuest(lessonId, this.guestPreviewLessonIds());
  }

  requireAuth(
    title = 'Sign In to Unlock Full Access',
    message = 'Create a free student account or sign in to access all lessons, save your progress, and sync custom roadmaps across devices.',
    returnUrl = '/dashboard',
  ): boolean {
    if (this.isAuthenticated()) return true;
    this.authPrompt.set({
      open: true,
      title,
      message,
      returnUrl,
    });
    return false;
  }

  closeAuthPrompt(): void {
    this.authPrompt.update((prev) => ({ ...prev, open: false }));
  }

  // ============================================
  // CLOUD SYNC & USER-ISOLATED STORAGE
  // ============================================

  private userStorageKey(userId: string): string {
    return `${STORAGE_KEY}_user_${userId}`;
  }

  private userDirtyKey(userId: string): string {
    return `${STORAGE_KEY}_dirty_${userId}`;
  }

  private userSyncMetaKey(userId: string): string {
    return `${STORAGE_KEY}_syncmeta_${userId}`;
  }

  private createMutationId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `mut-${crypto.randomUUID()}`;
    }
    return `mut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  private clearSessionRechecked(): void {
    (Object.keys(this.sessionRecheckedKeys) as TombstoneCategory[]).forEach((cat) => {
      this.sessionRecheckedKeys[cat].clear();
    });
  }

  private readUserSyncMeta(userId: string): LocalSyncMetadata {
    try {
      const raw = localStorage.getItem(this.userSyncMetaKey(userId));
      if (!raw) {
        return {
          syncVersion: 1,
          tombstones: createEmptyTombstones(),
          deletedRoadmapIds: [],
          pendingMutationId: '',
        };
      }
      const parsed = JSON.parse(raw) as Partial<LocalSyncMetadata>;
      const ver = Number(parsed?.syncVersion);
      return {
        syncVersion: Number.isFinite(ver) && ver >= 1 ? ver : 1,
        tombstones: normalizeProgressTombstones(parsed?.tombstones),
        deletedRoadmapIds: Array.isArray(parsed?.deletedRoadmapIds)
          ? parsed.deletedRoadmapIds.map((x) => String(x || '').trim()).filter(Boolean)
          : [],
        pendingMutationId: typeof parsed?.pendingMutationId === 'string' ? parsed.pendingMutationId : '',
      };
    } catch {
      return {
        syncVersion: 1,
        tombstones: createEmptyTombstones(),
        deletedRoadmapIds: [],
        pendingMutationId: '',
      };
    }
  }

  private persistUserSyncMeta(userId: string): void {
    try {
      const meta: LocalSyncMetadata = {
        syncVersion: this.currentSyncVersion,
        tombstones: this.currentTombstones,
        deletedRoadmapIds: Array.from(this.deletedCustomRoadmapIds),
        pendingMutationId: this.pendingMutationId,
      };
      localStorage.setItem(this.userSyncMetaKey(userId), JSON.stringify(meta));
    } catch {
      // ignore storage quota errors
    }
  }

  private initCloudSync(): void {
    this.supabase.onAuthChange(async (user) => {
      if (!user) {
        this.clearSessionStateForGuest();
        return;
      }

      const switchedAccount = this.activeSessionUserId !== user.id;
      if (switchedAccount) {
        if (this.syncTimer) {
          clearTimeout(this.syncTimer);
          this.syncTimer = null;
        }
        this.pendingProgressSync = false;
        this.pendingRoadmapsSync = false;
        this.pendingMutationId = '';
        this.syncAttempts.set(0);
        this.clearSessionRechecked();
        this.activeSessionUserId = user.id;

        const meta = this.readUserSyncMeta(user.id);
        this.currentSyncVersion = meta.syncVersion;
        this.syncVersion.set(meta.syncVersion);
        this.currentTombstones = meta.tombstones;
        this.deletedCustomRoadmapIds = new Set(meta.deletedRoadmapIds);
        this.pendingMutationId = meta.pendingMutationId;

        const dirty = this.readDirtyFlags(user.id);
        this.pendingProgressSync = dirty.progress;
        this.pendingRoadmapsSync = dirty.roadmaps;

        this.loadUserLocalCache(user.id);
        this.applyTheme(this.state().theme);
      }

      const cloud = await this.supabase.fetchCloudProgress(user.id);
      // Verify the user didn't sign out or switch while request was in flight
      if (this.activeSessionUserId !== user.id) return;

      if (cloud) {
        this.applyCloudStateSafely(user.id, cloud);
        this.checkLegacyMigrationOffer(user.id, cloud);
      }
    });

    void this.supabase.initialize();
  }

  private clearSessionStateForGuest(): void {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    this.activeSessionUserId = null;
    this.pendingProgressSync = false;
    this.pendingRoadmapsSync = false;
    this.pendingMutationId = '';
    this.currentSyncVersion = 1;
    this.syncVersion.set(1);
    this.syncAttempts.set(0);
    this.currentTombstones = createEmptyTombstones();
    this.deletedCustomRoadmapIds.clear();
    this.clearSessionRechecked();
    this.normalizedIdsNeedPersist = false;
    this.syncInFlight = false;
    this.syncQueuedAfterFlight = false;
    this.lastLegacyCandidateRaw = null;
    this.legacyMigrationPrompt.set({
      open: false,
      lessonsCount: 0,
      customTracksCount: 0,
      customResourcesCount: 0,
    });

    const empty = this.createEmptyState();
    empty.theme = this.readGuestTheme();
    this.state.set(empty);
    this.applyTheme(empty.theme);

    // If viewing a private custom track, return to public dashboard view
    const view = this.activeView();
    if (view !== 'dashboard' && !this.subjects().some((s) => s.id === view)) {
      this.activeView.set('dashboard');
      this.focusLessonId.set(null);
    }
  }

  private initMultiTabListener(): void {
    if (typeof window === 'undefined') return;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        this.broadcastChannel.addEventListener('message', (event: MessageEvent) => {
          this.handleIncomingTabSyncMessage(event.data);
        });
      } catch {
        this.broadcastChannel = null;
      }
    }

    window.addEventListener('storage', (ev) => {
      const uid = this.activeSessionUserId;
      if (uid && ev.key === this.userStorageKey(uid)) {
        const meta = this.readUserSyncMeta(uid);
        if (meta.syncVersion > this.currentSyncVersion && !this.pendingProgressSync && !this.pendingRoadmapsSync) {
          this.currentSyncVersion = meta.syncVersion;
          this.syncVersion.set(meta.syncVersion);
          this.currentTombstones = meta.tombstones;
          this.loadUserLocalCache(uid);
          this.applyTheme(this.state().theme);
        } else if (!this.pendingProgressSync && !this.pendingRoadmapsSync) {
          this.loadUserLocalCache(uid);
          this.applyTheme(this.state().theme);
        }
      }
      // React to another tab signing out or switching Supabase auth session
      if (ev.key && ev.key.startsWith('sb-') && ev.key.endsWith('-auth-token')) {
        void this.supabase.refreshConfig();
      }
    });
  }

  private initLifecycleSyncListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      const uid = this.activeSessionUserId;
      if (uid && (this.pendingProgressSync || this.pendingRoadmapsSync)) {
        this.syncAttempts.set(0);
        this.scheduleCloudUpsert(uid, 50);
      }
    });

    const flushPendingOnHide = () => {
      const uid = this.activeSessionUserId;
      if (!uid || !this.pendingProgressSync) return;
      if (typeof this.supabase.flushProgressKeepalive === 'function') {
        const mutId = this.pendingMutationId || this.createMutationId();
        this.pendingMutationId = mutId;
        this.persistUserSyncMeta(uid);
        this.supabase.flushProgressKeepalive(uid, this.state(), {
          expectedVersion: this.currentSyncVersion,
          mutationId: mutId,
          tombstones: this.currentTombstones,
        });
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushPendingOnHide();
        }
      });
    }
    window.addEventListener('pagehide', flushPendingOnHide);
  }

  private broadcastCommittedSync(userId: string): void {
    if (!this.broadcastChannel) return;
    try {
      this.broadcastChannel.postMessage({
        type: 'SYNC_COMMITTED',
        userId,
        syncVersion: this.currentSyncVersion,
        state: this.state(),
        tombstones: this.currentTombstones,
      });
    } catch {
      // ignore broadcast errors
    }
  }

  private handleIncomingTabSyncMessage(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as {
      type?: string;
      userId?: string;
      syncVersion?: number;
      state?: LearningTrackerState;
      tombstones?: ProgressTombstones;
    };
    const uid = this.activeSessionUserId;
    if (msg.type !== 'SYNC_COMMITTED' || !uid || msg.userId !== uid) return;
    const incomingVer = Number(msg.syncVersion) || 0;
    if (incomingVer <= this.currentSyncVersion) return;

    const incomingTombstones = normalizeProgressTombstones(msg.tombstones);
    this.currentSyncVersion = incomingVer;
    this.syncVersion.set(incomingVer);

    if (!this.pendingProgressSync && !this.pendingRoadmapsSync && msg.state) {
      this.currentTombstones = incomingTombstones;
      const next = this.normalizeState(msg.state);
      this.state.set(next);
      this.applyTheme(next.theme);
      this.persistUserCache(uid, next);
      this.persistUserSyncMeta(uid);
      if (this.supabase.syncStatus) {
        this.supabase.syncStatus.set('synced');
      }
      return;
    }

    // Reconcile if this tab also has pending dirty changes
    if (msg.state) {
      const reconciled = this.reconcileCloudAndLocalProgress(
        {
          lessons: msg.state.lessons || {},
          resources: msg.state.resources || {},
          exercises: msg.state.exercises || {},
          checklists: msg.state.checklists || {},
          customResources: msg.state.customResources || {},
          customRoadmaps: msg.state.customRoadmaps || {},
          customTracks: msg.state.customTracks || [],
          customRoadmapsLoaded: true,
          lastStudied: msg.state.lastStudied ?? null,
          theme: msg.state.theme || 'light',
          syncVersion: incomingVer,
          tombstones: incomingTombstones,
        },
        this.state(),
        { progress: this.pendingProgressSync, roadmaps: this.pendingRoadmapsSync },
      );
      this.currentTombstones = reconciled.tombstones;
      this.state.set(reconciled.state);
      this.applyTheme(reconciled.state.theme);
      this.persistUserCache(uid, reconciled.state);
      this.persistUserSyncMeta(uid);
    }
  }

  private loadUserLocalCache(userId: string): void {
    try {
      const raw = localStorage.getItem(this.userStorageKey(userId));
      if (!raw) {
        const empty = this.createEmptyState();
        this.state.set(empty);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<LearningTrackerState>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Saved user state is not an object.');
      }
      this.hadCorruptedData.set(false);
      const result = this.normalizeStateWithMeta(parsed);
      if (result.upgradedIds) {
        this.normalizedIdsNeedPersist = true;
      }
      this.state.set(result.state);
    } catch (err) {
      console.error('Failed to parse user cached progress:', err);
      this.hadCorruptedData.set(true);
      this.state.set(this.createEmptyState());
    }
  }

  private persistUserCache(userId: string, snapshot: LearningTrackerState): void {
    try {
      localStorage.setItem(this.userStorageKey(userId), JSON.stringify(snapshot));
    } catch (err) {
      console.error('Could not persist user cache:', err);
      this.showToast('Could not cache progress locally. Check browser storage space.', 'error');
    }
  }

  private readDirtyFlags(userId: string): { progress: boolean; roadmaps: boolean } {
    try {
      const raw = localStorage.getItem(this.userDirtyKey(userId));
      if (!raw) return { progress: false, roadmaps: false };
      const parsed = JSON.parse(raw) as { progress?: boolean; roadmaps?: boolean };
      return {
        progress: Boolean(parsed?.progress),
        roadmaps: Boolean(parsed?.roadmaps),
      };
    } catch {
      return { progress: false, roadmaps: false };
    }
  }

  private setDirtyFlags(userId: string, progress: boolean, roadmaps: boolean): void {
    try {
      if (!progress && !roadmaps) {
        localStorage.removeItem(this.userDirtyKey(userId));
      } else {
        localStorage.setItem(this.userDirtyKey(userId), JSON.stringify({ progress, roadmaps }));
      }
    } catch {
      // ignore storage errors
    }
  }

  private mergeLatestTombstones(
    a: ProgressTombstones,
    b: ProgressTombstones,
  ): ProgressTombstones {
    const mergeCat = (
      m1: Record<string, string>,
      m2: Record<string, string>,
      rechecked: Set<string>,
    ): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const [k, ts] of Object.entries(m1 || {})) {
        if (!rechecked.has(k) && ts) out[k] = ts;
      }
      for (const [k, ts] of Object.entries(m2 || {})) {
        if (rechecked.has(k) || !ts) continue;
        if (!out[k] || ts > out[k]) {
          out[k] = ts;
        }
      }
      return out;
    };
    return {
      lessons: mergeCat(a.lessons, b.lessons, this.sessionRecheckedKeys.lessons),
      resources: mergeCat(a.resources, b.resources, this.sessionRecheckedKeys.resources),
      exercises: mergeCat(a.exercises, b.exercises, this.sessionRecheckedKeys.exercises),
      checklists: mergeCat(a.checklists, b.checklists, this.sessionRecheckedKeys.checklists),
      customResources: mergeCat(
        a.customResources,
        b.customResources,
        this.sessionRecheckedKeys.customResources,
      ),
    };
  }

  private applyTombstonesToMap(
    map: Record<string, boolean>,
    tombstones: Record<string, string>,
    rechecked: Set<string>,
  ): Record<string, boolean> {
    const out: Record<string, boolean> = { ...map };
    for (const key of Object.keys(tombstones || {})) {
      if (!rechecked.has(key)) {
        out[key] = false;
      }
    }
    return out;
  }

  private reconcileBooleanMaps(
    cloudMap: Record<string, boolean>,
    localMap: Record<string, boolean>,
    dirtyProgress: boolean,
    cloudTombstones: Record<string, string>,
    localTombstones: Record<string, string>,
    rechecked: Set<string>,
  ): { mergedMap: Record<string, boolean>; mergedTombstones: Record<string, string> } {
    const mergedTombstones: Record<string, string> = {};
    for (const [k, ts] of Object.entries(cloudTombstones || {})) {
      if (!rechecked.has(k) && ts) mergedTombstones[k] = ts;
    }
    for (const [k, ts] of Object.entries(localTombstones || {})) {
      if (rechecked.has(k) || !ts) continue;
      if (!mergedTombstones[k] || ts > mergedTombstones[k]) {
        mergedTombstones[k] = ts;
      }
    }

    const mergedMap: Record<string, boolean> = { ...cloudMap };
    if (dirtyProgress) {
      for (const [k, val] of Object.entries(localMap || {})) {
        if (mergedTombstones[k]) {
          mergedMap[k] = false;
        } else if (val === true) {
          mergedMap[k] = true;
        } else if (val === false && rechecked.size === 0 && localTombstones[k]) {
          mergedMap[k] = false;
        } else if (val === false && !(k in cloudMap)) {
          mergedMap[k] = false;
        }
      }
    }

    for (const k of Object.keys(mergedTombstones)) {
      if (!rechecked.has(k)) {
        mergedMap[k] = false;
      }
    }

    return { mergedMap, mergedTombstones };
  }

  private reconcileCloudAndLocalProgress(
    cloud: CloudProgressPayload,
    local: LearningTrackerState,
    dirty: { progress: boolean; roadmaps: boolean },
  ): { state: LearningTrackerState; tombstones: ProgressTombstones } {
    const cloudTombstones = normalizeProgressTombstones(cloud.tombstones);
    const localTombstones = normalizeProgressTombstones(this.currentTombstones);

    const lessonsRec = this.reconcileBooleanMaps(
      cloud.lessons,
      local.lessons,
      dirty.progress,
      cloudTombstones.lessons,
      localTombstones.lessons,
      this.sessionRecheckedKeys.lessons,
    );
    const resourcesRec = this.reconcileBooleanMaps(
      cloud.resources,
      local.resources,
      dirty.progress,
      cloudTombstones.resources,
      localTombstones.resources,
      this.sessionRecheckedKeys.resources,
    );
    const exercisesRec = this.reconcileBooleanMaps(
      cloud.exercises,
      local.exercises,
      dirty.progress,
      cloudTombstones.exercises,
      localTombstones.exercises,
      this.sessionRecheckedKeys.exercises,
    );
    const checklistsRec = this.reconcileBooleanMaps(
      cloud.checklists,
      local.checklists,
      dirty.progress,
      cloudTombstones.checklists,
      localTombstones.checklists,
      this.sessionRecheckedKeys.checklists,
    );

    const customResTombstones: Record<string, string> = {
      ...cloudTombstones.customResources,
      ...localTombstones.customResources,
    };
    const mergedCustomResources: Record<string, CustomResource[]> = {};
    for (const [lessonId, items] of Object.entries(cloud.customResources || {})) {
      const kept = items.filter((item) => !customResTombstones[item.id]);
      if (kept.length) mergedCustomResources[lessonId] = [...kept];
    }
    if (dirty.progress) {
      for (const [lessonId, items] of Object.entries(local.customResources || {})) {
        const existing = mergedCustomResources[lessonId] || [];
        const seenIds = new Set(existing.map((c) => c.id));
        for (const item of items) {
          if (!seenIds.has(item.id) && !customResTombstones[item.id]) {
            existing.push(item);
            seenIds.add(item.id);
          }
        }
        if (existing.length) mergedCustomResources[lessonId] = existing;
      }
    }

    const mergedTracks = [...cloud.customTracks].filter(
      (t) => !this.deletedCustomRoadmapIds.has(t.id),
    );
    const seenTrackIds = new Set(mergedTracks.map((t) => t.id));
    if (dirty.roadmaps) {
      local.customTracks.forEach((t) => {
        if (!seenTrackIds.has(t.id) && !this.deletedCustomRoadmapIds.has(t.id)) {
          mergedTracks.push(t);
          seenTrackIds.add(t.id);
        }
      });
    }

    const mergedTrackRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>> = {
      ...cloud.customRoadmaps,
      ...(dirty.roadmaps ? local.customRoadmaps : {}),
    };
    for (const delId of this.deletedCustomRoadmapIds) {
      if (delId.startsWith('track-custom-')) {
        const subId = delId.slice('track-custom-'.length);
        delete mergedTrackRoadmaps[subId];
      }
    }

    const normResult = this.normalizeStateWithMeta({
      lessons: lessonsRec.mergedMap,
      resources: resourcesRec.mergedMap,
      exercises: exercisesRec.mergedMap,
      checklists: checklistsRec.mergedMap,
      customResources: mergedCustomResources,
      customRoadmaps: mergedTrackRoadmaps,
      customTracks: mergedTracks,
      lastStudied: dirty.progress
        ? (local.lastStudied ?? cloud.lastStudied ?? null)
        : (cloud.lastStudied ?? local.lastStudied ?? null),
      theme: dirty.progress ? local.theme : cloud.theme,
    });

    if (normResult.upgradedIds) {
      this.normalizedIdsNeedPersist = true;
    }

    return {
      state: normResult.state,
      tombstones: {
        lessons: lessonsRec.mergedTombstones,
        resources: resourcesRec.mergedTombstones,
        exercises: exercisesRec.mergedTombstones,
        checklists: checklistsRec.mergedTombstones,
        customResources: customResTombstones,
      },
    };
  }

  private applyCloudStateSafely(userId: string, cloud: CloudProgressPayload): void {
    const dirty = this.readDirtyFlags(userId);
    const localForThisUser = this.state();
    const cloudVersion =
      typeof cloud.syncVersion === 'number' && cloud.syncVersion >= 1 ? cloud.syncVersion : 1;
    const cloudTombstones = normalizeProgressTombstones(cloud.tombstones);

    if (!dirty.progress && !dirty.roadmaps) {
      // Cloud is strictly authoritative — never merge stale local data or overwrite cloud on read init
      const resolvedLastStudied = this.supabase.lastStudiedColumnsReady()
        ? (cloud.lastStudied ?? null)
        : (cloud.lastStudied ?? localForThisUser.lastStudied ?? null);

      this.currentSyncVersion = cloudVersion;
      this.syncVersion.set(cloudVersion);
      this.currentTombstones = cloudTombstones;
      this.deletedCustomRoadmapIds.clear();

      const lessons = this.applyTombstonesToMap(
        cloud.lessons,
        cloudTombstones.lessons,
        new Set<string>(),
      );
      const resources = this.applyTombstonesToMap(
        cloud.resources,
        cloudTombstones.resources,
        new Set<string>(),
      );
      const exercises = this.applyTombstonesToMap(
        cloud.exercises,
        cloudTombstones.exercises,
        new Set<string>(),
      );
      const checklists = this.applyTombstonesToMap(
        cloud.checklists,
        cloudTombstones.checklists,
        new Set<string>(),
      );

      const normResult = this.normalizeStateWithMeta({
        lessons,
        resources,
        exercises,
        checklists,
        customResources: cloud.customResources,
        customRoadmaps: cloud.customRoadmapsLoaded ? cloud.customRoadmaps : localForThisUser.customRoadmaps,
        customTracks: cloud.customRoadmapsLoaded ? cloud.customTracks : localForThisUser.customTracks,
        lastStudied: resolvedLastStudied,
        theme: cloud.theme,
      });

      if (normResult.upgradedIds) {
        // B1 Remediation: mark in-memory so the NEXT explicit save persists deterministic IDs,
        // without triggering any DB write during fetchCloudProgress read init.
        this.normalizedIdsNeedPersist = true;
      }

      this.state.set(normResult.state);
      this.applyTheme(normResult.state.theme);
      this.persistUserCache(userId, normResult.state);
      this.persistUserSyncMeta(userId);
      return;
    }

    // Reconcile offline / unsynced local delta with authoritative cloud row + tombstones
    this.currentSyncVersion = cloudVersion;
    this.syncVersion.set(cloudVersion);
    const reconciled = this.reconcileCloudAndLocalProgress(cloud, localForThisUser, dirty);
    this.currentTombstones = reconciled.tombstones;
    this.state.set(reconciled.state);
    this.applyTheme(reconciled.state.theme);
    this.persistUserCache(userId, reconciled.state);
    this.persistUserSyncMeta(userId);

    void this.pushAllForUser(userId, reconciled.state).then((ok) => {
      if (ok && this.activeSessionUserId === userId) {
        this.pendingProgressSync = false;
        this.pendingRoadmapsSync = false;
        this.deletedCustomRoadmapIds.clear();
        this.clearSessionRechecked();
        this.pendingMutationId = '';
        this.setDirtyFlags(userId, false, false);
        this.persistUserSyncMeta(userId);
        this.broadcastCommittedSync(userId);
      }
    });
  }

  private checkLegacyMigrationOffer(userId: string, cloud: CloudProgressPayload): void {
    try {
      const alreadyClaimedBy = localStorage.getItem(LEGACY_CLAIMED_KEY);
      if (alreadyClaimedBy) return;

      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const parsed = JSON.parse(raw) as Partial<LearningTrackerState>;
      const legacy = this.normalizeState(parsed);

      const lessonsCount = Object.values(legacy.lessons).filter(Boolean).length;
      const customTracksCount =
        legacy.customTracks.length + Object.keys(legacy.customRoadmaps).length;
      const customResourcesCount = Object.values(legacy.customResources).reduce(
        (sum, arr) => sum + arr.length,
        0,
      );

      if (lessonsCount === 0 && customTracksCount === 0 && customResourcesCount === 0) {
        return;
      }

      // Only prompt if cloud doesn't already have the exact same state or is fresh
      const cloudHasAny =
        Object.values(cloud.lessons).filter(Boolean).length > 0 ||
        cloud.customTracks.length > 0 ||
        Object.keys(cloud.customRoadmaps).length > 0;

      if (!cloudHasAny || customTracksCount > 0) {
        this.lastLegacyCandidateRaw = legacy;
        this.legacyMigrationPrompt.set({
          open: true,
          lessonsCount,
          customTracksCount,
          customResourcesCount,
        });
      }
    } catch {
      // Ignore malformed legacy storage
    }
  }

  async resolveLegacyMigration(importToAccount: boolean): Promise<void> {
    const user = this.supabase.user();
    this.legacyMigrationPrompt.update((p) => ({ ...p, open: false }));

    if (!user) return;

    if (!importToAccount || !this.lastLegacyCandidateRaw) {
      try {
        localStorage.setItem(LEGACY_CLAIMED_KEY, `skipped:${user.id}`);
      } catch {
        // ignore
      }
      this.lastLegacyCandidateRaw = null;
      return;
    }

    const legacy = this.lastLegacyCandidateRaw;
    this.lastLegacyCandidateRaw = null;

    const current = this.state();
    const mergedCustomRes: Record<string, CustomResource[]> = { ...current.customResources };
    Object.entries(legacy.customResources).forEach(([lid, list]) => {
      const target = [...(mergedCustomRes[lid] || [])];
      const seen = new Set(target.map((x) => x.id));
      list.forEach((item) => {
        if (!seen.has(item.id)) target.push(item);
      });
      if (target.length) mergedCustomRes[lid] = target;
    });

    const mergedTracks = [...current.customTracks];
    const seenTrackIds = new Set(mergedTracks.map((t) => t.id));
    legacy.customTracks.forEach((t) => {
      if (!seenTrackIds.has(t.id)) mergedTracks.push(t);
    });

    const merged = this.normalizeState({
      lessons: { ...legacy.lessons, ...current.lessons },
      resources: { ...legacy.resources, ...current.resources },
      exercises: { ...legacy.exercises, ...current.exercises },
      checklists: { ...legacy.checklists, ...current.checklists },
      customResources: mergedCustomRes,
      customRoadmaps: { ...legacy.customRoadmaps, ...current.customRoadmaps },
      customTracks: mergedTracks,
      theme: current.theme,
    });

    this.state.set(merged);
    this.persistUserCache(user.id, merged);

    const ok = await this.pushAllForUser(user.id, merged);
    try {
      localStorage.setItem(LEGACY_CLAIMED_KEY, user.id);
      // Clear legacy global key so it can never be offered to another account
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }

    if (ok) {
      this.pendingProgressSync = false;
      this.pendingRoadmapsSync = false;
      this.setDirtyFlags(user.id, false, false);
      this.persistUserSyncMeta(user.id);
      this.showToast('Legacy browser progress and custom roadmaps imported to your account.', 'success');
    } else {
      this.setDirtyFlags(user.id, true, true);
      this.showToast('Imported locally — will sync to Supabase when connection succeeds.', 'default');
    }
  }

  async syncNowToCloud(): Promise<void> {
    const user = this.supabase.user();
    if (!user) return;
    this.syncAttempts.set(0);
    const ok = await this.pushAllForUser(user.id, this.state());
    if (ok) {
      this.pendingProgressSync = false;
      this.pendingRoadmapsSync = false;
      this.deletedCustomRoadmapIds.clear();
      this.clearSessionRechecked();
      this.pendingMutationId = '';
      this.setDirtyFlags(user.id, false, false);
      this.persistUserSyncMeta(user.id);
      this.broadcastCommittedSync(user.id);
      this.showToast('All student progress and custom roadmaps synced!', 'success');
    } else {
      this.showToast('Cloud sync failed. Retry when online.', 'error');
    }
  }

  async retryCloudSync(): Promise<void> {
    await this.syncNowToCloud();
  }

  private async syncProgressWithCasAndReconcile(
    userId: string,
    initialSnapshot: LearningTrackerState,
  ): Promise<{ ok: boolean; permanentError?: boolean }> {
    if (typeof this.supabase.syncUserProgressCas !== 'function') {
      const legacyOk = await this.supabase.upsertCloudProgress(userId, initialSnapshot);
      return { ok: legacyOk };
    }

    let snapshot = initialSnapshot;
    let conflictAttempt = 0;

    while (conflictAttempt <= MAX_CONFLICT_RETRIES) {
      const mutationId = this.pendingMutationId || this.createMutationId();
      this.pendingMutationId = mutationId;
      this.persistUserSyncMeta(userId);

      const res: CasProgressSyncResult = await this.supabase.syncUserProgressCas(userId, snapshot, {
        expectedVersion: this.currentSyncVersion,
        mutationId,
        tombstones: this.currentTombstones,
      });

      if (res.ok) {
        if (typeof res.newVersion === 'number' && res.newVersion >= 1) {
          this.currentSyncVersion = res.newVersion;
          this.syncVersion.set(res.newVersion);
        }
        this.pendingMutationId = '';
        this.persistUserSyncMeta(userId);
        return { ok: true };
      }

      if (res.conflict) {
        conflictAttempt++;
        const serverVer = res.serverVersion ?? this.currentSyncVersion + 1;
        this.currentSyncVersion = serverVer;
        this.syncVersion.set(serverVer);

        if (res.serverRow) {
          const reconciled = this.reconcileCloudAndLocalProgress(res.serverRow, this.state(), {
            progress: true,
            roadmaps: this.pendingRoadmapsSync,
          });
          this.currentTombstones = reconciled.tombstones;
          snapshot = reconciled.state;
          this.state.set(reconciled.state);
          this.applyTheme(reconciled.state.theme);
          this.persistUserCache(userId, reconciled.state);
        }
        // Generate a fresh mutation ID for the merged payload retry
        this.pendingMutationId = this.createMutationId();
        this.persistUserSyncMeta(userId);
        continue;
      }

      return { ok: false, permanentError: res.permanentError };
    }

    if (this.supabase.syncStatus) {
      this.supabase.syncStatus.set('error');
    }
    return { ok: false };
  }

  private async pushAllForUser(
    userId: string,
    snapshot: LearningTrackerState,
  ): Promise<boolean> {
    const [progressOutcome, okCustom] = await Promise.all([
      this.syncProgressWithCasAndReconcile(userId, snapshot),
      this.supabase.syncAllCustomResources(userId, snapshot.customResources),
    ]);

    let okRoadmaps = true;
    if (this.supabase.customRoadmapsTableReady()) {
      okRoadmaps = await this.supabase.syncAllCustomRoadmaps(
        userId,
        snapshot.customRoadmaps,
        snapshot.customTracks,
        Array.from(this.deletedCustomRoadmapIds),
      );
    }
    return progressOutcome.ok && okCustom && okRoadmaps;
  }

  // ============================================
  // INTRO SCENE (7s default)
  // ============================================

  private initIntro(): void {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (
        path.startsWith('/supabase') ||
        path.startsWith('/cloud') ||
        path.startsWith('/login') ||
        path.startsWith('/register') ||
        path.startsWith('/forgot-password') ||
        path.startsWith('/reset-password') ||
        path.startsWith('/admin') ||
        path.startsWith('/unauthorized') ||
        path.startsWith('/my-roadmaps') ||
        path.startsWith('/my-learning') ||
        path.startsWith('/profile')
      ) {
        return;
      }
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

  displayStudentName(): string {
    const profileName = this.supabase.profile()?.fullName?.trim();
    if (profileName) return profileName;
    const metaName = this.supabase.user()?.user_metadata?.['full_name'];
    if (typeof metaName === 'string' && metaName.trim()) return metaName.trim();
    const email = this.supabase.user()?.email || 'Student';
    return email.split('@')[0];
  }

  studentInitials(): string {
    const name = this.displayStudentName().trim();
    const parts = name
      .replace(/[^a-zA-Z0-9\u0600-\u06FF ]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (parts[0]?.slice(0, 2) || 'ST').toUpperCase();
  }

  navigateToDashboard(): void {
    this.activeView.set('dashboard');
    this.focusLessonId.set(null);
    this.mobileMenuOpen.set(false);
    const currentPath = this.router.url.split('?')[0];
    if (currentPath !== '/' && currentPath !== '/dashboard') {
      void this.router.navigateByUrl(this.isAuthenticated() ? '/dashboard' : '/');
    } else {
      this.scrollToTop();
    }
  }

  navigateToSubject(subjectId: string, lessonId: string | null = null): void {
    const isCustomTrack = !this.subjects().some((s) => s.id === subjectId);
    if (isCustomTrack && !this.isAuthenticated()) {
      this.requireAuth(
        'Sign In to Open Custom Roadmaps',
        'Custom roadmaps are private to your student account. Sign in or create a free account to access them.',
        '/dashboard',
      );
      return;
    }

    if (lessonId && !this.canViewLesson(lessonId)) {
      this.requireAuth(
        'Sign In to Unlock This Lesson',
        'Guests can preview the first lesson of each track for free. Create a free student account or sign in to unlock every lesson and save your progress.',
        '/dashboard',
      );
      return;
    }

    this.activeView.set(subjectId);
    this.focusLessonId.set(lessonId);
    this.mobileMenuOpen.set(false);

    if (lessonId && this.isAuthenticated()) {
      this.recordLastStudiedByLessonId(lessonId, subjectId);
    }

    const currentPath = this.router.url.split('?')[0];
    if (currentPath !== '/' && currentPath !== '/dashboard') {
      void this.router.navigateByUrl(this.isAuthenticated() ? '/dashboard' : '/');
    } else if (!lessonId) {
      this.scrollToTop();
    }
  }

  toggleMobileMenu(open?: boolean): void {
    this.mobileMenuOpen.set(typeof open === 'boolean' ? open : !this.mobileMenuOpen());
  }

  toggleTheme(): void {
    const nextTheme: ThemeMode = this.state().theme === 'dark' ? 'light' : 'dark';
    if (!this.isAuthenticated()) {
      // Guest theme preference stays purely visual and isolated from any student state
      this.state.update((s) => ({ ...s, theme: nextTheme }));
      this.applyTheme(nextTheme);
      try {
        localStorage.setItem(GUEST_THEME_KEY, nextTheme);
      } catch {
        // ignore
      }
      this.showToast(`Switched to ${nextTheme} mode.`);
      return;
    }

    this.updateState((s) => ({ ...s, theme: nextTheme }), 'progress');
    this.applyTheme(nextTheme);
    this.showToast(`Switched to ${nextTheme} mode.`);
  }

  private readGuestTheme(): ThemeMode {
    try {
      return localStorage.getItem(GUEST_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  private applyGuestTheme(): void {
    const theme = this.readGuestTheme();
    this.state.update((s) => ({ ...s, theme }));
    this.applyTheme(theme);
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

  getLevelProgress(level: LevelItem): {
    done: number;
    inProgress: number;
    notStarted: number;
    total: number;
    pct: number;
  } {
    const total = level.lessons.length;
    let done = 0;
    let inProgress = 0;
    for (const lesson of level.lessons) {
      const st = this.getLessonStatus(lesson);
      if (st === 'completed') done++;
      else if (st === 'in-progress') inProgress++;
    }
    const notStarted = Math.max(0, total - done - inProgress);
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { done, inProgress, notStarted, total, pct };
  }

  getLevelsStatusCounts(levels: LevelItem[]): {
    done: number;
    inProgress: number;
    notStarted: number;
    total: number;
    pct: number;
  } {
    let total = 0;
    let done = 0;
    let inProgress = 0;
    for (const level of levels) {
      const counts = this.getLevelProgress(level);
      total += counts.total;
      done += counts.done;
      inProgress += counts.inProgress;
    }
    const notStarted = Math.max(0, total - done - inProgress);
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { done, inProgress, notStarted, total, pct };
  }

  getRoadmapContinueLesson(
    kind: 'official' | 'customTrack' | 'trackCustom',
    ownerId: string,
    levels: LevelItem[],
  ): {
    level: LevelItem;
    lesson: LessonItem;
    isLastStudied: boolean;
    isInProgress: boolean;
    updatedAt?: string;
  } | null {
    const last = this.state().lastStudied;
    if (last && last.subjectId === ownerId && last.kind === kind) {
      for (const level of levels) {
        const match = level.lessons.find((les) => les.id === last.lessonId);
        if (match) {
          return {
            level,
            lesson: match,
            isLastStudied: true,
            isInProgress: this.getLessonStatus(match) === 'in-progress',
            updatedAt: last.updatedAt,
          };
        }
      }
    }

    for (const level of levels) {
      for (const lesson of level.lessons) {
        if (this.getLessonStatus(lesson) === 'in-progress') {
          return { level, lesson, isLastStudied: false, isInProgress: true };
        }
      }
    }

    for (const level of levels) {
      for (const lesson of level.lessons) {
        if (this.getLessonStatus(lesson) !== 'completed') {
          return { level, lesson, isLastStudied: false, isInProgress: false };
        }
      }
    }

    return null;
  }

  private findLessonLocation(
    lessonId: string,
    preferredSubjectId?: string,
  ): Omit<ContinueLearningTarget, 'source' | 'updatedAt'> | null {
    const state = this.state();

    const searchSubjects: SubjectItem[] = [...this.subjects(), ...state.customTracks];
    if (preferredSubjectId) {
      const idx = searchSubjects.findIndex((s) => s.id === preferredSubjectId);
      if (idx > 0) {
        const [preferred] = searchSubjects.splice(idx, 1);
        searchSubjects.unshift(preferred);
      }
    }

    for (const subject of searchSubjects) {
      for (const level of subject.levels) {
        const match = level.lessons.find((les) => les.id === lessonId);
        if (match) {
          return {
            subjectId: subject.id,
            subjectName: subject.name,
            level,
            lesson: match,
            kind: subject.isCustom ? 'customTrack' : 'official',
          };
        }
      }
    }

    for (const subject of this.subjects()) {
      const rm = state.customRoadmaps[subject.id as SubjectId];
      if (!rm) continue;
      for (const level of rm.levels) {
        const match = level.lessons.find((les) => les.id === lessonId);
        if (match) {
          return {
            subjectId: subject.id,
            subjectName: rm.title || `${subject.name} (Custom Roadmap)`,
            level,
            lesson: match,
            kind: 'trackCustom',
          };
        }
      }
    }

    return null;
  }

  private inferLessonIdFromItemKey(itemKey: string): string | null {
    const state = this.state();
    const candidates: LessonItem[] = [
      ...this.subjects().flatMap((s) => s.levels.flatMap((l) => l.lessons)),
      ...state.customTracks.flatMap((t) => t.levels.flatMap((l) => l.lessons)),
      ...Object.values(state.customRoadmaps).flatMap((rm) =>
        rm ? rm.levels.flatMap((l) => l.lessons) : [],
      ),
    ];

    const exact = candidates.find((l) => l.id === itemKey);
    if (exact) return exact.id;

    // Keys have forms like `${lesson.id}-main-ar-...`, `${lesson.id}-other-...`, `${lesson.id}-exercise-...`, `${lesson.id}-check-...`, `${lesson.id}-chk-...`, `${lesson.id}-ex-...`
    const prefixMatch = candidates
      .filter((l) => itemKey.startsWith(`${l.id}-`))
      .sort((a, b) => b.id.length - a.id.length)[0];

    if (prefixMatch) return prefixMatch.id;

    // Fallback scan for non-prefixed canonical item IDs
    for (const lesson of candidates) {
      if (
        (lesson.completionChecklist || []).some(
          (c) => isChecklistItemObject(c) && c.id === itemKey,
        )
      ) {
        return lesson.id;
      }
      if ((lesson.exercises || []).some((ex) => ex.id === itemKey)) {
        return lesson.id;
      }
      if (
        (lesson.mainResources?.ar || []).some((r) => r.id === itemKey) ||
        (lesson.mainResources?.en || []).some((r) => r.id === itemKey)
      ) {
        return lesson.id;
      }
    }

    return null;
  }

  private buildLastStudiedEntry(
    lessonId: string,
    preferredSubjectId?: string,
  ): LastStudiedEntry | null {
    const loc = this.findLessonLocation(lessonId, preferredSubjectId);
    if (!loc) return null;
    return {
      subjectId: loc.subjectId,
      lessonId: loc.lesson.id,
      kind: loc.kind,
      updatedAt: new Date().toISOString(),
    };
  }

  private recordLastStudiedByLessonId(lessonId: string, preferredSubjectId?: string): void {
    if (!this.isAuthenticated()) return;
    const entry = this.buildLastStudiedEntry(lessonId, preferredSubjectId);
    if (!entry) return;
    this.updateState((s) => ({ ...s, lastStudied: entry }), 'progress');
  }

  getLessonMainResources(item: LessonItem): {
    ar: TrackedResourceItem[];
    en: TrackedResourceItem[];
  } {
    const ar: TrackedResourceItem[] = (item.mainResources?.ar || []).map((r, i) => ({
      ...r,
      trackId: `${item.id}-main-ar-${r.id}`,
      legacyIds: getMainResourceLegacyIds(item.id, 'ar', r, i),
    }));
    const en: TrackedResourceItem[] = (item.mainResources?.en || []).map((r, i) => ({
      ...r,
      trackId: `${item.id}-main-en-${r.id}`,
      legacyIds: getMainResourceLegacyIds(item.id, 'en', r, i),
    }));
    return { ar, en };
  }

  getChecklistText(entry: ChecklistEntry): string {
    return getChecklistItemText(entry);
  }

  getChecklistCanonicalId(lessonId: string, entry: ChecklistEntry, index: number): string {
    return getChecklistCanonicalId(lessonId, entry, index);
  }

  getChecklistLegacyIds(lessonId: string, entry: ChecklistEntry, index: number): string[] {
    return getChecklistLegacyIds(lessonId, entry, index);
  }

  isChecklistChecked(canonicalId: string, legacyIds: string[] = []): boolean {
    return isKeyGroupCompleted(this.state().checklists, canonicalId, legacyIds);
  }

  getExerciseCanonicalId(lessonId: string, exercise: ExerciseItem, index: number): string {
    return getExerciseCanonicalId(lessonId, exercise, index);
  }

  getExerciseLegacyIds(lessonId: string, exercise: ExerciseItem, index: number): string[] {
    return getExerciseLegacyIds(lessonId, exercise, index);
  }

  isExerciseChecked(canonicalId: string, legacyIds: string[] = []): boolean {
    return isKeyGroupCompleted(this.state().exercises, canonicalId, legacyIds);
  }

  isResourceChecked(trackId: string, legacyIds: string[] = []): boolean {
    return isKeyGroupCompleted(this.state().resources, trackId, legacyIds);
  }

  getLessonStatus(item: LessonItem): LessonStatus {
    const s = this.state();
    if (s.lessons[item.id]) return 'completed';

    const { ar, en } = this.getLessonMainResources(item);
    if ([...ar, ...en].some((r) => this.isResourceChecked(r.trackId, r.legacyIds))) {
      return 'in-progress';
    }

    const other = this.curriculumStore.getOtherResourceSuggestions(item);
    const custom = s.customResources[item.id] || [];
    if ([...other, ...custom].some((r) => Boolean(s.resources[`${item.id}-other-${r.id}`]))) {
      return 'in-progress';
    }

    if (
      item.exercises.some((ex, idx) =>
        this.isExerciseChecked(
          this.getExerciseCanonicalId(item.id, ex, idx),
          this.getExerciseLegacyIds(item.id, ex, idx),
        ),
      )
    ) {
      return 'in-progress';
    }

    if (
      item.completionChecklist.some((chk, idx) =>
        this.isChecklistChecked(
          this.getChecklistCanonicalId(item.id, chk, idx),
          this.getChecklistLegacyIds(item.id, chk, idx),
        ),
      )
    ) {
      return 'in-progress';
    }

    return 'not-started';
  }

  getMilestoneStatus(item: MilestoneItem): MilestoneStatusInfo {
    return this.evaluateMilestoneStatus(item, new Set<string>());
  }

  private evaluateMilestoneStatus(
    item: MilestoneItem,
    visited: Set<string>,
  ): MilestoneStatusInfo {
    const lessonsMap = this.state().lessons;
    const completed = item.required.filter((id) => Boolean(lessonsMap[id])).length;
    const total = item.required.length;
    const progress = total ? Math.round((completed / total) * 100) : 0;

    const legacyNoPrereqIds = new Set(['stage-1-foundations', 'stage-5-ps']);
    const legacyPrereqReadyMap: Record<string, string[]> = {
      'start-dsa': ['js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6'],
      'node-ds': [
        'js1-1', 'js1-2', 'js1-3', 'js1-4', 'js1-5', 'js1-6',
        'js2-1', 'js2-2', 'js2-3', 'js2-4', 'js2-5', 'js2-6',
      ],
    };

    const milestonesById = new Map(this.curriculumStore.milestones().map((m) => [m.id, m]));
    const lessonLocations = this.curriculumStore.lessonLocationMap();

    const rawPrereqs = Array.isArray(item.prerequisites)
      ? item.prerequisites.map((p) => String(p || '').trim()).filter(Boolean)
      : [];

    // Static milestones store human-readable prose strings in `prerequisites`; use the
    // legacy lesson gate map unless an admin edited prerequisites into structured IDs.
    const hasStructuredPrereqs =
      rawPrereqs.length > 0 &&
      rawPrereqs.every((p) => milestonesById.has(p) || lessonLocations.has(p) || p in lessonsMap);
    const isLegacyStatic =
      !hasStructuredPrereqs &&
      (legacyNoPrereqIds.has(item.id) ||
        item.id in legacyPrereqReadyMap ||
        item.id === 'stage-3-frontend' ||
        item.id === 'stage-4-backend');

    if (isLegacyStatic) {
      if (progress === 100) {
        return { status: 'completed', label: 'Completed', progress, completed, total };
      }

      if (legacyNoPrereqIds.has(item.id)) {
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

      const gate = legacyPrereqReadyMap[item.id] || [];
      const gateMet =
        gate.length > 0
          ? gate.every((id) => Boolean(lessonsMap[id]))
          : false;

      if (gateMet) {
        return { status: 'ready', label: 'Ready to Start', progress, completed, total };
      }

      return { status: 'locked', label: 'Locked', progress, completed, total };
    }

    // Dynamic CMS milestones: evaluate milestone IDs & lesson IDs in `item.prerequisites`
    const nextVisited = new Set(visited);
    nextVisited.add(item.id);

    const gateMet =
      rawPrereqs.length === 0 ||
      rawPrereqs.every((prereqId) => {
        const prereqMilestone = milestonesById.get(prereqId);
        if (prereqMilestone) {
          if (nextVisited.has(prereqMilestone.id)) return false;
          const prereqStatus = this.evaluateMilestoneStatus(prereqMilestone, nextVisited);
          if (prereqMilestone.required.length > 0) {
            return prereqStatus.status === 'completed';
          }
          return prereqStatus.status !== 'locked';
        }
        return Boolean(lessonsMap[prereqId]);
      });

    if (!gateMet) {
      return { status: 'locked', label: 'Locked', progress, completed, total };
    }

    if (total > 0 && completed === total) {
      return { status: 'completed', label: 'Completed', progress, completed, total };
    }

    if (completed > 0) {
      return { status: 'progress', label: 'In Progress', progress, completed, total };
    }

    return { status: 'ready', label: 'Ready to Start', progress, completed, total };
  }

  private recordKeyTombstone(
    category: TombstoneCategory,
    keys: readonly string[],
    checked: boolean,
  ): void {
    const nowIso = new Date().toISOString();
    const nextCat = { ...this.currentTombstones[category] };
    if (!checked) {
      for (const k of keys) {
        if (!k) continue;
        nextCat[k] = nowIso;
        this.sessionRecheckedKeys[category].delete(k);
      }
    } else {
      for (const k of keys) {
        if (!k) continue;
        delete nextCat[k];
        this.sessionRecheckedKeys[category].add(k);
      }
    }
    this.currentTombstones = {
      ...this.currentTombstones,
      [category]: nextCat,
    };
    const uid = this.activeSessionUserId;
    if (uid) {
      this.persistUserSyncMeta(uid);
    }
  }

  toggleLesson(lessonId: string, checked: boolean): void {
    if (!this.requireAuth('Sign In to Save Lesson Progress', 'Create a free student account or sign in to track completed lessons and sync your progress across devices.')) {
      return;
    }
    this.recordKeyTombstone('lessons', [lessonId], checked);
    const lastStudied = this.buildLastStudiedEntry(lessonId);
    this.updateState(
      (s) => ({
        ...s,
        lessons: { ...s.lessons, [lessonId]: checked },
        lastStudied: lastStudied ?? s.lastStudied,
      }),
      'progress',
    );
  }

  toggleChecklist(checklistId: string, checked: boolean, legacyIds: string[] = []): void {
    if (!this.requireAuth('Sign In to Save Checklist Progress', 'Sign in to save your practical checklist progress to your student account.')) {
      return;
    }
    this.recordKeyTombstone('checklists', [checklistId, ...legacyIds], checked);
    const inferredLessonId = this.inferLessonIdFromItemKey(checklistId);
    const lastStudied = inferredLessonId ? this.buildLastStudiedEntry(inferredLessonId) : null;
    this.updateState((s) => {
      const nextChecklists = { ...s.checklists, [checklistId]: checked };
      if (!checked) {
        legacyIds.forEach((lid) => {
          if (lid in nextChecklists) {
            nextChecklists[lid] = false;
          }
        });
      }
      return {
        ...s,
        checklists: nextChecklists,
        lastStudied: lastStudied ?? s.lastStudied,
      };
    }, 'progress');
  }

  toggleResource(trackId: string, checked: boolean, legacyIds: string[] = []): void {
    if (!this.requireAuth('Sign In to Save Resource Progress', 'Sign in to mark resources as studied and keep your progress synced.')) {
      return;
    }
    this.recordKeyTombstone('resources', [trackId, ...legacyIds], checked);
    const inferredLessonId = this.inferLessonIdFromItemKey(trackId);
    const lastStudied = inferredLessonId ? this.buildLastStudiedEntry(inferredLessonId) : null;
    this.updateState((s) => {
      const nextResources = { ...s.resources, [trackId]: checked };
      if (!checked) {
        legacyIds.forEach((lid) => {
          if (lid in nextResources) {
            nextResources[lid] = false;
          }
        });
      }
      return {
        ...s,
        resources: nextResources,
        lastStudied: lastStudied ?? s.lastStudied,
      };
    }, 'progress');
  }

  toggleExercise(exerciseId: string, checked: boolean, legacyIds: string[] = []): void {
    if (!this.requireAuth('Sign In to Save Exercise Progress', 'Sign in to mark practice exercises as solved in your student profile.')) {
      return;
    }
    this.recordKeyTombstone('exercises', [exerciseId, ...legacyIds], checked);
    const inferredLessonId = this.inferLessonIdFromItemKey(exerciseId);
    const lastStudied = inferredLessonId ? this.buildLastStudiedEntry(inferredLessonId) : null;
    this.updateState((s) => {
      const nextExercises = { ...s.exercises, [exerciseId]: checked };
      if (!checked) {
        legacyIds.forEach((lid) => {
          if (lid in nextExercises) {
            nextExercises[lid] = false;
          }
        });
      }
      return {
        ...s,
        exercises: nextExercises,
        lastStudied: lastStudied ?? s.lastStudied,
      };
    }, 'progress');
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
    if (!this.requireAuth('Sign In to Save Custom Resources', 'Sign in or register as a student to save your personal learning links to Supabase.')) {
      return false;
    }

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
    }, 'progress');

    const user = this.supabase.user();
    if (user) {
      void this.supabase.upsertCustomResource(user.id, lessonId, newRes);
    }

    this.showToast('Custom resource saved to Other Resources library.', 'success');
    return true;
  }

  async deleteCustomResource(lessonId: string, customId: string): Promise<void> {
    if (!this.requireAuth('Sign In Required', 'Please sign in to manage your personal resources.')) {
      return;
    }
    const ok = await this.askConfirm(
      'Remove Custom Resource',
      'Remove this personally added resource from this lesson?',
      'Remove',
    );
    if (!ok) return;

    this.recordKeyTombstone('customResources', [customId], false);
    this.recordKeyTombstone('resources', [`${lessonId}-other-${customId}`], false);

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
    }, 'progress');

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
    if (!this.isAuthenticated()) {
      return { title: '', description: '', roadmapUrl: '', levels: [] };
    }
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
    if (!this.requireAuth('Sign In to Build Custom Roadmaps', 'Sign in to create and sync your own custom track roadmap.')) {
      return false;
    }

    const title = payload.title.trim();
    const description = payload.description.trim();
    const roadmapUrl = payload.roadmapUrl.trim();

    if (roadmapUrl && !this.isValidHttpUrl(roadmapUrl)) {
      this.showToast('Please enter a valid URL starting with http:// or https://', 'error');
      return false;
    }

    this.deletedCustomRoadmapIds.delete(`track-custom-${subjectId}`);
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
    }, 'roadmaps');

    this.showToast('Custom roadmap details saved.', 'success');
    return true;
  }

  async clearCustomRoadmap(subjectId: SubjectId): Promise<void> {
    if (!this.requireAuth('Sign In Required', 'Please sign in to manage your custom roadmaps.')) {
      return;
    }

    const ok = await this.askConfirm(
      'Reset Custom Roadmap',
      'Clear your custom roadmap title, link, and all custom levels/lessons for this track?',
      'Clear Roadmap',
    );
    if (!ok) return;

    const roadmapId = `track-custom-${subjectId}`;
    this.deletedCustomRoadmapIds.add(roadmapId);
    this.updateState((s) => {
      const nextRoadmaps = { ...s.customRoadmaps };
      delete nextRoadmaps[subjectId];
      return {
        ...s,
        customRoadmaps: nextRoadmaps,
      };
    }, 'roadmaps');

    const user = this.supabase.user();
    if (user) {
      void this.supabase.deleteCustomRoadmapRow(user.id, roadmapId);
    }

    this.showToast('Custom roadmap cleared for this track.');
  }

  addCustomTrack(payload: {
    name: string;
    description: string;
    roadmapUrl: string;
    accentColor: string;
  }): string | null {
    if (!this.requireAuth('Sign In to Create Custom Roadmaps', 'Create a free student account or sign in to build private custom roadmaps synced to your account.')) {
      return null;
    }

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

    this.deletedCustomRoadmapIds.delete(track.id);
    this.updateState((s) => ({
      ...s,
      customTracks: [...s.customTracks, track],
    }), 'roadmaps');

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit your custom roadmaps.')) {
      return false;
    }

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
    }), 'roadmaps');

    this.showToast('Custom roadmap updated.', 'success');
    return true;
  }

  async deleteCustomTrack(trackId: string): Promise<void> {
    if (!this.requireAuth('Sign In Required', 'Please sign in to delete your custom roadmaps.')) {
      return;
    }

    const ok = await this.askConfirm(
      'Delete Custom Roadmap',
      'Delete this custom roadmap and all its levels and lessons?',
      'Delete Roadmap',
    );
    if (!ok) return;

    this.deletedCustomRoadmapIds.add(trackId);
    this.updateState((s) => ({
      ...s,
      customTracks: s.customTracks.filter((t) => t.id !== trackId),
    }), 'roadmaps');

    const user = this.supabase.user();
    if (user) {
      void this.supabase.deleteCustomRoadmapRow(user.id, trackId);
    }

    if (this.activeView() === trackId) {
      this.navigateToDashboard();
    }

    this.showToast('Custom roadmap removed.');
  }

  // Unified Levels & Lessons CRUD

  addRoadmapLevel(
    kind: 'customTrack' | 'trackCustom',
    ownerId: string,
    payload: { name: string; description: string },
  ): boolean {
    if (!this.requireAuth('Sign In Required', 'Please sign in to add levels to your custom roadmap.')) {
      return false;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to update custom roadmap levels.')) {
      return false;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to reorder custom roadmap levels.')) {
      return;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to delete custom roadmap levels.')) {
      return;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to add lessons to your custom roadmap.')) {
      return false;
    }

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

    const lessonId = `cles-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newLesson: LessonItem = {
      id: lessonId,
      title,
      description: payload.description.trim() || `Study notes and resources for ${title}.`,
      difficulty: payload.difficulty || 'Beginner',
      studyTime: payload.studyTime.trim() || '45 min',
      keywords: [title],
      learningOutcomes: parseLines(payload.outcomesText),
      completionChecklist: parseLines(payload.checklistText).map(
        (line): ChecklistItem => ({
          id: createUniqueCustomChecklistId(lessonId),
          text: line,
        }),
      ),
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
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit custom lessons.')) {
      return false;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to reorder custom lessons.')) {
      return;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to delete custom lessons.')) {
      return;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit custom lesson outcomes.')) {
      return false;
    }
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
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit custom lesson outcomes.')) {
      return;
    }
    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      learningOutcomes: les.learningOutcomes.filter((_, i) => i !== index),
    }));
  }

  addLessonChecklistItem(owner: CustomRoadmapOwner, lessonId: string, text: string): boolean {
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit custom checklist skills.')) {
      return false;
    }
    const clean = text.trim();
    if (!clean) {
      this.showToast('Please enter a checklist item.', 'error');
      return false;
    }
    const newItem: ChecklistItem = {
      id: createUniqueCustomChecklistId(lessonId),
      text: clean,
    };
    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      completionChecklist: [...les.completionChecklist, newItem],
    }));
    this.showToast('Checklist skill added.', 'success');
    return true;
  }

  removeLessonChecklistItem(owner: CustomRoadmapOwner, lessonId: string, index: number): void {
    if (!this.requireAuth('Sign In Required', 'Please sign in to edit custom checklist skills.')) {
      return;
    }

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      completionChecklist: les.completionChecklist.filter((_, i) => i !== index),
    }));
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
    if (!this.requireAuth('Sign In Required', 'Please sign in to add resources to your custom roadmap.')) {
      return false;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to remove custom roadmap resources.')) {
      return;
    }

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
    if (!this.requireAuth('Sign In Required', 'Please sign in to add practice exercises.')) {
      return false;
    }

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
      id: createUniqueCustomExerciseId(lessonId),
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
    if (!this.requireAuth('Sign In Required', 'Please sign in to remove practice exercises.')) {
      return;
    }

    const ok = await this.askConfirm(
      'Remove Exercise',
      'Remove this practice exercise from the lesson?',
      'Remove',
    );
    if (!ok) return;

    this.mutateCustomLesson(owner, lessonId, (les) => ({
      ...les,
      exercises: les.exercises.filter((_, i) => i !== index),
    }));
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
    }, 'roadmaps');
  }

  private mutateCustomLesson(
    owner: CustomRoadmapOwner,
    lessonId: string,
    updater: (lesson: LessonItem) => LessonItem,
  ): void {
    this.updateState((s) => this.applyLessonUpdate(s, owner, lessonId, updater), 'roadmaps');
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
  // EXPORT, IMPORT & RECOVERY
  // ============================================

  exportJson(): void {
    if (!this.requireAuth('Sign In to Export Progress', 'Sign in to export your personal student progress and custom roadmaps backup.')) {
      return;
    }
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
    if (!this.requireAuth('Sign In to Import Backup', 'Sign in to import a progress backup safely into your own student account.')) {
      return;
    }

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
        'Importing this backup replaces your current account progress and syncs to Supabase. Continue?',
        'Import Backup',
      );
      if (!confirmed) return;

      const user = this.supabase.user();
      if (!user) return;

      const normalized = this.normalizeState(imported as Partial<LearningTrackerState>);
      this.state.set(normalized);
      this.applyTheme(normalized.theme);
      this.persistUserCache(user.id, normalized);

      const ok = await this.pushAllForUser(user.id, normalized);
      if (ok) {
        this.setDirtyFlags(user.id, false, false);
        this.showToast('Learning progress imported and synced.', 'success');
      } else {
        this.setDirtyFlags(user.id, true, true);
        this.showToast('Imported locally — retry sync when online.', 'default');
      }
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

  private computeRetryDelayMs(attempt: number): number {
    const exp = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, Math.max(0, attempt - 1)));
    const jitter = 0.75 + Math.random() * 0.5;
    return Math.round(Math.min(RETRY_MAX_MS, exp * jitter));
  }

  private updateState(
    updater: (current: LearningTrackerState) => LearningTrackerState,
    scope: 'progress' | 'roadmaps' | 'both' = 'progress',
  ): void {
    const user = this.supabase.user();
    if (!user) return;

    const next = updater(this.state());
    this.state.set(next);
    this.persistUserCache(user.id, next);

    if (scope === 'progress' || scope === 'both' || this.normalizedIdsNeedPersist) {
      this.pendingProgressSync = true;
    }
    if (scope === 'roadmaps' || scope === 'both' || this.normalizedIdsNeedPersist) {
      this.pendingRoadmapsSync = true;
    }
    this.normalizedIdsNeedPersist = false;
    this.pendingMutationId = this.createMutationId();
    this.syncAttempts.set(0);
    this.setDirtyFlags(user.id, this.pendingProgressSync, this.pendingRoadmapsSync);
    this.persistUserSyncMeta(user.id);
    this.supabase.markUnsaved();
    this.scheduleCloudUpsert(user.id, 550);
  }

  private scheduleCloudUpsert(userId: string, delayMs = 550): void {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    if (this.syncInFlight) {
      this.syncQueuedAfterFlight = true;
      return;
    }

    this.syncTimer = setTimeout(async () => {
      this.syncTimer = null;
      if (this.activeSessionUserId !== userId) return;
      if (this.supabase.isOnline && !this.supabase.isOnline()) {
        if (this.supabase.syncStatus) {
          this.supabase.syncStatus.set('offline');
        }
        return;
      }

      this.syncInFlight = true;
      const snapshot = this.state();
      const needProgress = this.pendingProgressSync;
      const needRoadmaps = this.pendingRoadmapsSync && this.supabase.customRoadmapsTableReady();

      let okP = true;
      let permanentP = false;
      let okR = true;

      try {
        if (needProgress) {
          const outcome = await this.syncProgressWithCasAndReconcile(userId, snapshot);
          okP = outcome.ok;
          permanentP = Boolean(outcome.permanentError);
        }
        if (needRoadmaps) {
          okR = await this.supabase.syncAllCustomRoadmaps(
            userId,
            this.state().customRoadmaps,
            this.state().customTracks,
            Array.from(this.deletedCustomRoadmapIds),
          );
        }

        if (this.activeSessionUserId !== userId) return;
        if (okP) this.pendingProgressSync = false;
        if (okR) {
          this.pendingRoadmapsSync = false;
          this.deletedCustomRoadmapIds.clear();
        }
        this.setDirtyFlags(userId, this.pendingProgressSync, this.pendingRoadmapsSync);
        this.persistUserSyncMeta(userId);

        if (!this.pendingProgressSync && !this.pendingRoadmapsSync) {
          this.syncAttempts.set(0);
          this.clearSessionRechecked();
          this.pendingMutationId = '';
          this.persistUserSyncMeta(userId);
          this.broadcastCommittedSync(userId);
          if (this.syncQueuedAfterFlight) {
            this.syncQueuedAfterFlight = false;
            this.scheduleCloudUpsert(userId, 200);
          }
          return;
        }

        this.syncQueuedAfterFlight = false;
        if (permanentP) {
          this.syncAttempts.set(MAX_SYNC_RETRIES);
          if (this.supabase.syncStatus) {
            this.supabase.syncStatus.set('error');
          }
          return;
        }

        const nextAttempt = this.syncAttempts() + 1;
        if (nextAttempt <= MAX_SYNC_RETRIES) {
          this.syncAttempts.set(nextAttempt);
          this.scheduleCloudUpsert(userId, this.computeRetryDelayMs(nextAttempt));
        } else if (this.supabase.syncStatus) {
          this.supabase.syncStatus.set('error');
        }
      } finally {
        this.syncInFlight = false;
      }
    }, delayMs);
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
      lastStudied: null,
      theme: 'light',
    };
  }

  private normalizeState(raw: Partial<LearningTrackerState>): LearningTrackerState {
    return this.normalizeStateWithMeta(raw).state;
  }

  private normalizeStateWithMeta(raw: Partial<LearningTrackerState>): {
    state: LearningTrackerState;
    upgradedIds: boolean;
  } {
    const base = this.createEmptyState();
    let upgradedIds = false;
    const safeMap = (val: unknown): Record<string, boolean> =>
      val && typeof val === 'object' && !Array.isArray(val)
        ? (val as Record<string, boolean>)
        : {};

    base.lessons = safeMap(raw.lessons);
    base.resources = safeMap(raw.resources);
    base.exercises = safeMap(raw.exercises);
    base.checklists = safeMap(raw.checklists);
    base.theme = raw.theme === 'dark' ? 'dark' : 'light';

    if (raw.lastStudied && typeof raw.lastStudied === 'object' && !Array.isArray(raw.lastStudied)) {
      const rawLast = raw.lastStudied as unknown as Record<string, unknown>;
      const lid = String(rawLast['lessonId'] || '').trim();
      const sid = String(rawLast['subjectId'] || '').trim();
      const rawKind = String(rawLast['kind'] || '').trim();
      const kind: LastStudiedEntry['kind'] =
        rawKind === 'customTrack' || rawKind === 'trackCustom' ? rawKind : 'official';
      const updatedAt = String(rawLast['updatedAt'] || '');
      if (lid && sid) {
        base.lastStudied = { subjectId: sid, lessonId: lid, kind, updatedAt };
      }
    }

    if (
      raw.customResources &&
      typeof raw.customResources === 'object' &&
      !Array.isArray(raw.customResources)
    ) {
      Object.entries(raw.customResources).forEach(([lessonId, list]) => {
        if (Array.isArray(list)) {
          const customOcc = new Map<string, number>();
          base.customResources[lessonId] = list
            .map((item) => {
              const res = this.normalizeCustomResource(item, lessonId, customOcc);
              if (res.upgraded) upgradedIds = true;
              return res.item;
            })
            .filter((item): item is CustomResource => Boolean(item));
        }
      });
    }

    const knownOfficialSubjects = new Set<string>([
      'js',
      'ts',
      'ds',
      'alg',
      'ps',
      ...this.curriculumStore.subjects().map((s) => s.id),
    ]);
    if (
      raw.customRoadmaps &&
      typeof raw.customRoadmaps === 'object' &&
      !Array.isArray(raw.customRoadmaps)
    ) {
      Object.entries(raw.customRoadmaps as Record<string, unknown>).forEach(([subjectId, rawMap]) => {
        const cleanSubId = subjectId.trim();
        if (
          !cleanSubId ||
          cleanSubId === '__proto__' ||
          cleanSubId === 'constructor' ||
          cleanSubId === 'prototype'
        ) {
          return;
        }
        if (!knownOfficialSubjects.has(cleanSubId) && !/^[a-zA-Z0-9_-]+$/.test(cleanSubId)) {
          return;
        }
        const normalized = this.normalizeCustomTrackRoadmap(rawMap, `track-custom-${cleanSubId}`);
        if (normalized.roadmap) {
          base.customRoadmaps[cleanSubId] = normalized.roadmap;
        }
        if (normalized.upgraded) upgradedIds = true;
      });
    }

    if (Array.isArray(raw.customTracks)) {
      const trackOcc = new Map<string, number>();
      base.customTracks = raw.customTracks
        .map((t) => {
          const res = this.normalizeDashboardCustomTrack(t, trackOcc);
          if (res.upgraded) upgradedIds = true;
          return res.track;
        })
        .filter((t): t is DashboardCustomTrack => Boolean(t));
    }

    return { state: base, upgradedIds };
  }

  private normalizeCustomTrackRoadmap(
    raw: unknown,
    ownerScope: string,
  ): { roadmap: CustomTrackRoadmap | null; upgraded: boolean } {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { roadmap: null, upgraded: false };
    }
    const obj = raw as Record<string, unknown>;
    const title = String(obj['title'] || '').trim();
    const description = String(obj['description'] || '').trim();
    const rawUrl = String(obj['roadmapUrl'] || '').trim();
    const roadmapUrl = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';

    let upgraded = false;
    const levelsRes = this.normalizeLevelsArray(obj['levels'], ownerScope);
    let levels = levelsRes.levels;
    if (levelsRes.upgraded) upgraded = true;

    if (!levels.length && Array.isArray(obj['steps']) && obj['steps'].length) {
      const migLevelId = `${ownerScope}-lvl-migrated-1`;
      const migRes = this.migrateStepsToLessons(obj['steps'], migLevelId);
      if (migRes.upgraded) upgraded = true;
      if (migRes.lessons.length) {
        levels = [
          {
            id: migLevelId,
            name: 'Level 1 — Custom Roadmap',
            description: 'Migrated from your saved custom roadmap steps',
            lessons: migRes.lessons,
          },
        ];
        upgraded = true;
      }
    }

    if (!title && !description && !roadmapUrl && !levels.length) {
      return { roadmap: null, upgraded };
    }

    return { roadmap: { title, description, roadmapUrl, levels }, upgraded };
  }

  private normalizeDashboardCustomTrack(
    raw: unknown,
    trackOccurrences: Map<string, number>,
  ): { track: DashboardCustomTrack | null; upgraded: boolean } {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { track: null, upgraded: false };
    }
    const obj = raw as Record<string, unknown>;
    const name = String(obj['name'] || '').trim();
    if (!name) return { track: null, upgraded: false };
    const rawUrl = String(obj['roadmapUrl'] || '').trim();
    const roadmapUrl = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';

    let upgraded = false;
    let trackId = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
    if (!trackId) {
      const norm = name.toLowerCase();
      const occ = trackOccurrences.get(norm) ?? 0;
      trackOccurrences.set(norm, occ + 1);
      trackId = buildDeterministicLegacyCustomTrackId(name, occ);
      upgraded = true;
    }

    const levelsRes = this.normalizeLevelsArray(obj['levels'], trackId);
    let levels = levelsRes.levels;
    if (levelsRes.upgraded) upgraded = true;

    if (!levels.length && Array.isArray(obj['steps']) && obj['steps'].length) {
      const migLevelId = `${trackId}-lvl-migrated-1`;
      const migRes = this.migrateStepsToLessons(obj['steps'], migLevelId);
      if (migRes.upgraded) upgraded = true;
      if (migRes.lessons.length) {
        levels = [
          {
            id: migLevelId,
            name: 'Level 1 — Core Path',
            description: 'Migrated from your saved track steps',
            lessons: migRes.lessons,
          },
        ];
        upgraded = true;
      }
    }

    return {
      upgraded,
      track: {
        id: trackId,
        name,
        shortName: String(obj['shortName'] || (name.length > 18 ? `${name.slice(0, 16)}…` : name)),
        icon: String(obj['icon'] || this.buildMonogram(name)),
        accentColor: String(obj['accentColor'] || '#2563eb').trim(),
        description: String(obj['description'] || `Custom learning roadmap for ${name}.`).trim(),
        roadmapUrl,
        levels,
        isCustom: true,
      },
    };
  }

  private normalizeLevelsArray(
    rawLevels: unknown,
    ownerScope: string,
  ): { levels: LevelItem[]; upgraded: boolean } {
    if (!Array.isArray(rawLevels)) return { levels: [], upgraded: false };
    let upgraded = false;
    const levelOccurrences = new Map<string, number>();

    const levels = rawLevels
      .map((rawLvl) => {
        if (!rawLvl || typeof rawLvl !== 'object') return null;
        const lvlObj = rawLvl as Record<string, unknown>;
        const name = String(lvlObj['name'] || '').trim();
        if (!name) return null;

        let levelId = typeof lvlObj['id'] === 'string' ? lvlObj['id'].trim() : '';
        if (!levelId) {
          const norm = name.toLowerCase();
          const occ = levelOccurrences.get(norm) ?? 0;
          levelOccurrences.set(norm, occ + 1);
          levelId = buildDeterministicLegacyLevelId(ownerScope, name, occ);
          upgraded = true;
        }

        const rawLessons = Array.isArray(lvlObj['lessons'])
          ? lvlObj['lessons']
          : Array.isArray(lvlObj['topics'])
            ? lvlObj['topics']
            : [];

        const lessonOccurrences = new Map<string, number>();
        const lessons = rawLessons
          .map((rawLes) => {
            const res = this.normalizeLessonItem(rawLes, levelId, lessonOccurrences);
            if (res.upgraded) upgraded = true;
            return res.lesson;
          })
          .filter((l): l is LessonItem => Boolean(l));

        return {
          id: levelId,
          name,
          description: String(lvlObj['description'] || '').trim(),
          lessons,
        };
      })
      .filter((l): l is LevelItem => Boolean(l));

    return { levels, upgraded };
  }

  private normalizeLessonItem(
    raw: unknown,
    levelScope: string,
    lessonOccurrences: Map<string, number>,
  ): { lesson: LessonItem | null; upgraded: boolean } {
    if (!raw || typeof raw !== 'object') return { lesson: null, upgraded: false };
    const obj = raw as Record<string, unknown>;
    const title = String(obj['title'] || '').trim();
    if (!title) return { lesson: null, upgraded: false };

    let upgraded = false;
    let lessonId = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
    if (!lessonId) {
      const norm = title.toLowerCase();
      const occ = lessonOccurrences.get(norm) ?? 0;
      lessonOccurrences.set(norm, occ + 1);
      lessonId = buildDeterministicLegacyLessonId(levelScope, title, occ);
      upgraded = true;
    }

    const difficulty: LessonDifficulty =
      obj['difficulty'] === 'Intermediate' || obj['difficulty'] === 'Advanced'
        ? obj['difficulty']
        : 'Beginner';

    const learningOutcomes = Array.isArray(obj['learningOutcomes'])
      ? obj['learningOutcomes'].map((x) => String(x || '').trim()).filter(Boolean)
      : Array.isArray(obj['outcomes'])
        ? obj['outcomes'].map((x) => String(x || '').trim()).filter(Boolean)
        : [];

    const rawChecklist = Array.isArray(obj['completionChecklist'])
      ? obj['completionChecklist']
      : Array.isArray(obj['checklist'])
        ? obj['checklist']
        : [];

    const parsedChecklist = rawChecklist
      .map((x) => {
        if (typeof x === 'string') {
          const text = x.trim();
          return text ? { id: '', text, legacyKey: '' } : null;
        }
        if (x && typeof x === 'object') {
          const cObj = x as Record<string, unknown>;
          const text = String(cObj['text'] || '').trim();
          if (!text) return null;
          const id = typeof cObj['id'] === 'string' ? cObj['id'].trim() : '';
          const legacyKey = typeof cObj['legacyKey'] === 'string' ? cObj['legacyKey'].trim() : '';
          return { id, text, legacyKey };
        }
        return null;
      })
      .filter((x): x is { id: string; text: string; legacyKey: string } => Boolean(x));

    const checklistOccurrences = new Map<string, number>();
    const completionChecklist: ChecklistItem[] = parsedChecklist.map((entry, idx) => {
      if (entry.id) {
        return {
          id: entry.id,
          text: entry.text,
          ...(entry.legacyKey ? { legacyKey: entry.legacyKey } : {}),
        };
      }
      const normText = entry.text.trim().toLowerCase();
      const occ = checklistOccurrences.get(normText) ?? 0;
      checklistOccurrences.set(normText, occ + 1);
      upgraded = true;
      return {
        id: buildDeterministicLegacyChecklistId(lessonId, entry.text, occ),
        text: entry.text,
        legacyKey: entry.legacyKey || `${lessonId}-check-${idx}`,
      };
    });

    const normalizeResList = (arr: unknown, defaultLang: ResourceLanguage): ResourceItem[] => {
      if (!Array.isArray(arr)) return [];
      const resOcc = new Map<string, number>();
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
          const type: ResourceCategory = this.curriculumStore.categoryOrder.includes(
            rObj['type'] as ResourceCategory,
          )
            ? (rObj['type'] as ResourceCategory)
            : 'Articles & Tutorials';
          const legacyIds = Array.isArray(rObj['legacyIds'])
            ? rObj['legacyIds'].map((x) => String(x || '').trim()).filter(Boolean)
            : [];
          let resId = typeof rObj['id'] === 'string' ? rObj['id'].trim() : '';
          if (!resId) {
            const dedupKey = `${lang}\u0000${rTitle.toLowerCase()}\u0000${rUrl}`;
            const occ = resOcc.get(dedupKey) ?? 0;
            resOcc.set(dedupKey, occ + 1);
            resId = buildDeterministicLegacyResourceId(lessonId, lang, rTitle, rUrl, occ);
            upgraded = true;
          }
          return {
            id: resId,
            legacyIds,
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

    if (!arMain.length && !enMain.length && Array.isArray(obj['resources'])) {
      const mixed = normalizeResList(obj['resources'], 'English');
      arMain = mixed.filter((r) => r.language === 'Arabic');
      enMain = mixed.filter((r) => r.language === 'English');
    }

    const rawExercises = Array.isArray(obj['exercises']) ? obj['exercises'] : [];
    const parsedExercises = rawExercises
      .map((e) => {
        if (!e || typeof e !== 'object') return null;
        const eObj = e as Record<string, unknown>;
        const eTitle = String(eObj['title'] || '').trim();
        if (!eTitle) return null;
        const rawExUrl = String(eObj['url'] || '').trim();
        const level: ExerciseItem['level'] =
          eObj['level'] === 'Medium' || eObj['level'] === 'Hard' ? eObj['level'] : 'Easy';
        const existingId = typeof eObj['id'] === 'string' ? eObj['id'].trim() : '';
        const existingLegacyKey =
          typeof eObj['legacyKey'] === 'string' ? eObj['legacyKey'].trim() : '';
        return {
          existingId,
          existingLegacyKey,
          title: eTitle,
          description: String(eObj['description'] || '').trim(),
          level,
          topic: String(eObj['topic'] || 'Practice').trim(),
          url: rawExUrl && this.isValidHttpUrl(rawExUrl) ? rawExUrl : '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const exerciseOccurrences = new Map<string, number>();
    const exercises: ExerciseItem[] = parsedExercises.map((ex, idx) => {
      let id = ex.existingId;
      let legacyKey = ex.existingLegacyKey;
      if (!id) {
        const normTitle = ex.title.trim().toLowerCase();
        const occ = exerciseOccurrences.get(normTitle) ?? 0;
        exerciseOccurrences.set(normTitle, occ + 1);
        id = buildDeterministicLegacyExerciseId(lessonId, ex.title, occ);
        if (!legacyKey) {
          legacyKey = `${lessonId}-exercise-${idx}`;
        }
        upgraded = true;
      }
      return {
        id,
        ...(legacyKey ? { legacyKey } : {}),
        title: ex.title,
        description: ex.description,
        level: ex.level,
        topic: ex.topic,
        url: ex.url,
      };
    });

    return {
      upgraded,
      lesson: {
        id: lessonId,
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
      },
    };
  }

  private migrateStepsToLessons(
    rawSteps: unknown[],
    levelScope: string,
  ): { lessons: LessonItem[]; upgraded: boolean } {
    let upgraded = false;
    const stepOcc = new Map<string, number>();

    const lessons = rawSteps
      .map((raw) => {
        if (!raw || typeof raw !== 'object') return null;
        const obj = raw as Record<string, unknown>;
        const title = String(obj['title'] || '').trim();
        if (!title) return null;

        let lessonId = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
        if (!lessonId) {
          const norm = title.toLowerCase();
          const occ = stepOcc.get(norm) ?? 0;
          stepOcc.set(norm, occ + 1);
          lessonId = buildDeterministicLegacyLessonId(levelScope, title, occ);
          upgraded = true;
        }

        const rawUrl = String(obj['url'] || '').trim();
        const url = rawUrl && this.isValidHttpUrl(rawUrl) ? rawUrl : '';
        const mainEn: ResourceItem[] = url
          ? [
              {
                id: buildDeterministicLegacyResourceId(
                  lessonId,
                  'English',
                  `${title} Resource`,
                  url,
                  0,
                ),
                legacyIds: [],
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
        if (url) upgraded = true;

        return {
          id: lessonId,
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

    return { lessons, upgraded };
  }

  private normalizeCustomResource(
    raw: unknown,
    lessonScope = 'global',
    occMap?: Map<string, number>,
  ): { item: CustomResource | null; upgraded: boolean } {
    if (!raw || typeof raw !== 'object') return { item: null, upgraded: false };
    const obj = raw as Record<string, unknown>;
    const name = String(obj['name'] || obj['title'] || '').trim();
    const url = String(obj['url'] || '').trim();
    if (!name || !url || !this.isValidHttpUrl(url)) return { item: null, upgraded: false };

    const language: ResourceLanguage =
      obj['language'] === 'Arabic' || obj['language'] === 'English'
        ? obj['language']
        : /[\u0600-\u06FF]/.test(name)
          ? 'Arabic'
          : 'English';

    const type: ResourceCategory = this.curriculumStore.categoryOrder.includes(
      obj['type'] as ResourceCategory,
    )
      ? (obj['type'] as ResourceCategory)
      : 'Articles & Tutorials';

    let id = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
    let upgraded = false;
    if (!id) {
      const dedupKey = `${name.toLowerCase()}\u0000${url}`;
      const occ = occMap?.get(dedupKey) ?? 0;
      occMap?.set(dedupKey, occ + 1);
      id = buildDeterministicLegacyCustomResourceId(lessonScope, name, url, occ);
      upgraded = true;
    }

    return {
      upgraded,
      item: {
        id,
        name,
        url,
        language,
        type,
        description: String(obj['description'] || '').trim(),
      },
    };
  }
}
