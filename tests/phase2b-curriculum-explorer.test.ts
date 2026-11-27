import '@angular/compiler';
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
import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  handleAdminCurriculumRequest,
  normalizeCurriculumDifficultyFilter,
  normalizeCurriculumPreviewFilter,
  normalizeCurriculumSearch,
  normalizeCurriculumTrackFilter,
  sanitizeGuestPreviewPolicy,
} from '../api/admin/curriculum';
import { verifySuperAdmin } from '../server-lib/admin-auth';
import {
  buildFreePreviewLessonIds,
  isLessonEligibleForGuestPreview,
} from '../src/app/core/config/access-policy';
import { SUBJECTS } from '../src/app/core/data/curriculum.data';
import type { AdminCurriculumLesson, AdminCurriculumResponse } from '../src/app/core/models/curriculum.models';
import {
  LessonPreviewComponent,
  sanitizePreviewHttpUrl,
} from '../src/app/features/admin/lesson-preview.component';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_1_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_2_ID = '33333333-3333-4333-8333-333333333333';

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

interface FakeCurriculumDbOptions {
  missingProgress?: boolean;
  missingCustomResources?: boolean;
  missingCustomRoadmaps?: boolean;
  missingPlatformSettings?: boolean;
  guestPreviewEnabled?: boolean;
  freeLessonsPerTrack?: number;
}

function createFakeCurriculumSupabase(options: FakeCurriculumDbOptions = {}) {
  const authUsers: User[] = [
    {
      id: ADMIN_ID,
      email: 'admin@rababtech.com',
      created_at: '2026-01-01T00:00:00Z',
      email_confirmed_at: '2026-01-01T00:01:00Z',
    } as User,
    {
      id: STUDENT_1_ID,
      email: 'salma@example.com',
      created_at: '2026-11-20T10:00:00Z',
      email_confirmed_at: '2026-11-20T10:05:00Z',
    } as User,
    {
      id: STUDENT_2_ID,
      email: 'omar@example.com',
      created_at: '2026-11-21T10:00:00Z',
      email_confirmed_at: '2026-11-21T10:05:00Z',
    } as User,
  ];

  // Notice ADMIN_ID intentionally has fake progress/resource/roadmap rows in DB to prove admin exclusion!
  const progressRows = [
    {
      user_id: ADMIN_ID,
      lessons: { 'js1-1': true, 'js1-2': true, 'ts1-1': true, 'alg1-1': true },
    },
    {
      user_id: STUDENT_1_ID,
      lessons: { 'js1-1': true, 'js1-2': true, 'ts1-1': true },
    },
    {
      user_id: STUDENT_2_ID,
      lessons: { 'js1-1': true },
    },
  ];

  const customResourceRows = [
    { id: 'cr-admin', user_id: ADMIN_ID, lesson_id: 'js1-1' },
    { id: 'cr-1', user_id: STUDENT_1_ID, lesson_id: 'js1-1' },
    { id: 'cr-2', user_id: STUDENT_2_ID, lesson_id: 'js1-1' },
  ];

  const customRoadmapRows = [
    { id: 'rm-admin', user_id: ADMIN_ID, subject_id: 'js', kind: 'track_custom' },
    { id: 'rm-1', user_id: STUDENT_1_ID, subject_id: 'js', kind: 'track_custom' },
  ];

  let auditInsertCalled = false;

  const supabaseMock = {
    auth: {
      admin: {
        async listUsers({ page = 1, perPage = 200 }: { page?: number; perPage?: number }) {
          const start = (page - 1) * perPage;
          return { data: { users: authUsers.slice(start, start + perPage) }, error: null };
        },
      },
    },
    from(table: string) {
      const execute = async () => {
        if (table === 'platform_admins') {
          return { data: [{ user_id: ADMIN_ID }], error: null };
        }
        if (table === 'platform_settings') {
          if (options.missingPlatformSettings) {
            return {
              data: null,
              error: { code: '42P01', message: 'relation "public.platform_settings" does not exist' },
            };
          }
          return {
            data: [
              { key: 'registration_enabled', value: true, is_public: true },
              {
                key: 'guest_preview_mode',
                value: {
                  enabled: options.guestPreviewEnabled ?? true,
                  freeLessonsPerTrack: options.freeLessonsPerTrack ?? 1,
                },
                is_public: true,
              },
            ],
            error: null,
          };
        }
        if (table === 'user_progress') {
          if (options.missingProgress) {
            return {
              data: null,
              error: { code: '42P01', message: 'relation "public.user_progress" does not exist' },
            };
          }
          return { data: progressRows, error: null };
        }
        if (table === 'custom_resources') {
          if (options.missingCustomResources) {
            return {
              data: null,
              error: { code: '42P01', message: 'relation "public.custom_resources" does not exist' },
            };
          }
          return { data: customResourceRows, error: null };
        }
        if (table === 'custom_roadmaps') {
          if (options.missingCustomRoadmaps) {
            return {
              data: null,
              error: { code: '42P01', message: 'relation "public.custom_roadmaps" does not exist' },
            };
          }
          return { data: customRoadmapRows, error: null };
        }
        return { data: [], error: null };
      };

      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        in() {
          return chain;
        },
        insert() {
          if (table === 'admin_audit_logs') {
            auditInsertCalled = true;
          }
          return Promise.resolve({ error: null });
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return execute().then(onfulfilled, onrejected);
        },
      };

      return chain;
    },
  };

  return {
    supabaseAdmin: supabaseMock as unknown as SupabaseClient,
    wasAuditInsertCalled: () => auditInsertCalled,
  };
}

test('Helper validators & access policy boundaries (0-3, disabled, invalid, unpublished)', () => {
  assert.equal(normalizeCurriculumSearch('  closures\u0007  '), 'closures');
  assert.equal(normalizeCurriculumSearch('a'.repeat(200)).length, 120);
  assert.equal(normalizeCurriculumTrackFilter('JS'), 'js');
  assert.equal(normalizeCurriculumTrackFilter('unknown-track'), 'all');
  assert.equal(normalizeCurriculumDifficultyFilter('INTERMEDIATE'), 'Intermediate');
  assert.equal(normalizeCurriculumDifficultyFilter('expert'), 'all');
  assert.equal(normalizeCurriculumPreviewFilter('FREE'), 'free');
  assert.equal(normalizeCurriculumPreviewFilter('other'), 'all');

  assert.deepEqual(sanitizeGuestPreviewPolicy(null), { enabled: true, freeLessonsPerTrack: 1 });
  assert.deepEqual(sanitizeGuestPreviewPolicy({ enabled: false, freeLessonsPerTrack: 3 }), {
    enabled: false,
    freeLessonsPerTrack: 0,
  });
  assert.deepEqual(sanitizeGuestPreviewPolicy({ enabled: true, freeLessonsPerTrack: 99 }), {
    enabled: true,
    freeLessonsPerTrack: 3,
  });
  assert.deepEqual(sanitizeGuestPreviewPolicy({ enabled: true, freeLessonsPerTrack: Number.NaN }), {
    enabled: true,
    freeLessonsPerTrack: 1,
  });

  // Dynamic guest preview limit boundaries across all 5 official tracks
  assert.equal(buildFreePreviewLessonIds(1, false).size, 0);
  assert.equal(buildFreePreviewLessonIds(0, true).size, 0);
  assert.equal(buildFreePreviewLessonIds(Number.NaN, true).size, 0);
  assert.equal(buildFreePreviewLessonIds(1, true).size, SUBJECTS.length * 1);
  assert.equal(buildFreePreviewLessonIds(2, true).size, SUBJECTS.length * 2);
  assert.equal(buildFreePreviewLessonIds(3, true).size, SUBJECTS.length * 3);
  assert.equal(buildFreePreviewLessonIds(10, true).size, SUBJECTS.length * 3);

  const sampleLesson = SUBJECTS[0].levels[0].lessons[0];
  assert.equal(isLessonEligibleForGuestPreview(sampleLesson), true);
  assert.equal(
    isLessonEligibleForGuestPreview({ ...sampleLesson, isPublished: false }),
    false,
  );
  assert.equal(
    isLessonEligibleForGuestPreview({ ...sampleLesson, status: 'draft' }),
    false,
  );
  assert.equal(
    isLessonEligibleForGuestPreview({ ...sampleLesson, status: 'published' }),
    true,
  );
});

test('Auth & Method enforcement: 401 unauthenticated, 403 non-admin, 405 unsupported method', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key-for-unit-test';

  try {
    await withServer((req, res) => {
      void handleAdminCurriculumRequest(req, res, {
        verifyAdmin: verifySuperAdmin,
      });
    }, async (baseUrl) => {
      const noAuthRes = await fetch(`${baseUrl}/api/admin/curriculum`);
      assert.equal(noAuthRes.status, 401);
      assert.deepEqual(await noAuthRes.json(), { error: 'Authentication required.' });

      const postNoAuthRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
        method: 'POST',
      });
      assert.equal(postNoAuthRes.status, 401);

      const deleteRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
        method: 'DELETE',
      });
      assert.equal(deleteRes.status, 405);
      assert.equal(deleteRes.headers.get('allow'), 'GET, POST, PATCH');
    });

    await withServer((req, res) => {
      void handleAdminCurriculumRequest(req, res, {
        async verifyAdmin(_r, response) {
          response.statusCode = 403;
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ error: 'Access denied. Super Admin authorization required.' }));
          return null;
        },
      });
    }, async (baseUrl) => {
      const studentRes = await fetch(`${baseUrl}/api/admin/curriculum`, {
        headers: { Authorization: 'Bearer student-jwt' },
      });
      assert.equal(studentRes.status, 403);
    });
  } finally {
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
  }
});

test('GET /api/admin/curriculum: returns accurate engagement excluding admins, dynamic guest preview, and zero audit logs', async () => {
  const fake = createFakeCurriculumSupabase({
    guestPreviewEnabled: true,
    freeLessonsPerTrack: 2,
  });

  await withServer((req, res) => {
    void handleAdminCurriculumRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fake.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/admin/curriculum`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');

    const body = (await res.json()) as AdminCurriculumResponse;
    assert.equal(fake.wasAuditInsertCalled(), false);
    assert.equal(body.totalStudents, 2); // excludes ADMIN_ID
    assert.equal(body.studentsWithProgressCount, 2);
    assert.equal(body.guestPreviewPolicy.enabled, true);
    assert.equal(body.guestPreviewPolicy.freeLessonsPerTrack, 2);
    assert.equal(body.guestPreviewPolicy.source, 'database');
    assert.equal(body.totals.tracksCount, 5);
    assert.equal(body.totals.freePreviewLessonsCount, 10); // 2 per track * 5 tracks
    assert.equal(body.totals.totalLessonCompletions, 4); // STUDENT_1(3) + STUDENT_2(1), NOT ADMIN_ID!

    const jsTrack = body.tracks.find((t) => t.trackId === 'js');
    assert.ok(jsTrack);
    assert.equal(jsTrack.freePreviewCount, 2);
    assert.equal(jsTrack.totalLessonCompletions, 3); // js1-1 (2) + js1-2 (1)
    assert.equal(jsTrack.studentsWithProgressCount, 2);
    assert.equal(jsTrack.customRoadmapsCount, 1); // excludes rm-admin
    assert.equal(jsTrack.customResourcesCount, 2); // excludes cr-admin

    const js11 = jsTrack.levels[0].lessons[0];
    assert.equal(js11.id, 'js1-1');
    assert.equal(js11.guestPreviewEligible, true);
    assert.equal(js11.completedStudentsCount, 2);
    assert.equal(js11.completionRatePct, 100);
    assert.equal(js11.customResourcesCount, 2);

    const js13 = jsTrack.levels[0].lessons[2];
    assert.equal(js13.id, 'js1-3');
    assert.equal(js13.guestPreviewEligible, false);
    assert.equal(js13.completedStudentsCount, 0);
  });
});

test('GET /api/admin/curriculum: applies validated search, track, difficulty, and guest preview filters', async () => {
  const fake = createFakeCurriculumSupabase({
    guestPreviewEnabled: true,
    freeLessonsPerTrack: 1,
  });

  await withServer((req, res) => {
    void handleAdminCurriculumRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fake.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    const freeRes = await fetch(`${baseUrl}/api/admin/curriculum?preview=free`);
    assert.equal(freeRes.status, 200);
    const freeBody = (await freeRes.json()) as AdminCurriculumResponse;
    assert.equal(freeBody.filteredTotals.lessonsCount, 5);
    assert.equal(freeBody.totals.lessonsCount > 5, true);
    assert.ok(
      freeBody.tracks.every((t) =>
        t.levels.every((lvl) => lvl.lessons.every((les) => les.guestPreviewEligible)),
      ),
    );

    const tsSearchRes = await fetch(
      `${baseUrl}/api/admin/curriculum?track=ts&difficulty=Beginner&search=typescript`,
    );
    assert.equal(tsSearchRes.status, 200);
    const tsBody = (await tsSearchRes.json()) as AdminCurriculumResponse;
    assert.equal(tsBody.filters.track, 'ts');
    assert.equal(tsBody.filters.difficulty, 'Beginner');
    assert.equal(tsBody.tracks.length, 1);
    assert.equal(tsBody.tracks[0].trackId, 'ts');
    assert.ok(tsBody.filteredTotals.lessonsCount >= 1);
    assert.ok(
      tsBody.tracks[0].levels.every((lvl) =>
        lvl.lessons.every((les) => les.difficulty === 'Beginner'),
      ),
    );
  });
});

test('GET /api/admin/curriculum: handles disabled guest preview and missing optional DB tables gracefully', async () => {
  const fakeDegraded = createFakeCurriculumSupabase({
    missingProgress: true,
    missingCustomResources: true,
    missingCustomRoadmaps: true,
    missingPlatformSettings: true,
  });

  await withServer((req, res) => {
    void handleAdminCurriculumRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fakeDegraded.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/admin/curriculum`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as AdminCurriculumResponse;
    assert.equal(body.dataStatus.engagementDataReady, false);
    assert.equal(body.dataStatus.customResourcesTableReady, false);
    assert.equal(body.dataStatus.customRoadmapsTableReady, false);
    assert.equal(body.guestPreviewPolicy.source, 'default');
    assert.equal(body.guestPreviewPolicy.status, 'table_missing');
    assert.equal(body.totals.totalLessonCompletions, 0);
    assert.equal(body.tracks.length, 5);
  });

  const fakeDisabledGuest = createFakeCurriculumSupabase({
    guestPreviewEnabled: false,
    freeLessonsPerTrack: 0,
  });

  await withServer((req, res) => {
    void handleAdminCurriculumRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fakeDisabledGuest.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/admin/curriculum`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as AdminCurriculumResponse;
    assert.equal(body.guestPreviewPolicy.enabled, false);
    assert.equal(body.guestPreviewPolicy.freeLessonsPerTrack, 0);
    assert.equal(body.totals.freePreviewLessonsCount, 0);
    assert.equal(body.totals.protectedLessonsCount, body.totals.lessonsCount);
  });
});

test('Safe Read-Only Preview Component & AdminDashboardComponent static/behavioral safety checks', () => {
  // 1. Source guarantees: GET /api/admin/curriculum executes zero audit writes (only POST/PATCH CMS mutations audit via curriculum-cms.ts), zero TrackerStoreService mutations in LessonPreviewComponent, zero hardcoded FREE_PREVIEW_LESSON_IDS in AdminDashboardComponent
  const curriculumApiSrc = fs.readFileSync(path.resolve(process.cwd(), 'api/admin/curriculum.ts'), 'utf8');
  assert.equal(curriculumApiSrc.includes('recordAdminAuditLog('), false);

  const previewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/features/admin/lesson-preview.component.ts'),
    'utf8',
  );
  assert.equal(previewSrc.includes('TrackerStoreService'), false);
  assert.equal(previewSrc.includes('toggleLesson'), false);
  assert.equal(previewSrc.includes('toggleChecklist'), false);
  assert.equal(previewSrc.includes('toggleResource'), false);
  assert.equal(previewSrc.includes('toggleExercise'), false);
  assert.equal(previewSrc.includes('addCustomResource'), false);

  const dashboardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/features/admin/admin-dashboard.component.ts'),
    'utf8',
  );
  assert.equal(dashboardSrc.includes('FREE_PREVIEW_LESSON_IDS'), false);

  // 2. Sanitize preview links strictly to http/https
  assert.equal(sanitizePreviewHttpUrl('https://developer.mozilla.org/en-US/'), 'https://developer.mozilla.org/en-US/');
  assert.equal(sanitizePreviewHttpUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizePreviewHttpUrl('data:text/html,<script>alert(1)</script>'), '#');

  // 3. Verify LessonPreviewComponent Student vs Guest read-only unlocked state computation cleanly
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
    guestPreviewEligible: false,
    completedStudentsCount: 1,
    completionRatePct: 50,
    customResourcesCount: 0,
    lesson: sampleLesson,
  };

  const envInjector = createEnvironmentInjector([], null as unknown as EnvironmentInjector);
  try {
    const cmp = runInInjectionContext(envInjector, () => new LessonPreviewComponent());
    const itemSig = signal(sampleItem);
    const guestEnabledSig = signal(true);
    Object.defineProperty(cmp, 'item', { value: itemSig });
    Object.defineProperty(cmp, 'guestPreviewEnabled', { value: guestEnabledSig });

    // Student View -> unlocked even when lesson is protected
    cmp.setAudience('student');
    assert.equal(cmp.isGuestView(), false);
    assert.equal(cmp.isContentUnlocked(), true);

    // Guest View on protected lesson -> locked
    cmp.setAudience('guest');
    assert.equal(cmp.isGuestView(), true);
    assert.equal(cmp.isContentUnlocked(), false);

    // Guest View on free preview eligible lesson -> unlocked when guest preview enabled
    itemSig.set({ ...sampleItem, guestPreviewEligible: true });
    assert.equal(cmp.isContentUnlocked(), true);

    // Guest Preview globally disabled -> locked even for free preview lesson, while Student View stays unlocked
    guestEnabledSig.set(false);
    assert.equal(cmp.isContentUnlocked(), false);
    cmp.setAudience('student');
    assert.equal(cmp.isContentUnlocked(), true);
  } finally {
    envInjector.destroy();
  }
});
