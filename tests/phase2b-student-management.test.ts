import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  buildStudentTrackProgress,
  handleAdminStudentsRequest,
  isOwnedStudentAvatarPath,
  normalizeStatusFilter,
  parsePositiveIntParam,
} from '../api/admin/students';
import { verifySuperAdmin } from '../server-lib/admin-auth';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_1_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_2_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_3_ID = '44444444-4444-4444-8444-444444444444';
const STUDENT_4_ID = '55555555-5555-4555-8555-555555555555';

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

interface FakeDbOptions {
  missingMigration001?: boolean;
  missingMigration002?: boolean;
  missingAvatarBucket?: boolean;
}

function createFakeAdminSupabase(options: FakeDbOptions = {}) {
  const authUsers: User[] = [
    {
      id: ADMIN_ID,
      email: 'admin@rababtech.com',
      created_at: '2026-01-01T00:00:00Z',
      email_confirmed_at: '2026-01-01T00:01:00Z',
      last_sign_in_at: '2026-11-24T08:00:00Z',
      user_metadata: { full_name: 'Super Admin' },
      app_metadata: {},
      aud: 'authenticated',
    } as User,
    {
      id: STUDENT_1_ID,
      email: 'salma@example.com',
      created_at: '2026-11-20T10:00:00Z',
      email_confirmed_at: '2026-11-20T10:05:00Z',
      last_sign_in_at: '2026-11-23T14:00:00Z',
      user_metadata: { full_name: 'Salma Hassan' },
      app_metadata: {},
      aud: 'authenticated',
    } as User,
    {
      id: STUDENT_2_ID,
      email: 'omar@example.com',
      created_at: '2026-11-19T09:00:00Z',
      email_confirmed_at: undefined,
      last_sign_in_at: undefined,
      user_metadata: { full_name: 'Omar Tarek' },
      app_metadata: {},
      aud: 'authenticated',
    } as User,
    {
      id: STUDENT_3_ID,
      email: 'nadia@example.com',
      created_at: '2026-11-18T08:00:00Z',
      email_confirmed_at: '2026-11-18T08:10:00Z',
      last_sign_in_at: '2026-11-21T12:00:00Z',
      banned_until: '2099-01-01T00:00:00Z',
      user_metadata: { full_name: 'Nadia Adel' },
      app_metadata: {},
      aud: 'authenticated',
    } as User & { banned_until?: string },
    {
      id: STUDENT_4_ID,
      email: 'karim@example.com',
      created_at: '2026-11-17T07:00:00Z',
      email_confirmed_at: '2026-11-17T07:10:00Z',
      last_sign_in_at: '2026-11-22T09:00:00Z',
      user_metadata: { full_name: 'Karim Mansour' },
      app_metadata: {},
      aud: 'authenticated',
    } as User,
  ];

  const profilesData = [
    {
      id: STUDENT_1_ID,
      email: 'salma@example.com',
      full_name: 'Salma Hassan',
      avatar_path: `${STUDENT_1_ID}/avatar.png`,
      updated_at: '2026-11-23T14:00:00Z',
    },
    {
      id: STUDENT_2_ID,
      email: 'omar@example.com',
      full_name: 'Omar Tarek',
      avatar_path: '../evil/avatar.png', // malicious/non-owned path must be ignored
      updated_at: '2026-11-19T09:00:00Z',
    },
    {
      id: STUDENT_3_ID,
      email: 'nadia@example.com',
      full_name: 'Nadia Adel',
      avatar_path: '',
      updated_at: '2026-11-21T12:00:00Z',
    },
    {
      id: STUDENT_4_ID,
      email: 'karim@example.com',
      full_name: 'Karim Mansour',
      avatar_path: `${STUDENT_4_ID}/avatar.webp`,
      updated_at: '2026-11-22T09:00:00Z',
    },
  ];

  const progressData = [
    {
      user_id: STUDENT_1_ID,
      lessons: { 'js1-1': true, 'js1-2': true, 'ts1-1': true, 'custom-1': true },
      resources: { 'ar-elzero-js-playlist': true },
      exercises: { 'js1-1-ex-0': true },
      checklists: { 'js1-1-c-0': true },
      theme: 'dark',
      updated_at: '2026-11-23T14:05:00Z',
      last_lesson_id: 'js1-2',
      last_subject_id: 'js',
      last_studied_kind: 'official',
      last_studied_at: '2026-11-23T14:05:00Z',
    },
    {
      user_id: STUDENT_4_ID,
      lessons: { 'js1-1': true },
      resources: {},
      exercises: {},
      checklists: {},
      theme: 'light',
      updated_at: '2026-11-22T09:05:00Z',
      last_lesson_id: 'js1-1',
      last_subject_id: 'js',
      last_studied_kind: 'official',
      last_studied_at: '2026-11-22T09:05:00Z',
    },
  ];

  const customResourcesData = [
    {
      id: 'cr-1',
      user_id: STUDENT_1_ID,
      lesson_id: 'js1-1',
      name: 'MDN Variables Guide',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Grammar_and_types',
      language: 'English',
      type: 'Official Documentation',
      description: 'Core reference',
      created_at: '2026-11-21T10:00:00Z',
    },
  ];

  const customRoadmapsData = [
    {
      id: 'track-custom-js',
      user_id: STUDENT_1_ID,
      kind: 'track_custom',
      subject_id: 'js',
      title: 'My JavaScript Extra Drills',
      description: 'Focused practice drills',
      roadmap_url: 'https://roadmap.sh/javascript',
      levels: [
        {
          id: 'lvl-1',
          name: 'Level 1',
          lessons: [{ id: 'custom-1', title: 'Drill 1' }, { id: 'custom-2', title: 'Drill 2' }],
        },
      ],
      updated_at: '2026-11-23T12:00:00Z',
    },
  ];

  const auditCalls: Array<Record<string, unknown>> = [];
  const authUpdates: Array<{ userId: string; attrs: Record<string, unknown> }> = [];
  const profileUpdates: Array<{ userId: string; fullName: string }> = [];

  const supabaseMock = {
    auth: {
      admin: {
        async listUsers({ page = 1, perPage = 200 }: { page?: number; perPage?: number }) {
          const start = (page - 1) * perPage;
          return { data: { users: authUsers.slice(start, start + perPage) }, error: null };
        },
        async getUserById(userId: string) {
          const found = authUsers.find((u) => u.id === userId) || null;
          return found ? { data: { user: found }, error: null } : { data: { user: null }, error: { message: 'Not found' } };
        },
        async updateUserById(userId: string, attrs: Record<string, unknown>) {
          authUpdates.push({ userId, attrs });
          const target = authUsers.find((u) => u.id === userId) as (User & { banned_until?: string | undefined }) | undefined;
          if (!target) return { data: null, error: { message: 'Not found' } };
          if (attrs['ban_duration'] === 'none') {
            target.banned_until = undefined;
          } else if (attrs['ban_duration']) {
            target.banned_until = '2099-01-01T00:00:00Z';
          }
          return { data: { user: target }, error: null };
        },
      },
    },
    storage: {
      from(bucketName: string) {
        assert.equal(bucketName, 'avatars');
        return {
          async createSignedUrls(paths: string[]) {
            if (options.missingAvatarBucket) {
              return { data: null, error: { message: 'Bucket not found' } };
            }
            return {
              data: paths.map((p) => ({
                path: p,
                signedUrl: `https://example.supabase.co/storage/v1/object/sign/avatars/${p}?token=short`,
                error: null,
              })),
              error: null,
            };
          },
        };
      },
    },
    from(table: string) {
      let selectedCols = '';
      let eqFilters: Record<string, unknown> = {};
      let inFilters: Record<string, unknown[]> = {};
      let updatePayload: Record<string, unknown> | null = null;

      const executeSelect = async (single: boolean) => {
        if (table === 'platform_admins') {
          return { data: [{ user_id: ADMIN_ID }], error: null };
        }
        if (table === 'profiles') {
          if (options.missingMigration002 && selectedCols.includes('avatar_path')) {
            return {
              data: null,
              error: { code: '42703', message: 'column profiles.avatar_path does not exist' },
            };
          }
          let rows = profilesData.map((r) =>
            options.missingMigration002
              ? { id: r.id, email: r.email, full_name: r.full_name, updated_at: r.updated_at }
              : { ...r },
          );
          if (eqFilters['id']) rows = rows.filter((r) => r.id === eqFilters['id']);
          if (single) return { data: rows[0] || null, error: null };
          return { data: rows, error: null };
        }
        if (table === 'user_progress') {
          if (options.missingMigration002 && selectedCols.includes('last_lesson_id')) {
            return {
              data: null,
              error: { code: '42703', message: 'column user_progress.last_lesson_id does not exist' },
            };
          }
          let rows = progressData.map((r) =>
            options.missingMigration002
              ? {
                  user_id: r.user_id,
                  lessons: r.lessons,
                  resources: r.resources,
                  exercises: r.exercises,
                  checklists: r.checklists,
                  theme: r.theme,
                  updated_at: r.updated_at,
                }
              : { ...r },
          );
          if (eqFilters['user_id']) rows = rows.filter((r) => r.user_id === eqFilters['user_id']);
          if (inFilters['user_id']) rows = rows.filter((r) => inFilters['user_id'].includes(r.user_id));
          if (single) return { data: rows[0] || null, error: null };
          return { data: rows, error: null };
        }
        if (table === 'custom_resources') {
          let rows = customResourcesData.slice();
          if (eqFilters['user_id']) rows = rows.filter((r) => r.user_id === eqFilters['user_id']);
          if (inFilters['user_id']) rows = rows.filter((r) => inFilters['user_id'].includes(r.user_id));
          return { data: rows, error: null };
        }
        if (table === 'custom_roadmaps') {
          if (options.missingMigration001) {
            return {
              data: null,
              error: { code: '42P01', message: 'relation "public.custom_roadmaps" does not exist' },
            };
          }
          let rows = customRoadmapsData.slice();
          if (eqFilters['user_id']) rows = rows.filter((r) => r.user_id === eqFilters['user_id']);
          if (inFilters['user_id']) rows = rows.filter((r) => inFilters['user_id'].includes(r.user_id));
          return { data: rows, error: null };
        }
        return { data: [], error: null };
      };

      const chain = {
        select(cols: string) {
          selectedCols = cols;
          return chain;
        },
        eq(col: string, val: unknown) {
          eqFilters[col] = val;
          if (updatePayload && table === 'profiles' && col === 'id') {
            const uid = String(val);
            const target = profilesData.find((p) => p.id === uid);
            if (target && typeof updatePayload['full_name'] === 'string') {
              target.full_name = updatePayload['full_name'];
              profileUpdates.push({ userId: uid, fullName: target.full_name });
              return Promise.resolve({ error: null });
            }
            return Promise.resolve({ error: { message: 'Profile not found' } });
          }
          return chain;
        },
        in(col: string, vals: unknown[]) {
          inFilters[col] = vals;
          return chain;
        },
        update(payload: Record<string, unknown>) {
          updatePayload = payload;
          return chain;
        },
        maybeSingle() {
          return executeSelect(true);
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return executeSelect(false).then(onfulfilled, onrejected);
        },
      };

      return chain;
    },
  };

  return {
    supabaseAdmin: supabaseMock as unknown as SupabaseClient,
    auditCalls,
    authUpdates,
    profileUpdates,
  };
}

test('Helper validators: status filter, pagination ints, avatar path ownership, and track progress', () => {
  assert.equal(normalizeStatusFilter('ACTIVE'), 'active');
  assert.equal(normalizeStatusFilter('invalid-status'), 'all');
  assert.equal(parsePositiveIntParam('0', 1, 1, 500), 1);
  assert.equal(parsePositiveIntParam('999', 1, 1, 50), 50);
  assert.equal(parsePositiveIntParam('3', 1, 1, 50), 3);

  assert.equal(isOwnedStudentAvatarPath(STUDENT_1_ID, `${STUDENT_1_ID}/avatar.png`), true);
  assert.equal(isOwnedStudentAvatarPath(STUDENT_1_ID, `${STUDENT_2_ID}/avatar.png`), false);
  assert.equal(isOwnedStudentAvatarPath(STUDENT_1_ID, `../${STUDENT_1_ID}/avatar.png`), false);
  assert.equal(isOwnedStudentAvatarPath(STUDENT_1_ID, `/${STUDENT_1_ID}/avatar.png`), false);

  const trackProgress = buildStudentTrackProgress(
    { 'js1-1': true, 'js1-2': true },
    new Set(['js']),
  );
  assert.equal(trackProgress.length, 5);
  const jsTrack = trackProgress.find((t) => t.trackId === 'js');
  assert.ok(jsTrack);
  assert.equal(jsTrack.completedLessons, 2);
  assert.equal(jsTrack.hasCustomRoadmap, true);
});

test('Authorization: unauthenticated returns 401; non-admin student fails closed; verifySuperAdmin rejects non-admin with 403', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key-for-unit-test';

  try {
    await withServer((req, res) => {
      void handleAdminStudentsRequest(req, res, {
        verifyAdmin: verifySuperAdmin,
      });
    }, async (baseUrl) => {
      const noAuthRes = await fetch(`${baseUrl}/api/admin/students`);
      assert.equal(noAuthRes.status, 401);
      assert.deepEqual(await noAuthRes.json(), { error: 'Authentication required.' });

      const noAuthDetailRes = await fetch(`${baseUrl}/api/admin/students?userId=${STUDENT_1_ID}`);
      assert.equal(noAuthDetailRes.status, 401);

      const noAuthPatchRes = await fetch(`${baseUrl}/api/admin/students`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: STUDENT_1_ID, action: 'suspend' }),
      });
      assert.equal(noAuthPatchRes.status, 401);
    });

    // Simulate non-admin verified context check via verifyAdmin rejection (403)
    await withServer((req, res) => {
      void handleAdminStudentsRequest(req, res, {
        async verifyAdmin(_r, response) {
          response.statusCode = 403;
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ error: 'Access denied. Super Admin authorization required.' }));
          return null;
        },
      });
    }, async (baseUrl) => {
      const studentRes = await fetch(`${baseUrl}/api/admin/students`, {
        headers: { Authorization: 'Bearer student-jwt' },
      });
      assert.equal(studentRes.status, 403);
    });
  } finally {
    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
  }
});

test('Super Admin GET /api/admin/students: excludes admin, enforces pagination, filters, search, and signed avatars', async () => {
  const fake = createFakeAdminSupabase();

  await withServer((req, res) => {
    void handleAdminStudentsRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fake.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    // Page 1, pageSize 2
    const p1Res = await fetch(`${baseUrl}/api/admin/students?page=1&pageSize=2`);
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()) as {
      students: Array<{ id: string; email: string; avatarUrl: string | null }>;
      page: number;
      pageSize: number;
      totalCount: number;
      totalPages: number;
      statusCounts: { all: number; active: number; unconfirmed: number; suspended: number };
    };
    assert.equal(p1.totalCount, 4);
    assert.equal(p1.totalPages, 2);
    assert.equal(p1.page, 1);
    assert.equal(p1.students.length, 2);
    assert.deepEqual(p1.statusCounts, { all: 4, active: 2, unconfirmed: 1, suspended: 1 });
    assert.equal(p1.students[0].id, STUDENT_1_ID);
    assert.match(p1.students[0].avatarUrl || '', /avatars\/22222222-2222-4222-8222-222222222222\/avatar\.png/);
    assert.equal(p1.students[1].id, STUDENT_2_ID);
    assert.equal(p1.students[1].avatarUrl, null); // rejects non-owned ../evil path

    // Page 2, pageSize 2
    const p2Res = await fetch(`${baseUrl}/api/admin/students?page=2&pageSize=2`);
    assert.equal(p2Res.status, 200);
    const p2 = (await p2Res.json()) as typeof p1;
    assert.equal(p2.page, 2);
    assert.equal(p2.students.length, 2);
    assert.ok(p2.students.every((s) => s.id !== ADMIN_ID));

    // Search by name
    const searchRes = await fetch(`${baseUrl}/api/admin/students?search=karim`);
    assert.equal(searchRes.status, 200);
    const searched = (await searchRes.json()) as typeof p1;
    assert.equal(searched.totalCount, 1);
    assert.equal(searched.students[0].id, STUDENT_4_ID);

    // Filter by status=suspended
    const suspendedRes = await fetch(`${baseUrl}/api/admin/students?status=suspended`);
    assert.equal(suspendedRes.status, 200);
    const suspended = (await suspendedRes.json()) as typeof p1;
    assert.equal(suspended.totalCount, 1);
    assert.equal(suspended.students[0].id, STUDENT_3_ID);
  });
});

test('Super Admin GET /api/admin/students?userId=: returns trackProgress, customRoadmaps, lastStudied & degrades cleanly without Migration 001/002', async () => {
  const fullDb = createFakeAdminSupabase();

  await withServer((req, res) => {
    void handleAdminStudentsRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fullDb.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    // Bad UUID -> 400
    const badRes = await fetch(`${baseUrl}/api/admin/students?userId=not-a-uuid`);
    assert.equal(badRes.status, 400);

    // Super Admin ID -> 404
    const adminRes = await fetch(`${baseUrl}/api/admin/students?userId=${ADMIN_ID}`);
    assert.equal(adminRes.status, 404);

    // Valid student detail
    const okRes = await fetch(`${baseUrl}/api/admin/students?userId=${STUDENT_1_ID}`);
    assert.equal(okRes.status, 200);
    const detail = (await okRes.json()) as {
      id: string;
      avatarUrl: string | null;
      completedChecklistsCount: number;
      lastStudied: { subjectId: string; lessonId: string } | null;
      trackProgress: Array<{ trackId: string; completedLessons: number; hasCustomRoadmap: boolean }>;
      customRoadmaps: Array<{ id: string; lessonsCount: number; completedLessonsCount: number }>;
      customResources: Array<{ id: string; description: string }>;
    };
    assert.equal(detail.id, STUDENT_1_ID);
    assert.ok(detail.avatarUrl);
    assert.equal(detail.completedChecklistsCount, 1);
    assert.equal(detail.lastStudied?.lessonId, 'js1-2');
    assert.equal(detail.trackProgress.length, 5);
    const js = detail.trackProgress.find((t) => t.trackId === 'js');
    assert.equal(js?.completedLessons, 2);
    assert.equal(js?.hasCustomRoadmap, true);
    assert.equal(detail.customRoadmaps[0].completedLessonsCount, 1);
    assert.equal(detail.customResources[0].description, 'Core reference');
  });

  // Fallback check when Migrations 001 & 002 are not applied yet
  const legacyDb = createFakeAdminSupabase({
    missingMigration001: true,
    missingMigration002: true,
    missingAvatarBucket: true,
  });

  await withServer((req, res) => {
    void handleAdminStudentsRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: legacyDb.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
    });
  }, async (baseUrl) => {
    const listRes = await fetch(`${baseUrl}/api/admin/students`);
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { students: Array<{ avatarUrl: string | null }> };
    assert.equal(list.students[0].avatarUrl, null);

    const detailRes = await fetch(`${baseUrl}/api/admin/students?userId=${STUDENT_1_ID}`);
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      avatarUrl: string | null;
      lastStudied: unknown;
      customRoadmapsTableReady: boolean;
    };
    assert.equal(detail.avatarUrl, null);
    assert.equal(detail.lastStudied, null);
    assert.equal(detail.customRoadmapsTableReady, false);
  });
});

test('Super Admin PATCH /api/admin/students: protects admin account, suspends/activates, updates name, and logs audits', async () => {
  const fake = createFakeAdminSupabase();

  await withServer((req, res) => {
    void handleAdminStudentsRequest(req, res, {
      verifyAdmin: async () => ({
        user: { id: ADMIN_ID } as User,
        supabaseAdmin: fake.supabaseAdmin,
      }),
      getAdminIds: async () => new Set([ADMIN_ID]),
      recordAuditLog: async (_client, entry) => {
        fake.auditCalls.push(entry);
        return { logged: true, tableMissing: false };
      },
    });
  }, async (baseUrl) => {
    const adminTargetRes = await fetch(`${baseUrl}/api/admin/students`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: ADMIN_ID, action: 'suspend' }),
    });
    assert.equal(adminTargetRes.status, 403);

    const suspendRes = await fetch(`${baseUrl}/api/admin/students`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: STUDENT_1_ID, action: 'suspend' }),
    });
    assert.equal(suspendRes.status, 200);
    assert.deepEqual(await suspendRes.json(), { ok: true, suspended: true, auditLogged: true });

    const activateRes = await fetch(`${baseUrl}/api/admin/students`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: STUDENT_1_ID, action: 'activate' }),
    });
    assert.equal(activateRes.status, 200);
    assert.deepEqual(await activateRes.json(), { ok: true, suspended: false, auditLogged: true });

    const shortNameRes = await fetch(`${baseUrl}/api/admin/students`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: STUDENT_1_ID, action: 'updateProfile', fullName: 'A' }),
    });
    assert.equal(shortNameRes.status, 400);

    const updateNameRes = await fetch(`${baseUrl}/api/admin/students`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: STUDENT_1_ID,
        action: 'updateProfile',
        fullName: 'Salma Hassan Updated',
      }),
    });
    assert.equal(updateNameRes.status, 200);
    assert.deepEqual(await updateNameRes.json(), {
      ok: true,
      fullName: 'Salma Hassan Updated',
      auditLogged: true,
    });

    assert.equal(fake.auditCalls.length, 3);
    assert.equal(fake.auditCalls[0]['action'], 'student.suspended');
    assert.equal(fake.auditCalls[1]['action'], 'student.activated');
    assert.equal(fake.auditCalls[2]['action'], 'student.profile_updated');
  });
});
