import '@angular/compiler';
import { DOCUMENT } from '@angular/common';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import {
  createEnvironmentInjector,
  EnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { User } from '@supabase/supabase-js';
import adminOverviewHandler from '../api/admin/overview';
import {
  getOtherResourceSuggestions,
  getSubjectOfLesson,
  MILESTONES,
  SUBJECTS,
} from '../src/app/core/data/curriculum.data';
import type {
  AdminOverviewStats,
  GuestPreviewModeConfig,
  MilestoneItem,
  SubjectItem,
} from '../src/app/core/models/curriculum.models';
import { CurriculumStoreService } from '../src/app/core/services/curriculum-store.service';
import { SupabaseService, type CloudProgressPayload } from '../src/app/core/services/supabase.service';
import { STORAGE_KEY, TrackerStoreService } from '../src/app/core/services/tracker-store.service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_1_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_2_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_3_ID = '44444444-4444-4444-8444-444444444444';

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
  customRoadmapsTableReady?: boolean;
  lastStudiedColumnsReady?: boolean;
  pushResults?: { progress?: boolean; customResources?: boolean; roadmaps?: boolean };
}) {
  const user = signal<User | null>(null);
  const profile = signal(null);
  const guestPreviewMode = signal<GuestPreviewModeConfig>(
    options?.guestPreviewMode ?? { enabled: true, freeLessonsPerTrack: 1 },
  );
  const customRoadmapsTableReady = signal(options?.customRoadmapsTableReady ?? true);
  const lastStudiedColumnsReady = signal(options?.lastStudiedColumnsReady ?? true);
  const authListeners: Array<(u: User | null) => void | Promise<void>> = [];

  const upsertProgressCalls: Array<{ userId: string; snapshot: unknown }> = [];
  const syncCustomResourcesCalls: Array<{ userId: string; customResources: unknown }> = [];
  const syncCustomRoadmapsCalls: Array<{
    userId: string;
    customRoadmaps: unknown;
    customTracks: unknown;
  }> = [];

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
    async upsertCloudProgress(userId: string, snapshot: unknown) {
      upsertProgressCalls.push({ userId, snapshot });
      return options?.pushResults?.progress ?? true;
    },
    async syncAllCustomResources(userId: string, customResources: unknown) {
      syncCustomResourcesCalls.push({ userId, customResources });
      return options?.pushResults?.customResources ?? true;
    },
    async syncAllCustomRoadmaps(userId: string, customRoadmaps: unknown, customTracks: unknown) {
      syncCustomRoadmapsCalls.push({ userId, customRoadmaps, customTracks });
      return options?.pushResults?.roadmaps ?? true;
    },
    async upsertCustomResource() {
      return true;
    },
    async deleteCustomResource() {
      return true;
    },
    async deleteCustomRoadmapRow() {
      return true;
    },
    async emitAuth(nextUser: User | null) {
      user.set(nextUser);
      for (const listener of authListeners) {
        await listener(nextUser);
      }
    },
    getUpsertProgressCalls: () => [...upsertProgressCalls],
    getSyncCustomResourcesCalls: () => [...syncCustomResourcesCalls],
    getSyncCustomRoadmapsCalls: () => [...syncCustomRoadmapsCalls],
  };

  return spy;
}

function createTrackerHarness(options?: {
  cloudPayload?: CloudProgressPayload | null;
  guestPreviewMode?: GuestPreviewModeConfig;
  customRoadmapsTableReady?: boolean;
  lastStudiedColumnsReady?: boolean;
  initialLocalStorage?: Record<string, string>;
  pushResults?: { progress?: boolean; customResources?: boolean; roadmaps?: boolean };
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

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ============================================================
// 1. api/admin/overview.ts unit tests (via fetch/env harness, zero prod edits)
// ============================================================

test('api/admin/overview: aggregates trackEngagement accurately from static curriculum, excludes admin, preserves response shape, and handles missing custom_roadmaps', async () => {
  const prevUrl = process.env['SUPABASE_URL'];
  const prevKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  const realFetch = globalThis.fetch;

  const nowIso = new Date().toISOString();
  const oldIso = '2026-01-01T00:00:00.000Z';
  let missingRoadmapsTable = false;

  process.env['SUPABASE_URL'] = 'https://mock-supabase.local';
  process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'mock-service-role-key';

  const authUsers = [
    {
      id: ADMIN_ID,
      email: 'admin@rababtech.com',
      created_at: oldIso,
      email_confirmed_at: oldIso,
      last_sign_in_at: nowIso,
      user_metadata: { full_name: 'Admin' },
    },
    {
      id: STUDENT_1_ID,
      email: 'salma@example.com',
      created_at: nowIso,
      email_confirmed_at: nowIso,
      last_sign_in_at: nowIso,
      user_metadata: { full_name: 'Salma Hassan' },
    },
    {
      id: STUDENT_2_ID,
      email: 'omar@example.com',
      created_at: oldIso,
      email_confirmed_at: null,
      last_sign_in_at: null,
      user_metadata: { full_name: 'Omar Tarek' },
    },
    {
      id: STUDENT_3_ID,
      email: 'nadia@example.com',
      created_at: oldIso,
      email_confirmed_at: oldIso,
      last_sign_in_at: oldIso,
      banned_until: '2099-01-01T00:00:00.000Z',
      user_metadata: { full_name: 'Nadia Adel' },
    },
  ];

  // Admin intentionally has completions/resources/roadmaps to assert admin exclusion
  const progressRows = [
    {
      user_id: ADMIN_ID,
      lessons: { 'js1-1': true, 'js1-2': true, 'ts1-1': true, 'ps1-1': true },
      resources: { 'js1-1-main-ar-ar-elzero-js-var': true },
      exercises: { 'js1-1-exercise-0': true },
      checklists: {},
      updated_at: nowIso,
    },
    {
      user_id: STUDENT_1_ID,
      lessons: { 'js1-1': true, 'js1-2': true, 'ts1-1': true, 'custom-les-1': true },
      resources: { 'js1-1-main-ar-ar-elzero-js-var': true, 'js1-2-other-x': true },
      exercises: { 'js1-1-exercise-0': true },
      checklists: { 'js1-1-check-0': true },
      updated_at: nowIso,
    },
    {
      user_id: STUDENT_2_ID,
      lessons: { 'js1-1': true, 'alg1-1': false },
      resources: {},
      exercises: { 'js1-2-exercise-0': true, 'js1-2-exercise-1': false },
      checklists: {},
      updated_at: nowIso,
    },
  ];

  const profileRows = [
    { id: STUDENT_1_ID, email: 'salma@example.com', full_name: 'Salma Hassan', updated_at: nowIso },
    { id: STUDENT_2_ID, email: 'omar@example.com', full_name: 'Omar Tarek', updated_at: oldIso },
  ];

  const customResourceRows = [
    { id: 'cr-admin', user_id: ADMIN_ID },
    { id: 'cr-1', user_id: STUDENT_1_ID },
    { id: 'cr-2', user_id: STUDENT_1_ID },
  ];

  const customRoadmapRows = [
    { id: 'rm-admin', user_id: ADMIN_ID },
    { id: 'rm-1', user_id: STUDENT_1_ID },
  ];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!rawUrl.startsWith('https://mock-supabase.local/')) {
      return realFetch(input, init);
    }

    const parsed = new URL(rawUrl);
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );

    if (parsed.pathname === '/auth/v1/user') {
      const authHeader = headers.get('authorization') || '';
      if (authHeader !== 'Bearer valid-admin-jwt') {
        return createJsonResponse({ message: 'Invalid JWT' }, 401);
      }
      return createJsonResponse({ id: ADMIN_ID, email: 'admin@rababtech.com' });
    }

    if (parsed.pathname === '/auth/v1/admin/users') {
      return createJsonResponse({ users: authUsers, aud: 'authenticated' });
    }

    if (parsed.pathname === '/rest/v1/platform_admins') {
      const accept = headers.get('accept') || '';
      if (accept.includes('pgrst.object')) {
        return createJsonResponse({ singleton: true, user_id: ADMIN_ID });
      }
      return createJsonResponse([{ user_id: ADMIN_ID }]);
    }

    if (parsed.pathname === '/rest/v1/profiles') {
      return createJsonResponse(profileRows);
    }

    if (parsed.pathname === '/rest/v1/user_progress') {
      return createJsonResponse(progressRows);
    }

    if (parsed.pathname === '/rest/v1/custom_resources') {
      return createJsonResponse(customResourceRows);
    }

    if (parsed.pathname === '/rest/v1/custom_roadmaps') {
      if (missingRoadmapsTable) {
        return createJsonResponse(
          { code: '42P01', message: 'relation "public.custom_roadmaps" does not exist' },
          404,
        );
      }
      return createJsonResponse(customRoadmapRows);
    }

    return createJsonResponse({ message: `Unexpected mock endpoint: ${parsed.pathname}` }, 404);
  }) as typeof fetch;

  try {
    await withServer(
      (req, res) => {
        void adminOverviewHandler(req, res);
      },
      async (baseUrl) => {
        // Method guard: 405
        const postRes = await realFetch(`${baseUrl}/api/admin/overview`, { method: 'POST' });
        assert.equal(postRes.status, 405);

        // Auth guard: 401
        const unauthRes = await realFetch(`${baseUrl}/api/admin/overview`);
        assert.equal(unauthRes.status, 401);

        // Happy path: static curriculum fallback + trackEngagement + admin exclusion
        const okRes = await realFetch(`${baseUrl}/api/admin/overview`, {
          headers: { Authorization: 'Bearer valid-admin-jwt' },
        });
        assert.equal(okRes.status, 200);
        const body = (await okRes.json()) as AdminOverviewStats;

        assert.equal(body.totalStudents, 3);
        assert.equal(body.confirmedStudents, 2);
        assert.equal(body.suspendedStudents, 1);
        assert.equal(body.newRegistrations7d, 1);
        assert.equal(body.activeStudents7d, 1);
        // Student 1 has 4 true lesson keys (including custom-les-1), Student 2 has 1 true lesson key -> 5
        assert.equal(body.totalCompletedLessons, 5);
        assert.equal(body.totalCompletedExercises, 2);
        assert.equal(body.totalCompletedResources, 2);
        assert.equal(body.totalCustomResources, 2);
        assert.equal(body.totalCustomRoadmaps, 1);
        assert.equal(body.customRoadmapsTableReady, true);

        // trackEngagement matches static 5 tracks and exact lesson totals
        assert.deepEqual(body.trackEngagement, [
          {
            trackId: 'js',
            trackName: 'JavaScript',
            totalLessons: 24,
            totalCompletions: 3, // Salma (js1-1, js1-2) + Omar (js1-1); admin excluded
            averagePct: Math.round((3 / (3 * 24)) * 100), // 4%
          },
          {
            trackId: 'ts',
            trackName: 'TypeScript',
            totalLessons: 14,
            totalCompletions: 1, // Salma (ts1-1); admin excluded
            averagePct: Math.round((1 / (3 * 14)) * 100), // 2%
          },
          {
            trackId: 'ds',
            trackName: 'Data Structures',
            totalLessons: 14,
            totalCompletions: 0,
            averagePct: 0,
          },
          {
            trackId: 'alg',
            trackName: 'Algorithms',
            totalLessons: 12,
            totalCompletions: 0,
            averagePct: 0,
          },
          {
            trackId: 'ps',
            trackName: 'Problem Solving',
            totalLessons: 10,
            totalCompletions: 0,
            averagePct: 0,
          },
        ]);

        assert.equal(body.recentRegistrations.length, 3);
        assert.equal(body.recentRegistrations[0]?.id, STUDENT_1_ID);
        assert.equal(body.recentRegistrations.some((r) => r.id === ADMIN_ID), false);

        // Missing custom_roadmaps table degrades gracefully without failing request
        missingRoadmapsTable = true;
        const noRoadmapsRes = await realFetch(`${baseUrl}/api/admin/overview`, {
          headers: { Authorization: 'Bearer valid-admin-jwt' },
        });
        assert.equal(noRoadmapsRes.status, 200);
        const noRoadmapsBody = (await noRoadmapsRes.json()) as AdminOverviewStats;
        assert.equal(noRoadmapsBody.customRoadmapsTableReady, false);
        assert.equal(noRoadmapsBody.totalCustomRoadmaps, 0);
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
// 2. TrackerStoreService normalization, dirty merge, counters, statuses, milestones
// ============================================================

test('TrackerStoreService.normalizeState / normalizeLessonItem / normalizeCustomResource normalize customRoadmaps, customTracks, customResources, and legacy steps accurately', async () => {
  const userId = 'norm-user-1';
  const rawCachedState = {
    lessons: { 'js1-1': true, 'cles-1': true },
    resources: { 'js1-1-videos-ar-0': true },
    exercises: { 'js1-1-exercise-0': true },
    checklists: { 'js1-1-check-0': true },
    theme: 'dark',
    lastStudied: {
      subjectId: 'js',
      lessonId: 'js1-1',
      kind: 'official',
      updatedAt: '2026-11-25T10:00:00.000Z',
    },
    customResources: {
      'js1-1': [
        {
          id: 'cr-ar',
          title: 'ملخص جافاسكريبت', // legacy `title` fallback + Arabic auto-detection
          url: 'https://example.com/ar',
          type: 'Unknown Category', // falls back via curriculumStore.categoryOrder
          description: 'Arabic notes',
        },
        {
          id: 'cr-bad-url',
          name: 'Blocked JS URI',
          url: 'javascript:alert(1)', // rejected
          language: 'English',
          type: 'Articles & Tutorials',
        },
      ],
    },
    customRoadmaps: {
      js: {
        title: '  My JS Notes  ',
        description: '  Focused prep  ',
        roadmapUrl: 'javascript:alert(1)', // stripped
        steps: [
          {
            id: 'step-1',
            title: 'Closures Deep Dive',
            url: 'https://example.com/closures',
            notes: 'Review lexical env',
            phase: 'Week 1',
          },
        ],
      },
      'nodejs-track': {
        title: 'Dynamic Official Track Roadmap',
        levels: [],
      },
      'invalid/track key!': {
        title: 'Should be ignored by slug validation',
        levels: [],
      },
      ts: {
        title: '',
        description: '',
        roadmapUrl: '',
        levels: [], // empty roadmap omitted
      },
    },
    customTracks: [
      {
        id: 'ctrack-1',
        name: 'System Design',
        roadmapUrl: 'https://roadmap.sh/system-design',
        levels: [
          {
            id: 'clvl-1',
            name: 'Core Concepts',
            topics: [
              {
                id: 'cles-1',
                title: 'Load Balancing',
                difficulty: 'InvalidLevel', // falls back to Beginner
                outcomes: ['Understand L4 vs L7'], // alias
                checklist: ['Read article', { text: 'Draw diagram' }], // mixed string/object alias
                resources: [
                  {
                    id: 'res-ar-1',
                    title: 'مقدمة الشبكات',
                    url: 'https://example.com/net-ar',
                    language: 'Arabic',
                    type: 'Not A Category', // falls back to Articles & Tutorials
                  },
                  {
                    id: 'res-en-1',
                    title: 'NGINX Guide',
                    url: 'https://nginx.org/en/docs/',
                    language: 'English',
                    type: 'Official Documentation',
                  },
                  {
                    id: 'res-invalid',
                    title: 'Bad URL',
                    url: 'ftp://example.com/file', // rejected
                  },
                ],
                exercises: [
                  {
                    title: 'Design LB',
                    description: 'Sketch failover',
                    level: 'Hard',
                    topic: 'Networking',
                    url: 'ftp://bad', // cleared
                  },
                  {
                    title: 'Missing URL drill',
                    level: 'Invalid', // falls back to Easy
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'ctrack-legacy-steps',
        name: 'Legacy Path',
        steps: [{ id: 's-1', title: 'Step One', url: 'https://example.com/step1' }],
      },
    ],
  };

  const harness = createTrackerHarness({
    cloudPayload: null, // keep local cache normalization output intact
    initialLocalStorage: {
      [`${STORAGE_KEY}_user_${userId}`]: JSON.stringify(rawCachedState),
    },
  });

  try {
    await harness.supabaseSpy.emitAuth({
      id: userId,
      email: 'norm@example.com',
    } as unknown as User);

    const state = harness.store.state();

    // Legacy progress maps preserved byte-for-byte
    assert.deepEqual(state.lessons, { 'js1-1': true, 'cles-1': true });
    assert.deepEqual(state.resources, { 'js1-1-videos-ar-0': true });
    assert.deepEqual(state.exercises, { 'js1-1-exercise-0': true });
    assert.deepEqual(state.checklists, { 'js1-1-check-0': true });
    assert.equal(state.theme, 'dark');
    assert.equal(state.lastStudied?.lessonId, 'js1-1');

    // normalizeCustomResource checks
    const jsCustom = state.customResources['js1-1'];
    assert.equal(jsCustom.length, 1);
    assert.equal(jsCustom[0].name, 'ملخص جافاسكريبت');
    assert.equal(jsCustom[0].language, 'Arabic');
    assert.equal(jsCustom[0].type, 'Articles & Tutorials');

    // customRoadmaps normalization + legacy steps migration
    assert.ok(state.customRoadmaps['js']);
    assert.equal(state.customRoadmaps['js']?.title, 'My JS Notes');
    assert.equal(state.customRoadmaps['js']?.roadmapUrl, '');
    assert.equal(state.customRoadmaps['js']?.levels[0]?.id, 'track-custom-js-lvl-migrated-1');
    assert.equal(
      state.customRoadmaps['js']?.levels[0]?.lessons[0]?.mainResources.en[0]?.url,
      'https://example.com/closures',
    );
    assert.ok(state.customRoadmaps['nodejs-track']);
    assert.equal(
      (state.customRoadmaps as Record<string, unknown>)['invalid/track key!'],
      undefined,
    );
    assert.equal(state.customRoadmaps['ts'], undefined);

    // customTracks + normalizeLessonItem checks
    assert.equal(state.customTracks.length, 2);
    const track1 = state.customTracks[0];
    assert.equal(track1.icon, 'SD');
    const les = track1.levels[0].lessons[0];
    assert.equal(les.difficulty, 'Beginner');
    assert.deepEqual(les.learningOutcomes, ['Understand L4 vs L7']);
    assert.deepEqual(
      les.completionChecklist.map((c) => (typeof c === 'string' ? c : c.text)),
      ['Read article', 'Draw diagram'],
    );
    assert.equal(typeof les.completionChecklist[0], 'object');
    assert.ok(
      typeof les.completionChecklist[0] === 'object' &&
        les.completionChecklist[0].id.startsWith(`${les.id}-chk-leg-`),
    );
    assert.equal(
      typeof les.completionChecklist[0] === 'object' ? les.completionChecklist[0].legacyKey : '',
      `${les.id}-check-0`,
    );
    assert.equal(les.mainResources.ar.length, 1);
    assert.equal(les.mainResources.ar[0].type, 'Articles & Tutorials');
    assert.equal(les.mainResources.en.length, 1);
    assert.equal(les.mainResources.en[0].type, 'Official Documentation');
    assert.equal(les.exercises.length, 2);
    assert.equal(les.exercises[0].url, '');
    assert.equal(les.exercises[0].level, 'Hard');
    assert.equal(les.exercises[1].level, 'Easy');
    assert.equal('id' in les.exercises[0], true);
    assert.ok(String(les.exercises[0].id || '').startsWith(`${les.id}-ex-leg-`));
    assert.equal(les.exercises[0].legacyKey, `${les.id}-exercise-0`);

    // Legacy customTrack steps migration
    const track2 = state.customTracks[1];
    assert.equal(track2.levels.length, 1);
    assert.equal(track2.levels[0].lessons[0].title, 'Step One');
  } finally {
    harness.destroy();
  }
});

test('TrackerStoreService.applyCloudStateSafely merges dirty.progress and dirty.roadmaps, pushes merged state, and clears dirty flags', async () => {
  const userId = 'dirty-user-1';
  const dirtyKey = `${STORAGE_KEY}_dirty_${userId}`;
  const cacheKey = `${STORAGE_KEY}_user_${userId}`;

  const localCached = {
    lessons: { 'js1-2': true },
    resources: { 'js1-2-other-res-local': true },
    exercises: { 'js1-2-exercise-0': true },
    checklists: { 'js1-2-check-0': true },
    customResources: {
      'js1-1': [
        {
          id: 'cr-shared',
          name: 'Duplicate should not duplicate',
          url: 'https://example.com/shared',
          language: 'English',
          type: 'Articles & Tutorials',
          description: '',
        },
        {
          id: 'cr-local-only',
          name: 'Local Custom Link',
          url: 'https://example.com/local',
          language: 'English',
          type: 'Official Documentation',
          description: 'Offline note',
        },
      ],
    },
    customRoadmaps: {
      ts: {
        title: 'Local TS Roadmap',
        description: 'Added offline',
        roadmapUrl: 'https://roadmap.sh/typescript',
        levels: [],
      },
    },
    customTracks: [
      {
        id: 'ctrack-local',
        name: 'Offline Track',
        shortName: 'Offline Track',
        icon: 'OT',
        accentColor: '#2563eb',
        description: 'Offline track',
        roadmapUrl: '',
        levels: [],
        isCustom: true,
      },
    ],
    lastStudied: {
      subjectId: 'js',
      lessonId: 'js1-2',
      kind: 'official',
      updatedAt: '2026-11-25T12:00:00.000Z',
    },
    theme: 'dark',
  };

  const cloudPayload: CloudProgressPayload = {
    lessons: { 'js1-1': true },
    resources: { 'js1-1-main-ar-ar-elzero-js-var': true },
    exercises: { 'js1-1-exercise-0': true },
    checklists: { 'js1-1-check-0': true },
    customResources: {
      'js1-1': [
        {
          id: 'cr-shared',
          name: 'Cloud Shared Link',
          url: 'https://example.com/shared',
          language: 'English',
          type: 'Articles & Tutorials',
          description: '',
        },
      ],
    },
    customRoadmaps: {
      js: {
        title: 'Cloud JS Roadmap',
        description: 'From server',
        roadmapUrl: '',
        levels: [],
      },
    },
    customTracks: [
      {
        id: 'ctrack-cloud',
        name: 'Cloud Track',
        shortName: 'Cloud Track',
        icon: 'CT',
        accentColor: '#10b981',
        description: 'Cloud track',
        roadmapUrl: '',
        levels: [],
        isCustom: true,
      },
    ],
    customRoadmapsLoaded: true,
    lastStudied: {
      subjectId: 'js',
      lessonId: 'js1-1',
      kind: 'official',
      updatedAt: '2026-11-25T11:00:00.000Z',
    },
    theme: 'light',
  };

  const harness = createTrackerHarness({
    cloudPayload,
    initialLocalStorage: {
      [cacheKey]: JSON.stringify(localCached),
      [dirtyKey]: JSON.stringify({ progress: true, roadmaps: true }),
    },
  });

  try {
    await harness.supabaseSpy.emitAuth({
      id: userId,
      email: 'dirty@example.com',
    } as unknown as User);
    // Allow microtasks in void this.pushAllForUser(...).then(...) to resolve
    await new Promise((r) => setTimeout(r, 10));

    const merged = harness.store.state();
    assert.deepEqual(merged.lessons, { 'js1-1': true, 'js1-2': true });
    assert.deepEqual(merged.resources, {
      'js1-1-main-ar-ar-elzero-js-var': true,
      'js1-2-other-res-local': true,
    });
    assert.deepEqual(merged.exercises, { 'js1-1-exercise-0': true, 'js1-2-exercise-0': true });
    assert.deepEqual(merged.checklists, { 'js1-1-check-0': true, 'js1-2-check-0': true });
    assert.equal(merged.theme, 'dark');
    assert.equal(merged.lastStudied?.lessonId, 'js1-2');

    // Deduplicated customResources + merged customTracks + merged customRoadmaps
    assert.deepEqual(
      merged.customResources['js1-1'].map((c) => c.id),
      ['cr-shared', 'cr-local-only'],
    );
    assert.deepEqual(
      merged.customTracks.map((t) => t.id),
      ['ctrack-cloud', 'ctrack-local'],
    );
    assert.ok(merged.customRoadmaps['js']);
    assert.ok(merged.customRoadmaps['ts']);

    // Verified push calls occurred once and dirty flags were cleared
    assert.equal(harness.supabaseSpy.getUpsertProgressCalls().length, 1);
    assert.equal(harness.supabaseSpy.getSyncCustomResourcesCalls().length, 1);
    assert.equal(harness.supabaseSpy.getSyncCustomRoadmapsCalls().length, 1);
    assert.equal(harness.localStorageMock.getItem(dirtyKey), null);
  } finally {
    harness.destroy();
  }
});

test('TrackerStoreService.completedResourcesCount, getLessonStatus, and getMilestoneStatus cover all branches accurately', async () => {
  const harness = createTrackerHarness();
  try {
    const { store, supabaseSpy } = harness;
    const js11 = SUBJECTS[0].levels[0].lessons[0];
    const js12 = SUBJECTS[0].levels[0].lessons[1];
    const js13 = SUBJECTS[0].levels[0].lessons[2];
    const js14 = SUBJECTS[0].levels[0].lessons[3];
    const js15 = SUBJECTS[0].levels[0].lessons[4];
    const js16 = SUBJECTS[0].levels[0].lessons[5];

    const firstMainAr = js11.mainResources.ar[0];
    const firstMainEn = js11.mainResources.en[0];
    const secondMainEn = js11.mainResources.en[1];
    const firstOtherJs12 = getOtherResourceSuggestions(js12, 'js')[0];
    assert.ok(firstOtherJs12, 'Expected at least one other resource suggestion for js1-2');

    const cloudState: CloudProgressPayload = {
      lessons: {},
      resources: {
        // Legacy ID for js1-1 main ar[0] + modern trackId BOTH true -> counted ONCE (deduplicated)
        [`${js11.id}-videos-ar-0`]: true,
        [`${js11.id}-main-ar-${firstMainAr.id}`]: true,
        // Legacy ID ONLY for js1-1 main en[0] & en[1] -> each counted (+2)
        [`${js11.id}-articles-en-0`]: true,
        [`${js11.id}-visual-en-0`]: true,
        // Modern main en[0] explicitly false on js1-2, legacy false -> 0
        [`${js12.id}-main-en-${firstMainEn.id}`]: false,
        // Other resource on js1-2 -> counted (+1) and marks js1-2 in-progress
        [`${js12.id}-other-${firstOtherJs12.id}`]: true,
        // Custom resource on js1-3 -> counted (+1) and marks js1-3 in-progress
        [`${js13.id}-other-custom-res-1`]: true,
        // Orphaned true resource key not tied to any lesson -> still counted (+1)
        'orphan-legacy-res-key': true,
        // Orphaned false key -> NOT counted
        'orphan-false-key': false,
      },
      exercises: {
        [`${js14.id}-exercise-0`]: true,
      },
      checklists: {
        [`${js15.id}-check-0`]: true,
      },
      customResources: {
        [js13.id]: [
          {
            id: 'custom-res-1',
            name: 'My Custom Note',
            url: 'https://example.com/custom',
            language: 'English',
            type: 'Articles & Tutorials',
            description: 'Custom',
          },
        ],
      },
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
    };

    supabaseSpy.fetchCloudProgress = async () => cloudState;
    await supabaseSpy.emitAuth({ id: 'status-user', email: 's@example.com' } as unknown as User);

    // 1 (deduped main ar[0]) + 1 (legacy en[0]) + 1 (legacy en[1]) + 1 (other js1-2) + 1 (custom js1-3) + 1 (orphan true) = 6
    assert.equal(store.completedResourcesCount(), 6);
    assert.equal(store.isResourceChecked(`${js11.id}-main-en-${firstMainEn.id}`, [`${js11.id}-articles-en-0`]), true);
    assert.equal(store.isResourceChecked(`${js11.id}-main-en-${secondMainEn.id}`, [`${js11.id}-visual-en-0`]), true);

    // getLessonStatus across every in-progress trigger + not-started + completed
    assert.equal(store.getLessonStatus(js11), 'in-progress'); // mainResources (legacy + track)
    assert.equal(store.getLessonStatus(js12), 'in-progress'); // otherResources
    assert.equal(store.getLessonStatus(js13), 'in-progress'); // customResources
    assert.equal(store.getLessonStatus(js14), 'in-progress'); // exercises
    assert.equal(store.getLessonStatus(js15), 'in-progress'); // checklists
    assert.equal(store.getLessonStatus(js16), 'not-started');

    // Also verify non-legacy main resource trackId alone marks lesson in-progress
    store.state.update((s) => ({
      ...s,
      resources: { ...s.resources, [`${js16.id}-main-ar-${js16.mainResources.ar[0].id}`]: true },
    }));
    assert.equal(store.getLessonStatus(js16), 'in-progress');

    // Milestone initial states: stage-1 & stage-5 ready, start-dsa & node-ds locked
    assert.equal(store.getMilestoneStatus(MILESTONES[0]).status, 'ready'); // stage-1-foundations
    assert.equal(store.getMilestoneStatus(MILESTONES[1]).status, 'locked'); // start-dsa
    assert.equal(store.getMilestoneStatus(MILESTONES[2]).status, 'locked'); // node-ds
    assert.equal(store.getMilestoneStatus(MILESTONES[3]).status, 'ready'); // stage-5-ps

    // Partial stage-1 progress -> stage-1 'progress', start-dsa still 'locked'
    store.state.update((s) => ({
      ...s,
      lessons: { 'js1-1': true, 'js1-2': true },
    }));
    assert.equal(store.getMilestoneStatus(MILESTONES[0]).status, 'progress');
    assert.equal(store.getMilestoneStatus(MILESTONES[1]).status, 'locked');

    // Complete all of js1 (js1-1..js1-6) -> stage-1 'completed', start-dsa 'ready', node-ds 'locked'
    store.state.update((s) => ({
      ...s,
      lessons: {
        'js1-1': true,
        'js1-2': true,
        'js1-3': true,
        'js1-4': true,
        'js1-5': true,
        'js1-6': true,
      },
    }));
    assert.equal(store.getMilestoneStatus(MILESTONES[0]).status, 'completed');
    assert.equal(store.getMilestoneStatus(MILESTONES[0]).progress, 100);
    assert.equal(store.getMilestoneStatus(MILESTONES[1]).status, 'ready');
    assert.equal(store.getMilestoneStatus(MILESTONES[2]).status, 'locked');

    // Complete js2-1..js2-6 -> start-dsa 'completed', node-ds becomes 'ready'
    store.state.update((s) => ({
      ...s,
      lessons: {
        ...s.lessons,
        'js2-1': true,
        'js2-2': true,
        'js2-3': true,
        'js2-4': true,
        'js2-5': true,
        'js2-6': true,
      },
    }));
    assert.equal(store.getMilestoneStatus(MILESTONES[1]).status, 'completed');
    assert.equal(store.getMilestoneStatus(MILESTONES[2]).status, 'ready');

    // Partial node-ds & stage-5-ps -> 'progress'
    store.state.update((s) => ({
      ...s,
      lessons: { ...s.lessons, 'ds1-1': true, 'ps1-1': true },
    }));
    assert.equal(store.getMilestoneStatus(MILESTONES[2]).status, 'progress');
    assert.equal(store.getMilestoneStatus(MILESTONES[3]).status, 'progress');
  } finally {
    harness.destroy();
  }
});

// ============================================================
// 3. Full 74-lesson curriculum parity tests
// ============================================================

test('CurriculumStoreService and TrackerStoreService match static curriculum functions across all 74 official lessons', () => {
  const harness = createTrackerHarness();
  try {
    const { curriculumStore, store } = harness;
    const allOfficialLessons = SUBJECTS.flatMap((s) =>
      s.levels.flatMap((l) => l.lessons.map((lesson) => ({ subject: s, level: l, lesson }))),
    );
    assert.equal(allOfficialLessons.length, 74);
    assert.equal(curriculumStore.allLessons().length, 74);
    assert.equal(store.allLessons().length, 74);

    for (const { subject, lesson } of allOfficialLessons) {
      const staticSubject = getSubjectOfLesson(lesson.id);
      const storeSubject = curriculumStore.getSubjectOfLesson(lesson.id);
      assert.equal(storeSubject?.id, subject.id, `Subject mismatch for ${lesson.id}`);
      assert.equal(storeSubject?.id, staticSubject?.id, `Parity mismatch for ${lesson.id}`);

      const staticOther = getOtherResourceSuggestions(lesson);
      const storeOther = curriculumStore.getOtherResourceSuggestions(lesson);
      assert.deepEqual(
        storeOther,
        staticOther,
        `OtherResourceSuggestions parity mismatch for ${lesson.id}`,
      );

      // Every official lesson has explicit canonical ChecklistItem & ExerciseItem IDs and legacyKeys
      lesson.completionChecklist.forEach((chk, idx) => {
        assert.equal(typeof chk, 'object');
        assert.ok(typeof chk !== 'string' && chk.id.length > 0 && chk.text.length > 0);
        assert.equal(typeof chk !== 'string' ? chk.legacyKey : '', `${lesson.id}-check-${idx}`);
      });
      lesson.exercises.forEach((ex, idx) => {
        assert.equal('id' in ex, true);
        assert.ok(typeof ex.id === 'string' && ex.id.length > 0);
        assert.equal(ex.legacyKey, `${lesson.id}-exercise-${idx}`);
      });
    }
  } finally {
    harness.destroy();
  }
});

// ============================================================
// 4. Document current partial snapshot behavior in CurriculumStoreService
// ============================================================

test('CurriculumStoreService.applyDynamicCurriculumSnapshot partial-snapshot behavior (subjects supplied without milestones preserves prior milestones)', () => {
  const envInjector = createEnvironmentInjector(
    [CurriculumStoreService],
    createEnvironmentInjector([], { get: () => null } as unknown as EnvironmentInjector),
  );

  try {
    const cs = envInjector.get(CurriculumStoreService);
    const customMilestone: MilestoneItem = {
      ...MILESTONES[0],
      id: 'custom-ms-1',
      title: 'Custom Dynamic Milestone',
    };
    const syntheticTrackA: SubjectItem = {
      ...SUBJECTS[0],
      id: 'track-a',
      name: 'Track A',
    };
    const syntheticTrackB: SubjectItem = {
      ...SUBJECTS[0],
      id: 'track-b',
      name: 'Track B',
    };

    // 1. Supply both subjects and custom milestones
    cs.applyDynamicCurriculumSnapshot({
      subjects: [syntheticTrackA],
      milestones: [customMilestone],
      source: 'database',
    });
    assert.equal(cs.subjects().map((s) => s.id).join(','), 'track-a');
    assert.equal(cs.milestones().map((m) => m.id).join(','), 'custom-ms-1');

    // 2. Document current behavior: calling applyDynamicCurriculumSnapshot with subjects ONLY
    // (omitting milestones) updates subjects to Track B while preserving the previous customMilestone
    // instead of resetting to static MILESTONES.
    cs.applyDynamicCurriculumSnapshot({
      subjects: [syntheticTrackB],
      source: 'database',
    });
    assert.equal(cs.subjects().map((s) => s.id).join(','), 'track-b');
    assert.deepEqual(
      cs.milestones().map((m) => m.id),
      ['custom-ms-1'],
    );
  } finally {
    envInjector.destroy();
  }
});
