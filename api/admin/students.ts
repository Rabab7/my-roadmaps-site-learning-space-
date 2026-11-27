import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { SubjectItem } from '../../src/app/core/models/curriculum.models.js';
import {
  JsonBodyError,
  getAdminIdsSet,
  isMissingRelationOrColumnError,
  readJsonBody,
  recordAdminAuditLog,
  sendJson,
  verifySuperAdmin,
  type VerifiedAdminContext,
} from '../../server-lib/admin-auth.js';
import {
  getOfficialCurriculum,
  getStaticCurriculumSnapshot,
} from '../../server-lib/curriculum-store.js';
import {
  countCanonicalChecklists,
  countCanonicalExercises,
  countCanonicalResources,
} from '../../src/app/core/utils/progress-identity.js';

export type StudentStatusFilter = 'all' | 'active' | 'unconfirmed' | 'suspended';

export interface AdminStudentsHandlerDeps {
  verifyAdmin?: (req: IncomingMessage, res: ServerResponse) => Promise<VerifiedAdminContext | null>;
  getAdminIds?: (supabaseAdmin: SupabaseClient) => Promise<Set<string>>;
  recordAuditLog?: typeof recordAdminAuditLog;
}

function isUserSuspended(user: User): { suspended: boolean; bannedUntil: string | null } {
  const bannedUntil = (user as User & { banned_until?: string | null }).banned_until ?? null;
  if (!bannedUntil) return { suspended: false, bannedUntil: null };
  const ts = Date.parse(bannedUntil);
  return { suspended: !Number.isNaN(ts) && ts > Date.now(), bannedUntil };
}

export function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function normalizeStatusFilter(raw: string | null): StudentStatusFilter {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'active' || clean === 'unconfirmed' || clean === 'suspended') {
    return clean;
  }
  return 'all';
}

export function parsePositiveIntParam(
  raw: string | null,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) return fallback;
  return Math.min(n, max);
}

export function isOwnedStudentAvatarPath(userId: string, path: unknown): path is string {
  if (typeof path !== 'string') return false;
  const clean = path.trim();
  if (!clean || clean.includes('..') || clean.startsWith('/')) return false;
  return clean.startsWith(`${userId}/`);
}

function countTrueFlags(map: unknown): number {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return 0;
  return Object.values(map as Record<string, unknown>).filter(Boolean).length;
}

function asBooleanMap(map: unknown): Record<string, boolean> {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(map as Record<string, unknown>)) {
    if (val === true) out[key] = true;
  }
  return out;
}

async function fetchSingleProfileSafe(
  supabaseAdmin: SupabaseClient,
  userId: string,
): Promise<{
  email: string;
  fullName: string;
  avatarPath: string | null;
  updatedAt: string | null;
} | null> {
  const withAvatar = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, avatar_path, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (!withAvatar.error) {
    if (!withAvatar.data) return null;
    const row = withAvatar.data as Record<string, unknown>;
    return {
      email: String(row['email'] || ''),
      fullName: String(row['full_name'] || ''),
      avatarPath: isOwnedStudentAvatarPath(userId, row['avatar_path'])
        ? row['avatar_path'].trim()
        : null,
      updatedAt: row['updated_at'] ? String(row['updated_at']) : null,
    };
  }

  if (!isMissingRelationOrColumnError(withAvatar.error)) {
    throw withAvatar.error;
  }

  const baseRes = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (baseRes.error) throw baseRes.error;
  if (!baseRes.data) return null;
  const row = baseRes.data as Record<string, unknown>;
  return {
    email: String(row['email'] || ''),
    fullName: String(row['full_name'] || ''),
    avatarPath: null,
    updatedAt: row['updated_at'] ? String(row['updated_at']) : null,
  };
}

async function fetchProfilesMapSafe(
  supabaseAdmin: SupabaseClient,
): Promise<Map<string, { fullName: string; email: string; avatarPath: string | null }>> {
  const map = new Map<string, { fullName: string; email: string; avatarPath: string | null }>();

  const withAvatar = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, avatar_path, updated_at');

  if (!withAvatar.error) {
    (withAvatar.data || []).forEach((raw) => {
      const row = raw as Record<string, unknown>;
      const uid = String(row['id'] || '');
      if (!uid) return;
      map.set(uid, {
        fullName: String(row['full_name'] || ''),
        email: String(row['email'] || ''),
        avatarPath: isOwnedStudentAvatarPath(uid, row['avatar_path'])
          ? row['avatar_path'].trim()
          : null,
      });
    });
    return map;
  }

  if (!isMissingRelationOrColumnError(withAvatar.error)) {
    throw withAvatar.error;
  }

  const baseRes = await supabaseAdmin
    .from('profiles')
    .select('id, email, full_name, updated_at');

  if (baseRes.error) {
    throw baseRes.error;
  }

  (baseRes.data || []).forEach((raw) => {
    const row = raw as Record<string, unknown>;
    const uid = String(row['id'] || '');
    if (!uid) return;
    map.set(uid, {
      fullName: String(row['full_name'] || ''),
      email: String(row['email'] || ''),
      avatarPath: null,
    });
  });
  return map;
}

async function fetchSingleProgressSafe(
  supabaseAdmin: SupabaseClient,
  userId: string,
): Promise<{
  lessons: Record<string, boolean>;
  resources: Record<string, boolean>;
  exercises: Record<string, boolean>;
  checklists: Record<string, boolean>;
  theme: 'light' | 'dark';
  updatedAt: string | null;
  lastStudied: {
    subjectId: string;
    lessonId: string;
    kind: 'official' | 'customTrack' | 'trackCustom';
    updatedAt: string;
  } | null;
} | null> {
  const withLastStudied = await supabaseAdmin
    .from('user_progress')
    .select(
      'lessons, resources, exercises, checklists, theme, updated_at, last_lesson_id, last_subject_id, last_studied_kind, last_studied_at',
    )
    .eq('user_id', userId)
    .maybeSingle();

  let row: Record<string, unknown> | null = null;
  if (!withLastStudied.error) {
    row = (withLastStudied.data as Record<string, unknown> | null) ?? null;
  } else if (isMissingRelationOrColumnError(withLastStudied.error)) {
    const baseRes = await supabaseAdmin
      .from('user_progress')
      .select('lessons, resources, exercises, checklists, theme, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (baseRes.error) throw baseRes.error;
    row = (baseRes.data as Record<string, unknown> | null) ?? null;
  } else {
    throw withLastStudied.error;
  }

  if (!row) return null;

  const lid = String(row['last_lesson_id'] || '').trim();
  const sid = String(row['last_subject_id'] || '').trim();
  const rawKind = String(row['last_studied_kind'] || '').trim();
  const kind: 'official' | 'customTrack' | 'trackCustom' =
    rawKind === 'customTrack' || rawKind === 'trackCustom' ? rawKind : 'official';
  const lastUpdatedAt = row['last_studied_at']
    ? String(row['last_studied_at'])
    : row['updated_at']
      ? String(row['updated_at'])
      : '';

  return {
    lessons: asBooleanMap(row['lessons']),
    resources: asBooleanMap(row['resources']),
    exercises: asBooleanMap(row['exercises']),
    checklists: asBooleanMap(row['checklists']),
    theme: row['theme'] === 'dark' ? 'dark' : 'light',
    updatedAt: row['updated_at'] ? String(row['updated_at']) : null,
    lastStudied: lid && sid ? { subjectId: sid, lessonId: lid, kind, updatedAt: lastUpdatedAt } : null,
  };
}

async function fetchActiveStudentRoadmapsDetailSafe(
  supabaseAdmin: SupabaseClient,
  userId: string,
): Promise<{ data: Array<Record<string, unknown>>; error: unknown }> {
  const withDeleted = await supabaseAdmin
    .from('custom_roadmaps')
    .select('id, kind, title, subject_id, description, roadmap_url, levels, updated_at, deleted_at')
    .eq('user_id', userId);
  if (!withDeleted.error) {
    return {
      data: ((withDeleted.data || []) as Array<Record<string, unknown>>).filter(
        (r) => !r['deleted_at'],
      ),
      error: null,
    };
  }
  if (!isMissingRelationOrColumnError(withDeleted.error)) {
    return { data: [], error: withDeleted.error };
  }
  const fallback = await supabaseAdmin
    .from('custom_roadmaps')
    .select('id, kind, title, subject_id, description, roadmap_url, levels, updated_at')
    .eq('user_id', userId);
  return {
    data: (fallback.data || []) as Array<Record<string, unknown>>,
    error: fallback.error,
  };
}

async function fetchActiveStudentRoadmapsPageSafe(
  supabaseAdmin: SupabaseClient,
  userIds: string[],
): Promise<{ data: Array<Record<string, unknown>>; error: unknown }> {
  const withDeleted = await supabaseAdmin
    .from('custom_roadmaps')
    .select('user_id, id, deleted_at')
    .in('user_id', userIds);
  if (!withDeleted.error) {
    return {
      data: ((withDeleted.data || []) as Array<Record<string, unknown>>).filter(
        (r) => !r['deleted_at'],
      ),
      error: null,
    };
  }
  if (!isMissingRelationOrColumnError(withDeleted.error)) {
    return { data: [], error: withDeleted.error };
  }
  const fallback = await supabaseAdmin
    .from('custom_roadmaps')
    .select('user_id, id')
    .in('user_id', userIds);
  return {
    data: (fallback.data || []) as Array<Record<string, unknown>>,
    error: fallback.error,
  };
}

async function signAvatarUrlsMap(
  supabaseAdmin: SupabaseClient,
  entries: Array<{ userId: string; avatarPath: string | null }>,
): Promise<Map<string, string>> {
  const signedMap = new Map<string, string>();
  const validEntries = entries.filter((e): e is { userId: string; avatarPath: string } =>
    Boolean(e.avatarPath && isOwnedStudentAvatarPath(e.userId, e.avatarPath)),
  );
  if (!validEntries.length) return signedMap;

  try {
    const bucket = supabaseAdmin.storage?.from?.('avatars') as
      | {
          createSignedUrls?: (
            paths: string[],
            expiresIn: number,
          ) => Promise<{
            data: Array<{ path: string | null; signedUrl: string; error?: string | null }> | null;
            error: unknown;
          }>;
          createSignedUrl?: (
            path: string,
            expiresIn: number,
          ) => Promise<{ data: { signedUrl: string } | null; error: unknown }>;
        }
      | undefined;

    if (!bucket) return signedMap;

    if (typeof bucket.createSignedUrls === 'function') {
      const paths = validEntries.map((e) => e.avatarPath);
      const { data, error } = await bucket.createSignedUrls(paths, 300);
      if (!error && Array.isArray(data)) {
        const byPath = new Map<string, string>();
        for (const item of data) {
          if (item?.path && item?.signedUrl && !item.error) {
            byPath.set(item.path, item.signedUrl);
          }
        }
        for (const entry of validEntries) {
          const url = byPath.get(entry.avatarPath);
          if (url) signedMap.set(entry.userId, url);
        }
        return signedMap;
      }
    }

    if (typeof bucket.createSignedUrl === 'function') {
      await Promise.all(
        validEntries.map(async (entry) => {
          try {
            const { data, error } = await bucket.createSignedUrl!(entry.avatarPath, 300);
            if (!error && data?.signedUrl) {
              signedMap.set(entry.userId, data.signedUrl);
            }
          } catch {
            // Gracefully omit avatar URL if storage bucket is unavailable
          }
        }),
      );
    }
  } catch {
    // Gracefully omit avatar URLs if private Storage bucket is not provisioned yet
  }

  return signedMap;
}

export function buildStudentTrackProgress(
  lessons: Record<string, boolean>,
  customRoadmapSubjectIds: Set<string>,
  subjects: readonly SubjectItem[] = getStaticCurriculumSnapshot().subjects,
) {
  return subjects.map((subj) => {
    let totalLessons = 0;
    let completedLessons = 0;

    const levels = subj.levels.map((lvl) => {
      const levelTotal = lvl.lessons.length;
      const levelCompleted = lvl.lessons.filter((l) => Boolean(lessons[l.id])).length;
      totalLessons += levelTotal;
      completedLessons += levelCompleted;
      return {
        id: lvl.id,
        name: lvl.name,
        totalLessons: levelTotal,
        completedLessons: levelCompleted,
        completionPct: levelTotal > 0 ? Math.round((levelCompleted / levelTotal) * 100) : 0,
      };
    });

    return {
      trackId: subj.id,
      trackName: subj.name,
      shortName: subj.shortName,
      icon: subj.icon,
      accentColor: subj.accentColor,
      totalLevels: subj.levels.length,
      totalLessons,
      completedLessons,
      completionPct: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
      hasCustomRoadmap: customRoadmapSubjectIds.has(subj.id),
      levels,
    };
  });
}

export async function handleAdminStudentsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: AdminStudentsHandlerDeps = {},
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, PATCH');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const verifyFn = deps.verifyAdmin ?? verifySuperAdmin;
  const getAdminsFn = deps.getAdminIds ?? getAdminIdsSet;
  const auditFn = deps.recordAuditLog ?? recordAdminAuditLog;

  const ctx = await verifyFn(req, res);
  if (!ctx) return;

  const { supabaseAdmin } = ctx;
  const parsedUrl = new URL(req.url || '/', 'http://localhost');

  if (req.method === 'GET') {
    try {
      const adminIds = await getAdminsFn(supabaseAdmin);
      const hasUserIdParam = parsedUrl.searchParams.has('userId');
      const requestedUserId = (parsedUrl.searchParams.get('userId') || '').trim();

      if (hasUserIdParam) {
        if (!isValidUuid(requestedUserId)) {
          sendJson(res, 400, { error: 'Invalid student userId format.' });
          return;
        }
        if (adminIds.has(requestedUserId)) {
          sendJson(res, 404, { error: 'Student account not found.' });
          return;
        }

        const [authUserRes, profile, progress, customResRes, roadmapsRes] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(requestedUserId),
          fetchSingleProfileSafe(supabaseAdmin, requestedUserId),
          fetchSingleProgressSafe(supabaseAdmin, requestedUserId),
          supabaseAdmin
            .from('custom_resources')
            .select('id, lesson_id, name, url, language, type, description, created_at')
            .eq('user_id', requestedUserId),
          fetchActiveStudentRoadmapsDetailSafe(supabaseAdmin, requestedUserId),
        ]);

        if (authUserRes.error || !authUserRes.data?.user) {
          sendJson(res, 404, { error: 'Student account not found.' });
          return;
        }

        const u = authUserRes.data.user;
        const { suspended, bannedUntil } = isUserSuspended(u);
        const lessons = progress?.lessons || {};
        const exercises = progress?.exercises || {};
        const resources = progress?.resources || {};
        const checklists = progress?.checklists || {};
        const customResList = customResRes.error ? [] : customResRes.data || [];
        const customRoadmapsTableReady = !roadmapsRes.error;
        const roadmapsList = customRoadmapsTableReady ? roadmapsRes.data || [] : [];

        const signedAvatarMap = profile?.avatarPath
          ? await signAvatarUrlsMap(supabaseAdmin, [
              { userId: u.id, avatarPath: profile.avatarPath },
            ])
          : new Map<string, string>();

        const customRoadmapSubjects = new Set<string>();
        const mappedRoadmaps = roadmapsList.map((rm) => {
          const kind: 'custom_track' | 'track_custom' =
            rm.kind === 'custom_track' ? 'custom_track' : 'track_custom';
          const subjectId = String(rm.subject_id || '');
          if (kind === 'track_custom' && subjectId) {
            customRoadmapSubjects.add(subjectId);
          }

          const levels = Array.isArray(rm.levels) ? rm.levels : [];
          let lessonsCount = 0;
          let completedCustomLessons = 0;
          for (const lvl of levels as Array<Record<string, unknown>>) {
            const arr = Array.isArray(lvl?.['lessons'])
              ? (lvl['lessons'] as Array<Record<string, unknown>>)
              : [];
            lessonsCount += arr.length;
            for (const lessonRow of arr) {
              const lid = typeof lessonRow?.['id'] === 'string' ? lessonRow['id'] : '';
              if (lid && lessons[lid]) {
                completedCustomLessons++;
              }
            }
          }

          return {
            id: String(rm.id),
            kind,
            title: String(rm.title || rm.subject_id || 'Custom Roadmap'),
            subjectId,
            description: String(rm.description || ''),
            roadmapUrl: String(rm.roadmap_url || ''),
            levelsCount: levels.length,
            lessonsCount,
            completedLessonsCount: completedCustomLessons,
            updatedAt: String(rm.updated_at || ''),
          };
        });

        const { subjects } = await getOfficialCurriculum({ supabaseAdmin, bypassCache: true });
        const officialLessons = subjects.flatMap((subj) =>
          subj.levels.flatMap((lvl) => lvl.lessons),
        );
        const trackProgress = buildStudentTrackProgress(
          lessons,
          customRoadmapSubjects,
          subjects,
        );

        sendJson(res, 200, {
          id: u.id,
          email: u.email || profile?.email || '',
          fullName:
            String(profile?.fullName || '') ||
            String(u.user_metadata?.['full_name'] || ''),
          avatarUrl: signedAvatarMap.get(u.id) || null,
          createdAt: u.created_at || '',
          lastSignInAt: u.last_sign_in_at || null,
          emailConfirmed: Boolean(u.email_confirmed_at),
          suspended,
          bannedUntil,
          completedLessonsCount: countTrueFlags(lessons),
          completedExercisesCount: countCanonicalExercises(exercises, officialLessons),
          completedResourcesCount: countCanonicalResources(resources, officialLessons),
          completedChecklistsCount: countCanonicalChecklists(checklists, officialLessons),
          customResourcesCount: customResList.length,
          customRoadmapsCount: roadmapsList.length,
          theme: progress?.theme || 'light',
          progressUpdatedAt: progress?.updatedAt || null,
          lastStudied: progress?.lastStudied || null,
          customRoadmapsTableReady,
          lessons,
          trackProgress,
          customResources: customResList.map((r) => ({
            id: String(r.id),
            lessonId: String(r.lesson_id),
            name: String(r.name),
            url: String(r.url),
            language: String(r.language),
            type: String(r.type),
            description: String((r as Record<string, unknown>)['description'] || ''),
            createdAt: String(r.created_at || ''),
          })),
          customRoadmaps: mappedRoadmaps,
        });
        return;
      }

      const search = (parsedUrl.searchParams.get('search') || '').trim().slice(0, 120).toLowerCase();
      const statusFilter = normalizeStatusFilter(parsedUrl.searchParams.get('status'));
      const requestedPage = parsePositiveIntParam(parsedUrl.searchParams.get('page'), 1, 1, 500);
      const pageSize = parsePositiveIntParam(parsedUrl.searchParams.get('pageSize'), 12, 1, 50);

      const allUsers: User[] = [];
      let authPage = 1;
      const perPage = 200;
      while (authPage <= 20) {
        const { data: usersPage, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
          page: authPage,
          perPage,
        });
        if (usersErr) {
          sendJson(res, 500, { error: 'Failed to retrieve student list.' });
          return;
        }
        const batch = usersPage?.users || [];
        allUsers.push(...batch);
        if (batch.length < perPage) break;
        authPage++;
      }

      const studentUsers = allUsers.filter((u) => !adminIds.has(u.id));
      const profileMap = await fetchProfilesMapSafe(supabaseAdmin);

      const searchMatched = studentUsers
        .map((u) => {
          const prof = profileMap.get(u.id);
          const { suspended, bannedUntil } = isUserSuspended(u);
          return {
            user: u,
            id: u.id,
            email: u.email || prof?.email || '',
            fullName: prof?.fullName || String(u.user_metadata?.['full_name'] || ''),
            avatarPath: prof?.avatarPath || null,
            createdAt: u.created_at || '',
            lastSignInAt: u.last_sign_in_at || null,
            emailConfirmed: Boolean(u.email_confirmed_at),
            suspended,
            bannedUntil,
          };
        })
        .filter((item) => {
          if (!search) return true;
          return (
            item.email.toLowerCase().includes(search) ||
            item.fullName.toLowerCase().includes(search) ||
            item.id.toLowerCase().includes(search)
          );
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

      const statusCounts = {
        all: searchMatched.length,
        active: 0,
        unconfirmed: 0,
        suspended: 0,
      };

      for (const s of searchMatched) {
        if (s.suspended) {
          statusCounts.suspended++;
        } else if (s.emailConfirmed) {
          statusCounts.active++;
        } else {
          statusCounts.unconfirmed++;
        }
      }

      const filtered = searchMatched.filter((s) => {
        if (statusFilter === 'active') return !s.suspended && s.emailConfirmed;
        if (statusFilter === 'suspended') return s.suspended;
        if (statusFilter === 'unconfirmed') return !s.suspended && !s.emailConfirmed;
        return true;
      });

      const totalCount = filtered.length;
      const totalPages = totalCount > 0 ? Math.ceil(totalCount / pageSize) : 1;
      const page = Math.min(requestedPage, totalPages);
      const offset = (page - 1) * pageSize;
      const pageItems = filtered.slice(offset, offset + pageSize);

      const progressMap = new Map<
        string,
        { lessons: number; exercises: number; resources: number; theme: 'light' | 'dark' }
      >();
      const customResCounts = new Map<string, number>();
      const customRoadmapCounts = new Map<string, number>();
      let signedAvatarMap = new Map<string, string>();

      if (pageItems.length > 0) {
        const pageUserIds = pageItems.map((item) => item.id);
        const [progressRes, customResRes, roadmapsRes, avatars] = await Promise.all([
          supabaseAdmin
            .from('user_progress')
            .select('user_id, lessons, resources, exercises, theme')
            .in('user_id', pageUserIds),
          supabaseAdmin
            .from('custom_resources')
            .select('user_id, id')
            .in('user_id', pageUserIds),
          fetchActiveStudentRoadmapsPageSafe(supabaseAdmin, pageUserIds),
          signAvatarUrlsMap(
            supabaseAdmin,
            pageItems.map((item) => ({ userId: item.id, avatarPath: item.avatarPath })),
          ),
        ]);

        if (progressRes.error || customResRes.error) {
          sendJson(res, 500, { error: 'Failed to retrieve student progress records.' });
          return;
        }

        signedAvatarMap = avatars;

        const { subjects } = await getOfficialCurriculum({ supabaseAdmin, bypassCache: true });
        const officialLessons = subjects.flatMap((subj) =>
          subj.levels.flatMap((lvl) => lvl.lessons),
        );

        (progressRes.data || []).forEach((row) => {
          progressMap.set(String(row.user_id), {
            lessons: countTrueFlags(row.lessons),
            exercises: countCanonicalExercises(
              (row.exercises as Record<string, boolean>) || {},
              officialLessons,
            ),
            resources: countCanonicalResources(
              (row.resources as Record<string, boolean>) || {},
              officialLessons,
            ),
            theme: row.theme === 'dark' ? 'dark' : 'light',
          });
        });

        (customResRes.data || []).forEach((r) => {
          const uid = String(r.user_id);
          customResCounts.set(uid, (customResCounts.get(uid) || 0) + 1);
        });

        if (!roadmapsRes.error) {
          (roadmapsRes.data || []).forEach((r) => {
            const uid = String(r.user_id);
            customRoadmapCounts.set(uid, (customRoadmapCounts.get(uid) || 0) + 1);
          });
        }
      }

      const summaries = pageItems.map((item) => {
        const prog = progressMap.get(item.id);
        return {
          id: item.id,
          email: item.email,
          fullName: item.fullName,
          avatarUrl: signedAvatarMap.get(item.id) || null,
          createdAt: item.createdAt,
          lastSignInAt: item.lastSignInAt,
          emailConfirmed: item.emailConfirmed,
          suspended: item.suspended,
          bannedUntil: item.bannedUntil,
          completedLessonsCount: prog?.lessons || 0,
          completedExercisesCount: prog?.exercises || 0,
          completedResourcesCount: prog?.resources || 0,
          customResourcesCount: customResCounts.get(item.id) || 0,
          customRoadmapsCount: customRoadmapCounts.get(item.id) || 0,
          theme: prog?.theme || 'light',
        };
      });

      sendJson(res, 200, {
        students: summaries,
        page,
        pageSize,
        totalCount,
        totalPages,
        statusCounts,
      });
    } catch {
      sendJson(res, 500, { error: 'Failed to list students.' });
    }
    return;
  }

  // PATCH: safe student status or profile name update
  try {
    let body: {
      userId?: string;
      action?: 'suspend' | 'activate' | 'updateProfile';
      fullName?: string;
    } | null = null;
    try {
      body = await readJsonBody<{
        userId?: string;
        action?: 'suspend' | 'activate' | 'updateProfile';
        fullName?: string;
      }>(req, 16384);
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      sendJson(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }

    const targetUserId = String(body?.userId || '').trim();
    const action = body?.action;

    if (!isValidUuid(targetUserId)) {
      sendJson(res, 400, { error: 'Valid target userId is required.' });
      return;
    }

    const adminIds = await getAdminsFn(supabaseAdmin);
    if (adminIds.has(targetUserId) || targetUserId === ctx.user.id) {
      sendJson(res, 403, { error: 'Cannot modify Super Admin account via student management.' });
      return;
    }

    if (action !== 'suspend' && action !== 'activate' && action !== 'updateProfile') {
      sendJson(res, 400, { error: 'Unsupported action.' });
      return;
    }

    const targetAuth = await supabaseAdmin.auth.admin.getUserById(targetUserId);
    if (targetAuth.error || !targetAuth.data?.user) {
      sendJson(res, 404, { error: 'Student account not found.' });
      return;
    }

    if (action === 'suspend') {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: '876000h',
      });
      if (error) {
        sendJson(res, 400, { error: 'Failed to suspend student account.' });
        return;
      }
      const auditResult = await auditFn(supabaseAdmin, {
        adminUserId: ctx.user.id,
        action: 'student.suspended',
        targetType: 'auth_user',
        targetId: targetUserId,
      });
      sendJson(res, 200, { ok: true, suspended: true, auditLogged: auditResult.logged });
      return;
    }

    if (action === 'activate') {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        ban_duration: 'none',
      });
      if (error) {
        sendJson(res, 400, { error: 'Failed to reactivate student account.' });
        return;
      }
      const auditResult = await auditFn(supabaseAdmin, {
        adminUserId: ctx.user.id,
        action: 'student.activated',
        targetType: 'auth_user',
        targetId: targetUserId,
      });
      sendJson(res, 200, { ok: true, suspended: false, auditLogged: auditResult.logged });
      return;
    }

    const fullName = String(body?.fullName || '').trim().slice(0, 120);
    if (fullName.length < 2) {
      sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', targetUserId);
    if (error) {
      sendJson(res, 400, { error: 'Failed to update student profile.' });
      return;
    }

    const auditResult = await auditFn(supabaseAdmin, {
      adminUserId: ctx.user.id,
      action: 'student.profile_updated',
      targetType: 'profile',
      targetId: targetUserId,
      metadata: { fullName },
    });
    sendJson(res, 200, { ok: true, fullName, auditLogged: auditResult.logged });
  } catch {
    sendJson(res, 500, { error: 'Unable to process student account update.' });
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleAdminStudentsRequest(req, res);
}
