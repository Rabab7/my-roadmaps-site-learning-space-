import type { IncomingMessage, ServerResponse } from 'node:http';
import type { User } from '@supabase/supabase-js';
import { SUBJECTS } from '../../src/app/core/data/curriculum.data.js';
import { getAdminIdsSet, sendJson, verifySuperAdmin } from '../../server-lib/admin-auth.js';

function isUserSuspended(user: User): boolean {
  const bannedUntil = (user as User & { banned_until?: string | null }).banned_until;
  if (!bannedUntil) return false;
  const ts = Date.parse(bannedUntil);
  return !Number.isNaN(ts) && ts > Date.now();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const ctx = await verifySuperAdmin(req, res);
  if (!ctx) return;

  const { supabaseAdmin } = ctx;

  try {
    const adminIds = await getAdminIdsSet(supabaseAdmin);

    const allUsers: User[] = [];
    let page = 1;
    const perPage = 200;
    while (page <= 20) {
      const { data: usersPage, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage,
      });
      if (usersErr) {
        sendJson(res, 500, { error: 'Failed to load student accounts.' });
        return;
      }
      const batch = usersPage?.users || [];
      allUsers.push(...batch);
      if (batch.length < perPage) break;
      page++;
    }

    const studentUsers = allUsers.filter((u) => !adminIds.has(u.id));
    const studentIds = new Set(studentUsers.map((u) => u.id));

    const [profilesRes, progressRes, customResRes, roadmapsRes] = await Promise.all([
      supabaseAdmin.from('profiles').select('id, email, full_name, updated_at'),
      supabaseAdmin
        .from('user_progress')
        .select('user_id, lessons, resources, exercises, checklists, updated_at'),
      supabaseAdmin.from('custom_resources').select('user_id, id'),
      supabaseAdmin.from('custom_roadmaps').select('user_id, id'),
    ]);

    if (profilesRes.error || progressRes.error || customResRes.error) {
      sendJson(res, 500, { error: 'Failed to aggregate platform statistics.' });
      return;
    }

    const customRoadmapsTableReady = !roadmapsRes.error;
    const profileMap = new Map<string, { full_name?: string; email?: string }>();
    (profilesRes.data || []).forEach((p) => {
      profileMap.set(String(p.id), {
        full_name: p.full_name ? String(p.full_name) : '',
        email: p.email ? String(p.email) : '',
      });
    });

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let confirmedStudents = 0;
    let suspendedStudents = 0;
    let newRegistrations7d = 0;
    let activeStudents7d = 0;

    studentUsers.forEach((u) => {
      if (u.email_confirmed_at) confirmedStudents++;
      if (isUserSuspended(u)) suspendedStudents++;
      const createdMs = Date.parse(u.created_at || '');
      if (!Number.isNaN(createdMs) && nowMs - createdMs <= sevenDaysMs) {
        newRegistrations7d++;
      }
      const lastSignInMs = Date.parse(u.last_sign_in_at || '');
      if (!Number.isNaN(lastSignInMs) && nowMs - lastSignInMs <= sevenDaysMs) {
        activeStudents7d++;
      }
    });

    let totalCompletedLessons = 0;
    let totalCompletedExercises = 0;
    let totalCompletedResources = 0;

    const studentLessonsById = new Map<string, Record<string, boolean>>();
    (progressRes.data || []).forEach((row) => {
      const uid = String(row.user_id);
      if (!studentIds.has(uid)) return;
      const lessons = (row.lessons as Record<string, boolean>) || {};
      const exercises = (row.exercises as Record<string, boolean>) || {};
      const resources = (row.resources as Record<string, boolean>) || {};

      studentLessonsById.set(uid, lessons);
      totalCompletedLessons += Object.values(lessons).filter(Boolean).length;
      totalCompletedExercises += Object.values(exercises).filter(Boolean).length;
      totalCompletedResources += Object.values(resources).filter(Boolean).length;
    });

    const totalCustomResources = (customResRes.data || []).filter((r) =>
      studentIds.has(String(r.user_id)),
    ).length;

    const totalCustomRoadmaps = customRoadmapsTableReady
      ? (roadmapsRes.data || []).filter((r) => studentIds.has(String(r.user_id))).length
      : 0;

    const trackEngagement = SUBJECTS.map((subj) => {
      const lessonIds = subj.levels.flatMap((lvl) => lvl.lessons.map((l) => l.id));
      const totalLessons = lessonIds.length;
      let totalCompletions = 0;
      studentUsers.forEach((u) => {
        const lMap = studentLessonsById.get(u.id);
        if (!lMap) return;
        lessonIds.forEach((lid) => {
          if (lMap[lid]) totalCompletions++;
        });
      });
      const denom = studentUsers.length * totalLessons;
      const averagePct = denom > 0 ? Math.round((totalCompletions / denom) * 100) : 0;
      return {
        trackId: subj.id,
        trackName: subj.name,
        totalLessons,
        totalCompletions,
        averagePct,
      };
    });

    const recentRegistrations = [...studentUsers]
      .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
      .slice(0, 8)
      .map((u) => {
        const prof = profileMap.get(u.id);
        return {
          id: u.id,
          email: u.email || prof?.email || '',
          fullName: prof?.full_name || String(u.user_metadata?.['full_name'] || ''),
          createdAt: u.created_at || '',
          confirmed: Boolean(u.email_confirmed_at),
          suspended: isUserSuspended(u),
        };
      });

    sendJson(res, 200, {
      totalStudents: studentUsers.length,
      confirmedStudents,
      suspendedStudents,
      newRegistrations7d,
      activeStudents7d,
      totalCompletedLessons,
      totalCompletedExercises,
      totalCompletedResources,
      totalCustomResources,
      totalCustomRoadmaps,
      customRoadmapsTableReady,
      trackEngagement,
      recentRegistrations,
    });
  } catch {
    sendJson(res, 500, { error: 'Failed to generate admin overview statistics.' });
  }
}
