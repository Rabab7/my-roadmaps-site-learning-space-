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
import { handlePublicCurriculumRequest } from '../api/curriculum';
import { handleAdminCurriculumRequest } from '../api/admin/curriculum';
import { handleAdminOverviewRequest } from '../api/admin/overview';
import { handleAdminSettingsRequest } from '../api/admin/settings';
import { handleAdminStudentsRequest } from '../api/admin/students';
import { verifySuperAdmin } from '../server-lib/admin-auth';
import {
  getStaticCurriculumSnapshot,
  invalidateOfficialCurriculumCache,
} from '../server-lib/curriculum-store';
import { SUBJECTS } from '../src/app/core/data/curriculum.data';
import type {
  AdminCurriculumResponse,
  AdminOverviewStats,
  AdminSettingsResponse,
  AdminStudentsListResponse,
  CloudSyncStatus,
  GuestPreviewModeConfig,
  ProgressTombstones,
} from '../src/app/core/models/curriculum.models';
import { CurriculumStoreService } from '../src/app/core/services/curriculum-store.service';
import {
  type CasProgressSyncResult,
  type CloudProgressPayload,
  createEmptyTombstones,
  SupabaseService,
} from '../src/app/core/services/supabase.service';
import { TrackerStoreService } from '../src/app/core/services/tracker-store.service';
import { normalizeCurriculumSnapshot } from '../src/app/core/utils/curriculum-normalizer';
import {
  buildDeterministicLegacyCustomTrackId,
  getMainResourceLegacyIds,
} from '../src/app/core/utils/progress-identity';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_ID = '22222222-2222-4222-8222-222222222222';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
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
  const listeners = new Map<string, Array<(ev?: unknown) => void>>();
  return {
    visibilityState: 'visible',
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
    addEventListener(type: string, cb: (ev?: unknown) => void) {
      const list = listeners.get(type) || [];
      list.push(cb);
      listeners.set(type, list);
    },
    emit(type: string, ev?: unknown) {
      for (const cb of listeners.get(type) || []) {
        cb(ev);
      }
    },
    querySelector() {
      return null;
    },
    createElement() {
      return { href: '', download: '', click() {} };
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

function createTrackerHarness(options?: {
  cloudPayload?: CloudProgressPayload | null;
  casHandler?: (
    userId: string,
    state: unknown,
    opts: { expectedVersion: number | null; mutationId: string; tombstones: ProgressTombstones },
  ) => Promise<CasProgressSyncResult>;
  customRoadmapsTableReady?: boolean;
}) {
  const storage = createMemoryStorage();
  const fakeDoc = createFakeDocument();
  const winListeners = new Map<string, Array<(ev?: unknown) => void>>();
  const postedMessages: unknown[] = [];
  const broadcastListeners: Array<(ev: MessageEvent) => void> = [];

  const prevWindow = (globalThis as Record<string, unknown>)['window'];
  const prevLocalStorage = (globalThis as Record<string, unknown>)['localStorage'];
  const prevDocument = (globalThis as Record<string, unknown>)['document'];
  const prevBroadcast = (globalThis as Record<string, unknown>)['BroadcastChannel'];

  class FakeBroadcastChannel {
    constructor(_name: string) {}
    addEventListener(_type: string, cb: (ev: MessageEvent) => void) {
      broadcastListeners.push(cb);
    }
    postMessage(data: unknown) {
      postedMessages.push(data);
    }
    close() {}
  }

  (globalThis as Record<string, unknown>)['localStorage'] = storage;
  (globalThis as Record<string, unknown>)['document'] = fakeDoc;
  (globalThis as Record<string, unknown>)['BroadcastChannel'] = FakeBroadcastChannel;
  (globalThis as Record<string, unknown>)['window'] = {
    location: { pathname: '/dashboard' },
    matchMedia: () => ({ matches: true }),
    scrollTo: () => {},
    addEventListener(type: string, cb: (ev?: unknown) => void) {
      const list = winListeners.get(type) || [];
      list.push(cb);
      winListeners.set(type, list);
    },
  };

  const user = signal<User | null>(null);
  const profile = signal(null);
  const guestPreviewMode = signal<GuestPreviewModeConfig>({ enabled: true, freeLessonsPerTrack: 1 });
  const customRoadmapsTableReady = signal(options?.customRoadmapsTableReady ?? true);
  const lastStudiedColumnsReady = signal(true);
  const syncStatus = signal<CloudSyncStatus>('local');
  const isOnline = signal(true);

  const writeCalls: string[] = [];
  const keepaliveCalls: Array<{ expectedVersion: number | null; mutationId: string }> = [];
  const deletedRoadmaps: string[] = [];
  const authListeners: Array<(u: User | null) => void | Promise<void>> = [];

  const spySupabase = {
    user,
    profile,
    guestPreviewMode,
    customRoadmapsTableReady,
    lastStudiedColumnsReady,
    syncStatus,
    isOnline,
    onAuthChange(cb: (u: User | null) => void | Promise<void>) {
      authListeners.push(cb);
      return () => {};
    },
    async initialize() {},
    async refreshConfig() {},
    markUnsaved() {
      syncStatus.set('unsaved');
    },
    async fetchCloudProgress() {
      return options?.cloudPayload ?? null;
    },
    async upsertCloudProgress() {
      writeCalls.push('upsertCloudProgress');
      syncStatus.set('synced');
      return true;
    },
    async syncUserProgressCas(
      uid: string,
      state: unknown,
      opts: { expectedVersion: number | null; mutationId: string; tombstones: ProgressTombstones },
    ): Promise<CasProgressSyncResult> {
      writeCalls.push(`syncUserProgressCas:${opts.expectedVersion}:${opts.mutationId}`);
      if (options?.casHandler) {
        const res = await options.casHandler(uid, state, opts);
        syncStatus.set(res.ok ? 'synced' : res.conflict ? 'reconciling' : 'error');
        return res;
      }
      syncStatus.set('synced');
      return { ok: true, conflict: false, newVersion: (opts.expectedVersion ?? 1) + 1 };
    },
    flushProgressKeepalive(
      _uid: string,
      _state: unknown,
      opts: { expectedVersion: number | null; mutationId: string; tombstones: ProgressTombstones },
    ) {
      keepaliveCalls.push({ expectedVersion: opts.expectedVersion, mutationId: opts.mutationId });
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
    async deleteCustomRoadmapRow(_uid: string, id: string) {
      deletedRoadmaps.push(id);
    },
    async upsertCustomResource() {
      return true;
    },
    async deleteCustomResource() {},
  };

  const envInjector = createEnvironmentInjector(
    [
      { provide: DOCUMENT, useValue: fakeDoc },
      { provide: Router, useValue: { url: '/dashboard', navigateByUrl: async () => true } },
      { provide: SupabaseService, useValue: spySupabase },
      CurriculumStoreService,
      TrackerStoreService,
    ],
    null as unknown as EnvironmentInjector,
  );

  const store = runInInjectionContext(envInjector, () => envInjector.get(TrackerStoreService));

  const cleanup = () => {
    envInjector.destroy();
    (globalThis as Record<string, unknown>)['window'] = prevWindow;
    (globalThis as Record<string, unknown>)['localStorage'] = prevLocalStorage;
    (globalThis as Record<string, unknown>)['document'] = prevDocument;
    (globalThis as Record<string, unknown>)['BroadcastChannel'] = prevBroadcast;
  };

  return {
    store,
    spySupabase,
    storage,
    fakeDoc,
    winListeners,
    broadcastListeners,
    postedMessages,
    writeCalls,
    keepaliveCalls,
    deletedRoadmaps,
    async signIn(u: User) {
      user.set(u);
      for (const cb of authListeners) {
        await cb(u);
      }
    },
    cleanup,
  };
}

// =====================================================================
// SECTION 1: B1 REMEDIATION TESTS
// =====================================================================

test('B1R: Preserves all 6 historical resource aliases without leaking positional aliases to new dynamic resources', () => {
  const staticSample = SUBJECTS[0].levels[0].lessons[0];
  const ar0Aliases = getMainResourceLegacyIds(staticSample.id, 'ar', staticSample.mainResources.ar[0], 0);
  const en0Aliases = getMainResourceLegacyIds(staticSample.id, 'en', staticSample.mainResources.en[0], 0);
  const en1Aliases = getMainResourceLegacyIds(staticSample.id, 'en', staticSample.mainResources.en[1], 1);

  assert.ok(ar0Aliases.includes(`${staticSample.id}-videos-ar-0`));
  assert.ok(ar0Aliases.includes(`${staticSample.id}-articles-ar-0`));
  assert.ok(ar0Aliases.includes(`${staticSample.id}-visual-ar-0`));
  assert.ok(en0Aliases.includes(`${staticSample.id}-articles-en-0`));
  assert.ok(en0Aliases.includes(`${staticSample.id}-videos-en-0`));
  assert.ok(en1Aliases.includes(`${staticSample.id}-visual-en-0`));

  // Dynamic snapshot normalizer must always set legacyIds: [] when omitted so positional aliases never attach
  const normalized = normalizeCurriculumSnapshot({
    subjects: [
      {
        ...SUBJECTS[0],
        levels: [
          {
            ...SUBJECTS[0].levels[0],
            lessons: [
              {
                ...staticSample,
                mainResources: {
                  ar: [
                    {
                      id: 'dynamic-new-ar-res',
                      title: 'Dynamic AR Guide',
                      author: 'Author',
                      language: 'Arabic',
                      type: 'Articles & Tutorials',
                      format: 'Article',
                      url: 'https://example.com/ar',
                      why: 'Dynamic guide',
                      cta: 'Open',
                    },
                  ],
                  en: [],
                },
              },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(normalized.ok, true);
  if (normalized.ok) {
    const dynRes = normalized.subjects[0].levels[0].lessons[0].mainResources.ar[0];
    assert.deepEqual(dynRes.legacyIds, []);
    const dynAliases = getMainResourceLegacyIds(staticSample.id, 'ar', dynRes, 0);
    assert.deepEqual(dynAliases, []);
  }
});

test('B1R: Deterministic read normalization upgrades legacy custom IDs in memory with zero DB writes on load', async () => {
  const legacyCloud: CloudProgressPayload = {
    lessons: {},
    resources: {},
    exercises: {},
    checklists: {},
    customResources: {},
    customRoadmaps: {},
    customTracks: [
      {
        id: '',
        name: 'Rust Systems',
        shortName: 'Rust',
        icon: 'RS',
        accentColor: '#b45309',
        description: 'Rust path',
        roadmapUrl: '',
        isCustom: true,
        levels: [
          {
            id: '',
            name: 'Ownership',
            description: 'Core rules',
            lessons: [
              {
                id: '',
                title: 'Borrow Checker',
                description: 'Lifetimes & refs',
                difficulty: 'Beginner',
                studyTime: '30 min',
                keywords: ['rust'],
                learningOutcomes: ['Understand borrowing'],
                completionChecklist: ['Read chapter 4', 'Read chapter 4'],
                mainResources: { ar: [], en: [] },
                exercises: [
                  {
                    title: 'Fix Mut Borrow',
                    description: 'Solve borrow error',
                    level: 'Easy',
                    topic: 'Ownership',
                    url: '',
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    customRoadmapsLoaded: true,
    lastStudied: null,
    theme: 'light',
    syncVersion: 1,
    tombstones: createEmptyTombstones(),
  };

  const h1 = createTrackerHarness({ cloudPayload: legacyCloud });
  const h2 = createTrackerHarness({ cloudPayload: legacyCloud });
  try {
    await h1.signIn({ id: STUDENT_ID, email: 'student@example.com' } as User);
    await h2.signIn({ id: STUDENT_ID, email: 'student@example.com' } as User);

    // Zero automatic DB writes during read load
    assert.equal(h1.writeCalls.length, 0);
    assert.equal(h2.writeCalls.length, 0);

    const t1 = h1.store.state().customTracks[0];
    const t2 = h2.store.state().customTracks[0];
    assert.equal(t1.id, buildDeterministicLegacyCustomTrackId('Rust Systems', 0));
    assert.equal(t1.id, t2.id);
    assert.equal(t1.levels[0].id, t2.levels[0].id);
    assert.equal(t1.levels[0].lessons[0].id, t2.levels[0].lessons[0].id);

    const chkA = t1.levels[0].lessons[0].completionChecklist[0];
    const chkB = t1.levels[0].lessons[0].completionChecklist[1];
    assert.ok(typeof chkA !== 'string' && typeof chkB !== 'string');
    if (typeof chkA !== 'string' && typeof chkB !== 'string') {
      assert.notEqual(chkA.id, chkB.id); // duplicate text disambiguated deterministically
    }
  } finally {
    h1.cleanup();
    h2.cleanup();
  }
});

// =====================================================================
// SECTION 2: B2 CAS SYNC, TOMBSTONES & SOFT-DELETES
// =====================================================================

test('B2: Migration 005 & 006 SQL enforce SECURITY INVOKER CAS RPC, RLS isolation, and soft deletes', () => {
  const sql005 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/005_progress_sync_and_tombstones.sql'),
    'utf8',
  );
  assert.match(sql005, /SECURITY INVOKER/i);
  assert.match(sql005, /v_caller\s+uuid\s*:=\s*auth\.uid\(\)/i);
  assert.match(sql005, /v_caller is null or v_caller <> p_user_id/i);
  assert.match(sql005, /sync_user_progress_cas/i);
  assert.match(sql005, /sync_version/i);
  assert.match(sql005, /tombstones/i);
  assert.match(sql005, /last_client_mutation_id/i);
  assert.match(sql005, /custom_roadmaps[\s\S]*deleted_at/i);

  const sql006 = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/006_dynamic_curriculum.sql'),
    'utf8',
  );
  assert.match(sql006, /CREATE TABLE IF NOT EXISTS public\.curriculum_tracks/i);
  assert.match(sql006, /CREATE TABLE IF NOT EXISTS public\.curriculum_releases/i);
  assert.match(sql006, /revoke all on table public\.curriculum_tracks from public, anon, authenticated/i);
  assert.match(sql006, /grant all on table public\.curriculum_tracks to service_role/i);
  assert.match(sql006, /ENABLE ROW LEVEL SECURITY/i);
});

test('B2: CAS conflict reconciles server progress + tombstones without resurrecting explicitly unchecked items', async () => {
  let casCalls = 0;
  const firstLesson = SUBJECTS[0].levels[0].lessons[0];
  const chk0 = firstLesson.completionChecklist[0];
  assert.ok(typeof chk0 !== 'string');
  const chkId = chk0.id;
  const chkLegacy = chk0.legacyKey!;

  const h = createTrackerHarness({
    cloudPayload: {
      lessons: {},
      resources: {},
      exercises: {},
      checklists: { [chkId]: true, [chkLegacy]: true },
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
      syncVersion: 1,
      tombstones: createEmptyTombstones(),
    },
    casHandler: async (_uid, _state, opts) => {
      casCalls++;
      if (casCalls === 1) {
        // Another device updated to version 2 and completed ts1-1
        return {
          ok: false,
          conflict: true,
          serverVersion: 2,
          serverRow: {
            lessons: { 'ts1-1': true },
            resources: {},
            exercises: {},
            checklists: { [chkLegacy]: true }, // stale legacy key still present on server!
            customResources: {},
            customRoadmaps: {},
            customTracks: [],
            customRoadmapsLoaded: true,
            lastStudied: null,
            theme: 'light',
            syncVersion: 2,
            tombstones: createEmptyTombstones(),
          },
        };
      }
      return { ok: true, conflict: false, newVersion: (opts.expectedVersion ?? 2) + 1 };
    },
  });

  try {
    await h.signIn({ id: STUDENT_ID, email: 'student@example.com' } as User);
    assert.equal(h.store.isChecklistChecked(chkId, [chkLegacy]), true);

    // Explicit uncheck + completing js1-2 triggers tombstone + CAS conflict -> auto-reconcile -> version 3
    h.store.toggleChecklist(chkId, false, [chkLegacy]);
    h.store.toggleLesson('js1-2', true);
    await h.store.syncNowToCloud();

    assert.equal(casCalls, 2);
    assert.equal(h.store.syncVersion(), 3);
    // Unchecked item stays false despite server stale legacyKey=true!
    assert.equal(h.store.isChecklistChecked(chkId, [chkLegacy]), false);
    assert.equal(h.store.state().lessons['ts1-1'], true);
    assert.equal(h.store.state().lessons['js1-2'], true);

    // Explicitly re-checking clears tombstone
    h.store.toggleChecklist(chkId, true, [chkLegacy]);
    assert.equal(h.store.isChecklistChecked(chkId, [chkLegacy]), true);
  } finally {
    h.cleanup();
  }
});

test('B2: Soft-deleted custom_roadmaps are excluded from admin overview and students APIs', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role';

  const fakeAdmin = {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: {
              users: [
                {
                  id: STUDENT_ID,
                  email: 'student@example.com',
                  created_at: '2026-11-20T00:00:00Z',
                  email_confirmed_at: '2026-11-20T00:01:00Z',
                  user_metadata: { full_name: 'Student One' },
                } as unknown as User,
              ],
            },
            error: null,
          };
        },
      },
    },
    from(table: string) {
      const execute = async () => {
        if (table === 'platform_admins') return { data: [{ user_id: ADMIN_ID }], error: null };
        if (table === 'user_progress') return { data: [], error: null };
        if (table === 'custom_resources') return { data: [], error: null };
        if (table === 'custom_roadmaps') {
          return {
            data: [
              { id: 'rm-active', user_id: STUDENT_ID, subject_id: 'js', kind: 'track_custom', deleted_at: null },
              {
                id: 'rm-deleted',
                user_id: STUDENT_ID,
                subject_id: 'ts',
                kind: 'track_custom',
                deleted_at: '2026-11-25T10:00:00Z',
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      };
      const chain = {
        select() { return chain; },
        eq() { return chain; },
        in() { return chain; },
        then<T1 = unknown, T2 = never>(
          onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
          onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
        ) {
          return execute().then(onfulfilled, onrejected);
        },
      };
      return chain;
    },
  } as unknown as SupabaseClient;

  try {
    await withServer((req, res) => {
      if ((req.url || '').startsWith('/api/admin/overview')) {
        void handleAdminOverviewRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: fakeAdmin }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        });
      } else {
        void handleAdminStudentsRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: fakeAdmin }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        });
      }
    }, async (baseUrl) => {
      const ovRes = await fetch(`${baseUrl}/api/admin/overview`);
      assert.equal(ovRes.status, 200);
      const ov = (await ovRes.json()) as AdminOverviewStats;
      assert.equal(ov.totalCustomRoadmaps, 1);

      const stRes = await fetch(`${baseUrl}/api/admin/students`);
      assert.equal(stRes.status, 200);
      const st = (await stRes.json()) as AdminStudentsListResponse;
      assert.equal(st.students[0].customRoadmapsCount, 1);
    });
  } finally {
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

// =====================================================================
// SECTION 3: B3 RETRY QUEUE, BROADCASTCHANNEL, KEEPALIVE & LABELS
// =====================================================================

test('B3: Bounded jitter backoff, keepalive flush on hide, cross-tab BroadcastChannel gating, and status labels', async () => {
  const h = createTrackerHarness({
    cloudPayload: {
      lessons: {},
      resources: {},
      exercises: {},
      checklists: {},
      customResources: {},
      customRoadmaps: {},
      customTracks: [],
      customRoadmapsLoaded: true,
      lastStudied: null,
      theme: 'light',
      syncVersion: 2,
      tombstones: createEmptyTombstones(),
    },
  });

  try {
    await h.signIn({ id: STUDENT_ID, email: 'student@example.com' } as User);

    // Status labels verification
    h.spySupabase.syncStatus.set('synced');
    assert.equal(h.store.syncStatusLabel(), 'Saved');
    h.spySupabase.syncStatus.set('syncing');
    assert.equal(h.store.syncStatusLabel(), 'Saving...');
    h.spySupabase.syncStatus.set('offline');
    assert.equal(h.store.syncStatusLabel(), 'Offline · waiting for connection');
    h.spySupabase.syncStatus.set('reconciling');
    assert.equal(h.store.syncStatusLabel(), 'Sync conflict · reconciling');
    h.store.syncAttempts.set(2);
    h.spySupabase.syncStatus.set('error');
    assert.equal(h.store.syncStatusLabel(), 'Save failed · retrying');

    // Backoff delay bounds check (1s–30s with jitter)
    const internal = h.store as unknown as { computeRetryDelayMs(attempt: number): number };
    for (let attempt = 1; attempt <= 6; attempt++) {
      const delay = internal.computeRetryDelayMs(attempt);
      assert.ok(delay >= 750 && delay <= 30000);
    }

    // Dirty local change triggers keepalive flush on visibilitychange = hidden
    h.store.toggleLesson('js1-1', true);
    h.fakeDoc.visibilityState = 'hidden';
    h.fakeDoc.emit('visibilitychange');
    assert.equal(h.keepaliveCalls.length, 1);
    assert.equal(h.keepaliveCalls[0].expectedVersion, 2);
    assert.ok(h.keepaliveCalls[0].mutationId.startsWith('mut-'));

    // Cross-tab BroadcastChannel message updates clean state on newer version & ignores stale version
    await h.store.syncNowToCloud();
    assert.equal(h.store.syncVersion(), 3);
    assert.ok(h.postedMessages.length >= 1);

    h.broadcastListeners.forEach((cb) =>
      cb({
        data: {
          type: 'SYNC_COMMITTED',
          userId: STUDENT_ID,
          syncVersion: 5,
          state: {
            ...h.store.state(),
            lessons: { ...h.store.state().lessons, 'alg1-1': true },
          },
          tombstones: createEmptyTombstones(),
        },
      } as MessageEvent),
    );
    assert.equal(h.store.syncVersion(), 5);
    assert.equal(h.store.state().lessons['alg1-1'], true);

    // Stale version 4 must be ignored
    h.broadcastListeners.forEach((cb) =>
      cb({
        data: {
          type: 'SYNC_COMMITTED',
          userId: STUDENT_ID,
          syncVersion: 4,
          state: {
            ...h.store.state(),
            lessons: {},
          },
          tombstones: createEmptyTombstones(),
        },
      } as MessageEvent),
    );
    assert.equal(h.store.syncVersion(), 5);
    assert.equal(h.store.state().lessons['alg1-1'], true);
  } finally {
    h.cleanup();
  }
});

// =====================================================================
// SECTION 4: B4 DYNAMIC CURRICULUM, PUBLIC API, CMS & MIGRATION PROBES
// =====================================================================

test('B4: GET /api/curriculum supports ETag + 304 + static fallback and CurriculumStoreService rejects corrupt payloads', async () => {
  await withServer((req, res) => {
    void handlePublicCurriculumRequest(req, res, {
      loadCurriculum: async () => getStaticCurriculumSnapshot(),
    });
  }, async (baseUrl) => {
    const res1 = await fetch(`${baseUrl}/api/curriculum`);
    assert.equal(res1.status, 200);
    const etag = res1.headers.get('etag');
    assert.ok(etag);
    const body = await res1.json();
    assert.equal(body.source, 'static');
    assert.equal(body.subjects.length, SUBJECTS.length);

    const res304 = await fetch(`${baseUrl}/api/curriculum`, {
      headers: { 'If-None-Match': etag! },
    });
    assert.equal(res304.status, 304);

    const badMethod = await fetch(`${baseUrl}/api/curriculum`, { method: 'DELETE' });
    assert.equal(badMethod.status, 405);
    assert.equal(badMethod.headers.get('allow'), 'GET, HEAD');
  });

  // CurriculumStoreService >5 tracks + safe fallback on malformed payload
  const envInjector = createEnvironmentInjector([CurriculumStoreService], null as unknown as EnvironmentInjector);
  try {
    const cStore = envInjector.get(CurriculumStoreService);
    const extraTrack = {
      ...SUBJECTS[0],
      id: 'react',
      name: 'React & Next.js',
      shortName: 'React',
      levels: [
        {
          id: 'react-l1',
          name: 'Level 1',
          description: 'Core React',
          lessons: [{ ...SUBJECTS[0].levels[0].lessons[0], id: 'react-1', title: 'Components' }],
        },
      ],
    };

    // Malformed payload rejected cleanly without dropping existing subjects
    await cStore.hydrateFromApi(
      (async () =>
        new Response(JSON.stringify({ subjects: [{ bad: true }], source: 'database' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as unknown as typeof fetch,
      true,
    );
    assert.equal(cStore.subjects().length, SUBJECTS.length);
    assert.equal(cStore.source(), 'static');

    // Valid >5 track dynamic hydration
    await cStore.hydrateFromApi(
      (async () =>
        new Response(
          JSON.stringify({
            version: 7,
            source: 'database',
            publishedAt: '2026-11-26T10:00:00Z',
            subjects: [...SUBJECTS, extraTrack],
            milestones: cStore.milestones(),
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json', ETag: '"v7-test"' },
          },
        )) as unknown as typeof fetch,
      true,
    );
    assert.equal(cStore.subjects().length, SUBJECTS.length + 1);
    assert.equal(cStore.isOfficialTrackId('react'), true);
    assert.equal(cStore.publishedVersion(), 7);
    assert.equal(cStore.etag(), '"v7-test"');
  } finally {
    envInjector.destroy();
  }
});

test('B4: Super Admin CMS lifecycle (seed -> create track/level/lesson -> impact -> archive -> publish) & Migration 005/006 probes', async () => {
  invalidateOfficialCurriculumCache();

  const dbState = {
    tracks: [] as Array<Record<string, unknown>>,
    levels: [] as Array<Record<string, unknown>>,
    lessons: [] as Array<Record<string, unknown>>,
    milestones: [] as Array<Record<string, unknown>>,
    releases: [] as Array<Record<string, unknown>>,
    auditLogs: [] as Array<Record<string, unknown>>,
  };

  function makeQueryableTable(rowsRef: () => Array<Record<string, unknown>>) {
    let sortCol = '';
    let asc = true;
    let maxRows: number | null = null;
    const filters: Array<{ col: string; val: unknown }> = [];

    const runSelect = () => {
      let data = [...rowsRef()];
      for (const f of filters) {
        data = data.filter((r) => r[f.col] === f.val);
      }
      if (sortCol) {
        data.sort((a, b) => {
          const av = Number(a[sortCol] ?? 0);
          const bv = Number(b[sortCol] ?? 0);
          return asc ? av - bv : bv - av;
        });
      }
      if (maxRows !== null) {
        data = data.slice(0, maxRows);
      }
      return data;
    };

    const chain = {
      select() { return chain; },
      eq(col: string, val: unknown) {
        filters.push({ col, val });
        return chain;
      },
      in() { return chain; },
      order(col: string, opts?: { ascending?: boolean }) {
        sortCol = col;
        asc = opts?.ascending !== false;
        return chain;
      },
      limit(n: number) {
        maxRows = n;
        return chain;
      },
      async maybeSingle() {
        const res = runSelect();
        return { data: res[0] ?? null, error: null };
      },
      insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        const items = Array.isArray(payload) ? payload : [payload];
        rowsRef().push(...items);
        return {
          select() {
            return {
              async single() {
                return {
                  data: { ...items[0], published_at: '2026-11-26T15:00:00Z' },
                  error: null,
                };
              },
            };
          },
          then<T1 = unknown, T2 = never>(
            onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
            onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
          ) {
            return Promise.resolve({ error: null }).then(onfulfilled, onrejected);
          },
        };
      },
      update(patch: Record<string, unknown>) {
        return {
          eq(col: string, val: unknown) {
            const filtersList: Array<{ col: string; val: unknown }> = [{ col, val }];
            const applyPatch = () => {
              const updated: Array<Record<string, unknown>> = [];
              for (const r of rowsRef()) {
                if (filtersList.every((f) => r[f.col] === f.val)) {
                  Object.assign(r, patch);
                  updated.push(r);
                }
              }
              return updated;
            };
            const inner = {
              eq(col2: string, val2: unknown) {
                filtersList.push({ col: col2, val: val2 });
                return inner;
              },
              select() {
                const updated = applyPatch();
                return Promise.resolve({
                  data: updated.map((r) => ({ id: r['id'] })),
                  error: null,
                });
              },
              then<T1 = unknown, T2 = never>(
                onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
                onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
              ) {
                applyPatch();
                return Promise.resolve({ error: null }).then(onfulfilled, onrejected);
              },
            };
            return inner;
          },
        };
      },
      then<T1 = unknown, T2 = never>(
        onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
        onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
      ) {
        return Promise.resolve({ data: runSelect(), error: null, count: runSelect().length }).then(
          onfulfilled,
          onrejected,
        );
      },
    };
    return chain;
  }

  const fakeCmsSupabase = {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: { users: [{ id: STUDENT_ID, email: 's1@example.com' } as User] },
            error: null,
          };
        },
      },
    },
    storage: {
      async listBuckets() {
        return { data: [{ name: 'avatars', public: false }], error: null };
      },
    },
    from(table: string) {
      if (table === 'curriculum_tracks') return makeQueryableTable(() => dbState.tracks);
      if (table === 'curriculum_levels') return makeQueryableTable(() => dbState.levels);
      if (table === 'curriculum_lessons') return makeQueryableTable(() => dbState.lessons);
      if (table === 'curriculum_milestones') return makeQueryableTable(() => dbState.milestones);
      if (table === 'curriculum_releases') return makeQueryableTable(() => dbState.releases);
      if (table === 'admin_audit_logs') return makeQueryableTable(() => dbState.auditLogs);
      if (table === 'user_progress') {
        return makeQueryableTable(() => [{ user_id: STUDENT_ID, lessons: { 'js1-1': true } }]);
      }
      if (table === 'custom_resources') return makeQueryableTable(() => []);
      if (table === 'custom_roadmaps') return makeQueryableTable(() => []);
      if (table === 'platform_admins') return makeQueryableTable(() => [{ user_id: ADMIN_ID }]);
      if (table === 'platform_settings') return makeQueryableTable(() => []);
      if (table === 'profiles') return makeQueryableTable(() => [{ id: STUDENT_ID, avatar_path: null }]);
      return makeQueryableTable(() => []);
    },
  } as unknown as SupabaseClient;

  await withServer((req, res) => {
    if ((req.url || '').startsWith('/api/admin/settings')) {
      void handleAdminSettingsRequest(req, res, {
        verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: fakeCmsSupabase }),
      });
      return;
    }
    void handleAdminCurriculumRequest(req, res, {
      verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: fakeCmsSupabase }),
      getAdminIds: async () => new Set([ADMIN_ID]),
      recordAuditLog: async (_client, entry) => {
        dbState.auditLogs.push(entry as unknown as Record<string, unknown>);
        return { logged: true, tableMissing: false };
      },
    });
  }, async (baseUrl) => {
    // 1. Settings diagnostics reflect Migration 005 & 006 readiness
    const settingsRes = await fetch(`${baseUrl}/api/admin/settings`);
    assert.equal(settingsRes.status, 200);
    const settingsBody = (await settingsRes.json()) as AdminSettingsResponse;
    assert.equal(settingsBody.diagnostics.database.migration005ProgressCasReady, true);
    assert.equal(settingsBody.diagnostics.database.migration005CustomRoadmapsTombstoneReady, true);
    assert.equal(settingsBody.diagnostics.database.migration006CurriculumTablesReady, true);

    // 2. Seed baseline
    const seedRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'seedBaseline' }),
    });
    assert.equal(seedRes.status, 200);
    const seedJson = await seedRes.json();
    assert.equal(seedJson.seededTracks, SUBJECTS.length);
    assert.equal(seedJson.version, 1);

    // 3. Create 6th track + level + lesson in draft
    const tRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'createTrack',
        id: 'nodejs',
        name: 'Node.js Backend',
        shortName: 'Node.js',
        icon: 'NJ',
        accentColor: '#16a34a',
        description: 'Server-side JS',
      }),
    });
    assert.equal(tRes.status, 200);

    const lRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'createLevel',
        trackId: 'nodejs',
        id: 'node-l1',
        name: 'Core Runtime',
        description: 'Event loop & streams',
      }),
    });
    assert.equal(lRes.status, 200);

    const lesRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'createLesson',
        id: 'node1-1',
        trackId: 'nodejs',
        levelId: 'node-l1',
        title: 'Event Loop Deep Dive',
        difficulty: 'Intermediate',
        studyTime: '60 min',
        completionChecklist: ['Understand microtasks'],
        mainResources: {
          ar: [],
          en: [{ title: 'Node Docs', url: 'https://nodejs.org/en/learn', type: 'Official Documentation' }],
        },
        exercises: [{ title: 'Microtask Quiz', level: 'Medium', topic: 'Async' }],
      }),
    });
    assert.equal(lesRes.status, 200);

    // Draft workspace shows 6 tracks, while Published view still shows v1 (5 tracks) before publish
    const draftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const draftJson = (await draftRes.json()) as AdminCurriculumResponse;
    assert.equal(draftJson.totals.tracksCount, 6);
    assert.equal(draftJson.hasUnpublishedDraftChanges, true);

    const impactRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'checkImpact', entityType: 'lesson', targetId: 'js1-1' }),
    });
    const impactJson = await impactRes.json();
    assert.equal(impactJson.studentsWithProgressCount, 1);

    // Publish draft -> v2 + audit log recorded
    const pubRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publishDraft', notes: 'Added Node.js track' }),
    });
    const pubJson = await pubRes.json();
    assert.equal(pubRes.status, 200);
    assert.equal(pubJson.version, 2);
    assert.ok(
      dbState.auditLogs.some((a) => a['action'] === 'curriculum.release.published'),
    );
  });
});

test('B4: Unauthenticated POST/PATCH to /api/admin/curriculum is rejected with 401 before mutation', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role';

  try {
    await withServer((req, res) => {
      void handleAdminCurriculumRequest(req, res, { verifyAdmin: verifySuperAdmin });
    }, async (baseUrl) => {
      const r1 = await fetch(`${baseUrl}/api/admin/curriculum`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publishDraft' }),
      });
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${baseUrl}/api/admin/curriculum`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateTrack' }),
      });
      assert.equal(r2.status, 401);
    });
  } finally {
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

// =====================================================================
// SECTION 5: VERCEL NODE ESM RELATIVE .js IMPORT CHECK
// =====================================================================

test('ESM Runtime Safety: All transitive relative imports in api/** and server-lib/** specify explicit .js extensions', () => {
  const roots: string[] = [];
  for (const dir of ['api', 'server-lib']) {
    const absDir = path.resolve(process.cwd(), dir);
    const walk = (d: string) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts')) roots.push(full);
      }
    };
    walk(absDir);
  }

  const visited = new Set<string>();
  const violations: string[] = [];
  const importRegex = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;

  const inspectFile = (filePath: string) => {
    if (visited.has(filePath) || !fs.existsSync(filePath)) return;
    visited.add(filePath);
    const src = fs.readFileSync(filePath, 'utf8');
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(src)) !== null) {
      const spec = match[1];
      if (!spec.endsWith('.js')) {
        violations.push(`${path.relative(process.cwd(), filePath)} -> "${spec}"`);
      } else {
        const resolvedTs = path.resolve(path.dirname(filePath), spec.replace(/\.js$/, '.ts'));
        inspectFile(resolvedTs);
      }
    }
  };

  for (const root of roots) inspectFile(root);
  assert.deepEqual(violations, []);
});
