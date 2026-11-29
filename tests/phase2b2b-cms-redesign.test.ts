import '@angular/compiler';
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
import { handleAdminCurriculumRequest } from '../api/admin/curriculum';
import { handleAdminOverviewRequest } from '../api/admin/overview';
import { handlePublicCurriculumRequest } from '../api/curriculum';
import {
  getOfficialCurriculum,
  invalidateOfficialCurriculumCache,
} from '../server-lib/curriculum-store';
import { MILESTONES, SUBJECTS } from '../src/app/core/data/curriculum.data';
import type {
  AdminCurriculumResponse,
  LessonItem,
  MilestoneItem,
  SubjectItem,
} from '../src/app/core/models/curriculum.models';
import { AdminApiError, AdminApiService } from '../src/app/core/services/admin-api.service';
import { TrackerStoreService } from '../src/app/core/services/tracker-store.service';
import {
  detectMilestoneCycle,
  validateMilestoneReferences,
} from '../src/app/core/utils/milestone-validation';
import {
  countCanonicalChecklists,
  countCanonicalExercises,
  countCanonicalResources,
  getChecklistCanonicalId,
  getExerciseCanonicalId,
} from '../src/app/core/utils/progress-identity';
import { AdminDashboardComponent } from '../src/app/features/admin/admin-dashboard.component';
import { AdminMilestoneManagerComponent } from '../src/app/features/admin/admin-milestone-manager.component';
import { AdminTrackBuilderComponent } from '../src/app/features/admin/admin-track-builder.component';
import {
  buildAdminPreviewLesson,
  countSavedVsUnsavedNodes,
  createEmptyLessonDraft,
  createEmptyLevelDraft,
  createEmptyTrackBuilder,
  hydrateTrackBuilderFromTrack,
  saveNestedTrackDraft,
  validateTrackBuilderState,
} from '../src/app/features/admin/curriculum-builder.utils';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_ID = '22222222-2222-4222-8222-222222222222';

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

interface CmsDbOptions {
  progressRows?: Array<Record<string, unknown>>;
  customResourcesRows?: Array<Record<string, unknown>>;
}

function createFullCmsDb(options: CmsDbOptions = {}) {
  const state = {
    tracks: [] as Array<Record<string, unknown>>,
    levels: [] as Array<Record<string, unknown>>,
    lessons: [] as Array<Record<string, unknown>>,
    milestones: [] as Array<Record<string, unknown>>,
    releases: [] as Array<Record<string, unknown>>,
    auditLogs: [] as Array<Record<string, unknown>>,
    progress: options.progressRows ?? [{ user_id: STUDENT_ID, lessons: { 'html1-1': true } }],
    customResources: options.customResourcesRows ?? ([] as Array<Record<string, unknown>>),
  };

  function makeTable(
    tableName: string,
    rowsRef: () => Array<Record<string, unknown>>,
    setRowsRef?: (next: Array<Record<string, unknown>>) => void,
  ) {
    let sortCol = '';
    let asc = true;
    let maxRows: number | null = null;
    const eqFilters: Array<{ col: string; val: unknown }> = [];
    const inFilters: Array<{ col: string; vals: Set<unknown> }> = [];
    let isDelete = false;

    const matchRow = (row: Record<string, unknown>) => {
      for (const f of eqFilters) {
        if (row[f.col] !== f.val) return false;
      }
      for (const f of inFilters) {
        if (!f.vals.has(row[f.col])) return false;
      }
      return true;
    };

    const runSelect = () => {
      let data = rowsRef().filter(matchRow);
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
        eqFilters.push({ col, val });
        return chain;
      },
      in(col: string, vals: unknown[]) {
        inFilters.push({ col, vals: new Set(vals) });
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
      delete() {
        isDelete = true;
        return chain;
      },
      async maybeSingle() {
        const res = runSelect();
        return { data: res[0] ?? null, error: null };
      },
      insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        const items = Array.isArray(payload) ? payload : [payload];
        const rows = rowsRef();
        for (const item of items) {
          if (item['id'] && rows.some((r) => r['id'] === item['id'])) {
            return Promise.resolve({
              data: null,
              error: { code: '23505', message: `duplicate key in ${tableName}` },
            });
          }
        }
        const inserted: Array<Record<string, unknown>> = [];
        for (const item of items) {
          const row = { ...item };
          if (tableName === 'curriculum_releases' && row['version'] === undefined) {
            row['version'] = rows.length + 1;
            row['published_at'] = new Date().toISOString();
          }
          rows.push(row);
          inserted.push(row);
        }
        return {
          select() {
            return {
              maybeSingle: async () => ({ data: inserted[0] ?? null, error: null }),
              single: async () => ({ data: inserted[0] ?? null, error: null }),
            };
          },
          then(resolve: (value: { data: unknown; error: null }) => void) {
            resolve({ data: inserted, error: null });
          },
        };
      },
      upsert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        const items = Array.isArray(payload) ? payload : [payload];
        const rows = rowsRef();
        for (const item of items) {
          const idx = rows.findIndex((r) => r['id'] === item['id']);
          if (idx >= 0) rows[idx] = { ...rows[idx], ...item };
          else rows.push({ ...item });
        }
        return Promise.resolve({ error: null });
      },
      update(patch: Record<string, unknown>) {
        const updateFilters: Array<{ col: string; val: unknown }> = [];
        const updateChain = {
          eq(col: string, val: unknown) {
            updateFilters.push({ col, val });
            return updateChain;
          },
          select() {
            const matched = rowsRef().filter((r) =>
              updateFilters.every((f) => r[f.col] === f.val),
            );
            for (const row of matched) Object.assign(row, patch);
            return Promise.resolve({ data: matched, error: null });
          },
          then(resolve: (value: { data: unknown; error: null }) => void) {
            const matched = rowsRef().filter((r) =>
              updateFilters.every((f) => r[f.col] === f.val),
            );
            for (const row of matched) Object.assign(row, patch);
            resolve({ data: matched, error: null });
          },
        };
        return updateChain;
      },
      then(resolve: (value: { data: Array<Record<string, unknown>>; count?: number; error: null }) => void) {
        if (isDelete && setRowsRef) {
          const rows = rowsRef();
          const deleted = rows.filter(matchRow);
          setRowsRef(rows.filter((r) => !matchRow(r)));
          resolve({ data: deleted, error: null });
          return;
        }
        const data = runSelect();
        resolve({ data, count: data.length, error: null });
      },
    };
    return chain;
  }

  const client = {
    auth: {
      async getUser() {
        return { data: { user: { id: ADMIN_ID, email: 'admin@rababtech.test' } }, error: null };
      },
      admin: {
        async listUsers() {
          return { data: { users: [{ id: STUDENT_ID, email: 'student@rababtech.test' }] }, error: null };
        },
      },
    },
    from(table: string) {
      if (table === 'curriculum_tracks') {
        return makeTable(
          table,
          () => state.tracks,
          (next) => {
            state.tracks = next;
          },
        );
      }
      if (table === 'curriculum_levels') {
        return makeTable(
          table,
          () => state.levels,
          (next) => {
            state.levels = next;
          },
        );
      }
      if (table === 'curriculum_lessons') {
        return makeTable(
          table,
          () => state.lessons,
          (next) => {
            state.lessons = next;
          },
        );
      }
      if (table === 'curriculum_milestones') {
        return makeTable(
          table,
          () => state.milestones,
          (next) => {
            state.milestones = next;
          },
        );
      }
      if (table === 'curriculum_releases') return makeTable(table, () => state.releases);
      if (table === 'admin_audit_logs') return makeTable(table, () => state.auditLogs);
      if (table === 'user_progress') return makeTable(table, () => state.progress);
      if (table === 'custom_resources') return makeTable(table, () => state.customResources);
      return makeTable(table, () => []);
    },
  } as unknown as SupabaseClient;

  return { state, client };
}

async function runCmsServer(
  db: ReturnType<typeof createFullCmsDb>,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  process.env['SUPABASE_URL'] = 'https://example.supabase.co';
  process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'service-role-key';
  process.env['SUPER_ADMIN_USER_ID'] = ADMIN_ID;
  invalidateOfficialCurriculumCache();

  await withServer(
    (req, res) => {
      const urlPath = (req.url || '').split('?')[0];
      if (urlPath === '/api/curriculum') {
        return void handlePublicCurriculumRequest(req, res, {
          loadCurriculum: () => getOfficialCurriculum({ supabaseAdmin: db.client, bypassCache: true }),
        });
      }
      if (urlPath === '/api/admin/overview') {
        return void handleAdminOverviewRequest(req, res, {
          verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.client }),
          getAdminIds: async () => new Set([ADMIN_ID]),
        });
      }
      return void handleAdminCurriculumRequest(req, res, {
        verifyAdmin: async () => ({ user: { id: ADMIN_ID } as User, supabaseAdmin: db.client }),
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

async function callCms(
  baseUrl: string,
  body: Record<string, unknown>,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${baseUrl}/api/admin/curriculum`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, json };
}

function makeFakeStore(confirmResult = true) {
  const confirmCalls: Array<{ title: string; message: string; confirmLabel?: string }> = [];
  const toastCalls: Array<{ text: string; variant?: string }> = [];
  return {
    confirmCalls,
    toastCalls,
    supabase: { user: signal(null) },
    toggleTheme() {},
    showToast(text: string, variant = 'default') {
      toastCalls.push({ text, variant });
    },
    async askConfirm(title: string, message: string, confirmLabel?: string) {
      confirmCalls.push({ title, message, confirmLabel });
      return confirmResult;
    },
  };
}

// =====================================================================
// 1. SEQUENTIAL NESTED TRACK CREATION WITHOUT MANUAL IDs
// =====================================================================

test('CMS Redesign 1: Nested Track Builder creates track, multiple levels (with roadmapNote), and lessons sequentially without manual IDs', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    const builder = createEmptyTrackBuilder();
    builder.name = 'React & Next.js Mastery';
    builder.description = 'Build modern full-stack React applications';
    builder.accentColor = '#0891b2';

    const lvl1 = createEmptyLevelDraft({
      name: 'Level 1: Components & State',
      description: 'JSX, Props, Hooks',
    });
    lvl1.roadmapNote = {
      enabled: true,
      title: 'JavaScript First',
      text: 'Complete core JS async & modules before React.',
      required: ['js1-1'],
      links: [{ label: 'Review JavaScript', subjectId: 'js' }],
    };

    const les1 = createEmptyLessonDraft({
      title: 'React State & Hooks',
      difficulty: 'Beginner',
      studyTime: '50 min',
      description: 'Master useState and useEffect cleanly.',
      keywords: ['hooks', 'state', 'react'],
      learningOutcomes: ['Manage component state safely', 'Avoid stale closures in effects'],
      completionChecklist: [{ text: 'Build counter hook' }, { text: 'Explain effect cleanup' }],
      arResources: [
        {
          title: 'كورس React بالعربي',
          url: 'https://example.com/react-ar',
          type: 'YouTube Courses & Videos',
          author: 'Tarmeez',
          format: 'Video',
          duration: '35m',
          why: 'Clear Arabic walkthrough',
          cta: 'Watch',
        },
      ],
      enResources: [
        {
          title: 'React Official State Docs',
          url: 'https://react.dev/learn/state-a-components-memory',
          type: 'Official Documentation',
          author: 'React Team',
          format: 'Docs',
          why: 'Authoritative mental model',
          cta: 'Open',
        },
      ],
      exercises: [
        {
          title: 'Build Filterable Todo App',
          level: 'Easy',
          topic: 'React Hooks',
          url: 'https://example.com/todo-ex',
          description: 'Implement add, toggle, and filter.',
        },
      ],
    });
    lvl1.lessons.push(les1);

    const lvl2 = createEmptyLevelDraft({
      name: 'Level 2: Next.js App Router',
      description: 'SSR and API Routes',
    });
    lvl2.lessons.push(
      createEmptyLessonDraft({
        title: 'Server Components Basics',
        difficulty: 'Intermediate',
      }),
    );

    builder.levels.push(lvl1, lvl2);

    assert.deepEqual(validateTrackBuilderState(builder), []);

    const saveRes = await saveNestedTrackDraft(builder, async (action, payload, method) => {
      const r = await callCms(baseUrl, { action, ...payload }, method);
      assert.equal(r.status, 200, `Expected 200 for ${action}: ${JSON.stringify(r.json)}`);
      return { ok: true, id: String(r.json['id'] || '') };
    });

    assert.equal(saveRes.ok, true);
    assert.ok(saveRes.draft.savedTrackId);
    assert.equal(saveRes.draft.levels.length, 2);
    assert.ok(saveRes.draft.levels[0].savedId);
    assert.ok(saveRes.draft.levels[0].lessons[0].savedId);
    assert.ok(saveRes.draft.levels[1].savedId);
    assert.ok(saveRes.draft.levels[1].lessons[0].savedId);
    assert.equal(countSavedVsUnsavedNodes(saveRes.draft).unsavedItems, 0);

    // Verify full persisted data in draft API response
    const draftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const draftJson = (await draftRes.json()) as AdminCurriculumResponse;
    const savedTrack = draftJson.tracks.find((t) => t.trackId === saveRes.draft.savedTrackId);
    assert.ok(savedTrack);
    assert.equal(savedTrack.levels.length, 2);
    assert.equal(savedTrack.levels[0].hasRoadmapNote, true);
    assert.equal(savedTrack.levels[0].roadmapNote?.title, 'JavaScript First');
    assert.deepEqual(savedTrack.levels[0].roadmapNote?.required, ['js1-1']);
    assert.equal(savedTrack.levels[0].lessons[0].lesson.mainResources.ar.length, 1);
    assert.equal(savedTrack.levels[0].lessons[0].lesson.mainResources.en.length, 1);
    assert.deepEqual(savedTrack.levels[0].lessons[0].lesson.mainResources.ar[0].legacyIds, []);
    assert.equal(savedTrack.levels[0].lessons[0].lesson.exercises.length, 1);
    assert.equal(savedTrack.levels[0].lessons[0].lesson.completionChecklist.length, 2);
  });
});

// =====================================================================
// 2. UNIQUE AUTO-GENERATED SLUG IDs ON DUPLICATES & NON-ASCII
// =====================================================================

test('CMS Redesign 2: Auto-generated IDs remain unique on duplicate or Arabic-only names across tracks, levels, lessons, and milestones', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    const t1 = await callCms(baseUrl, { action: 'createTrack', name: 'Backend Engineering' });
    const t2 = await callCms(baseUrl, { action: 'createTrack', name: 'Backend Engineering' });
    const tAr = await callCms(baseUrl, { action: 'createTrack', name: 'تطوير الويب' });
    assert.equal(t1.status, 200);
    assert.equal(t2.status, 200);
    assert.equal(tAr.status, 200);
    assert.notEqual(t1.json['id'], t2.json['id']);
    assert.ok(String(t2.json['id']).startsWith('backend-engineering-'));
    assert.ok(String(tAr.json['id']).startsWith('track-'));

    const trackId = String(t1.json['id']);
    const l1 = await callCms(baseUrl, { action: 'createLevel', trackId, name: 'Basics' });
    const l2 = await callCms(baseUrl, { action: 'createLevel', trackId, name: 'Basics' });
    assert.equal(l1.status, 200);
    assert.equal(l2.status, 200);
    assert.notEqual(l1.json['id'], l2.json['id']);

    const levelId = String(l1.json['id']);
    const les1 = await callCms(baseUrl, { action: 'createLesson', trackId, levelId, title: 'Intro' });
    const les2 = await callCms(baseUrl, { action: 'createLesson', trackId, levelId, title: 'Intro' });
    assert.equal(les1.status, 200);
    assert.equal(les2.status, 200);
    assert.notEqual(les1.json['id'], les2.json['id']);

    const m1 = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Stage X',
      title: 'Milestone Alpha',
      target: trackId,
    });
    const m2 = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Stage X',
      title: 'Milestone Alpha',
      target: trackId,
    });
    assert.equal(m1.status, 200);
    assert.equal(m2.status, 200);
    assert.notEqual(m1.json['id'], m2.json['id']);
  });
});

// =====================================================================
// 3 & 4 & 5. STUDENT PROGRESS ID / legacyKey / legacyIds PRESERVATION
// =====================================================================

test('CMS Redesign 3-5: Hydrating & saving an existing seeded track preserves all IDs, legacyKey, legacyIds, and canonical progress counts', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    const draftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const draftJson = (await draftRes.json()) as AdminCurriculumResponse;
    const jsTrack = draftJson.tracks.find((t) => t.trackId === 'js');
    assert.ok(jsTrack);

    const originalLesson: LessonItem = jsTrack.levels[0].lessons[0].lesson;
    const firstCheck = originalLesson.completionChecklist[0];
    const checkId = getChecklistCanonicalId(originalLesson.id, firstCheck, 0);
    const firstRes = originalLesson.mainResources.ar[0];
    const resId = firstRes.id;
    const firstEx = originalLesson.exercises[0];
    const exId = getExerciseCanonicalId(originalLesson.id, firstEx, 0);

    const builder = hydrateTrackBuilderFromTrack(jsTrack);
    builder.levels[0].lessons[0].title = `${originalLesson.title} (Updated Copy)`;
    builder.levels[0].lessons[0].isDirty = true;

    const saved = await saveNestedTrackDraft(builder, async (action, payload, method) => {
      const r = await callCms(baseUrl, { action, ...payload }, method);
      assert.equal(r.status, 200);
      return { ok: true, id: String(r.json['id'] || '') };
    });
    assert.equal(saved.ok, true);

    const updatedDraftRes = await fetch(`${baseUrl}/api/admin/curriculum?mode=draft`);
    const updatedDraftJson = (await updatedDraftRes.json()) as AdminCurriculumResponse;
    const updatedLesson = updatedDraftJson.tracks
      .find((t) => t.trackId === 'js')!
      .levels[0].lessons[0].lesson;

    assert.equal(updatedLesson.id, originalLesson.id);
    assert.equal(getChecklistCanonicalId(updatedLesson.id, updatedLesson.completionChecklist[0], 0), checkId);
    assert.equal(updatedLesson.mainResources.ar[0].id, resId);
    assert.deepEqual(updatedLesson.mainResources.ar[0].legacyIds, firstRes.legacyIds);
    assert.equal(getExerciseCanonicalId(updatedLesson.id, updatedLesson.exercises[0], 0), exId);

    // Existing student progress counts remain intact against edited lesson
    assert.equal(countCanonicalChecklists({ [checkId]: true }, [updatedLesson]), 1);
    assert.equal(countCanonicalResources({ [resId]: true }, [updatedLesson]), 1);
    assert.equal(countCanonicalExercises({ [exId]: true }, [updatedLesson]), 1);
  });
});

// =====================================================================
// 6. PARTIAL SAVE FAILURE RECOVERY WITHOUT DUPLICATION
// =====================================================================

test('CMS Redesign 6: Mid-save failure preserves unsaved edits, records saved IDs, and Resume creates zero duplicates', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    const builder = createEmptyTrackBuilder();
    builder.name = 'Cloud Architecture';
    const lvl1 = createEmptyLevelDraft({ name: 'Containers & Docker' });
    lvl1.lessons.push(
      createEmptyLessonDraft({ title: 'Docker Images' }),
      createEmptyLessonDraft({ title: 'Docker Compose' }),
    );
    builder.levels.push(lvl1);

    let failNextLessonCreate = true;
    let createLessonCalls = 0;

    const firstAttempt = await saveNestedTrackDraft(builder, async (action, payload, method) => {
      if (action === 'createLesson') {
        createLessonCalls++;
        if (createLessonCalls === 2 && failNextLessonCreate) {
          failNextLessonCreate = false;
          throw new Error('Simulated transient network drop');
        }
      }
      const r = await callCms(baseUrl, { action, ...payload }, method);
      assert.equal(r.status, 200);
      return { ok: true, id: String(r.json['id'] || '') };
    });

    assert.equal(firstAttempt.ok, false);
    assert.ok(firstAttempt.draft.savedTrackId);
    assert.ok(firstAttempt.draft.levels[0].savedId);
    assert.ok(firstAttempt.draft.levels[0].lessons[0].savedId);
    assert.equal(firstAttempt.draft.levels[0].lessons[1].savedId, undefined);
    assert.equal(firstAttempt.draft.levels[0].lessons[1].saveState, 'error');
    assert.equal(firstAttempt.draft.levels[0].lessons[1].title, 'Docker Compose');
    assert.equal(firstAttempt.summary.savedSteps.length, 3);
    assert.match(firstAttempt.summary.failedStep || '', /Docker Compose/);

    // Resume from failed snapshot — track, level, and lesson 1 must NOT be recreated!
    const retryActions: string[] = [];
    const secondAttempt = await saveNestedTrackDraft(
      firstAttempt.draft,
      async (action, payload, method) => {
        retryActions.push(action);
        const r = await callCms(baseUrl, { action, ...payload }, method);
        assert.equal(r.status, 200);
        return { ok: true, id: String(r.json['id'] || '') };
      },
    );

    assert.equal(secondAttempt.ok, true);
    assert.deepEqual(retryActions, ['createLesson']);
    const cloudTracks = db.state.tracks.filter((t) => t['name'] === 'Cloud Architecture');
    assert.equal(cloudTracks.length, 1);
    const cloudLevels = db.state.levels.filter((l) => l['track_id'] === cloudTracks[0]['id']);
    assert.equal(cloudLevels.length, 1);
    const cloudLessons = db.state.lessons.filter((l) => l['level_id'] === cloudLevels[0]['id']);
    assert.equal(cloudLessons.length, 2);
  });
});

// =====================================================================
// 7. MILESTONE SELECTOR VALIDATION & CIRCULAR PREREQUISITE REJECTION
// =====================================================================

test('CMS Redesign 7: Milestone validation and API reject invalid references, self-prerequisites, and A -> B -> A cycles', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    // Create two structured milestones: A and B
    const msA = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Stage A',
      title: 'Milestone A',
      target: 'js',
      required: ['js1-1'],
    });
    assert.equal(msA.status, 200);
    const idA = String(msA.json['id']);

    const msB = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Stage B',
      title: 'Milestone B',
      target: 'ts',
      prerequisites: [idA],
    });
    assert.equal(msB.status, 200);
    const idB = String(msB.json['id']);

    // Client-side cycle & ref validation helper
    const cycleCheck = detectMilestoneCycle(
      [
        { id: idA, prerequisites: [] },
        { id: idB, prerequisites: [idA] },
      ],
      { id: idA, prerequisites: [idB] },
    );
    assert.equal(cycleCheck.hasCycle, true);

    const clientRefErrors = validateMilestoneReferences(
      {
        id: idA,
        stage: 'Stage A',
        title: 'Milestone A',
        target: 'missing-track',
        secondaryTarget: 'missing-track',
        required: ['nonexistent-lesson'],
        recommended: [],
        prerequisites: [idA],
      },
      {
        validTrackIds: new Set(['js', 'ts']),
        validLessonIds: new Set(['js1-1']),
        existingMilestones: [{ id: idA, prerequisites: [] }],
        isCreate: false,
      },
    );
    assert.ok(clientRefErrors.length >= 3);

    // Server-side rejection for circular dependency A -> B -> A
    const cycleRes = await callCms(
      baseUrl,
      {
        action: 'updateMilestone',
        milestoneId: idA,
        stage: 'Stage A',
        title: 'Milestone A',
        target: 'js',
        prerequisites: [idB],
      },
      'PATCH',
    );
    assert.equal(cycleRes.status, 400);

    // Server-side rejection for self-prerequisite & invalid required lesson ID
    const selfRes = await callCms(
      baseUrl,
      {
        action: 'updateMilestone',
        milestoneId: idA,
        stage: 'Stage A',
        title: 'Milestone A',
        target: 'js',
        prerequisites: [idA],
      },
      'PATCH',
    );
    assert.equal(selfRes.status, 400);

    const badLessonRes = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Stage Bad',
      title: 'Broken Milestone',
      target: 'js',
      required: ['does-not-exist'],
    });
    assert.equal(badLessonRes.status, 400);
  });
});

// =====================================================================
// 8 & 9. MILESTONE & LEVEL/LESSON ARCHIVE / RESTORE / REORDER / SAFE DELETE
// =====================================================================

test('CMS Redesign 8-9: Safe delete removes unused draft items cleanly, returns 409 ARCHIVE_REQUIRED for published or referenced items, and preserves roadmapNote on partial updates', async () => {
  const db = createFullCmsDb({ progressRows: [{ user_id: STUDENT_ID, lessons: { 'js1-1': true } }] });
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    // Published level/lesson/milestone cannot be hard-deleted -> 409 ARCHIVE_REQUIRED
    const pubLvlId = SUBJECTS[0].levels[0].id;
    const pubLessonId = SUBJECTS[0].levels[0].lessons[0].id;
    const pubMsId = MILESTONES[0].id;

    assert.equal((await callCms(baseUrl, { action: 'deleteLevel', levelId: pubLvlId }, 'PATCH')).status, 409);
    assert.equal((await callCms(baseUrl, { action: 'deleteLesson', lessonId: pubLessonId }, 'PATCH')).status, 409);
    assert.equal((await callCms(baseUrl, { action: 'deleteMilestone', milestoneId: pubMsId }, 'PATCH')).status, 409);

    // Unpublished draft level with roadmapNote + lesson can be edited partially and safely deleted
    const newLvl = await callCms(baseUrl, {
      action: 'createLevel',
      trackId: 'js',
      name: 'Temp Draft Level',
      roadmapNote: {
        title: 'Read Me',
        text: 'Draft note text',
        required: ['js1-1'],
        links: [],
      },
    });
    assert.equal(newLvl.status, 200);
    const tempLvlId = String(newLvl.json['id']);

    // Partial update omitting roadmapNote preserves existing roadmap_note
    const partialLvlUpdate = await callCms(
      baseUrl,
      { action: 'updateLevel', levelId: tempLvlId, name: 'Temp Draft Level v2' },
      'PATCH',
    );
    assert.equal(partialLvlUpdate.status, 200);
    assert.equal(
      (db.state.levels.find((l) => l['id'] === tempLvlId)?.['roadmap_note'] as { title?: string })?.title,
      'Read Me',
    );

    const newLes = await callCms(baseUrl, {
      action: 'createLesson',
      trackId: 'js',
      levelId: tempLvlId,
      title: 'Temp Draft Lesson',
    });
    assert.equal(newLes.status, 200);
    const tempLesId = String(newLes.json['id']);

    // Simulate student progress on the draft lesson -> neither lesson nor parent level can be hard-deleted (409)
    db.state.progress.push({ user_id: STUDENT_ID, lessons: { [tempLesId]: true } });
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteLevel', levelId: tempLvlId }, 'PATCH')).status,
      409,
    );

    // Clear that simulated progress row so unpublished unreferenced lesson + level delete cleanly -> 200
    db.state.progress.pop();
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteLesson', lessonId: tempLesId }, 'PATCH')).status,
      200,
    );
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteLevel', levelId: tempLvlId }, 'PATCH')).status,
      200,
    );

    // Unpublished milestones: referenced as prerequisite -> 409; unreferenced -> 200 delete
    const mBase = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Draft 1',
      title: 'Draft Base',
      target: 'js',
    });
    const mChild = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Draft 2',
      title: 'Draft Child',
      target: 'ts',
      prerequisites: [mBase.json['id']],
    });
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteMilestone', milestoneId: mBase.json['id'] }, 'PATCH')).status,
      409,
    );
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteMilestone', milestoneId: mChild.json['id'] }, 'PATCH')).status,
      200,
    );
    assert.equal(
      (await callCms(baseUrl, { action: 'deleteMilestone', milestoneId: mBase.json['id'] }, 'PATCH')).status,
      200,
    );
  });
});

// =====================================================================
// 10. DRAFT ISOLATION UNTIL EXPLICIT PUBLISH
// =====================================================================

test('CMS Redesign 10: Draft builder changes stay isolated from public curriculum and overview until explicit publishDraft', async () => {
  const db = createFullCmsDb();
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    const trackCreate = await callCms(baseUrl, {
      action: 'createTrack',
      name: 'Unpublished Draft Track',
    });
    assert.equal(trackCreate.status, 200);
    const lvlCreate = await callCms(baseUrl, {
      action: 'createLevel',
      trackId: trackCreate.json['id'],
      name: 'Draft Level',
    });
    assert.equal(lvlCreate.status, 200);
    await callCms(baseUrl, {
      action: 'createLesson',
      trackId: trackCreate.json['id'],
      levelId: lvlCreate.json['id'],
      title: 'Draft Lesson 1',
    });

    const pubBefore = (await (await fetch(`${baseUrl}/api/curriculum`)).json()) as {
      subjects: SubjectItem[];
      milestones: MilestoneItem[];
    };
    assert.equal(pubBefore.subjects.some((s) => s.id === trackCreate.json['id']), false);

    const overviewBefore = (await (await fetch(`${baseUrl}/api/admin/overview`)).json()) as {
      trackEngagement: Array<{ trackId: string }>;
    };
    assert.equal(
      overviewBefore.trackEngagement.some((t) => t.trackId === trackCreate.json['id']),
      false,
    );

    const publishRes = await callCms(baseUrl, { action: 'publishDraft', notes: 'Release v2' });
    assert.equal(publishRes.status, 200);

    const pubAfter = (await (await fetch(`${baseUrl}/api/curriculum`)).json()) as {
      subjects: SubjectItem[];
    };
    assert.equal(pubAfter.subjects.some((s) => s.id === trackCreate.json['id']), true);
  });
});

// =====================================================================
// 11. UI COMPONENTS, CONFIRMATION PROMPTS & STRICT CODE SAFETY CHECKS
// =====================================================================

test('CMS Redesign 11: Builder and Milestone Manager components work cleanly with askConfirm and follow Angular 21 / safety prohibitions', async () => {
  const store = makeFakeStore(false);
  const mutateCalls: Array<{ action: string; payload: Record<string, unknown> }> = [];
  const fakeAdminApi = {
    async mutateCurriculum(action: string, payload: Record<string, unknown>) {
      mutateCalls.push({ action, payload });
      return { ok: true, id: 'generated-id' };
    },
  };

  const env = createEnvironmentInjector(
    [
      { provide: AdminApiService, useValue: fakeAdminApi },
      { provide: TrackerStoreService, useValue: store },
      { provide: ActivatedRoute, useValue: { queryParamMap: of(new Map()) } },
      { provide: Router, useValue: { navigateByUrl: async () => true } },
      { provide: DestroyRef, useValue: { onDestroy() {} } },
    ],
    EnvironmentInjector.create ? undefined : (undefined as never),
  );

  try {
    const dashboard = runInInjectionContext(env, () => new AdminDashboardComponent());
    dashboard.openNewTrackEditor();
    assert.ok(dashboard.nestedTrackBuilderState());
    assert.equal(dashboard.nestedTrackBuilderState()?.mode, 'create');

    const builderCmp = runInInjectionContext(env, () => new AdminTrackBuilderComponent());
    const nonEmptyDraft = createEmptyTrackBuilder();
    nonEmptyDraft.name = 'Custom Track';
    const lvl = createEmptyLevelDraft({
      name: 'Level With Lesson',
      lessons: [createEmptyLessonDraft({ title: 'Lesson 1' })],
    });
    nonEmptyDraft.levels.push(lvl);
    builderCmp.draft.set(nonEmptyDraft);

    // askConfirm returned false -> level must NOT be removed
    await builderCmp.removeOrDeleteLevel(0);
    assert.equal(store.confirmCalls.length, 1);
    assert.equal(builderCmp.draft().levels.length, 1);

    // Preview build uses live unsaved draft data cleanly
    const previewLes = buildAdminPreviewLesson(builderCmp.draft().levels[0].lessons[0]);
    assert.equal(previewLes.title, 'Lesson 1');

    // Milestone Manager component creates and checks cycles safely
    const msCmp = runInInjectionContext(env, () => new AdminMilestoneManagerComponent());
    msCmp.openNewMilestone();
    assert.ok(msCmp.editorDraft());

    // Source-level compliance checks across admin & shared modal components
    const adminFiles = [
      'src/app/features/admin/admin-dashboard.component.ts',
      'src/app/features/admin/admin-track-builder.component.ts',
      'src/app/features/admin/admin-milestone-manager.component.ts',
      'src/app/features/admin/lesson-preview.component.ts',
      'src/app/features/shared/confirm-modal.component.ts',
    ];
    for (const rel of adminFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      assert.equal(src.includes('FREE_PREVIEW_LESSON_IDS'), false, `${rel} must not contain FREE_PREVIEW_LESSON_IDS`);
      assert.equal(src.includes('window.confirm'), false, `${rel} must not use window.confirm`);
      assert.equal(src.includes('window.alert'), false, `${rel} must not use window.alert`);
      assert.equal(src.includes('ngModel'), false, `${rel} must not use ngModel`);
      assert.equal(src.includes('standalone: true'), false, `${rel} must not declare standalone: true`);
    }
  } finally {
    env.destroy();
  }
});

// =====================================================================
// 12. SAFE DELETE TRACK CASCADE & 409 ARCHIVE FALLBACK GUARDS
// =====================================================================

test('CMS Redesign 12: deleteTrack safely deletes unpublished unreferenced tracks with child levels/lessons and enforces 409 ARCHIVE_REQUIRED otherwise', async () => {
  const db = createFullCmsDb({ progressRows: [{ user_id: STUDENT_ID, lessons: { 'js1-1': true } }] });
  await runCmsServer(db, async (baseUrl) => {
    await callCms(baseUrl, { action: 'seedBaseline' });

    // Published baseline track cannot be deleted -> 409 ARCHIVE_REQUIRED
    const pubDelete = await callCms(baseUrl, { action: 'deleteTrack', trackId: SUBJECTS[0].id }, 'PATCH');
    assert.equal(pubDelete.status, 409);
    assert.equal(pubDelete.json['code'], 'ARCHIVE_REQUIRED');

    // Unpublished draft track with nested level & lesson
    const trRes = await callCms(baseUrl, { action: 'createTrack', name: 'Disposable Track' });
    assert.equal(trRes.status, 200);
    const trackId = String(trRes.json['id']);

    const lvRes = await callCms(baseUrl, { action: 'createLevel', trackId, name: 'Disposable Level' });
    assert.equal(lvRes.status, 200);
    const levelId = String(lvRes.json['id']);

    const leRes = await callCms(baseUrl, { action: 'createLesson', trackId, levelId, title: 'Disposable Lesson' });
    assert.equal(leRes.status, 200);
    const lessonId = String(leRes.json['id']);

    // Referenced by a draft milestone -> 409 ARCHIVE_REQUIRED
    const msRef = await callCms(baseUrl, {
      action: 'createMilestone',
      stage: 'Draft Stage',
      title: 'Ref Track Milestone',
      target: trackId,
    });
    assert.equal(msRef.status, 200);
    const msId = String(msRef.json['id']);

    const refBlocked = await callCms(baseUrl, { action: 'deleteTrack', trackId }, 'PATCH');
    assert.equal(refBlocked.status, 409);
    assert.equal(refBlocked.json['code'], 'ARCHIVE_REQUIRED');

    // Remove milestone reference, then simulate student progress on lesson -> 409 ARCHIVE_REQUIRED
    assert.equal((await callCms(baseUrl, { action: 'deleteMilestone', milestoneId: msId }, 'PATCH')).status, 200);
    db.state.progress.push({ user_id: STUDENT_ID, lessons: { [lessonId]: true } });
    const progressBlocked = await callCms(baseUrl, { action: 'deleteTrack', trackId }, 'PATCH');
    assert.equal(progressBlocked.status, 409);
    assert.equal(progressBlocked.json['code'], 'ARCHIVE_REQUIRED');

    // Clear simulated student progress -> deleteTrack cascades levels & lessons cleanly
    db.state.progress.pop();
    const okDelete = await callCms(baseUrl, { action: 'deleteTrack', trackId }, 'PATCH');
    assert.equal(okDelete.status, 200);
    assert.equal(okDelete.json['deleted'], true);
    assert.equal(okDelete.json['deletedLevelsCount'], 1);
    assert.equal(okDelete.json['deletedLessonsCount'], 1);
    assert.equal(db.state.tracks.some((t) => t['id'] === trackId), false);
    assert.equal(db.state.levels.some((l) => l['id'] === levelId), false);
    assert.equal(db.state.lessons.some((l) => l['id'] === lessonId), false);
    assert.ok(db.state.auditLogs.some((log) => log['action'] === 'curriculum.track.deleted'));
  });
});

// =====================================================================
// 13. UI DELETE ACTIONS, ARCHIVE FALLBACK & THEME CONTRAST / RESPONSIVE CSS
// =====================================================================

test('CMS Redesign 13: Dashboard, Track Builder & Milestone Manager wire delete actions with archive fallback and high-contrast CSS tokens', async () => {
  const store = makeFakeStore(true);
  const mutateCalls: Array<{ action: string; payload: Record<string, unknown> }> = [];
  let forceArchiveFallback = false;

  const fakeAdminApi = {
    async mutateCurriculum(action: string, payload: Record<string, unknown>) {
      mutateCalls.push({ action, payload });
      if (forceArchiveFallback && action.startsWith('delete')) {
        throw new AdminApiError(
          'Published or referenced item cannot be deleted.',
          409,
          'ARCHIVE_REQUIRED',
        );
      }
      return { ok: true, id: 'ok-id' };
    },
    async getCurriculum() {
      return { ok: true, tracks: [], milestones: [], totals: {} } as unknown as AdminCurriculumResponse;
    },
  };

  const env = createEnvironmentInjector(
    [
      { provide: AdminApiService, useValue: fakeAdminApi },
      { provide: TrackerStoreService, useValue: store },
      { provide: ActivatedRoute, useValue: { queryParamMap: of(new Map()) } },
      { provide: Router, useValue: { navigateByUrl: async () => true } },
      { provide: DestroyRef, useValue: { onDestroy() {} } },
    ],
    undefined as unknown as EnvironmentInjector,
  );

  try {
    const dashboard = runInInjectionContext(env, () => new AdminDashboardComponent());
    // Stub loadCurriculum to avoid network call in unit injector test
    (dashboard as unknown as { loadCurriculum: () => Promise<void> }).loadCurriculum = async () => {};

    await dashboard.deleteCurriculumTrack({
      trackId: 'draft-track',
      trackName: 'Draft Track',
    } as never);
    await dashboard.deleteCurriculumLevel({
      id: 'draft-lvl',
      name: 'Draft Level',
    } as never);
    await dashboard.deleteCurriculumLesson({
      id: 'draft-les',
      title: 'Draft Lesson',
    } as never);

    assert.deepEqual(
      mutateCalls.map((c) => c.action),
      ['deleteTrack', 'deleteLevel', 'deleteLesson'],
    );

    // 409 ARCHIVE_REQUIRED automatically offers & triggers archive action
    forceArchiveFallback = true;
    mutateCalls.length = 0;
    await dashboard.deleteCurriculumTrack({
      trackId: 'pub-track',
      trackName: 'Published Track',
    } as never);
    assert.deepEqual(
      mutateCalls.map((c) => c.action),
      ['deleteTrack', 'archiveTrack'],
    );

    // Track builder Delete Track triggers deleteTrack & closeAfter: true
    forceArchiveFallback = false;
    mutateCalls.length = 0;
    const builderCmp = runInInjectionContext(env, () => new AdminTrackBuilderComponent());
    const builderDraft = createEmptyTrackBuilder();
    builderDraft.savedTrackId = 'saved-draft-track';
    builderDraft.name = 'Saved Draft Track';
    builderCmp.draft.set(builderDraft);
    const savedEvents: Array<{ closeAfter: boolean }> = [];
    builderCmp.savedDraftChanged.subscribe((ev) => savedEvents.push(ev));
    await builderCmp.deleteSavedTrack();
    assert.deepEqual(
      mutateCalls.map((c) => c.action),
      ['deleteTrack'],
    );
    assert.deepEqual(savedEvents, [{ closeAfter: true }]);

    // Milestone Manager Delete from Edit modal clears editorDraft
    mutateCalls.length = 0;
    const msCmp = runInInjectionContext(env, () => new AdminMilestoneManagerComponent());
    msCmp.openEditMilestone({
      id: 'ms-draft-1',
      stage: 'Stage 8',
      title: 'Draft Milestone',
      description: '',
      target: 'js',
      next: '',
      required: [],
      recommended: [],
      prerequisites: [],
      skills: [],
      parallel: [],
    });
    assert.ok(msCmp.editorDraft());
    await msCmp.deleteCurrentMilestone();
    assert.equal(msCmp.editorDraft(), null);
    assert.deepEqual(
      mutateCalls.map((c) => c.action),
      ['deleteMilestone'],
    );

    // Verify theme contrast CSS rules & delete buttons exist across files
    const stylesCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles.css'), 'utf8');
    for (const token of [
      'color-scheme: light;',
      'color-scheme: dark;',
      '--input-bg:',
      '--input-text:',
      '--option-bg:',
      ':-webkit-autofill',
      'textarea:focus-visible',
      '.admin-danger-btn-solid',
      '.admin-warn-btn',
      '@media (max-width: 768px)',
      '@media (max-width: 480px)',
    ]) {
      assert.ok(stylesCss.includes(token), `styles.css must include ${token}`);
    }

    const dashSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/features/admin/admin-dashboard.component.ts'),
      'utf8',
    );
    assert.ok(dashSrc.includes('deleteCurriculumTrack(track)'));
    assert.ok(dashSrc.includes('deleteCurriculumLevel(lvl)'));
    assert.ok(dashSrc.includes('deleteCurriculumLesson(les)'));

    const builderSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/features/admin/admin-track-builder.component.ts'),
      'utf8',
    );
    assert.ok(builderSrc.includes('deleteSavedTrack()'));
    assert.ok(builderSrc.includes('Delete Level'));
    assert.ok(builderSrc.includes('Delete Lesson'));

    const msSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/features/admin/admin-milestone-manager.component.ts'),
      'utf8',
    );
    assert.ok(msSrc.includes('deleteCurrentMilestone()'));
    assert.ok(msSrc.includes('deleteOrFallbackArchive(ms)'));
  } finally {
    env.destroy();
  }
});
