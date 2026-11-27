import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { buildFreePreviewLessonIds } from '../../src/app/core/config/access-policy.js';
import type {
  AdminCurriculumDifficultyFilter,
  AdminCurriculumLesson,
  AdminCurriculumLevel,
  AdminCurriculumPreviewFilter,
  AdminCurriculumResponse,
  AdminCurriculumTrack,
  LessonItem,
  LevelItem,
  MilestoneItem,
  SubjectItem,
} from '../../src/app/core/models/curriculum.models.js';
import {
  getAdminIdsSet,
  isMissingRelationOrColumnError,
  recordAdminAuditLog,
  sendJson,
  verifySuperAdmin,
  type VerifiedAdminContext,
} from '../../server-lib/admin-auth.js';
import {
  handleAdminCurriculumMutation,
} from '../../server-lib/curriculum-cms.js';
import {
  getOfficialCurriculum,
  getStaticCurriculumSnapshot,
  loadAdminDraftWorkspace,
  type CurriculumSnapshot,
} from '../../server-lib/curriculum-store.js';
import {
  loadPublicPlatformSettingsWithStatus,
  type GuestPreviewModeSetting,
  type PublicPlatformSettingsLoadResult,
} from '../../server-lib/platform-settings.js';

export interface AdminCurriculumHandlerDeps {
  verifyAdmin?: (req: IncomingMessage, res: ServerResponse) => Promise<VerifiedAdminContext | null>;
  getAdminIds?: (supabaseAdmin: SupabaseClient) => Promise<Set<string>>;
  loadPublicSettings?: (
    supabaseAdmin: SupabaseClient,
  ) => Promise<PublicPlatformSettingsLoadResult>;
  loadCurriculum?: () => Promise<CurriculumSnapshot>;
  recordAuditLog?: typeof recordAdminAuditLog;
}

const DEFAULT_VALID_TRACK_IDS = new Set<string>(
  getStaticCurriculumSnapshot().subjects.map((s) => s.id),
);

export function normalizeCurriculumSearch(raw: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 120);
}

export function normalizeCurriculumTrackFilter(
  raw: string | null,
  validTrackIds: ReadonlySet<string> = DEFAULT_VALID_TRACK_IDS,
): string {
  const clean = (raw || '').trim().toLowerCase();
  if (clean && validTrackIds.has(clean)) {
    return clean;
  }
  return 'all';
}

export function normalizeCurriculumDifficultyFilter(
  raw: string | null,
): AdminCurriculumDifficultyFilter {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'beginner') return 'Beginner';
  if (clean === 'intermediate') return 'Intermediate';
  if (clean === 'advanced') return 'Advanced';
  return 'all';
}

export function normalizeCurriculumPreviewFilter(
  raw: string | null,
): AdminCurriculumPreviewFilter {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'free') return 'free';
  if (clean === 'protected') return 'protected';
  return 'all';
}

export function sanitizeGuestPreviewPolicy(
  raw: Partial<GuestPreviewModeSetting> | null | undefined,
): GuestPreviewModeSetting {
  if (!raw || typeof raw !== 'object') {
    return { enabled: true, freeLessonsPerTrack: 1 };
  }
  const enabled = raw.enabled !== false;
  if (!enabled) {
    return { enabled: false, freeLessonsPerTrack: 0 };
  }
  const num = Number(raw.freeLessonsPerTrack);
  if (!Number.isFinite(num)) {
    return { enabled: true, freeLessonsPerTrack: 1 };
  }
  const clamped = Math.max(0, Math.min(3, Math.floor(num)));
  return {
    enabled: clamped > 0,
    freeLessonsPerTrack: clamped,
  };
}

function asTrueSet(map: unknown): Set<string> {
  const set = new Set<string>();
  if (!map || typeof map !== 'object' || Array.isArray(map)) return set;
  for (const [key, value] of Object.entries(map as Record<string, unknown>)) {
    if (value === true) set.add(key);
  }
  return set;
}

function matchesSearchQuery(
  searchLower: string,
  track: { id: string; name: string; shortName: string },
  level: { id: string; name: string },
  lesson: LessonItem,
): boolean {
  if (!searchLower) return true;
  const hay = [
    track.id,
    track.name,
    track.shortName,
    level.id,
    level.name,
    lesson.id,
    lesson.title,
    lesson.description,
    ...(lesson.keywords || []),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(searchLower);
}

async function fetchActiveCustomRoadmapsSafe(supabaseAdmin: SupabaseClient) {
  const withDeleted = await supabaseAdmin
    .from('custom_roadmaps')
    .select('user_id, subject_id, kind, id, deleted_at');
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
    .select('user_id, subject_id, kind, id');
  return {
    data: (fallback.data || []) as Array<Record<string, unknown>>,
    error: fallback.error,
  };
}

export async function handleAdminCurriculumRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: AdminCurriculumHandlerDeps = {},
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, POST, PATCH');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const verifyFn = deps.verifyAdmin ?? verifySuperAdmin;
  const getAdminsFn = deps.getAdminIds ?? getAdminIdsSet;
  const loadSettingsFn = deps.loadPublicSettings ?? loadPublicPlatformSettingsWithStatus;

  const ctx = await verifyFn(req, res);
  if (!ctx) return;

  if (req.method === 'POST' || req.method === 'PATCH') {
    await handleAdminCurriculumMutation(req, res, ctx, {
      getAdminIds: getAdminsFn,
      recordAuditLog: deps.recordAuditLog,
    });
    return;
  }

  const { supabaseAdmin } = ctx;

  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const requestedMode =
      (parsedUrl.searchParams.get('mode') || '').trim().toLowerCase() === 'draft'
        ? 'draft'
        : 'published';

    const draftWorkspace = await loadAdminDraftWorkspace(supabaseAdmin);

    let subjects: readonly SubjectItem[];
    let milestones: readonly MilestoneItem[];
    let curriculumSource: 'static' | 'database' = 'static';
    let publishedVersion: number | null = draftWorkspace.publishedVersion;
    let publishedAt: string | null = draftWorkspace.publishedAt;

    if (deps.loadCurriculum) {
      const injected = await deps.loadCurriculum();
      subjects = injected.subjects;
      milestones = injected.milestones;
      curriculumSource = injected.source;
      if (typeof injected.version === 'number') publishedVersion = injected.version;
      if (injected.publishedAt !== undefined) publishedAt = injected.publishedAt ?? null;
    } else if (
      requestedMode === 'draft' &&
      draftWorkspace.tablesReady &&
      (draftWorkspace.baselineReady || draftWorkspace.hasDraftRows)
    ) {
      subjects = draftWorkspace.subjects;
      milestones = draftWorkspace.milestones;
      curriculumSource = 'database';
    } else {
      const published = await getOfficialCurriculum({ supabaseAdmin, bypassCache: true });
      subjects = published.subjects;
      milestones = published.milestones;
      curriculumSource = published.source;
      publishedVersion = published.version ?? draftWorkspace.publishedVersion;
      publishedAt = published.publishedAt ?? draftWorkspace.publishedAt;
    }

    const validTrackIds = new Set<string>(subjects.map((s) => s.id));

    const search = normalizeCurriculumSearch(parsedUrl.searchParams.get('search'));
    const searchLower = search.toLowerCase();
    const trackFilter = normalizeCurriculumTrackFilter(
      parsedUrl.searchParams.get('track'),
      validTrackIds,
    );
    const difficultyFilter = normalizeCurriculumDifficultyFilter(
      parsedUrl.searchParams.get('difficulty'),
    );
    const previewFilter = normalizeCurriculumPreviewFilter(
      parsedUrl.searchParams.get('preview'),
    );

    const [adminIds, settingsResult] = await Promise.all([
      getAdminsFn(supabaseAdmin),
      loadSettingsFn(supabaseAdmin).catch(
        (): PublicPlatformSettingsLoadResult => ({
          status: 'query_error',
          settings: {
            registrationEnabled: false,
            announcementBanner: { enabled: false, message: '', variant: 'info' },
            maintenanceMode: { enabled: false, message: '' },
            guestPreviewMode: { enabled: true, freeLessonsPerTrack: 1 },
            source: 'default',
          },
        }),
      ),
    ]);

    const activeSubjectsForPreview: SubjectItem[] = subjects
      .filter((subj) => !subj.isArchived)
      .map((subj) => ({
        ...subj,
        levels: subj.levels
          .filter((lvl) => !(lvl as LevelItem & { isArchived?: boolean }).isArchived)
          .map((lvl) => ({
            ...lvl,
            lessons: lvl.lessons.filter(
              (les) => !(les as LessonItem & { isArchived?: boolean }).isArchived,
            ),
          })),
      }));

    const guestPolicy = sanitizeGuestPreviewPolicy(settingsResult.settings?.guestPreviewMode);
    const freePreviewIds = buildFreePreviewLessonIds(
      guestPolicy.freeLessonsPerTrack,
      guestPolicy.enabled,
      activeSubjectsForPreview,
    );

    // Collect non-admin student IDs for accurate, admin-excluded engagement analytics
    const allUsers: User[] = [];
    let authPage = 1;
    const perPage = 200;
    while (authPage <= 20) {
      const { data: usersPage, error: usersErr } = await supabaseAdmin.auth.admin.listUsers({
        page: authPage,
        perPage,
      });
      if (usersErr) {
        sendJson(res, 500, { error: 'Failed to retrieve student accounts for curriculum analytics.' });
        return;
      }
      const batch = usersPage?.users || [];
      allUsers.push(...batch);
      if (batch.length < perPage) break;
      authPage++;
    }

    const studentUsers = allUsers.filter((u) => !adminIds.has(u.id));
    const studentIds = new Set(studentUsers.map((u) => u.id));
    const totalStudents = studentUsers.length;

    const [progressRes, customResRes, roadmapsRes] = await Promise.all([
      supabaseAdmin.from('user_progress').select('user_id, lessons'),
      supabaseAdmin.from('custom_resources').select('user_id, lesson_id, id'),
      fetchActiveCustomRoadmapsSafe(supabaseAdmin),
    ]);

    let progressCasReady = false;
    try {
      const casProbe = await supabaseAdmin
        .from('user_progress')
        .select('sync_version, tombstones');
      progressCasReady = !casProbe.error;
    } catch {
      progressCasReady = false;
    }

    const engagementDataReady = !progressRes.error;
    const customResourcesTableReady = !customResRes.error;
    const customRoadmapsTableReady = !roadmapsRes.error;

    const lessonCompletedByStudents = new Map<string, Set<string>>();
    const studentsWithAnyProgress = new Set<string>();

    if (engagementDataReady) {
      for (const row of progressRes.data || []) {
        const uid = String((row as Record<string, unknown>)['user_id'] || '');
        if (!uid || !studentIds.has(uid)) continue;
        const completedSet = asTrueSet((row as Record<string, unknown>)['lessons']);
        if (completedSet.size > 0) {
          studentsWithAnyProgress.add(uid);
        }
        for (const lessonId of completedSet) {
          let holders = lessonCompletedByStudents.get(lessonId);
          if (!holders) {
            holders = new Set<string>();
            lessonCompletedByStudents.set(lessonId, holders);
          }
          holders.add(uid);
        }
      }
    }

    const lessonCustomResourceCounts = new Map<string, number>();
    if (customResourcesTableReady) {
      for (const row of customResRes.data || []) {
        const record = row as Record<string, unknown>;
        const uid = String(record['user_id'] || '');
        const lid = String(record['lesson_id'] || '');
        if (!uid || !lid || !studentIds.has(uid)) continue;
        lessonCustomResourceCounts.set(lid, (lessonCustomResourceCounts.get(lid) || 0) + 1);
      }
    }

    const trackCustomRoadmapsCounts = new Map<string, number>();
    if (customRoadmapsTableReady) {
      for (const row of roadmapsRes.data || []) {
        const record = row as Record<string, unknown>;
        const uid = String(record['user_id'] || '');
        const sid = String(record['subject_id'] || '');
        if (!uid || !sid || !studentIds.has(uid)) continue;
        trackCustomRoadmapsCounts.set(sid, (trackCustomRoadmapsCounts.get(sid) || 0) + 1);
      }
    }

    // Aggregate official active totals (excluding archived items) and build filtered tracks response
    let totalsLevelsCount = 0;
    let totalsLessonsCount = 0;
    let totalsFreePreviewCount = 0;
    let totalsCompletions = 0;

    let filteredTracksCount = 0;
    let filteredLevelsCount = 0;
    let filteredLessonsCount = 0;
    let filteredFreePreviewCount = 0;

    const tracks: AdminCurriculumTrack[] = [];

    for (const subj of subjects) {
      const isTrackArchived = Boolean(subj.isArchived);
      const trackActiveStudents = new Set<string>();
      let trackActiveLevelsCount = 0;
      let trackTotalLessons = 0;
      let trackFreeCount = 0;
      let trackTotalCompletions = 0;
      let trackCustomResources = 0;

      const builtLevels: AdminCurriculumLevel[] = [];

      for (const lvl of subj.levels) {
        const isLevelArchived = Boolean((lvl as { isArchived?: boolean }).isArchived);
        if (!isTrackArchived && !isLevelArchived) {
          totalsLevelsCount++;
          trackActiveLevelsCount++;
        }

        let lvlActiveLessonsCount = 0;
        let lvlFreeCount = 0;
        let lvlCompletions = 0;

        const builtLessons: AdminCurriculumLesson[] = [];

        for (const lesson of lvl.lessons) {
          const isLessonArchived = Boolean((lesson as { isArchived?: boolean }).isArchived);
          const isFullyActive = !isTrackArchived && !isLevelArchived && !isLessonArchived;

          if (isFullyActive) {
            totalsLessonsCount++;
            lvlActiveLessonsCount++;
            trackTotalLessons++;
          }

          const guestPreviewEligible = isFullyActive && freePreviewIds.has(lesson.id);
          if (guestPreviewEligible) {
            totalsFreePreviewCount++;
            trackFreeCount++;
            lvlFreeCount++;
          }

          const holders = lessonCompletedByStudents.get(lesson.id);
          const completedStudentsCount = holders ? holders.size : 0;
          if (holders && isFullyActive) {
            for (const uid of holders) {
              trackActiveStudents.add(uid);
            }
          }

          const customResourcesCount = lessonCustomResourceCounts.get(lesson.id) || 0;
          if (!isLevelArchived && !isLessonArchived) {
            trackCustomResources += customResourcesCount;
          }
          if (isFullyActive) {
            trackTotalCompletions += completedStudentsCount;
            totalsCompletions += completedStudentsCount;
            lvlCompletions += completedStudentsCount;
          }

          const completionRatePct =
            totalStudents > 0 ? Math.round((completedStudentsCount / totalStudents) * 100) : 0;

          const matchesTrack = trackFilter === 'all' || subj.id === trackFilter;
          const matchesDifficulty =
            difficultyFilter === 'all' || lesson.difficulty === difficultyFilter;
          const matchesPreview =
            previewFilter === 'all' ||
            (previewFilter === 'free' ? guestPreviewEligible : !guestPreviewEligible);
          const matchesQuery = matchesSearchQuery(searchLower, subj, lvl, lesson);

          if (matchesTrack && matchesDifficulty && matchesPreview && matchesQuery) {
            builtLessons.push({
              id: lesson.id,
              title: lesson.title,
              description: lesson.description,
              difficulty: lesson.difficulty,
              studyTime: lesson.studyTime,
              keywords: [...(lesson.keywords || [])],
              learningOutcomesCount: lesson.learningOutcomes?.length || 0,
              checklistCount: lesson.completionChecklist?.length || 0,
              arabicResourcesCount: lesson.mainResources?.ar?.length || 0,
              englishResourcesCount: lesson.mainResources?.en?.length || 0,
              exercisesCount: lesson.exercises?.length || 0,
              guestPreviewEligible,
              completedStudentsCount,
              completionRatePct,
              customResourcesCount,
              ...(isLessonArchived ? { isArchived: true } : {}),
              lesson,
            });
          }
        }

        const isEmptyLevelInDraft =
          requestedMode === 'draft' &&
          (trackFilter === 'all' || subj.id === trackFilter) &&
          difficultyFilter === 'all' &&
          previewFilter === 'all' &&
          !searchLower;

        if (builtLessons.length > 0 || isEmptyLevelInDraft) {
          if (!isTrackArchived && !isLevelArchived) {
            const activeBuiltLessons = builtLessons.filter((l) => !l.isArchived);
            filteredLevelsCount++;
            filteredLessonsCount += activeBuiltLessons.length;
            filteredFreePreviewCount += activeBuiltLessons.filter(
              (l) => l.guestPreviewEligible,
            ).length;
          }

          const lvlDenom = totalStudents * lvlActiveLessonsCount;
          builtLevels.push({
            id: lvl.id,
            name: lvl.name,
            description: lvl.description,
            hasRoadmapNote: Boolean(lvl.roadmapNote),
            ...(lvl.roadmapNote ? { roadmapNote: lvl.roadmapNote } : {}),
            ...(isLevelArchived ? { isArchived: true } : {}),
            totalLessons: lvlActiveLessonsCount,
            freePreviewCount: lvlFreeCount,
            totalLessonCompletions: lvlCompletions,
            averageCompletionPct: lvlDenom > 0 ? Math.round((lvlCompletions / lvlDenom) * 100) : 0,
            lessons: builtLessons,
          });
        }
      }

      const isEmptyTrackInDraft =
        requestedMode === 'draft' &&
        (trackFilter === 'all' || subj.id === trackFilter) &&
        difficultyFilter === 'all' &&
        previewFilter === 'all' &&
        !searchLower;

      if (builtLevels.length > 0 || isEmptyTrackInDraft) {
        if (!isTrackArchived) {
          filteredTracksCount++;
        }
        const trackDenom = totalStudents * trackTotalLessons;
        tracks.push({
          trackId: subj.id,
          trackName: subj.name,
          shortName: subj.shortName,
          icon: subj.icon,
          accentColor: subj.accentColor,
          description: subj.description,
          ...(subj.roadmapUrl ? { roadmapUrl: subj.roadmapUrl } : {}),
          ...(isTrackArchived ? { isArchived: true } : {}),
          ...(typeof subj.sortOrder === 'number' ? { sortOrder: subj.sortOrder } : {}),
          totalLevels: trackActiveLevelsCount,
          totalLessons: trackTotalLessons,
          freePreviewCount: trackFreeCount,
          protectedLessonsCount: Math.max(0, trackTotalLessons - trackFreeCount),
          totalLessonCompletions: trackTotalCompletions,
          studentsWithProgressCount: trackActiveStudents.size,
          averageCompletionPct:
            trackDenom > 0 ? Math.round((trackTotalCompletions / trackDenom) * 100) : 0,
          customRoadmapsCount: trackCustomRoadmapsCounts.get(subj.id) || 0,
          customResourcesCount: trackCustomResources,
          levels: builtLevels,
        });
      }
    }

    const activeTracksCount = subjects.filter((s) => !s.isArchived).length;

    const payload: AdminCurriculumResponse = {
      generatedAt: new Date().toISOString(),
      totalStudents,
      studentsWithProgressCount: studentsWithAnyProgress.size,
      curriculumSource,
      publishedVersion,
      publishedAt,
      draftMode: requestedMode,
      seeded: draftWorkspace.baselineReady,
      baselineReady: draftWorkspace.baselineReady,
      hasUnpublishedDraftChanges: draftWorkspace.hasUnpublishedChanges,
      migrationsReady: {
        curriculumTablesReady: draftWorkspace.tablesReady,
        progressCasReady,
      },
      archivedCounts: draftWorkspace.archivedCounts,
      milestones: [...milestones],
      totals: {
        tracksCount: activeTracksCount,
        levelsCount: totalsLevelsCount,
        lessonsCount: totalsLessonsCount,
        freePreviewLessonsCount: totalsFreePreviewCount,
        protectedLessonsCount: Math.max(0, totalsLessonsCount - totalsFreePreviewCount),
        totalLessonCompletions: totalsCompletions,
      },
      filteredTotals: {
        tracksCount: filteredTracksCount,
        levelsCount: filteredLevelsCount,
        lessonsCount: filteredLessonsCount,
        freePreviewLessonsCount: filteredFreePreviewCount,
        protectedLessonsCount: Math.max(0, filteredLessonsCount - filteredFreePreviewCount),
      },
      filters: {
        search,
        track: trackFilter,
        difficulty: difficultyFilter,
        preview: previewFilter,
      },
      guestPreviewPolicy: {
        enabled: guestPolicy.enabled,
        freeLessonsPerTrack: guestPolicy.freeLessonsPerTrack,
        source: settingsResult.settings?.source === 'database' ? 'database' : 'default',
        status: settingsResult.status,
      },
      dataStatus: {
        engagementDataReady,
        customResourcesTableReady,
        customRoadmapsTableReady,
      },
      tracks,
    };

    sendJson(res, 200, payload);
  } catch {
    sendJson(res, 500, { error: 'Failed to load curriculum explorer.' });
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return handleAdminCurriculumRequest(req, res);
}
