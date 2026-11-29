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
import adminOverviewHandler from '../api/admin/overview';
import { handleAdminStudentsRequest } from '../api/admin/students';
import { SUBJECTS } from '../src/app/core/data/curriculum.data';
import type {
  AdminCurriculumLesson,
  AdminOverviewStats,
  AdminStudentDetail,
  ChecklistItem,
  DashboardCustomTrack,
  GuestPreviewModeConfig,
  LessonItem,
} from '../src/app/core/models/curriculum.models';
import { CurriculumStoreService } from '../src/app/core/services/curriculum-store.service';
import { SupabaseService, type CloudProgressPayload } from '../src/app/core/services/supabase.service';
import { STORAGE_KEY, TrackerStoreService } from '../src/app/core/services/tracker-store.service';
import {
  countCanonicalChecklists,
  countCanonicalExercises,
  countCanonicalResources,
  getChecklistCanonicalId,
  getChecklistItemText,
  getChecklistLegacyIds,
  getExerciseCanonicalId,
  getExerciseLegacyIds,
  isKeyGroupCompleted,
} from '../src/app/core/utils/progress-identity';
import { LessonPreviewComponent } from '../src/app/features/admin/lesson-preview.component';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_1_ID = '22222222-2222-4222-8222-222222222222';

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
    querySelector() {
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
  initialLocalStorage?: Record<string, string>;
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
    async fetchCloudProgress(): Promise<CloudProgressPayload | null> {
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
  initialLocalStorage?: Record<string, string>;
}) {
  const prevLocalStorage = (globalThis as Record<string, unknown>)['localStorage'];
  const prevSessionStorage = (globalThis as Record<string, unknown>)['sessionStorage'];

  const localStorageMock = createMemoryStorage(options?.initialLocalStorage);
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
  const mockRouter = { url: '/dashboard', navigateByUrl: async () => true };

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

// ============================================================
// 1. Official curriculum canonical IDs & explicit resource aliases
// ============================================================

test('B1: All 74 official lessons have unique explicit canonical IDs and explicit legacy aliases for checklists, exercises, and main resources', () => {
  const seenChkIds = new Set<string>();
  const seenExIds = new Set<string>();
  let totalChk = 0;
  let totalEx = 0;

  for (const subject of SUBJECTS) {
    for (const level of subject.levels) {
      for (const lesson of level.lessons) {
        assert.equal(lesson.completionChecklist.length > 0, true, `Expected checklist on ${lesson.id}`);
        lesson.completionChecklist.forEach((entry, idx) => {
          totalChk++;
          assert.equal(typeof entry, 'object');
          const item = entry as ChecklistItem;
          assert.ok(item.id, `Missing checklist id on ${lesson.id}[${idx}]`);
          assert.equal(seenChkIds.has(item.id), false, `Duplicate checklist id ${item.id}`);
          seenChkIds.add(item.id);
          assert.equal(item.legacyKey, `${lesson.id}-check-${idx}`);
          assert.equal(getChecklistCanonicalId(lesson.id, item, idx), item.id);
          assert.deepEqual(getChecklistLegacyIds(lesson.id, item, idx), [`${lesson.id}-check-${idx}`]);
        });

        lesson.exercises.forEach((ex, idx) => {
          totalEx++;
          assert.ok(ex.id, `Missing exercise id on ${lesson.id}[${idx}]`);
          assert.equal(seenExIds.has(ex.id), false, `Duplicate exercise id ${ex.id}`);
          seenExIds.add(ex.id);
          assert.equal(ex.legacyKey, `${lesson.id}-exercise-${idx}`);
          assert.equal(getExerciseCanonicalId(lesson.id, ex, idx), ex.id);
          assert.deepEqual(getExerciseLegacyIds(lesson.id, ex, idx), [`${lesson.id}-exercise-${idx}`]);
        });

        assert.deepEqual(lesson.mainResources.ar[0]?.legacyIds, [
          `${lesson.id}-videos-ar-0`,
          `${lesson.id}-articles-ar-0`,
          `${lesson.id}-visual-ar-0`,
        ]);
        assert.deepEqual(lesson.mainResources.en[0]?.legacyIds, [
          `${lesson.id}-articles-en-0`,
          `${lesson.id}-videos-en-0`,
        ]);
        assert.deepEqual(lesson.mainResources.en[1]?.legacyIds, [`${lesson.id}-visual-en-0`]);
      }
    }
  }

  assert.equal(totalChk, 236);
  assert.equal(totalEx, 225);
});

// ============================================================
// 2. Position independence across reordering in dynamic snapshots
// ============================================================

test('B1: Reordering official checklist items, exercises, and mainResources keeps canonical IDs & legacy aliases bound to the original item', async () => {
  const harness = createTrackerHarness();
  try {
    const { curriculumStore, store, supabaseSpy } = harness;
    const origJs11 = SUBJECTS[0].levels[0].lessons[0];
    const reorderedJs11: LessonItem = {
      ...origJs11,
      completionChecklist: [...origJs11.completionChecklist].reverse(),
      exercises: [...origJs11.exercises].reverse(),
      mainResources: {
        ar: [...origJs11.mainResources.ar].reverse(),
        en: [...origJs11.mainResources.en].reverse(),
      },
    };

    const reorderedSubject = {
      ...SUBJECTS[0],
      levels: [
        { ...SUBJECTS[0].levels[0], lessons: [reorderedJs11, ...SUBJECTS[0].levels[0].lessons.slice(1)] },
        ...SUBJECTS[0].levels.slice(1),
      ],
    };
    curriculumStore.applyDynamicCurriculumSnapshot({
      subjects: [reorderedSubject, ...SUBJECTS.slice(1)],
      source: 'database',
    });

    supabaseSpy.fetchCloudProgress = async () => ({
      lessons: {},
      resources: { 'js1-1-videos-ar-0': true, 'js1-1-visual-en-0': true },
      exercises: { 'js1-1-exercise-0': true },
      checklists: { 'js1-1-check-0': true },
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
    });
    await supabaseSpy.emitAuth({ id: STUDENT_1_ID, email: 's1@example.com' } as unknown as User);

    // Original index-0 checklist item is now at the end of reorderedJs11.completionChecklist
    const movedChecklistLast = reorderedJs11.completionChecklist[reorderedJs11.completionChecklist.length - 1];
    const movedChecklistFirst = reorderedJs11.completionChecklist[0];
    assert.equal(
      store.isChecklistChecked(
        store.getChecklistCanonicalId('js1-1', movedChecklistLast, 3),
        store.getChecklistLegacyIds('js1-1', movedChecklistLast, 3),
      ),
      true,
    );
    assert.equal(
      store.isChecklistChecked(
        store.getChecklistCanonicalId('js1-1', movedChecklistFirst, 0),
        store.getChecklistLegacyIds('js1-1', movedChecklistFirst, 0),
      ),
      false,
    );

    // Original index-0 exercise is now at the last index after reversing
    const lastExIdx = reorderedJs11.exercises.length - 1;
    assert.equal(
      store.isExerciseChecked(
        store.getExerciseCanonicalId('js1-1', reorderedJs11.exercises[lastExIdx], lastExIdx),
        store.getExerciseLegacyIds('js1-1', reorderedJs11.exercises[lastExIdx], lastExIdx),
      ),
      true,
    );
    assert.equal(
      store.isExerciseChecked(
        store.getExerciseCanonicalId('js1-1', reorderedJs11.exercises[0], 0),
        store.getExerciseLegacyIds('js1-1', reorderedJs11.exercises[0], 0),
      ),
      false,
    );

    // Main resources preserve explicit legacyIds instead of snapping to new index 0/1
    const tracked = store.getLessonMainResources(reorderedJs11);
    const origAr0 = tracked.ar.find((r) => r.id === origJs11.mainResources.ar[0].id)!;
    const newAr0 = tracked.ar[0];
    assert.equal(store.isResourceChecked(origAr0.trackId, origAr0.legacyIds), true);
    assert.equal(store.isResourceChecked(newAr0.trackId, newAr0.legacyIds), false);
  } finally {
    harness.destroy();
  }
});

// ============================================================
// 3. Non-loss conflict resolution, no double counting, no dual writes, no resurrection
// ============================================================

test('B1: Non-loss conflict rule (legacy true + canonical false -> true), zero dual-write on check, no resurrection on uncheck, and zero double-counting', async () => {
  const harness = createTrackerHarness();
  try {
    const { store, supabaseSpy } = harness;
    const js11 = SUBJECTS[0].levels[0].lessons[0];
    const chk0 = js11.completionChecklist[0] as ChecklistItem;
    const chk1 = js11.completionChecklist[1] as ChecklistItem;
    const ex0 = js11.exercises[0];
    const ex1 = js11.exercises[1];
    const ar0Id = `${js11.id}-main-ar-${js11.mainResources.ar[0].id}`;

    // Legacy true + canonical false conflict + both-true duplicate scenarios
    const cloud: CloudProgressPayload = {
      lessons: {},
      resources: {
        'js1-1-videos-ar-0': true,
        [ar0Id]: false, // conflict: legacy true, canonical false -> must read TRUE
      },
      exercises: {
        'js1-1-exercise-0': true,
        [ex0.id!]: false, // conflict -> TRUE (count 1)
        'js1-1-exercise-1': true,
        [ex1.id!]: true, // both true -> count ONCE (count 1, NOT 2)
      },
      checklists: {
        'js1-1-check-0': true,
        [chk0.id]: false, // conflict -> TRUE (count 1)
        'js1-1-check-1': true,
        [chk1.id]: true, // both true -> count ONCE (count 1, NOT 2)
      },
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
    };

    supabaseSpy.fetchCloudProgress = async () => cloud;
    await supabaseSpy.emitAuth({ id: STUDENT_1_ID, email: 's1@example.com' } as unknown as User);

    // Zero writes triggered on load; conflicting keys preserved byte-for-byte
    assert.deepEqual(supabaseSpy.getWriteCalls(), []);
    assert.equal(store.state().checklists[chk0.id], false);
    assert.equal(store.state().checklists['js1-1-check-0'], true);

    // Non-loss read checks (never stableValue ?? legacyValue)
    assert.equal(store.isChecklistChecked(chk0.id, [chk0.legacyKey!]), true);
    assert.equal(store.isExerciseChecked(ex0.id!, [ex0.legacyKey!]), true);
    assert.equal(store.isResourceChecked(ar0Id, ['js1-1-videos-ar-0']), true);
    assert.equal(store.getLessonStatus(js11), 'in-progress');

    // Deduplicated counts (1+1 = 2 exercises, 1+1 = 2 checklists, 1 resource)
    assert.equal(store.completedExercisesCount(), 2);
    assert.equal(store.completedChecklistsCount(), 2);
    assert.equal(store.completedResourcesCount(), 1);

    // Explicitly unchecking conflict items resolves cleanly & never resurrects
    store.toggleChecklist(chk0.id, false, [chk0.legacyKey!]);
    store.toggleExercise(ex0.id!, false, [ex0.legacyKey!]);
    store.toggleResource(ar0Id, false, ['js1-1-videos-ar-0']);

    assert.equal(store.isChecklistChecked(chk0.id, [chk0.legacyKey!]), false);
    assert.equal(store.isExerciseChecked(ex0.id!, [ex0.legacyKey!]), false);
    assert.equal(store.isResourceChecked(ar0Id, ['js1-1-videos-ar-0']), false);
    // Legacy keys are never deleted
    assert.equal('js1-1-check-0' in store.state().checklists, true);
    assert.equal('js1-1-exercise-0' in store.state().exercises, true);
    assert.equal('js1-1-videos-ar-0' in store.state().resources, true);
    assert.equal(store.completedExercisesCount(), 1);
    assert.equal(store.completedChecklistsCount(), 1);
    assert.equal(store.completedResourcesCount(), 0);

    // Checking a brand-new item performs SINGLE write (canonical key only, zero dual-write to legacyKey)
    const js12 = SUBJECTS[0].levels[0].lessons[1];
    const js12Chk0 = js12.completionChecklist[0] as ChecklistItem;
    const js12Ex0 = js12.exercises[0];
    store.toggleChecklist(js12Chk0.id, true, [js12Chk0.legacyKey!]);
    store.toggleExercise(js12Ex0.id!, true, [js12Ex0.legacyKey!]);

    assert.equal(store.state().checklists[js12Chk0.id], true);
    assert.equal(js12Chk0.legacyKey! in store.state().checklists, false);
    assert.equal(store.state().exercises[js12Ex0.id!], true);
    assert.equal(js12Ex0.legacyKey! in store.state().exercises, false);
    assert.equal(store.getLessonStatus(js12), 'in-progress');
    assert.equal(store.state().lastStudied?.lessonId, 'js1-2');

    // Unchecking canonical-only item writes canonical false only
    store.toggleChecklist(js12Chk0.id, false, [js12Chk0.legacyKey!]);
    assert.equal(store.isChecklistChecked(js12Chk0.id, [js12Chk0.legacyKey!]), false);
    assert.equal(js12Chk0.legacyKey! in store.state().checklists, false);
  } finally {
    harness.destroy();
  }
});

// ============================================================
// 4. Custom roadmaps: cross-device deterministic migration, duplicate texts, ID preservation, delete without key shifting
// ============================================================

test('B1: Legacy custom roadmaps migrate deterministically across devices, distinguish duplicate text, preserve IDs on reorder/edit, and delete without shifting keys', async () => {
  const rawLegacyTrack = {
    id: 'ctrack-custom-1',
    name: 'Backend Path',
    shortName: 'Backend Path',
    icon: 'BP',
    accentColor: '#2563eb',
    description: 'Custom backend path',
    roadmapUrl: '',
    isCustom: true,
    levels: [
      {
        id: 'clvl-1',
        name: 'Basics',
        description: 'Core',
        lessons: [
          {
            id: 'cles-abc',
            title: 'HTTP & REST',
            description: 'Basics',
            difficulty: 'Beginner',
            studyTime: '30 min',
            keywords: ['http'],
            learningOutcomes: [],
            completionChecklist: ['Practice request', 'Practice request', 'Write notes'],
            mainResources: { ar: [], en: [] },
            exercises: [
              { title: 'Build API', description: '', level: 'Easy', topic: 'HTTP', url: '' },
              { title: 'Build API', description: '', level: 'Medium', topic: 'HTTP', url: '' },
            ],
          },
        ],
      },
    ],
  };

  const cloudA: CloudProgressPayload = {
    lessons: {},
    resources: {},
    exercises: { 'cles-abc-exercise-1': true },
    checklists: { 'cles-abc-check-1': true },
    customResources: {},
    customRoadmaps: {},
    customTracks: [structuredClone(rawLegacyTrack) as unknown as DashboardCustomTrack],
    customRoadmapsLoaded: true,
    lastStudied: null,
    theme: 'light',
  };

  const deviceA = createTrackerHarness({ cloudPayload: cloudA });
  const deviceB = createTrackerHarness({ cloudPayload: structuredClone(cloudA) });

  try {
    await deviceA.supabaseSpy.emitAuth({ id: STUDENT_1_ID, email: 's1@example.com' } as unknown as User);
    await deviceB.supabaseSpy.emitAuth({ id: STUDENT_1_ID, email: 's1@example.com' } as unknown as User);

    const lesA = deviceA.store.state().customTracks[0].levels[0].lessons[0];
    const lesB = deviceB.store.state().customTracks[0].levels[0].lessons[0];

    // Cross-device deterministic parity
    assert.deepEqual(lesA.completionChecklist, lesB.completionChecklist);
    assert.deepEqual(lesA.exercises, lesB.exercises);

    // Duplicate texts/titles still get distinct canonical IDs
    const chk0 = lesA.completionChecklist[0] as ChecklistItem;
    const chk1 = lesA.completionChecklist[1] as ChecklistItem;
    const chk2 = lesA.completionChecklist[2] as ChecklistItem;
    assert.notEqual(chk0.id, chk1.id);
    assert.equal(chk0.legacyKey, 'cles-abc-check-0');
    assert.equal(chk1.legacyKey, 'cles-abc-check-1');
    assert.equal(chk2.legacyKey, 'cles-abc-check-2');

    const ex0 = lesA.exercises[0];
    const ex1 = lesA.exercises[1];
    assert.notEqual(ex0.id, ex1.id);
    assert.equal(ex1.legacyKey, 'cles-abc-exercise-1');

    // Legacy progress resolves accurately
    assert.equal(deviceA.store.isChecklistChecked(chk1.id, [chk1.legacyKey!]), true);
    assert.equal(deviceA.store.isExerciseChecked(ex1.id!, [ex1.legacyKey!]), true);
    assert.equal(deviceA.store.getLessonStatus(lesA), 'in-progress');

    // Removing item 0 preserves item 1's ID, legacyKey, and progress without rewriting/deleting keys
    const owner = { kind: 'customTrack' as const, ownerId: 'ctrack-custom-1', levelId: 'clvl-1' };
    deviceA.store.removeLessonChecklistItem(owner, 'cles-abc', 0);
    const afterRemoveLes = deviceA.store.state().customTracks[0].levels[0].lessons[0];
    assert.equal(afterRemoveLes.completionChecklist.length, 2);
    const remainingFirst = afterRemoveLes.completionChecklist[0] as ChecklistItem;
    assert.equal(remainingFirst.id, chk1.id);
    assert.equal(remainingFirst.legacyKey, 'cles-abc-check-1');
    assert.equal(deviceA.store.isChecklistChecked(remainingFirst.id, [remainingFirst.legacyKey!]), true);
    // Key map untouched
    assert.equal(deviceA.store.state().checklists['cles-abc-check-1'], true);

    // Adding duplicate-text checklist & exercise generates distinct canonical IDs starting with lessonId
    assert.equal(deviceA.store.addLessonChecklistItem(owner, 'cles-abc', 'Write notes'), true);
    assert.equal(deviceA.store.addLessonExercise(owner, 'cles-abc', {
      title: 'Build API',
      description: 'New drill',
      level: 'Hard',
      topic: 'HTTP',
      url: '',
    }), true);
    const afterAddLes = deviceA.store.state().customTracks[0].levels[0].lessons[0];
    const addedChk = afterAddLes.completionChecklist[2] as ChecklistItem;
    const addedEx = afterAddLes.exercises[2];
    assert.ok(addedChk.id.startsWith('cles-abc-chk-'));
    assert.notEqual(addedChk.id, chk2.id);
    assert.equal(addedChk.legacyKey, undefined);
    assert.ok(addedEx.id?.startsWith('cles-abc-ex-'));
    assert.notEqual(addedEx.id, ex0.id);
    assert.notEqual(addedEx.id, ex1.id);
  } finally {
    deviceA.destroy();
    deviceB.destroy();
  }
});

// ============================================================
// 5. Server-side admin analytics deduplication (overview & students)
// ============================================================

test('B1: Admin analytics (/api/admin/overview and /api/admin/students) deduplicate canonical + legacy keys and apply non-loss conflict checks', async () => {
  const prevUrl = process.env['SUPABASE_URL'];
  const prevKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  const realFetch = globalThis.fetch;

  const js11 = SUBJECTS[0].levels[0].lessons[0];
  const chk0 = js11.completionChecklist[0] as ChecklistItem;
  const ex0 = js11.exercises[0];
  const ex1 = js11.exercises[1];
  const ar0TrackId = `${js11.id}-main-ar-${js11.mainResources.ar[0].id}`;

  process.env['SUPABASE_URL'] = 'https://mock-supabase.local';
  process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'mock-service-role-key';

  const authUsers = [
    { id: ADMIN_ID, email: 'admin@rababtech.com', created_at: '2026-01-01T00:00:00.000Z' },
    { id: STUDENT_1_ID, email: 'salma@example.com', created_at: '2026-02-01T00:00:00.000Z', email_confirmed_at: '2026-02-01T00:00:00.000Z' },
  ];

  const progressRows = [
    {
      user_id: STUDENT_1_ID,
      lessons: { 'js1-1': true },
      resources: {
        'js1-1-videos-ar-0': true,
        [ar0TrackId]: true, // duplicate canonical + legacy -> count 1
      },
      exercises: {
        'js1-1-exercise-0': true,
        [ex0.id!]: true, // duplicate canonical + legacy -> count 1
        'js1-1-exercise-1': true,
        [ex1.id!]: false, // conflict -> non-loss count 1
      },
      checklists: {
        'js1-1-check-0': true,
        [chk0.id]: false, // conflict -> non-loss count 1
      },
      theme: 'light',
      updated_at: '2026-02-01T00:00:00.000Z',
    },
  ];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) {
      return realFetch(input, init);
    }
    if (url.includes('/auth/v1/admin/users?')) {
      return new Response(JSON.stringify({ users: authUsers }), { status: 200 });
    }
    if (url.includes('/auth/v1/admin/users/')) {
      return new Response(JSON.stringify(authUsers[1]), { status: 200 });
    }
    if (url.includes('/rest/v1/platform_admins')) {
      return new Response(JSON.stringify([{ user_id: ADMIN_ID }]), { status: 200 });
    }
    if (url.includes('/rest/v1/profiles')) {
      return new Response(JSON.stringify([{ id: STUDENT_1_ID, email: 'salma@example.com', full_name: 'Salma', updated_at: '' }]), { status: 200 });
    }
    if (url.includes('/rest/v1/user_progress')) {
      return new Response(JSON.stringify(progressRows), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  try {
    // Check pure helpers directly first
    assert.equal(
      countCanonicalResources(progressRows[0].resources, SUBJECTS[0].levels[0].lessons),
      1,
    );
    assert.equal(
      countCanonicalExercises(progressRows[0].exercises, SUBJECTS[0].levels[0].lessons),
      2,
    );
    assert.equal(
      countCanonicalChecklists(progressRows[0].checklists, SUBJECTS[0].levels[0].lessons),
      1,
    );
    assert.equal(isKeyGroupCompleted(progressRows[0].checklists, chk0.id, [chk0.legacyKey!]), true);

    const mockSupabase = {
      auth: {
        admin: {
          async listUsers() {
            return { data: { users: authUsers }, error: null };
          },
          async getUserById(id: string) {
            return { data: { user: authUsers.find((u) => u.id === id) || null }, error: null };
          },
        },
      },
      from(table: string) {
        const execute = async () => {
          if (table === 'user_progress') return { data: progressRows, error: null };
          if (table === 'profiles') return { data: [{ id: STUDENT_1_ID, email: 'salma@example.com', full_name: 'Salma', avatar_path: null, updated_at: '' }], error: null };
          return { data: [], error: null };
        };
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          in: () => chain,
          maybeSingle: async () => {
            if (table === 'user_progress') return { data: progressRows[0], error: null };
            if (table === 'profiles') return { data: { id: STUDENT_1_ID, email: 'salma@example.com', full_name: 'Salma', avatar_path: null, updated_at: '' }, error: null };
            return { data: null, error: null };
          },
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (r: unknown) => unknown) =>
            execute().then(onFulfilled, onRejected),
        };
        return chain;
      },
    } as unknown as SupabaseClient;

    await withServer(
      (req, res) =>
        handleAdminStudentsRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: mockSupabase }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        }),
      async (studentsUrl) => {
        const detailRes = await realFetch(`${studentsUrl}/api/admin/students?userId=${STUDENT_1_ID}`);
        assert.equal(detailRes.status, 200);
        const detail = (await detailRes.json()) as AdminStudentDetail;
        assert.equal(detail.completedResourcesCount, 1);
        assert.equal(detail.completedExercisesCount, 2);
        assert.equal(detail.completedChecklistsCount, 1);
      },
    );
  } finally {
    globalThis.fetch = realFetch;
    if (prevUrl === undefined) delete process.env['SUPABASE_URL'];
    else process.env['SUPABASE_URL'] = prevUrl;
    if (prevKey === undefined) delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
    else process.env['SUPABASE_SERVICE_ROLE_KEY'] = prevKey;
  }

  // Also test api/admin/overview directly with fake verified admin JWT call via mocked supabase auth/rest
  process.env['SUPABASE_URL'] = 'https://mock-supabase.local';
  process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'mock-service-role-key';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('http://127.0.0.1:')) {
      return realFetch(input, init);
    }
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: ADMIN_ID, email: 'admin@rababtech.com' }), { status: 200 });
    }
    if (url.includes('/auth/v1/admin/users')) {
      return new Response(JSON.stringify({ users: authUsers }), { status: 200 });
    }
    if (url.includes('/rest/v1/platform_admins')) {
      return new Response(JSON.stringify([{ user_id: ADMIN_ID }]), { status: 200 });
    }
    if (url.includes('/rest/v1/user_progress')) {
      return new Response(JSON.stringify(progressRows), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  try {
    await withServer(
      (req, res) => adminOverviewHandler(req, res),
      async (baseUrl) => {
        const res = await realFetch(`${baseUrl}/api/admin/overview`, {
          headers: { Authorization: 'Bearer admin-token' },
        });
        assert.equal(res.status, 200);
        const overview = (await res.json()) as AdminOverviewStats;
        assert.equal(overview.totalCompletedResources, 1);
        assert.equal(overview.totalCompletedExercises, 2);
      },
    );
  } finally {
    globalThis.fetch = realFetch;
    if (prevUrl === undefined) delete process.env['SUPABASE_URL'];
    else process.env['SUPABASE_URL'] = prevUrl;
    if (prevKey === undefined) delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
    else process.env['SUPABASE_SERVICE_ROLE_KEY'] = prevKey;
  }
});

// ============================================================
// 6. UI bindings & Read-Only Preview backward compatibility
// ============================================================

test('B1: LessonCardComponent uses canonical checklist/exercise IDs and LessonPreviewComponent reads ChecklistItem and legacy strings safely', () => {
  const cardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/features/lesson-card/lesson-card.component.ts'),
    'utf8',
  );
  assert.equal(cardSrc.includes('store.getChecklistCanonicalId(lesson().id'), true);
  assert.equal(cardSrc.includes('store.getExerciseCanonicalId(lesson().id'), true);
  assert.equal(cardSrc.includes("lesson().id + '-check-' + $index"), false);
  assert.equal(cardSrc.includes("lesson().id + '-exercise-' + $index"), false);

  const previewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/features/admin/lesson-preview.component.ts'),
    'utf8',
  );
  assert.equal(previewSrc.includes('TrackerStoreService'), false);

  assert.equal(getChecklistItemText('Legacy string entry'), 'Legacy string entry');
  assert.equal(getChecklistItemText({ id: 'c1', text: 'Structured entry' }), 'Structured entry');

  const envInjector = createEnvironmentInjector([], null as unknown as EnvironmentInjector);
  try {
    const cmp = runInInjectionContext(envInjector, () => new LessonPreviewComponent());
    const sampleLesson = SUBJECTS[0].levels[0].lessons[0];
    const sampleItem: AdminCurriculumLesson = {
      id: sampleLesson.id,
      title: sampleLesson.title,
      description: sampleLesson.description,
      difficulty: sampleLesson.difficulty,
      studyTime: sampleLesson.studyTime,
      keywords: sampleLesson.keywords,
      learningOutcomesCount: sampleLesson.learningOutcomes.length,
      checklistCount: sampleLesson.completionChecklist.length,
      arabicResourcesCount: sampleLesson.mainResources.ar.length,
      englishResourcesCount: sampleLesson.mainResources.en.length,
      exercisesCount: sampleLesson.exercises.length,
      guestPreviewEligible: true,
      completedStudentsCount: 0,
      completionRatePct: 0,
      customResourcesCount: 0,
      lesson: sampleLesson,
    };
    Object.defineProperty(cmp, 'item', { value: signal(sampleItem) });
    Object.defineProperty(cmp, 'guestPreviewEnabled', { value: signal(true) });
    assert.equal(
      cmp.checklistText(sampleLesson.completionChecklist[0]),
      (sampleLesson.completionChecklist[0] as ChecklistItem).text,
    );
    assert.equal(
      cmp.checklistText('Legacy raw string'),
      'Legacy raw string',
    );
    assert.equal(
      cmp.checklistTrackKey('js1-1', 'Legacy raw string', 2),
      'js1-1-check-2',
    );
    assert.equal(
      cmp.exerciseTrackKey('js1-1', sampleLesson.exercises[0], 0),
      sampleLesson.exercises[0].id,
    );
  } finally {
    envInjector.destroy();
  }
});
