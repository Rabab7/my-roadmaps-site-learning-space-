import '@angular/compiler';
import { DOCUMENT } from '@angular/common';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {
  createEnvironmentInjector,
  EnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  handleAdminCurriculumRequest,
  normalizeCurriculumTrackFilter,
} from '../api/admin/curriculum';
import { buildStudentTrackProgress } from '../api/admin/students';
import {
  getOfficialCurriculum,
  getStaticCurriculumSnapshot,
  isValidOfficialTrackId,
} from '../server-lib/curriculum-store';
import {
  buildFreePreviewLessonIds,
  canAccessLesson,
  FREE_PREVIEW_LESSON_IDS,
  isLessonFreeForGuest,
} from '../src/app/core/config/access-policy';
import {
  getOtherResourceSuggestions,
  getSubjectOfLesson,
  MILESTONES,
  OTHER_CATEGORY_ORDER,
  SUBJECTS,
} from '../src/app/core/data/curriculum.data';
import {
  type AdminCurriculumResponse,
  type GuestPreviewModeConfig,
  RESOURCE_CATEGORY_ORDER,
  type SubjectItem,
} from '../src/app/core/models/curriculum.models';
import { CurriculumStoreService } from '../src/app/core/services/curriculum-store.service';
import { SupabaseService, type CloudProgressPayload } from '../src/app/core/services/supabase.service';
import { TrackerStoreService } from '../src/app/core/services/tracker-store.service';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  } as Storage;
}

function createFakeDocument() {
  const classes = new Set<string>();
  const metaContent = { value: '#f5f7fb' };
  return {
    body: {
      classList: {
        toggle(cls: string, force?: boolean) {
          if (force === true) classes.add(cls);
          else if (force === false) classes.delete(cls);
          else if (classes.has(cls)) classes.delete(cls);
          else classes.add(cls);
          return classes.has(cls);
        },
        contains(cls: string) {
          return classes.has(cls);
        },
      },
    },
    querySelector(selector: string) {
      if (selector === 'meta[name="theme-color"]') {
        return {
          setAttribute(_attr: string, value: string) {
            metaContent.value = value;
          },
        };
      }
      return null;
    },
    createElement() {
      return { href: '', download: '', click() {} };
    },
  };
}

function createSpySupabaseService(options?: {
  cloudPayload?: CloudProgressPayload | null;
  guestPreviewMode?: GuestPreviewModeConfig;
}) {
  const user = signal<User | null>(null);
  const profile = signal(null);
  const guestPreviewMode = signal<GuestPreviewModeConfig>(
    options?.guestPreviewMode ?? { enabled: true, freeLessonsPerTrack: 1 },
  );
  const customRoadmapsTableReady = signal(true);
  const lastStudiedColumnsReady = signal(true);
  const authListeners: Array<(u: User | null) => void | Promise<void>> = [];

  const writeCalls: string[] = [];

  const spy = {
    user,
    profile,
    guestPreviewMode,
    customRoadmapsTableReady,
    lastStudiedColumnsReady,
    onAuthChange(cb: (u: User | null) => void | Promise<void>) {
      authListeners.push(cb);
      return () => {};
    },
    async initialize() {},
    async refreshConfig() {
      return true;
    },
    markUnsaved() {},
    async fetchCloudProgress(_userId: string): Promise<CloudProgressPayload | null> {
      return options?.cloudPayload ?? null;
    },
    async upsertCloudProgress() {
      writeCalls.push('upsertCloudProgress');
      return true;
    },
    async syncAllCustomResources() {
      writeCalls.push('syncAllCustomResources');
      return true;
    },
    async syncAllCustomRoadmaps() {
      writeCalls.push('syncAllCustomRoadmaps');
      return true;
    },
    async upsertCustomResource() {
      writeCalls.push('upsertCustomResource');
      return true;
    },
    async deleteCustomResource() {
      writeCalls.push('deleteCustomResource');
      return true;
    },
    async deleteCustomRoadmapRow() {
      writeCalls.push('deleteCustomRoadmapRow');
      return true;
    },
    async emitAuth(nextUser: User | null) {
      user.set(nextUser);
      for (const listener of authListeners) {
        await listener(nextUser);
      }
    },
    getWriteCalls: () => [...writeCalls],
  };

  return spy;
}

function createTrackerHarness(options?: {
  cloudPayload?: CloudProgressPayload | null;
  guestPreviewMode?: GuestPreviewModeConfig;
}) {
  const prevLocalStorage = (globalThis as Record<string, unknown>)['localStorage'];
  const prevSessionStorage = (globalThis as Record<string, unknown>)['sessionStorage'];

  const localStorageMock = createMemoryStorage();
  const sessionStorageMock = createMemoryStorage({ learningSpaceIntroSeen: '1' });

  Object.defineProperty(globalThis, 'localStorage', {
    value: localStorageMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: sessionStorageMock,
    configurable: true,
    writable: true,
  });

  const supabaseSpy = createSpySupabaseService(options);
  const fakeDoc = createFakeDocument();
  const mockRouter = {
    url: '/dashboard',
    navigateByUrl: async () => true,
  };

  const rootInjector = createEnvironmentInjector([], {
    get: () => null,
  } as unknown as EnvironmentInjector);

  const envInjector = createEnvironmentInjector(
    [
      CurriculumStoreService,
      { provide: DOCUMENT, useValue: fakeDoc },
      { provide: Router, useValue: mockRouter },
      { provide: SupabaseService, useValue: supabaseSpy },
    ],
    rootInjector,
  );

  const curriculumStore = envInjector.get(CurriculumStoreService);
  const store = runInInjectionContext(envInjector, () => new TrackerStoreService());

  return {
    curriculumStore,
    store,
    supabaseSpy,
    localStorageMock,
    destroy() {
      envInjector.destroy();
      rootInjector.destroy();
      if (prevLocalStorage === undefined) {
        delete (globalThis as Record<string, unknown>)['localStorage'];
      } else {
        Object.defineProperty(globalThis, 'localStorage', {
          value: prevLocalStorage,
          configurable: true,
          writable: true,
        });
      }
      if (prevSessionStorage === undefined) {
        delete (globalThis as Record<string, unknown>)['sessionStorage'];
      } else {
        Object.defineProperty(globalThis, 'sessionStorage', {
          value: prevSessionStorage,
          configurable: true,
          writable: true,
        });
      }
    },
  };
}

function createSyntheticTrack(id = 'ai', lessonId = 'ai1-1'): SubjectItem {
  const sampleLesson = SUBJECTS[0].levels[0].lessons[0];
  return {
    id,
    name: 'Applied AI Engineering',
    shortName: 'Applied AI',
    icon: 'AI',
    accentColor: '#0ea5e9',
    description: 'Synthetic dynamic track for testing',
    roadmapUrl: 'https://roadmap.sh',
    levels: [
      {
        id: `${id}-lvl-1`,
        name: 'Foundations',
        description: 'Synthetic level',
        lessons: [
          {
            ...sampleLesson,
            id: lessonId,
            title: 'Intro to Applied AI',
            description: 'Synthetic dynamic lesson',
          },
          {
            ...sampleLesson,
            id: `${id}1-2`,
            title: 'Prompt Evaluation',
            description: 'Second synthetic lesson',
          },
        ],
      },
    ],
  };
}

async function withServer(
  handler: http.RequestListener,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('CurriculumStoreService initializes synchronously with static baseline and preserves lookup parity', () => {
  const envInjector = createEnvironmentInjector(
    [CurriculumStoreService],
    createEnvironmentInjector([], { get: () => null } as unknown as EnvironmentInjector),
  );

  try {
    const cs = envInjector.get(CurriculumStoreService);

    assert.equal(cs.source(), 'static');
    assert.equal(cs.loading(), false);
    assert.equal(cs.subjects().length, 5);
    assert.deepEqual(
      cs.subjects().map((s) => s.id),
      ['js', 'ts', 'ds', 'alg', 'ps'],
    );
    assert.equal(cs.milestones().length, 4);
    assert.equal(cs.categoryOrder.length, 8);
    assert.deepEqual(cs.categoryOrder, OTHER_CATEGORY_ORDER);
    assert.deepEqual(cs.categoryOrder, RESOURCE_CATEGORY_ORDER);
    assert.equal(cs.allLessons().length, 74);

    assert.equal(cs.isOfficialTrackId('js'), true);
    assert.equal(cs.isOfficialTrackId('unknown-track'), false);
    assert.equal(cs.getSubjectById('js')?.id, 'js');
    assert.equal(cs.getSubjectOfLesson('js1-1')?.id, getSubjectOfLesson('js1-1')?.id);

    const firstLesson = cs.subjects()[0].levels[0].lessons[0];
    assert.equal(firstLesson.id, 'js1-1');
    assert.equal(firstLesson.completionChecklist.length, 4);
    assert.equal(firstLesson.exercises.length, 2);
    assert.equal(firstLesson.mainResources.ar.length, 4);
    assert.equal(firstLesson.mainResources.en.length, 5);
    assert.deepEqual(
      cs.getOtherResourceSuggestions(firstLesson),
      getOtherResourceSuggestions(firstLesson),
    );
    assert.equal(cs.getOtherResourceSuggestions(firstLesson).length, 18);

    // Dynamic in-memory snapshot hook updates signals reactively without changing baseline data
    const synthetic = createSyntheticTrack('ai', 'ai1-1');
    cs.applyDynamicCurriculumSnapshot({
      subjects: [...SUBJECTS, synthetic],
      milestones: MILESTONES,
      source: 'database',
    });

    assert.equal(cs.source(), 'database');
    assert.equal(cs.subjects().length, 6);
    assert.equal(cs.allLessons().length, 76);
    assert.equal(cs.isOfficialTrackId('ai'), true);
    assert.equal(cs.getSubjectOfLesson('ai1-1')?.id, 'ai');
    assert.equal(cs.getSubjectOfLesson('js1-1')?.id, 'js');

    cs.resetToStaticBaseline();
    assert.equal(cs.source(), 'static');
    assert.equal(cs.subjects().length, 5);
    assert.equal(cs.allLessons().length, 74);
    assert.equal(cs.isOfficialTrackId('ai'), false);
  } finally {
    envInjector.destroy();
  }
});

test('server-lib/curriculum-store provides static baseline, handles custom snapshot & errors, and keeps Vercel ESM .js imports intact', async () => {
  const staticSnap = getStaticCurriculumSnapshot();
  assert.equal(staticSnap.source, 'static');
  assert.equal(staticSnap.subjects.length, 5);
  assert.equal(staticSnap.milestones.length, 4);
  assert.equal(staticSnap.categoryOrder.length, 8);
  assert.equal(isValidOfficialTrackId('js'), true);
  assert.equal(isValidOfficialTrackId('JS '), true);
  assert.equal(isValidOfficialTrackId('missing'), false);

  const defaultLoaded = await getOfficialCurriculum();
  assert.equal(defaultLoaded.source, 'static');
  assert.equal(defaultLoaded.subjects.length, 5);

  const synthetic = createSyntheticTrack('ai', 'ai1-1');
  const injectedLoaded = await getOfficialCurriculum({
    loadSnapshot: async () => ({
      subjects: [synthetic],
      source: 'database',
    }),
  });
  assert.equal(injectedLoaded.source, 'database');
  assert.equal(injectedLoaded.subjects.length, 1);
  assert.equal(injectedLoaded.milestones.length, 4);
  assert.equal(injectedLoaded.categoryOrder.length, 8);
  assert.equal(isValidOfficialTrackId('ai', injectedLoaded.subjects), true);

  // Failing or empty snapshot falls back safely to bundled static baseline
  const throwingLoaded = await getOfficialCurriculum({
    loadSnapshot: async () => {
      throw new Error('simulated error');
    },
  });
  assert.equal(throwingLoaded.source, 'static');
  assert.equal(throwingLoaded.subjects.length, 5);

  const emptyLoaded = await getOfficialCurriculum({
    loadSnapshot: async () => ({ subjects: [] }),
  });
  assert.equal(emptyLoaded.source, 'static');
  assert.equal(emptyLoaded.subjects.length, 5);

  // Verify every relative import in Vercel server modules uses explicit .js extension
  const esmFiles = [
    'api/admin/curriculum.ts',
    'api/admin/overview.ts',
    'api/admin/students.ts',
    'server-lib/curriculum-store.ts',
    'src/app/core/config/access-policy.ts',
  ];
  for (const relPath of esmFiles) {
    const absPath = path.resolve(process.cwd(), relPath);
    const content = fs.readFileSync(absPath, 'utf8');
    const relativeSpecifiers = [...content.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map(
      (m) => m[1],
    );
    assert.ok(relativeSpecifiers.length > 0, `Expected relative imports in ${relPath}`);
    for (const spec of relativeSpecifiers) {
      assert.equal(
        spec.endsWith('.js'),
        true,
        `${relPath} has extensionless relative ESM import "${spec}"`,
      );
    }
  }
});

test('TrackerStoreService preserves exact progress key formats, counters, statuses, guest preview limits, and makes zero Supabase writes on read/sync-load', async () => {
  const harness = createTrackerHarness({
    guestPreviewMode: { enabled: true, freeLessonsPerTrack: 1 },
  });

  try {
    const { store, supabaseSpy } = harness;

    // Guest baseline access checks match static access-policy baseline
    assert.equal(store.totalLessonsCount(), 74);
    assert.deepEqual(Array.from(store.guestPreviewLessonIds()), [...FREE_PREVIEW_LESSON_IDS]);
    assert.equal(store.isFreePreviewLesson('js1-1'), true);
    assert.equal(store.canViewLesson('js1-1'), true);
    assert.equal(store.canViewLesson('js1-2'), false);
    assert.equal(canAccessLesson('js1-1', false), true);
    assert.equal(canAccessLesson('js1-2', false), false);
    assert.equal(canAccessLesson('js1-2', true), true);
    assert.equal(isLessonFreeForGuest('ts1-1', store.guestPreviewLessonIds()), true);

    // Dynamic guestPreviewMode changes behave identically
    supabaseSpy.guestPreviewMode.set({ enabled: true, freeLessonsPerTrack: 2 });
    assert.equal(store.guestPreviewLessonIds().size, buildFreePreviewLessonIds(2, true).size);
    assert.equal(store.guestPreviewLessonIds().size, 10);
    assert.equal(store.canViewLesson('js1-2'), true);

    supabaseSpy.guestPreviewMode.set({ enabled: false, freeLessonsPerTrack: 1 });
    assert.equal(store.guestPreviewLessonIds().size, buildFreePreviewLessonIds(1, false).size);
    assert.equal(store.guestPreviewLessonIds().size, 0);
    assert.equal(store.canViewLesson('js1-1'), false);

    // Restore default 1 free lesson/track and sign in a student with existing legacy progress keys
    supabaseSpy.guestPreviewMode.set({ enabled: true, freeLessonsPerTrack: 1 });

    const existingCloud: CloudProgressPayload = {
      lessons: { 'js1-1': true },
      resources: { 'js1-1-main-ar-ar-elzero-js-var': true },
      exercises: { 'js1-2-exercise-0': true },
      checklists: { 'js1-3-check-1': true },
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
    };

    const studentUser = {
      id: 'student-test-id',
      email: 'student@example.com',
      user_metadata: { full_name: 'Salma Hassan' },
    } as unknown as User;

    supabaseSpy.fetchCloudProgress = async () => existingCloud;
    await supabaseSpy.emitAuth(studentUser);

    // Zero writes triggered during initialization or cloud load
    assert.deepEqual(supabaseSpy.getWriteCalls(), []);

    // Verify exact keys were preserved untouched (no migration/normalization/mutation)
    assert.deepEqual(store.state().lessons, { 'js1-1': true });
    assert.deepEqual(store.state().resources, { 'js1-1-main-ar-ar-elzero-js-var': true });
    assert.deepEqual(store.state().exercises, { 'js1-2-exercise-0': true });
    assert.deepEqual(store.state().checklists, { 'js1-3-check-1': true });

    // Verify B1 explicit canonical IDs & legacyKey aliases on official checklist and exercise items
    const js11 = SUBJECTS[0].levels[0].lessons[0];
    assert.equal(typeof js11.completionChecklist[0], 'object');
    assert.equal(
      typeof (js11.completionChecklist[0] as { id?: string }).id,
      'string',
    );
    assert.equal(
      (js11.completionChecklist[0] as { legacyKey?: string }).legacyKey,
      'js1-1-check-0',
    );
    assert.equal('id' in js11.exercises[0], true);
    assert.equal(js11.exercises[0].legacyKey, 'js1-1-exercise-0');

    // Verify exact counters & lesson/subject/milestone statuses
    assert.equal(store.completedLessonsCount(), 1);
    assert.equal(store.completedResourcesCount(), 1);
    assert.equal(store.completedExercisesCount(), 1);
    assert.equal(store.getSubjectCompletedCount(SUBJECTS[0]), 1);
    assert.equal(store.getSubjectProgress(SUBJECTS[0]), Math.round((1 / 24) * 100));

    const js12 = SUBJECTS[0].levels[0].lessons[1];
    const js13 = SUBJECTS[0].levels[0].lessons[2];
    const js14 = SUBJECTS[0].levels[0].lessons[3];
    assert.equal(store.getLessonStatus(js11), 'completed');
    assert.equal(store.getLessonStatus(js12), 'in-progress');
    assert.equal(store.getLessonStatus(js13), 'in-progress');
    assert.equal(store.getLessonStatus(js14), 'not-started');

    const m0 = store.getMilestoneStatus(MILESTONES[0]);
    assert.equal(m0.status, 'progress');
    assert.equal(m0.completed, 1);

    // Toggling lesson/checklist/exercise/resource still uses exact existing key formats
    store.toggleLesson('js1-4', true);
    store.toggleChecklist('js1-4-check-0', true);
    store.toggleExercise('js1-4-exercise-0', true);
    store.toggleResource('js1-4-main-en-en-mdn-values', true, []);

    assert.equal(store.state().lessons['js1-4'], true);
    assert.equal(store.state().checklists['js1-4-check-0'], true);
    assert.equal(store.state().exercises['js1-4-exercise-0'], true);
    assert.equal(store.state().resources['js1-4-main-en-en-mdn-values'], true);
    assert.equal(store.completedLessonsCount(), 2);
    assert.equal(store.completedExercisesCount(), 2);
    assert.equal(store.completedResourcesCount(), 2);

    // Baseline parity check for buildStudentTrackProgress
    const trackProgress = buildStudentTrackProgress({ 'js1-1': true }, new Set(['js']));
    assert.deepEqual(
      trackProgress.map((t) => ({
        trackId: t.trackId,
        shortName: t.shortName,
        completedLessons: t.completedLessons,
        totalLessons: t.totalLessons,
        completionPct: t.completionPct,
        hasCustomRoadmap: t.hasCustomRoadmap,
        levelsCount: t.levels.length,
      })),
      [
        {
          trackId: 'js',
          shortName: 'JS',
          completedLessons: 1,
          totalLessons: 24,
          completionPct: 4,
          hasCustomRoadmap: true,
          levelsCount: 4,
        },
        {
          trackId: 'ts',
          shortName: 'TS',
          completedLessons: 0,
          totalLessons: 14,
          completionPct: 0,
          hasCustomRoadmap: false,
          levelsCount: 4,
        },
        {
          trackId: 'ds',
          shortName: 'Data Struct',
          completedLessons: 0,
          totalLessons: 14,
          completionPct: 0,
          hasCustomRoadmap: false,
          levelsCount: 4,
        },
        {
          trackId: 'alg',
          shortName: 'Algorithms',
          completedLessons: 0,
          totalLessons: 12,
          completionPct: 0,
          hasCustomRoadmap: false,
          levelsCount: 3,
        },
        {
          trackId: 'ps',
          shortName: 'Problem Solving',
          completedLessons: 0,
          totalLessons: 10,
          completionPct: 0,
          hasCustomRoadmap: false,
          levelsCount: 3,
        },
      ],
    );

    const syntheticTrack = createSyntheticTrack('ai', 'ai1-1');
    const dynamicProgress = buildStudentTrackProgress(
      { 'ai1-1': true },
      new Set(['ai']),
      [syntheticTrack],
    );
    assert.equal(dynamicProgress.length, 1);
    assert.equal(dynamicProgress[0].trackId, 'ai');
    assert.equal(dynamicProgress[0].completedLessons, 1);
    assert.equal(dynamicProgress[0].totalLessons, 2);
    assert.equal(dynamicProgress[0].completionPct, 50);
    assert.equal(dynamicProgress[0].hasCustomRoadmap, true);
  } finally {
    harness.destroy();
  }
});

test('/api/admin/curriculum and track filters consume injected curriculum snapshots without DB writes', async () => {
  const synthetic = createSyntheticTrack('ai', 'ai1-1');
  const writeOps: string[] = [];

  const mockSupabase = {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: {
              users: [
                { id: 'admin-1', email: 'admin@rababtech.com' } as User,
                { id: 'stud-1', email: 's1@example.com' } as User,
              ],
            },
            error: null,
          };
        },
      },
    },
    from() {
      const execute = async () => ({ data: [], error: null });
      return {
        select() {
          return {
            then: (onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) =>
              execute().then(onFulfilled, onRejected),
          };
        },
        insert() {
          writeOps.push('insert');
          return execute();
        },
        upsert() {
          writeOps.push('upsert');
          return execute();
        },
        update() {
          writeOps.push('update');
          return execute();
        },
        delete() {
          writeOps.push('delete');
          return execute();
        },
      };
    },
  } as unknown as SupabaseClient;

  // Dynamic track filter helper supports dynamic track IDs when passed, and falls back to static baseline by default
  assert.equal(normalizeCurriculumTrackFilter('ai'), 'all');
  assert.equal(normalizeCurriculumTrackFilter('ai', new Set(['js', 'ai'])), 'ai');

  await withServer(
    (req, res) =>
      handleAdminCurriculumRequest(req, res, {
        verifyAdmin: async () => ({
          user: { id: 'admin-1', email: 'admin@rababtech.com' } as User,
          supabaseAdmin: mockSupabase,
        }),
        getAdminIds: async () => new Set(['admin-1']),
        loadPublicSettings: async () => ({
          status: 'ok',
          settings: {
            registrationEnabled: true,
            announcementBanner: { enabled: false, message: '', variant: 'info' },
            maintenanceMode: { enabled: false, message: '' },
            guestPreviewMode: { enabled: true, freeLessonsPerTrack: 1 },
            source: 'database',
          },
        }),
        loadCurriculum: async () => ({
          subjects: [...SUBJECTS, synthetic],
          milestones: MILESTONES,
          categoryOrder: OTHER_CATEGORY_ORDER,
          source: 'database',
        }),
      }),
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/admin/curriculum?track=ai`);
      assert.equal(response.status, 200);
      const data = (await response.json()) as AdminCurriculumResponse;

      assert.equal(data.totals.tracksCount, 6);
      assert.equal(data.totals.lessonsCount, 76);
      assert.equal(data.totals.freePreviewLessonsCount, 6);
      assert.equal(data.filters.track, 'ai');
      assert.equal(data.filteredTotals.tracksCount, 1);
      assert.equal(data.filteredTotals.lessonsCount, 2);
      assert.equal(data.tracks[0]?.trackId, 'ai');
      assert.equal(data.tracks[0]?.levels[0]?.lessons[0]?.guestPreviewEligible, true);
      assert.equal(data.tracks[0]?.levels[0]?.lessons[1]?.guestPreviewEligible, false);
    },
  );

  assert.deepEqual(writeOps, []);
});
