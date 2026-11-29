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
  DestroyRef,
  EnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { of } from 'rxjs';
import { handlePublicCurriculumRequest } from '../api/curriculum';
import { handleAdminCurriculumRequest } from '../api/admin/curriculum';
import { handleAdminOverviewRequest } from '../api/admin/overview';
import { handleAdminStudentsRequest } from '../api/admin/students';
import { invalidateOfficialCurriculumCache } from '../server-lib/curriculum-store';
import { getOtherResourceSuggestions, MILESTONES, SUBJECTS } from '../src/app/core/data/curriculum.data';
import type {
  AdminCurriculumResponse,
  MilestoneItem,
  SubjectItem,
} from '../src/app/core/models/curriculum.models';
import { AdminApiError, AdminApiService } from '../src/app/core/services/admin-api.service';
import { CurriculumStoreService } from '../src/app/core/services/curriculum-store.service';
import { SupabaseService } from '../src/app/core/services/supabase.service';
import { TrackerStoreService } from '../src/app/core/services/tracker-store.service';
import {
  AdminDashboardComponent,
  buildCompleteSiblingReorder,
} from '../src/app/features/admin/admin-dashboard.component';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_ID = '22222222-2222-4222-8222-222222222222';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  } as Storage;
}

function createFakeDocument() {
  const classes = new Set<string>();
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
    addEventListener() {},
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
  const addr = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
}

interface MockDbOptions {
  failUpdateOnTable?: { table: string; id: string; error?: { code?: string; message?: string } };
  failInsertOnTable?: { table: string; error?: { code?: string; message?: string } };
  progressRows?: Array<Record<string, unknown>>;
}

function createCmsDb(options: MockDbOptions = {}) {
  const state = {
    tracks: [] as Array<Record<string, unknown>>,
    levels: [] as Array<Record<string, unknown>>,
    lessons: [] as Array<Record<string, unknown>>,
    milestones: [] as Array<Record<string, unknown>>,
    releases: [] as Array<Record<string, unknown>>,
    auditLogs: [] as Array<Record<string, unknown>>,
    progress: options.progressRows ?? [{ user_id: STUDENT_ID, lessons: { 'html1-1': true } }],
  };

  function makeTable(tableName: string, rowsRef: () => Array<Record<string, unknown>>) {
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
      if (maxRows !== null) data = data.slice(0, maxRows);
      return data;
    };

    const chain = {
      select() {
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push({ col, val });
        return chain;
      },
      in() {
        return chain;
      },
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
        const injectedErr =
          options.failInsertOnTable?.table === tableName
            ? options.failInsertOnTable.error ?? { code: 'XX000', message: 'Simulated insert error' }
            : null;
        if (!injectedErr) {
          rowsRef().push(...items.map((item) => ({ ...item })));
        }
        return {
          select() {
            return {
              async single() {
                if (injectedErr) return { data: null, error: injectedErr };
                return {
                  data: { ...items[0], published_at: '2026-11-27T10:00:00Z' },
                  error: null,
                };
              },
            };
          },
          then<T1 = unknown, T2 = never>(
            onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
            onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
          ) {
            return Promise.resolve({ error: injectedErr }).then(onfulfilled, onrejected);
          },
        };
      },
      update(patch: Record<string, unknown>) {
        return {
          eq(col: string, val: unknown) {
            const filtersList: Array<{ col: string; val: unknown }> = [{ col, val }];
            const applyPatch = () => {
              const targetId = filtersList.find((f) => f.col === 'id')?.val;
              if (
                options.failUpdateOnTable &&
                options.failUpdateOnTable.table === tableName &&
                options.failUpdateOnTable.id === targetId
              ) {
                return {
                  updated: [] as Array<Record<string, unknown>>,
                  error:
                    options.failUpdateOnTable.error ??
                    { code: '42501', message: 'Simulated update failure' },
                };
              }
              const updated: Array<Record<string, unknown>> = [];
              for (const r of rowsRef()) {
                if (filtersList.every((f) => r[f.col] === f.val)) {
                  Object.assign(r, patch);
                  updated.push(r);
                }
              }
              return { updated, error: null };
            };
            const inner = {
              eq(col2: string, val2: unknown) {
                filtersList.push({ col: col2, val: val2 });
                return inner;
              },
              select() {
                const { updated, error } = applyPatch();
                if (error) return Promise.resolve({ data: null, error });
                return Promise.resolve({
                  data: updated.map((r) => ({ id: r['id'] })),
                  error: null,
                });
              },
              then<T1 = unknown, T2 = never>(
                onfulfilled?: ((v: unknown) => T1 | PromiseLike<T1>) | null,
                onrejected?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
              ) {
                const { error } = applyPatch();
                return Promise.resolve({ error }).then(onfulfilled, onrejected);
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

  const supabaseAdmin = {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: { users: [{ id: STUDENT_ID, email: 'student@example.com', created_at: '2026-11-01T00:00:00Z' } as User] },
            error: null,
          };
        },
        async getUserById(id: string) {
          return {
            data: {
              user:
                id === STUDENT_ID
                  ? ({ id: STUDENT_ID, email: 'student@example.com', created_at: '2026-11-01T00:00:00Z' } as User)
                  : null,
            },
            error: id === STUDENT_ID ? null : { message: 'Not found' },
          };
        },
      },
    },
    from(table: string) {
      if (table === 'curriculum_tracks') return makeTable(table, () => state.tracks);
      if (table === 'curriculum_levels') return makeTable(table, () => state.levels);
      if (table === 'curriculum_lessons') return makeTable(table, () => state.lessons);
      if (table === 'curriculum_milestones') return makeTable(table, () => state.milestones);
      if (table === 'curriculum_releases') return makeTable(table, () => state.releases);
      if (table === 'admin_audit_logs') return makeTable(table, () => state.auditLogs);
      if (table === 'user_progress') return makeTable(table, () => state.progress);
      if (table === 'platform_admins') return makeTable(table, () => [{ user_id: ADMIN_ID }]);
      if (table === 'profiles') return makeTable(table, () => [{ id: STUDENT_ID, email: 'student@example.com' }]);
      return makeTable(table, () => []);
    },
  } as unknown as SupabaseClient;

  return { state, supabaseAdmin };
}

async function postCms(baseUrl: string, body: Record<string, unknown>, method: 'POST' | 'PATCH' = 'POST') {
  const res = await fetch(`${baseUrl}/api/admin/curriculum`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, json };
}

function runCmsServer(
  db: ReturnType<typeof createCmsDb>,
  fn: (baseUrl: string) => Promise<void>,
) {
  return withServer(
    (req, res) => {
      void handleAdminCurriculumRequest(req, res, {
        verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.supabaseAdmin }),
        getAdminIds: async () => new Set([ADMIN_ID]),
        recordAuditLog: async (_c, entry) => {
          db.state.auditLogs.push(entry as unknown as Record<string, unknown>);
          return { logged: true, tableMissing: false };
        },
      });
    },
    fn,
  );
}

// =====================================================================
// PRIORITY 3 TEST 1 & 2: REORDER OPERATIONS (BACKEND & FRONTEND)
// =====================================================================

test('CMS Remediation A: All 4 reorder operations preserve archived siblings, reject invalid IDs, and rollback without audit on failure', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    db.state.auditLogs.length = 0;

    // Archive TS track, then reorder only visible tracks (missing ts) -> ts appended at end without sort_order collision
    await postCms(baseUrl, { action: 'archiveTrack', trackId: 'ts' }, 'PATCH');
    const visibleTracks = ['alg', 'js', 'ds', 'ps'];
    const reorderTracksRes = await postCms(
      baseUrl,
      { action: 'reorderTracks', orderedIds: visibleTracks },
      'PATCH',
    );
    assert.equal(reorderTracksRes.status, 200);
    assert.deepEqual(reorderTracksRes.json['orderedIds'], ['alg', 'js', 'ds', 'ps', 'ts']);
    const tsTrack = db.state.tracks.find((t) => t['id'] === 'ts');
    assert.equal(tsTrack?.['sort_order'], 4);

    // Reorder levels within JS track
    const jsLevels = db.state.levels
      .filter((l) => l['track_id'] === 'js')
      .map((l) => String(l['id']));
    assert.ok(jsLevels.length >= 2);
    const reversedLevels = [...jsLevels].reverse();
    const reorderLevelsRes = await postCms(
      baseUrl,
      { action: 'reorderLevels', trackId: 'js', orderedIds: reversedLevels },
      'PATCH',
    );
    assert.equal(reorderLevelsRes.status, 200);
    assert.equal(
      db.state.levels.find((l) => l['id'] === reversedLevels[0])?.['sort_order'],
      0,
    );

    // Reject level ID belonging to another track (400)
    const tsLevelId = String(db.state.levels.find((l) => l['track_id'] === 'ts')?.['id'] || '');
    assert.ok(tsLevelId);
    const badLevelReorder = await postCms(
      baseUrl,
      { action: 'reorderLevels', trackId: 'js', orderedIds: [tsLevelId] },
      'PATCH',
    );
    assert.equal(badLevelReorder.status, 400);

    // Reorder lessons within first JS level (including duplicate check)
    const firstLevelId = jsLevels[0];
    const lvlLessons = db.state.lessons
      .filter((l) => l['level_id'] === firstLevelId)
      .map((l) => String(l['id']));
    assert.ok(lvlLessons.length >= 2);
    const dupLessonRes = await postCms(
      baseUrl,
      { action: 'reorderLessons', levelId: firstLevelId, orderedIds: [lvlLessons[0], lvlLessons[0]] },
      'PATCH',
    );
    assert.equal(dupLessonRes.status, 400);

    const reversedLessons = [...lvlLessons].reverse();
    const reorderLessonsRes = await postCms(
      baseUrl,
      { action: 'reorderLessons', levelId: firstLevelId, orderedIds: reversedLessons },
      'PATCH',
    );
    assert.equal(reorderLessonsRes.status, 200);

    // Reorder milestones with archived milestone omitted
    const firstMs = String(db.state.milestones[0]['id']);
    await postCms(baseUrl, { action: 'archiveMilestone', milestoneId: firstMs }, 'PATCH');
    const activeMsIds = db.state.milestones
      .filter((m) => !m['is_archived'])
      .map((m) => String(m['id']));
    const swappedMs = [activeMsIds[1], activeMsIds[0], ...activeMsIds.slice(2)];
    const reorderMsRes = await postCms(
      baseUrl,
      { action: 'reorderMilestones', orderedIds: swappedMs },
      'PATCH',
    );
    assert.equal(reorderMsRes.status, 200);
    assert.deepEqual(reorderMsRes.json['orderedIds'], [...swappedMs, firstMs]);
  });

  // Now simulate DB update failure mid-reorder -> explicit 500, best-effort rollback, ZERO audit log
  const failingDb = createCmsDb({
    failUpdateOnTable: { table: 'curriculum_tracks', id: 'ts' },
  });
  await runCmsServer(failingDb, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    failingDb.state.auditLogs.length = 0;
    const origJsOrder = failingDb.state.tracks.find((t) => t['id'] === 'js')?.['sort_order'];
    const failRes = await postCms(
      baseUrl,
      { action: 'reorderTracks', orderedIds: ['js', 'ts', 'ds', 'alg', 'ps'] },
      'PATCH',
    );
    assert.equal(failRes.status, 500);
    assert.equal(
      failingDb.state.tracks.find((t) => t['id'] === 'js')?.['sort_order'],
      origJsOrder,
      'Rollback should restore earlier rows to original sort_order',
    );
    assert.equal(
      failingDb.state.auditLogs.length,
      0,
      'Failed reorder must never write an audit log entry',
    );
  });
});

test('CMS Remediation A (UI): buildCompleteSiblingReorder & AdminDashboardComponent submit complete sibling arrays preserving archived items', async () => {
  const reordered = buildCompleteSiblingReorder(
    ['html', 'css', 'js', 'ts', 'ps'],
    ['html', 'js', 'ts', 'ps'], // css hidden/archived
    0,
    1,
  );
  assert.deepEqual(reordered, ['js', 'css', 'html', 'ts', 'ps']);

  const mutateCalls: Array<{ action: string; payload: Record<string, unknown> }> = [];
  const fakeAdminApi = {
    async fetchOverview() {
      return {};
    },
    async fetchCurriculum() {
      return mockResponse;
    },
    async mutateCurriculum(action: string, payload: Record<string, unknown>) {
      mutateCalls.push({ action, payload });
      return { ok: true };
    },
  } as unknown as AdminApiService;

  const mockResponse: AdminCurriculumResponse = {
    generatedAt: '2026-11-27T00:00:00Z',
    totalStudents: 1,
    studentsWithProgressCount: 1,
    draftMode: 'draft',
    seeded: true,
    baselineReady: true,
    migrationsReady: { curriculumTablesReady: true, progressCasReady: true },
    archivedCounts: { tracks: 1, levels: 1, lessons: 1, milestones: 1 },
    milestones: [
      { id: 'ms-1', stage: 'S1', title: 'M1', target: 'html', required: [], recommended: [], description: '', prerequisites: [], skills: [], next: '', parallel: [] },
      { id: 'ms-arch', stage: 'S2', title: 'Archived M', target: 'css', required: [], recommended: [], description: '', prerequisites: [], skills: [], next: '', parallel: [], isArchived: true },
      { id: 'ms-2', stage: 'S3', title: 'M2', target: 'js', required: [], recommended: [], description: '', prerequisites: [], skills: [], next: '', parallel: [] },
    ],
    totals: { tracksCount: 2, levelsCount: 2, lessonsCount: 2, freePreviewLessonsCount: 2, protectedLessonsCount: 0, totalLessonCompletions: 0 },
    filteredTotals: { tracksCount: 2, levelsCount: 2, lessonsCount: 2, freePreviewLessonsCount: 2, protectedLessonsCount: 0 },
    filters: { search: '', track: 'all', difficulty: 'all', preview: 'all' },
    guestPreviewPolicy: { enabled: true, freeLessonsPerTrack: 1, source: 'default', status: 'ok' },
    dataStatus: { engagementDataReady: true, customResourcesTableReady: true, customRoadmapsTableReady: true },
    tracks: [
      {
        trackId: 'html',
        trackName: 'HTML',
        shortName: 'HTML',
        icon: 'H',
        accentColor: '#e34f26',
        description: '',
        roadmapUrl: 'https://roadmap.sh/html',
        totalLevels: 1,
        totalLessons: 2,
        freePreviewCount: 1,
        protectedLessonsCount: 1,
        totalLessonCompletions: 0,
        studentsWithProgressCount: 0,
        averageCompletionPct: 0,
        customRoadmapsCount: 0,
        customResourcesCount: 0,
        levels: [
          {
            id: 'html-l1',
            name: 'L1',
            description: '',
            hasRoadmapNote: false,
            totalLessons: 2,
            freePreviewCount: 1,
            totalLessonCompletions: 0,
            averageCompletionPct: 0,
            lessons: [
              { id: 'html-1', title: 'One', description: '', difficulty: 'Beginner', studyTime: '30m', keywords: [], learningOutcomesCount: 0, checklistCount: 0, arabicResourcesCount: 0, englishResourcesCount: 0, exercisesCount: 0, guestPreviewEligible: true, completedStudentsCount: 0, completionRatePct: 0, customResourcesCount: 0, lesson: SUBJECTS[0].levels[0].lessons[0] },
              { id: 'html-arch', title: 'Hidden', description: '', difficulty: 'Beginner', studyTime: '30m', keywords: [], learningOutcomesCount: 0, checklistCount: 0, arabicResourcesCount: 0, englishResourcesCount: 0, exercisesCount: 0, guestPreviewEligible: false, completedStudentsCount: 0, completionRatePct: 0, customResourcesCount: 0, isArchived: true, lesson: SUBJECTS[0].levels[0].lessons[0] },
              { id: 'html-2', title: 'Two', description: '', difficulty: 'Beginner', studyTime: '30m', keywords: [], learningOutcomesCount: 0, checklistCount: 0, arabicResourcesCount: 0, englishResourcesCount: 0, exercisesCount: 0, guestPreviewEligible: false, completedStudentsCount: 0, completionRatePct: 0, customResourcesCount: 0, lesson: SUBJECTS[0].levels[0].lessons[0] },
            ],
          },
          {
            id: 'html-l-arch',
            name: 'Archived Lvl',
            description: '',
            hasRoadmapNote: false,
            isArchived: true,
            totalLessons: 0,
            freePreviewCount: 0,
            totalLessonCompletions: 0,
            averageCompletionPct: 0,
            lessons: [],
          },
          {
            id: 'html-l2',
            name: 'L2',
            description: '',
            hasRoadmapNote: false,
            totalLessons: 0,
            freePreviewCount: 0,
            totalLessonCompletions: 0,
            averageCompletionPct: 0,
            lessons: [],
          },
        ],
      },
      {
        trackId: 'css',
        trackName: 'CSS',
        shortName: 'CSS',
        icon: 'C',
        accentColor: '#1572b6',
        description: '',
        isArchived: true,
        totalLevels: 0,
        totalLessons: 0,
        freePreviewCount: 0,
        protectedLessonsCount: 0,
        totalLessonCompletions: 0,
        studentsWithProgressCount: 0,
        averageCompletionPct: 0,
        customRoadmapsCount: 0,
        customResourcesCount: 0,
        levels: [],
      },
      {
        trackId: 'js',
        trackName: 'JS',
        shortName: 'JS',
        icon: 'J',
        accentColor: '#f7df1e',
        description: '',
        totalLevels: 0,
        totalLessons: 0,
        freePreviewCount: 0,
        protectedLessonsCount: 0,
        totalLessonCompletions: 0,
        studentsWithProgressCount: 0,
        averageCompletionPct: 0,
        customRoadmapsCount: 0,
        customResourcesCount: 0,
        levels: [],
      },
    ],
  };

  const env = createEnvironmentInjector(
    [
      { provide: AdminApiService, useValue: fakeAdminApi },
      { provide: TrackerStoreService, useValue: { supabase: { user: signal(null) }, showToast() {}, toggleTheme() {} } },
      { provide: ActivatedRoute, useValue: { queryParamMap: of(new Map()) } },
      { provide: Router, useValue: { navigateByUrl: async () => true } },
      { provide: DestroyRef, useValue: { onDestroy() {} } },
    ],
    EnvironmentInjector.create ? undefined : (undefined as never),
  );
  try {
    const cmp = runInInjectionContext(env, () => new AdminDashboardComponent());
    cmp.curriculumMode.set('draft');
    cmp.curriculum.set(mockResponse);
    cmp.showArchivedInDraft.set(false);

    await cmp.moveTrackOrder(0, 1);
    await cmp.moveLevelOrder(cmp.filteredCurriculumTracks()[0], 0, 1);
    await cmp.moveLessonOrder('html', cmp.filteredCurriculumTracks()[0].levels[0], 0, 1);
    await cmp.moveMilestoneOrder(0, 1);

    assert.deepEqual(mutateCalls[0].payload['orderedIds'], ['js', 'css', 'html']);
    assert.deepEqual(mutateCalls[1].payload['orderedIds'], ['html-l2', 'html-l-arch', 'html-l1']);
    assert.deepEqual(mutateCalls[2].payload['orderedIds'], ['html-2', 'html-arch', 'html-1']);
    assert.deepEqual(mutateCalls[3].payload['orderedIds'], ['ms-2', 'ms-arch', 'ms-1']);
  } finally {
    env.destroy();
  }
});

// =====================================================================
// PRIORITY 3 TEST 3 & 4: PRE-SEED READINESS, FK CHECKS & 0-ROW CHECKS
// =====================================================================

test('CMS Remediation B: Pre-seed custom track preserves baselineReady=false, parent FK checks fail cleanly, and 0-row updates return 404 without audit logs', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    // Custom track inserted before baseline seeding
    const createCustomRes = await postCms(baseUrl, {
      action: 'createTrack',
      id: 'rust-custom',
      name: 'Rust Systems',
    });
    assert.equal(createCustomRes.status, 200);

    const draftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const draftJson = (await draftRes.json()) as AdminCurriculumResponse;
    assert.equal(draftJson.seeded, false);
    assert.equal(draftJson.baselineReady, false);
    assert.ok(draftJson.tracks.some((t) => t.trackId === 'rust-custom'));

    // Cannot publish while baselineReady is false
    const prePub = await postCms(baseUrl, { action: 'publishDraft' });
    assert.equal(prePub.status, 400);

    // Missing parent FK on createLevel / createLesson -> 404
    const badLevel = await postCms(baseUrl, {
      action: 'createLevel',
      trackId: 'nonexistent-track',
      name: 'Orphan Level',
    });
    assert.equal(badLevel.status, 404);

    const badLesson = await postCms(baseUrl, {
      action: 'createLesson',
      trackId: 'rust-custom',
      levelId: 'nonexistent-level',
      title: 'Orphan Lesson',
    });
    assert.equal(badLesson.status, 404);

    db.state.auditLogs.length = 0;

    // Nonexistent IDs on update/archive/restore -> 404 and ZERO audit logs
    const zeroRowCalls = [
      await postCms(baseUrl, { action: 'updateTrack', trackId: 'missing-t', name: 'Nope' }, 'PATCH'),
      await postCms(baseUrl, { action: 'archiveTrack', trackId: 'missing-t' }, 'PATCH'),
      await postCms(baseUrl, { action: 'updateLevel', levelId: 'missing-l', name: 'Nope' }, 'PATCH'),
      await postCms(baseUrl, { action: 'archiveLevel', levelId: 'missing-l' }, 'PATCH'),
      await postCms(baseUrl, { action: 'updateLesson', lessonId: 'missing-les', title: 'Nope' }, 'PATCH'),
      await postCms(baseUrl, { action: 'archiveLesson', lessonId: 'missing-les' }, 'PATCH'),
      await postCms(baseUrl, { action: 'updateMilestone', milestoneId: 'missing-m', title: 'Nope', target: 'html' }, 'PATCH'),
      await postCms(baseUrl, { action: 'archiveMilestone', milestoneId: 'missing-m' }, 'PATCH'),
    ];
    for (const r of zeroRowCalls) {
      assert.equal(r.status, 404);
    }
    assert.equal(db.state.auditLogs.length, 0);
  });
});

// =====================================================================
// PRIORITY 3 TEST 5 & 6: TRACK roadmapUrl & MILESTONE parallel PRESERVATION
// =====================================================================

test('CMS Remediation C & D: Track roadmapUrl and Milestone parallel (with commas) round-trip cleanly without silent overwrite', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });

    // Create track with roadmapUrl, then edit only description omitting roadmapUrl -> preserved!
    const created = await postCms(baseUrl, {
      action: 'createTrack',
      id: 'devops',
      name: 'DevOps',
      roadmapUrl: 'https://roadmap.sh/devops',
    });
    assert.equal(created.status, 200);

    const invalidUrlRes = await postCms(
      baseUrl,
      { action: 'updateTrack', trackId: 'devops', name: 'DevOps Updated', roadmapUrl: 'javascript:alert(1)' },
      'PATCH',
    );
    assert.equal(invalidUrlRes.status, 400);

    const unrelatedUpdate = await postCms(
      baseUrl,
      { action: 'updateTrack', trackId: 'devops', name: 'DevOps Pro', description: 'Containers & CI' },
      'PATCH',
    );
    assert.equal(unrelatedUpdate.status, 200);
    assert.equal(
      db.state.tracks.find((t) => t['id'] === 'devops')?.['roadmap_url'],
      'https://roadmap.sh/devops',
    );

    // Check API response exposes roadmapUrl on AdminCurriculumTrack
    const draftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const draftJson = (await draftRes.json()) as AdminCurriculumResponse;
    assert.equal(
      draftJson.tracks.find((t) => t.trackId === 'devops')?.roadmapUrl,
      'https://roadmap.sh/devops',
    );

    // Milestone parallel preservation on partial PATCH + comma-containing item safety
    const targetMsId = MILESTONES[0].id;
    const commaItem = 'Problem Solving Level 1 & 2 (Understanding, Pseudocode, Math Problems).';
    const setParallel = await postCms(
      baseUrl,
      {
        action: 'updateMilestone',
        milestoneId: targetMsId,
        title: MILESTONES[0].title,
        target: MILESTONES[0].target,
        parallel: [commaItem],
      },
      'PATCH',
    );
    assert.equal(setParallel.status, 200);

    // Non-array parallel rejected cleanly
    const badParallel = await postCms(
      baseUrl,
      {
        action: 'updateMilestone',
        milestoneId: targetMsId,
        title: MILESTONES[0].title,
        target: MILESTONES[0].target,
        parallel: 'not-an-array',
      },
      'PATCH',
    );
    assert.equal(badParallel.status, 400);

    // Unrelated update omitting parallel preserves existing comma-containing item
    const keepParallel = await postCms(
      baseUrl,
      {
        action: 'updateMilestone',
        milestoneId: targetMsId,
        title: 'Updated Milestone Title',
        target: MILESTONES[0].target,
      },
      'PATCH',
    );
    assert.equal(keepParallel.status, 200);
    assert.deepEqual(
      db.state.milestones.find((m) => m['id'] === targetMsId)?.['parallel'],
      [commaItem],
    );
  });
});

// =====================================================================
// PRIORITY 3 TEST 7: PUBLISH VALIDATION (EMPTY TRACKS / ARCHIVED LEVELS)
// =====================================================================

test('CMS Remediation E: publishDraft rejects active tracks with 0 levels or all-archived levels/lessons and preserves previous release', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    assert.equal(db.state.releases.length, 1);

    // 1. Active track with zero levels
    await postCms(baseUrl, { action: 'createTrack', id: 'empty-track', name: 'Empty Track' });
    db.state.auditLogs.length = 0;
    const pub1 = await postCms(baseUrl, { action: 'publishDraft' });
    assert.equal(pub1.status, 400);
    assert.match(String(pub1.json['error']), /empty-track/);
    assert.equal(db.state.releases.length, 1);
    assert.equal(db.state.auditLogs.length, 0);

    // 2. Add a level with 0 lessons -> still rejected naming level & track
    await postCms(baseUrl, { action: 'createLevel', trackId: 'empty-track', id: 'empty-lvl', name: 'Empty Level' });
    const pub2 = await postCms(baseUrl, { action: 'publishDraft' });
    assert.equal(pub2.status, 400);
    assert.match(String(pub2.json['error']), /empty-lvl/);

    // 3. Archive the level -> active track now has only archived levels -> rejected!
    await postCms(baseUrl, { action: 'archiveLevel', levelId: 'empty-lvl' }, 'PATCH');
    const pub3 = await postCms(baseUrl, { action: 'publishDraft' });
    assert.equal(pub3.status, 400);
    assert.match(String(pub3.json['error']), /empty-track/);
    assert.equal(db.state.releases.length, 1);
  });
});

// =====================================================================
// PRIORITY 3 TEST 8: DYNAMIC MILESTONE PREREQUISITES
// =====================================================================

test('CMS Remediation F: TrackerStoreService evaluates dynamic milestone prerequisites, lesson prerequisites, and cyclic graphs safely', () => {
  const prevLocalStorage = (globalThis as Record<string, unknown>)['localStorage'];
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });

  const fakeDoc = createFakeDocument();
  const fakeSupabase = {
    user: signal<User | null>(null),
    authUser: signal<User | null>(null),
    isConfigured: signal(false),
    profile: signal(null),
    guestPreviewMode: signal({ enabled: true, freeLessonsPerTrack: 1 }),
    customRoadmapsTableReady: signal(true),
    lastStudiedColumnsReady: signal(true),
    async initialize() {},
    onAuthChange() {
      return () => {};
    },
    async fetchCloudProgress() {
      return null;
    },
    async loadCloudState() {
      return null;
    },
    async upsertProgress() {
      return { ok: true, status: 'saved', syncVersion: 1 };
    },
    async syncCustomResources() {
      return true;
    },
    async syncCustomRoadmaps() {
      return true;
    },
  };

  const rootInjector = createEnvironmentInjector([], {
    get: () => null,
  } as unknown as EnvironmentInjector);

  const env = createEnvironmentInjector(
    [
      CurriculumStoreService,
      TrackerStoreService,
      { provide: SupabaseService, useValue: fakeSupabase },
      { provide: DOCUMENT, useValue: fakeDoc },
      { provide: Router, useValue: { url: '/dashboard', navigateByUrl: async () => true } },
    ],
    rootInjector,
  );

  try {
    const cStore = env.get(CurriculumStoreService);
    const tStore = env.get(TrackerStoreService);

    const dynamicSubjects: SubjectItem[] = [
      {
        ...SUBJECTS[0],
        levels: [
          {
            id: 'l1',
            name: 'L1',
            description: '',
            lessons: [
              { ...SUBJECTS[0].levels[0].lessons[0], id: 'les-a' },
              { ...SUBJECTS[0].levels[0].lessons[0], id: 'les-b' },
            ],
          },
        ],
      },
    ];
    const dynamicMilestones: MilestoneItem[] = [
      {
        id: 'dyn-stage-1',
        stage: 'Stage 1',
        title: 'Foundations',
        target: 'html',
        required: ['les-a'],
        recommended: [],
        description: '',
        prerequisites: [],
        skills: [],
        next: 'dyn-stage-2',
        parallel: [],
      },
      {
        id: 'dyn-stage-2',
        stage: 'Stage 2',
        title: 'Intermediate',
        target: 'html',
        required: ['les-b'],
        recommended: [],
        description: '',
        prerequisites: ['dyn-stage-1'],
        skills: [],
        next: '',
        parallel: [],
      },
      {
        id: 'cycle-a',
        stage: 'Cycle',
        title: 'Cycle A',
        target: 'html',
        required: [],
        recommended: [],
        description: '',
        prerequisites: ['cycle-b'],
        skills: [],
        next: '',
        parallel: [],
      },
      {
        id: 'cycle-b',
        stage: 'Cycle',
        title: 'Cycle B',
        target: 'html',
        required: [],
        recommended: [],
        description: '',
        prerequisites: ['cycle-a'],
        skills: [],
        next: '',
        parallel: [],
      },
    ];

    cStore.applyDynamicCurriculumSnapshot({
      subjects: dynamicSubjects,
      milestones: dynamicMilestones,
      source: 'database',
      version: 2,
    });

    // Even if les-b is completed, dyn-stage-2 stays locked until dyn-stage-1 completes
    tStore.state.update((s) => ({ ...s, lessons: { 'les-b': true } }));
    assert.equal(tStore.getMilestoneStatus(dynamicMilestones[0]).status, 'ready');
    assert.equal(tStore.getMilestoneStatus(dynamicMilestones[1]).status, 'locked');

    // Completing les-a completes dyn-stage-1 and immediately satisfies dyn-stage-2 -> completed!
    tStore.state.update((s) => ({ ...s, lessons: { 'les-a': true, 'les-b': true } }));
    assert.equal(tStore.getMilestoneStatus(dynamicMilestones[0]).status, 'completed');
    assert.equal(tStore.getMilestoneStatus(dynamicMilestones[1]).status, 'completed');

    // Cyclic milestone prerequisites do not crash with stack overflow
    assert.equal(tStore.getMilestoneStatus(dynamicMilestones[2]).status, 'locked');
  } finally {
    env.destroy();
    rootInjector.destroy();
    Object.defineProperty(globalThis, 'localStorage', {
      value: prevLocalStorage,
      configurable: true,
      writable: true,
    });
  }
});

// =====================================================================
// PRIORITY 3 TEST 9: seedBaseline FAILURE & CONCURRENT publishDraft 409
// =====================================================================

test('CMS Remediation G & H: seedBaseline release failure returns 500 partialSeed (retryable), and concurrent publishDraft returns 409', async () => {
  // G: release v1 insert fails
  const failSeedDb = createCmsDb({
    failInsertOnTable: {
      table: 'curriculum_releases',
      error: { code: '53300', message: 'Release insert failed' },
    },
  });
  await runCmsServer(failSeedDb, async (baseUrl) => {
    const seedFail = await postCms(baseUrl, { action: 'seedBaseline' });
    assert.equal(seedFail.status, 500);
    assert.equal(seedFail.json['partialSeed'], true);
    assert.equal(failSeedDb.state.auditLogs.length, 0);
  });

  // H: concurrent publishDraft 23505 -> 409 PUBLISH_VERSION_CONFLICT
  const conflictDb = createCmsDb();
  await runCmsServer(conflictDb, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    conflictDb.state.auditLogs.length = 0;

    // Inject 23505 for next insert on curriculum_releases
    const origFrom = conflictDb.supabaseAdmin.from.bind(conflictDb.supabaseAdmin);
    conflictDb.supabaseAdmin.from = ((table: string) => {
      if (table === 'curriculum_releases') {
        return {
          ...origFrom(table),
          insert() {
            return {
              select() {
                return {
                  async single() {
                    return {
                      data: null,
                      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
                    };
                  },
                };
              },
            };
          },
        };
      }
      return origFrom(table);
    }) as typeof conflictDb.supabaseAdmin.from;

    const conflictRes = await postCms(baseUrl, { action: 'publishDraft' });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.json['code'], 'PUBLISH_VERSION_CONFLICT');
    assert.equal(conflictDb.state.auditLogs.length, 0);
  });
});

// =====================================================================
// PRIORITY 3 TEST 10: ARCHIVED EXCLUSION FROM METRICS & PREVIEW SLOTS
// =====================================================================

test('CMS Remediation I: Archived tracks/levels/lessons are excluded from active totals and guest preview slots while preserved in draft', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    const beforeRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const before = (await beforeRes.json()) as AdminCurriculumResponse;
    const baseTracks = before.totals.tracksCount;
    const baseLevels = before.totals.levelsCount;
    const baseLessons = before.totals.lessonsCount;
    const baseFree = before.totals.freePreviewLessonsCount;
    const beforeTs = before.tracks.find((t) => t.trackId === 'ts');
    assert.ok(beforeTs && beforeTs.totalLevels > 0 && beforeTs.totalLessons > 0);

    const jsFirstLesson = before.tracks[0].levels[0].lessons[0].id;
    const jsSecondLesson = before.tracks[0].levels[0].lessons[1].id;

    // Archive first JS lesson -> shifts free preview slot to jsSecondLesson and decrements active lesson totals
    const archLesRes = await postCms(baseUrl, { action: 'archiveLesson', lessonId: jsFirstLesson }, 'PATCH');
    assert.equal(archLesRes.status, 200);
    // Archive TS track -> removes TS track/levels/lessons/preview slots from active totals
    const archTrackRes = await postCms(baseUrl, { action: 'archiveTrack', trackId: 'ts' }, 'PATCH');
    assert.equal(archTrackRes.status, 200);

    const afterRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const after = (await afterRes.json()) as AdminCurriculumResponse;

    const tsTrack = after.tracks.find((t) => t.trackId === 'ts');
    assert.ok(tsTrack?.isArchived, 'Archived TS track remains returned in draft mode for restore');
    assert.equal(tsTrack?.totalLevels, 0);
    assert.equal(tsTrack?.totalLessons, 0);
    assert.equal(after.totals.tracksCount, baseTracks - 1);
    assert.equal(
      after.totals.levelsCount,
      baseLevels - beforeTs.totalLevels,
    );
    assert.equal(
      after.totals.lessonsCount,
      baseLessons - 1 - beforeTs.totalLessons,
    );
    assert.equal(
      after.totals.freePreviewLessonsCount,
      baseFree - 1,
      'Archived TS track must not consume a guest preview slot',
    );
    const jsTrackAfter = after.tracks.find((t) => t.trackId === 'js');
    assert.equal(jsTrackAfter?.levels[0].lessons[0].guestPreviewEligible, false);
    assert.equal(
      jsTrackAfter?.levels[0].lessons.find((l) => l.id === jsSecondLesson)?.guestPreviewEligible,
      true,
    );
  });
});

// =====================================================================
// PRIORITY 3 TEST 11: LESSON VALIDATION (BACKEND & FRONTEND NO-LOSS)
// =====================================================================

test('CMS Remediation J: Lesson editor and backend reject incomplete/invalid checklist, resource, and exercise rows without silent data loss', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    db.state.auditLogs.length = 0;

    const badLessonRes = await postCms(
      baseUrl,
      {
        action: 'updateLesson',
        lessonId: SUBJECTS[0].levels[0].lessons[0].id,
        title: 'JS Basics',
        completionChecklist: [{ text: '   ' }],
        mainResources: {
          ar: [{ title: 'Arabic Link', url: '' }],
          en: [{ title: '', url: 'not-a-url' }],
        },
        exercises: [{ title: 'Ex 1', url: 'ftp://invalid.example' }],
      },
      'PATCH',
    );
    assert.equal(badLessonRes.status, 400);
    const valErrs = badLessonRes.json['validationErrors'] as string[];
    assert.ok(Array.isArray(valErrs) && valErrs.length >= 4);
    assert.equal(db.state.auditLogs.length, 0);
  });

  // Frontend component validation preserves draft rows without dropping or saving
  let calledMutate = false;
  const fakeAdminApi = {
    async mutateCurriculum() {
      calledMutate = true;
      return { ok: true };
    },
  } as unknown as AdminApiService;
  const env = createEnvironmentInjector(
    [
      { provide: AdminApiService, useValue: fakeAdminApi },
      { provide: TrackerStoreService, useValue: { supabase: { user: signal(null) }, showToast() {} } },
      { provide: ActivatedRoute, useValue: { queryParamMap: of(new Map()) } },
      { provide: Router, useValue: { navigateByUrl: async () => true } },
      { provide: DestroyRef, useValue: { onDestroy() {} } },
    ],
    EnvironmentInjector.create ? undefined : (undefined as never),
  );
  try {
    const cmp = runInInjectionContext(env, () => new AdminDashboardComponent());
    cmp.openNewLessonEditor('html', 'html-l1');
    cmp.lessonForm.controls.id.setValue('html1-new');
    cmp.lessonForm.controls.title.setValue('New Lesson');
    cmp.lessonChecklistDraft.set([{ text: '' }]);
    cmp.lessonEnResourcesDraft.set([{ title: 'Draft Title', url: 'bad-url' }]);
    cmp.lessonExercisesDraft.set([{ title: '' }]);

    await cmp.saveLessonEditor();

    assert.equal(calledMutate, false);
    assert.equal(cmp.lessonEditorOpen(), true);
    assert.equal(cmp.lessonChecklistDraft().length, 1, 'Incomplete row must not be silently dropped');
    assert.equal(cmp.lessonEnResourcesDraft().length, 1);
    assert.equal(cmp.lessonExercisesDraft().length, 1);
    assert.ok(cmp.lessonEditorErrors().length >= 3);
  } finally {
    env.destroy();
  }
});

// =====================================================================
// PRIORITY 3 TEST 12: CACHE INVALIDATION & ?fresh=1 & MIGRATION 006 SQL
// =====================================================================

test('CMS Remediation K & L: Published cache invalidation, ?fresh=1 bypass, bounded headers, zero draft leakage, and Migration 006 safety', async () => {
  invalidateOfficialCurriculumCache();
  let version = 1;
  let requestedUrls: string[] = [];

  await withServer(
    (req, res) => {
      requestedUrls.push(req.url || '');
      void handlePublicCurriculumRequest(req, res, {
        loadCurriculum: async () => ({
          version,
          source: 'database',
          publishedAt: '2026-11-27T00:00:00Z',
          subjects: SUBJECTS,
          milestones: MILESTONES,
          categoryOrder: ['Official Documentation'],
        }),
      });
    },
    async (baseUrl) => {
      const normalRes = await fetch(`${baseUrl}/api/curriculum`);
      assert.equal(normalRes.status, 200);
      assert.equal(
        normalRes.headers.get('cache-control'),
        'public, max-age=15, s-maxage=15, must-revalidate',
      );

      const freshRes = await fetch(`${baseUrl}/api/curriculum?fresh=1`);
      assert.equal(freshRes.status, 200);
      assert.equal(freshRes.headers.get('cache-control'), 'no-store');

      // CurriculumStoreService.hydrateFromApi(..., true) hits ?fresh=1
      const cStore = new CurriculumStoreService();
      await cStore.hydrateFromApi(
        ((url: string, init?: RequestInit) =>
          fetch(`${baseUrl}${url}`, init)) as unknown as typeof fetch,
        true,
      );
      assert.ok(requestedUrls.some((u) => u.includes('/api/curriculum?fresh=1')));
      assert.equal(cStore.publishedVersion(), 1);
      version = 2;
      await cStore.hydrateFromApi(
        ((url: string, init?: RequestInit) =>
          fetch(`${baseUrl}${url}`, init)) as unknown as typeof fetch,
        true,
      );
      assert.equal(cStore.publishedVersion(), 2);
    },
  );

  // Admin overview & students bypass stale module cache on read
  const db = createCmsDb();
  await withServer(
    (req, res) => {
      if ((req.url || '').startsWith('/api/admin/overview')) {
        void handleAdminOverviewRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.supabaseAdmin }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        });
        return;
      }
      if ((req.url || '').startsWith('/api/admin/students')) {
        void handleAdminStudentsRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.supabaseAdmin }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        });
        return;
      }
      void handleAdminCurriculumRequest(req, res, {
        verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.supabaseAdmin }),
        getAdminIds: async () => new Set([ADMIN_ID]),
      });
    },
    async (baseUrl) => {
      await postCms(baseUrl, { action: 'seedBaseline' });
      const ov1 = await fetch(`${baseUrl}/api/admin/overview`);
      const ov1Json = (await ov1.json()) as { trackEngagement: Array<{ trackId: string }> };
      assert.equal(ov1Json.trackEngagement.length, SUBJECTS.length);

      // Add track in draft -> overview must NOT leak unpublished draft track
      await postCms(baseUrl, { action: 'createTrack', id: 'draft-only', name: 'Draft Only' });
      await postCms(baseUrl, { action: 'createLevel', trackId: 'draft-only', id: 'draft-l1', name: 'DL1' });
      await postCms(baseUrl, { action: 'createLesson', trackId: 'draft-only', levelId: 'draft-l1', id: 'draft-les-1', title: 'Draft Lesson' });

      const ovBeforePub = await fetch(`${baseUrl}/api/admin/overview`);
      const ovBeforeJson = (await ovBeforePub.json()) as { trackEngagement: Array<{ trackId: string }> };
      assert.equal(
        ovBeforeJson.trackEngagement.some((t) => t.trackId === 'draft-only'),
        false,
      );

      // Publish -> overview and students immediately reflect new published release
      await postCms(baseUrl, { action: 'publishDraft' });
      const ovAfterPub = await fetch(`${baseUrl}/api/admin/overview`);
      const ovAfterJson = (await ovAfterPub.json()) as { trackEngagement: Array<{ trackId: string }> };
      assert.equal(
        ovAfterJson.trackEngagement.some((t) => t.trackId === 'draft-only'),
        true,
      );

      const stRes = await fetch(`${baseUrl}/api/admin/students?userId=${STUDENT_ID}`);
      const stJson = (await stRes.json()) as { trackProgress: Array<{ trackId: string }> };
      assert.equal(
        stJson.trackProgress.some((t) => t.trackId === 'draft-only'),
        true,
      );
    },
  );

  // Check Migration 006 SQL safety
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/006_dynamic_curriculum.sql'),
    'utf8',
  );
  assert.match(sql, /^begin;/im);
  assert.match(sql, /commit;\s*$/i);
  assert.match(sql, /to_regprocedure\('public\.handle_updated_at\(\)'\)\s+is\s+null/i);
  assert.match(sql, /set\s+search_path\s*=\s*''/i);
  assert.equal(/\b(drop\s+table|truncate)\b/i.test(sql), false);
});

// =====================================================================
// PRIORITY 4 TEST 13: BASELINE RESOURCE SYNC & CURRICULUM LINK QUALITY
// =====================================================================

test('CMS Remediation M: syncBaselineResources syncs official resources/exercises, restores missing rows, preserves custom lessons & archive/sort state, and logs audit', async () => {
  const db = createCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await postCms(baseUrl, { action: 'seedBaseline' });
    db.state.auditLogs.length = 0;

    // Create a custom lesson to verify custom content is never overwritten
    const customRes = await postCms(baseUrl, {
      action: 'createLesson',
      trackId: 'js',
      levelId: 'js1',
      id: 'js1-custom-lab',
      title: 'Custom Lab Lesson',
      difficulty: 'Beginner',
      mainResources: {
        ar: [{ title: 'Custom AR', url: 'https://example.com/ar' }],
        en: [{ title: 'Custom EN', url: 'https://example.com/en' }],
      },
      exercises: [{ title: 'Custom Ex', url: 'https://example.com/ex' }],
    });
    assert.equal(customRes.status, 200);

    // Mutate an official baseline lesson to stale links, archive another, and remove one baseline lesson
    const js11Row = db.state.lessons.find((l) => l['id'] === 'js1-1');
    assert.ok(js11Row);
    js11Row['main_resources'] = {
      ar: [{ id: 'stale-ar', title: 'Stale AR', url: 'https://stale.example.com/ar' }],
      en: [{ id: 'stale-en', title: 'Stale EN', url: 'https://stale.example.com/en' }],
    };
    js11Row['exercises'] = [{ id: 'stale-ex', title: 'Stale Ex', url: 'https://stale.example.com/ex' }];

    await postCms(baseUrl, { action: 'archiveLesson', lessonId: 'js1-2' }, 'PATCH');
    db.state.lessons = db.state.lessons.filter((l) => l['id'] !== 'ps3-4');
    db.state.auditLogs.length = 0;

    const syncRes = await postCms(baseUrl, { action: 'syncBaselineResources' });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json['ok'], true);
    assert.equal(syncRes.json['insertedMissingLessons'], 1);
    assert.equal(syncRes.json['auditLogged'], true);

    // Verify stale baseline lesson received latest official resources & exercises
    const syncedJs11 = db.state.lessons.find((l) => l['id'] === 'js1-1');
    const officialJs11 = SUBJECTS[0].levels[0].lessons[0];
    assert.deepEqual(syncedJs11?.['main_resources'], officialJs11.mainResources);
    assert.deepEqual(syncedJs11?.['exercises'], officialJs11.exercises);

    // Verify missing baseline lesson restored
    assert.ok(db.state.lessons.some((l) => l['id'] === 'ps3-4'));

    // Verify archive state & custom lesson preserved
    const archivedJs12 = db.state.lessons.find((l) => l['id'] === 'js1-2');
    assert.equal(archivedJs12?.['is_archived'], true);
    const customRow = db.state.lessons.find((l) => l['id'] === 'js1-custom-lab');
    assert.equal(customRow?.['title'], 'Custom Lab Lesson');

    // Verify audit log recorded
    assert.equal(
      db.state.auditLogs.some((log) => log['action'] === 'curriculum.baseline.resources_synced'),
      true,
    );
  });
});

test('Curriculum Quality Guard: Official lessons preserve checklist/exercise invariants, legacyIds, and exclude generic or login-gated links', () => {
  const bannedGenericIds = new Set([
    'ar-elzero-js-playlist',
    'ar-tarmeez-js',
    'ar-abdelrahman-js',
    'ar-elzero-ts',
    'ar-adel-ds',
    'ar-desouki-ds',
    'ar-abuhadhoud-alg1',
    'ar-mostafa-saad-yt',
    'ar-mostafa-saad-gh',
    'ar-jsinfo-home',
    'ar-hsoub-wiki-js',
    'ar-hsoub-wiki-ts',
    'ar-hsoub-academy-js',
    'ar-hsoub-academy-dsa',
    'en-fcc-js',
    'en-netninja-js',
    'en-namaste-js-1',
    'en-abdulbari-alg',
    'en-fcc-dsa',
    'en-neetcode-roadmap',
    'en-neetcode-trees',
    'en-neetcode-graphs',
    'en-alg-visualizer',
    'en-w3-js-home',
    'en-w3-ts-home',
    'en-w3-dsa-home',
  ]);

  let totalLessons = 0;
  let totalChk = 0;
  let totalEx = 0;

  for (const subj of SUBJECTS) {
    for (const lvl of subj.levels) {
      for (const les of lvl.lessons) {
        totalLessons++;
        totalChk += les.completionChecklist.length;
        totalEx += les.exercises.length;

        const ar = les.mainResources?.ar || [];
        const en = les.mainResources?.en || [];
        assert.ok(ar[0]?.legacyIds?.length, `${les.id} must preserve mainResources.ar[0].legacyIds`);
        assert.ok(en[0]?.legacyIds?.length, `${les.id} must preserve mainResources.en[0].legacyIds`);
        assert.ok(en[1]?.legacyIds?.length, `${les.id} must preserve mainResources.en[1].legacyIds`);

        for (const r of [...ar, ...en]) {
          assert.equal(
            bannedGenericIds.has(r.id),
            false,
            `${les.id} must not reference generic resource ${r.id}`,
          );
          assert.match(r.url, /^https:\/\//, `${les.id} resource ${r.id} must be HTTPS`);
          assert.equal(
            /neetcode\.io\/problems|hackerrank\.com/i.test(r.url),
            false,
            `${les.id} resource ${r.id} must not require login: ${r.url}`,
          );
          assert.notEqual(
            r.url,
            'https://pythontutor.com/javascript.html',
            `${les.id} resource ${r.id} must preload topic code on Python Tutor`,
          );
        }

        for (const ex of les.exercises) {
          assert.match(ex.url, /^https:\/\//, `${les.id} exercise ${ex.id} must be HTTPS`);
          assert.equal(
            /neetcode\.io\/problems|hackerrank\.com/i.test(ex.url),
            false,
            `${les.id} exercise ${ex.id} must not require login: ${ex.url}`,
          );
          assert.notEqual(
            ex.url,
            'https://pythontutor.com/javascript.html',
            `${les.id} exercise ${ex.id} must preload topic code on Python Tutor`,
          );
        }
      }
    }
  }

  assert.equal(totalLessons, 74);
  assert.equal(totalChk, 236);
  assert.equal(totalEx, 225);
  assert.equal(getOtherResourceSuggestions(SUBJECTS[0].levels[0].lessons[0]).length, 20);

  const psSuggestions = getOtherResourceSuggestions(SUBJECTS[4].levels[0].lessons[0], 'ps');
  assert.equal(
    psSuggestions.some((r) => /hackerrank\.com/i.test(r.url)),
    false,
    'Problem Solving suggestions should not contain login-gated HackerRank links',
  );
  const dsSuggestions = getOtherResourceSuggestions(SUBJECTS[2].levels[0].lessons[0], 'ds');
  assert.equal(
    dsSuggestions.some((r) => r.url === 'https://www.geeksforgeeks.org/data-structures/'),
    false,
    'DSA suggestions should use canonical non-redirecting GeeksforGeeks URL',
  );
});

