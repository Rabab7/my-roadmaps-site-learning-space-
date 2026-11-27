import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MILESTONES,
  OTHER_CATEGORY_ORDER,
  SUBJECTS,
} from '../src/app/core/data/curriculum.data.js';
import type {
  LessonItem,
  LevelItem,
  MilestoneItem,
  ResourceCategory,
  SubjectItem,
} from '../src/app/core/models/curriculum.models.js';
import {
  normalizeCurriculumSnapshot,
  normalizeDynamicLessonItem,
  normalizeDynamicMilestoneItem,
  normalizeDynamicSubjectItem,
} from '../src/app/core/utils/curriculum-normalizer.js';
import { fnv1a32 } from '../src/app/core/utils/progress-identity.js';
import { createServiceRoleClient, isMissingRelationOrColumnError } from './admin-auth.js';

export interface CurriculumSnapshot {
  subjects: readonly SubjectItem[];
  milestones: readonly MilestoneItem[];
  categoryOrder: readonly ResourceCategory[];
  source: 'static' | 'database';
  version?: number;
  publishedAt?: string | null;
  etag?: string;
}

export interface OfficialCurriculumDeps {
  loadSnapshot?: () => Promise<Partial<CurriculumSnapshot> | null>;
  supabaseAdmin?: SupabaseClient | null;
  bypassCache?: boolean;
}

interface CachedReleaseEntry {
  snapshot: CurriculumSnapshot;
  expiresAt: number;
}

const RELEASE_CACHE_TTL_MS = 15_000;
let cachedRelease: CachedReleaseEntry | null = null;

export function invalidateOfficialCurriculumCache(): void {
  cachedRelease = null;
}

export function computeCurriculumEtag(payload: {
  version: number;
  source: 'static' | 'database';
  subjects: readonly SubjectItem[];
  milestones: readonly MilestoneItem[];
}): string {
  const canonical = JSON.stringify({
    version: payload.version,
    source: payload.source,
    subjects: payload.subjects,
    milestones: payload.milestones,
  });
  const h1 = fnv1a32(canonical);
  const h2 = fnv1a32(`${canonical.length}:${canonical}`);
  return `W/"curr-v${payload.version}-${h1}${h2}"`;
}

export function getStaticCurriculumSnapshot(): CurriculumSnapshot {
  return {
    subjects: SUBJECTS,
    milestones: MILESTONES,
    categoryOrder: OTHER_CATEGORY_ORDER,
    source: 'static',
    version: 0,
    publishedAt: null,
    etag: computeCurriculumEtag({
      version: 0,
      source: 'static',
      subjects: SUBJECTS,
      milestones: MILESTONES,
    }),
  };
}

/**
 * Loads the latest published curriculum release when Migration 006 tables exist and
 * a valid release row has been published; safely falls back to the static baseline
 * when unconfigured, unseeded, or corrupt.
 */
export async function getOfficialCurriculum(
  deps: OfficialCurriculumDeps = {},
): Promise<CurriculumSnapshot> {
  if (deps.loadSnapshot) {
    try {
      const loaded = await deps.loadSnapshot();
      if (loaded && Array.isArray(loaded.subjects) && loaded.subjects.length > 0) {
        const normalized = normalizeCurriculumSnapshot(
          {
            subjects: loaded.subjects,
            milestones: loaded.milestones,
            categoryOrder: loaded.categoryOrder,
          },
          { fallbackMilestones: MILESTONES, excludeArchived: true },
        );
        if (normalized.ok) {
          const version = typeof loaded.version === 'number' ? loaded.version : 1;
          const source = loaded.source ?? 'database';
          return {
            subjects: normalized.subjects,
            milestones: normalized.milestones,
            categoryOrder: normalized.categoryOrder,
            source,
            version,
            publishedAt: loaded.publishedAt ?? null,
            etag:
              loaded.etag ||
              computeCurriculumEtag({
                version,
                source,
                subjects: normalized.subjects,
                milestones: normalized.milestones,
              }),
          };
        }
      }
    } catch {
      // Fall back safely to bundled static baseline
    }
    return getStaticCurriculumSnapshot();
  }

  if (!deps.bypassCache && !deps.supabaseAdmin && cachedRelease && cachedRelease.expiresAt > Date.now()) {
    return cachedRelease.snapshot;
  }

  const client = deps.supabaseAdmin === undefined ? createServiceRoleClient() : deps.supabaseAdmin;
  if (!client) {
    return getStaticCurriculumSnapshot();
  }

  try {
    const { data, error } = await client
      .from('curriculum_releases')
      .select('version, snapshot, etag, published_at')
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      if (isMissingRelationOrColumnError(error)) {
        return getStaticCurriculumSnapshot();
      }
      return getStaticCurriculumSnapshot();
    }

    if (!data || !data.snapshot) {
      return getStaticCurriculumSnapshot();
    }

    const normalized = normalizeCurriculumSnapshot(data.snapshot, {
      fallbackMilestones: MILESTONES,
      excludeArchived: true,
    });
    if (!normalized.ok) {
      return getStaticCurriculumSnapshot();
    }

    const version = Number(data.version) || 1;
    const publishedAt = data.published_at ? String(data.published_at) : null;
    const etag =
      typeof data.etag === 'string' && data.etag.trim()
        ? data.etag.trim()
        : computeCurriculumEtag({
            version,
            source: 'database',
            subjects: normalized.subjects,
            milestones: normalized.milestones,
          });

    const result: CurriculumSnapshot = {
      subjects: normalized.subjects,
      milestones: normalized.milestones,
      categoryOrder: normalized.categoryOrder,
      source: 'database',
      version,
      publishedAt,
      etag,
    };

    if (!deps.supabaseAdmin) {
      cachedRelease = {
        snapshot: result,
        expiresAt: Date.now() + RELEASE_CACHE_TTL_MS,
      };
    }

    return result;
  } catch {
    return getStaticCurriculumSnapshot();
  }
}

export function isValidOfficialTrackId(
  trackId: string,
  subjects: readonly SubjectItem[] = SUBJECTS,
): boolean {
  const clean = trackId.trim().toLowerCase();
  if (!clean) return false;
  return subjects.some((s) => s.id === clean);
}

export interface DraftTrackRow {
  id: string;
  name: string;
  short_name: string;
  icon: string;
  accent_color: string;
  description: string;
  roadmap_url: string;
  sort_order: number;
  is_archived: boolean;
}

export interface DraftLevelRow {
  id: string;
  track_id: string;
  name: string;
  description: string;
  roadmap_note: unknown;
  sort_order: number;
  is_archived: boolean;
}

export interface DraftLessonRow {
  id: string;
  track_id: string;
  level_id: string;
  title: string;
  description: string;
  difficulty: string;
  study_time: string;
  keywords: unknown;
  learning_outcomes: unknown;
  completion_checklist: unknown;
  main_resources: unknown;
  exercises: unknown;
  sort_order: number;
  is_archived: boolean;
}

export interface DraftMilestoneRow {
  id: string;
  stage: string;
  title: string;
  target: string;
  secondary_target: string;
  required: unknown;
  recommended: unknown;
  description: string;
  prerequisites: unknown;
  skills: unknown;
  next: string;
  parallel: unknown;
  sort_order: number;
  is_archived: boolean;
}

export function buildStaticBaselineSeedRows(): {
  tracks: DraftTrackRow[];
  levels: DraftLevelRow[];
  lessons: DraftLessonRow[];
  milestones: DraftMilestoneRow[];
} {
  const tracks: DraftTrackRow[] = [];
  const levels: DraftLevelRow[] = [];
  const lessons: DraftLessonRow[] = [];

  SUBJECTS.forEach((subj, trackIdx) => {
    tracks.push({
      id: subj.id,
      name: subj.name,
      short_name: subj.shortName,
      icon: subj.icon,
      accent_color: subj.accentColor,
      description: subj.description,
      roadmap_url: subj.roadmapUrl || '',
      sort_order: trackIdx,
      is_archived: false,
    });

    subj.levels.forEach((lvl, lvlIdx) => {
      levels.push({
        id: lvl.id,
        track_id: subj.id,
        name: lvl.name,
        description: lvl.description,
        roadmap_note: lvl.roadmapNote ?? null,
        sort_order: lvlIdx,
        is_archived: false,
      });

      lvl.lessons.forEach((les, lesIdx) => {
        lessons.push({
          id: les.id,
          track_id: subj.id,
          level_id: lvl.id,
          title: les.title,
          description: les.description,
          difficulty: les.difficulty,
          study_time: les.studyTime,
          keywords: les.keywords || [],
          learning_outcomes: les.learningOutcomes || [],
          completion_checklist: les.completionChecklist || [],
          main_resources: les.mainResources || { ar: [], en: [] },
          exercises: les.exercises || [],
          sort_order: lesIdx,
          is_archived: false,
        });
      });
    });
  });

  const milestones: DraftMilestoneRow[] = MILESTONES.map((m, idx) => ({
    id: m.id,
    stage: m.stage,
    title: m.title,
    target: m.target,
    secondary_target: m.secondaryTarget || '',
    required: m.required || [],
    recommended: m.recommended || [],
    description: m.description,
    prerequisites: m.prerequisites || [],
    skills: m.skills || [],
    next: m.next || '',
    parallel: m.parallel || [],
    sort_order: idx,
    is_archived: false,
  }));

  return { tracks, levels, lessons, milestones };
}

export interface DraftWorkspaceResult {
  tablesReady: boolean;
  seeded: boolean;
  baselineReady: boolean;
  hasDraftRows: boolean;
  publishedVersion: number | null;
  publishedAt: string | null;
  publishedEtag: string | null;
  subjects: SubjectItem[];
  milestones: MilestoneItem[];
  archivedCounts: {
    tracks: number;
    levels: number;
    lessons: number;
    milestones: number;
  };
  hasUnpublishedChanges: boolean;
}

export async function loadAdminDraftWorkspace(
  supabaseAdmin: SupabaseClient,
): Promise<DraftWorkspaceResult> {
  const staticFallback: DraftWorkspaceResult = {
    tablesReady: false,
    seeded: false,
    baselineReady: false,
    hasDraftRows: false,
    publishedVersion: null,
    publishedAt: null,
    publishedEtag: null,
    subjects: [...SUBJECTS],
    milestones: [...MILESTONES],
    archivedCounts: { tracks: 0, levels: 0, lessons: 0, milestones: 0 },
    hasUnpublishedChanges: false,
  };

  let tracksRes: { data: unknown; error: { code?: string; message?: string } | null };
  let levelsRes: { data: unknown; error: { code?: string; message?: string } | null };
  let lessonsRes: { data: unknown; error: { code?: string; message?: string } | null };
  let milestonesRes: { data: unknown; error: { code?: string; message?: string } | null };
  let releaseRes: { data: unknown; error: { code?: string; message?: string } | null };

  try {
    [tracksRes, levelsRes, lessonsRes, milestonesRes, releaseRes] = await Promise.all([
      supabaseAdmin
        .from('curriculum_tracks')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabaseAdmin
        .from('curriculum_levels')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabaseAdmin
        .from('curriculum_lessons')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabaseAdmin
        .from('curriculum_milestones')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabaseAdmin
        .from('curriculum_releases')
        .select('version, etag, published_at, snapshot')
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  } catch {
    return staticFallback;
  }

  if (
    isMissingRelationOrColumnError(tracksRes.error) ||
    isMissingRelationOrColumnError(levelsRes.error) ||
    isMissingRelationOrColumnError(lessonsRes.error) ||
    isMissingRelationOrColumnError(milestonesRes.error) ||
    isMissingRelationOrColumnError(releaseRes.error)
  ) {
    return staticFallback;
  }

  const rawTracks = (tracksRes.data || []) as Array<Record<string, unknown>>;
  const rawLevels = (levelsRes.data || []) as Array<Record<string, unknown>>;
  const rawLessons = (lessonsRes.data || []) as Array<Record<string, unknown>>;
  const rawMilestones = (milestonesRes.data || []) as Array<Record<string, unknown>>;
  const releaseRow = releaseRes.data as Record<string, unknown> | null;

  const publishedVersion = releaseRow ? Number(releaseRow['version']) || null : null;
  const publishedAt = releaseRow?.['published_at'] ? String(releaseRow['published_at']) : null;
  const publishedEtag = releaseRow?.['etag'] ? String(releaseRow['etag']) : null;

  if (rawTracks.length === 0 && rawMilestones.length === 0) {
    return {
      tablesReady: true,
      seeded: false,
      baselineReady: false,
      hasDraftRows: false,
      publishedVersion,
      publishedAt,
      publishedEtag,
      subjects: [...SUBJECTS],
      milestones: [...MILESTONES],
      archivedCounts: { tracks: 0, levels: 0, lessons: 0, milestones: 0 },
      hasUnpublishedChanges: false,
    };
  }

  const existingTrackIds = new Set(rawTracks.map((r) => String(r['id'] || '')));
  const existingLevelIds = new Set(rawLevels.map((r) => String(r['id'] || '')));
  const existingLessonIds = new Set(rawLessons.map((r) => String(r['id'] || '')));
  const existingMilestoneIds = new Set(rawMilestones.map((r) => String(r['id'] || '')));
  const baselineReady =
    SUBJECTS.every((s) => existingTrackIds.has(s.id)) &&
    SUBJECTS.every((s) =>
      s.levels.every(
        (lvl) =>
          existingLevelIds.has(lvl.id) &&
          lvl.lessons.every((les) => existingLessonIds.has(les.id)),
      ),
    ) &&
    MILESTONES.every((m) => existingMilestoneIds.has(m.id));

  let archivedTracks = 0;
  let archivedLevels = 0;
  let archivedLessons = 0;
  let archivedMilestones = 0;

  const lessonsByLevelId = new Map<string, LessonItem[]>();
  for (const row of rawLessons) {
    const isArchived = Boolean(row['is_archived']);
    if (isArchived) archivedLessons++;
    const normalized = normalizeDynamicLessonItem(
      {
        id: row['id'],
        title: row['title'],
        description: row['description'],
        difficulty: row['difficulty'],
        studyTime: row['study_time'],
        keywords: row['keywords'],
        learningOutcomes: row['learning_outcomes'],
        completionChecklist: row['completion_checklist'],
        mainResources: row['main_resources'],
        exercises: row['exercises'],
      },
      { excludeArchived: false },
    );
    if (!normalized) continue;
    const lvlId = String(row['level_id'] || '');
    const list = lessonsByLevelId.get(lvlId) || [];
    list.push({
      ...normalized,
      ...(isArchived ? { isArchived: true } : {}),
    } as LessonItem);
    lessonsByLevelId.set(lvlId, list);
  }

  const levelsByTrackId = new Map<string, LevelItem[]>();
  for (const row of rawLevels) {
    const isArchived = Boolean(row['is_archived']);
    if (isArchived) archivedLevels++;
    const lvlId = String(row['id'] || '');
    const lvlLessons = lessonsByLevelId.get(lvlId) || [];
    const normalized = {
      id: lvlId,
      name: String(row['name'] || '').trim(),
      description: String(row['description'] || '').trim(),
      ...(row['roadmap_note'] ? { roadmapNote: row['roadmap_note'] } : {}),
      lessons: lvlLessons,
    };
    if (!normalized.id || !normalized.name) continue;
    const trackId = String(row['track_id'] || '');
    const list = levelsByTrackId.get(trackId) || [];
    list.push({
      ...(normalized as LevelItem),
      ...(isArchived ? { isArchived: true } : {}),
    } as LevelItem);
    levelsByTrackId.set(trackId, list);
  }

  const subjects: SubjectItem[] = [];
  for (const row of rawTracks) {
    const isArchived = Boolean(row['is_archived']);
    if (isArchived) archivedTracks++;
    const trackId = String(row['id'] || '');
    const normalized = normalizeDynamicSubjectItem(
      {
        id: trackId,
        name: row['name'],
        shortName: row['short_name'],
        icon: row['icon'],
        accentColor: row['accent_color'],
        description: row['description'],
        roadmapUrl: row['roadmap_url'],
        levels: levelsByTrackId.get(trackId) || [],
      },
      { excludeArchived: false },
    );
    if (!normalized) continue;
    // Preserve per-level/lesson archived flags from DB rows alongside normalized content
    const rawTrackLevels = levelsByTrackId.get(trackId) || [];
    const archivedLevelIds = new Set(
      rawTrackLevels
        .filter((l) => (l as LevelItem & { isArchived?: boolean }).isArchived)
        .map((l) => l.id),
    );
    const archivedLessonIds = new Set(
      rawTrackLevels.flatMap((l) =>
        l.lessons
          .filter((les) => (les as LessonItem & { isArchived?: boolean }).isArchived)
          .map((les) => les.id),
      ),
    );

    normalized.levels = normalized.levels.map((lvl) => ({
      ...lvl,
      ...(archivedLevelIds.has(lvl.id) ? { isArchived: true } : {}),
      lessons: lvl.lessons.map((les) => ({
        ...les,
        ...(archivedLessonIds.has(les.id) ? { isArchived: true } : {}),
      })),
    })) as LevelItem[];

    subjects.push({
      ...normalized,
      sortOrder: Number(row['sort_order'] ?? 0),
      ...(isArchived ? { isArchived: true } : {}),
    });
  }

  const milestones: MilestoneItem[] = [];
  for (const row of rawMilestones) {
    const isArchived = Boolean(row['is_archived']);
    if (isArchived) archivedMilestones++;
    const normalized = normalizeDynamicMilestoneItem(
      {
        id: row['id'],
        stage: row['stage'],
        title: row['title'],
        target: row['target'],
        secondaryTarget: row['secondary_target'],
        required: row['required'],
        recommended: row['recommended'],
        description: row['description'],
        prerequisites: row['prerequisites'],
        skills: row['skills'],
        next: row['next'],
        parallel: row['parallel'],
      },
      { excludeArchived: false },
    );
    if (normalized) {
      milestones.push({
        ...normalized,
        sortOrder: Number(row['sort_order'] ?? 0),
        ...(isArchived ? { isArchived: true } : {}),
      });
    }
  }

  const activeNormalized = normalizeCurriculumSnapshot(
    { subjects, milestones },
    { fallbackMilestones: milestones, excludeArchived: true },
  );

  let hasUnpublishedChanges = true;
  if (publishedVersion) {
    if (activeNormalized.ok) {
      const draftEtag = computeCurriculumEtag({
        version: publishedVersion,
        source: 'database',
        subjects: activeNormalized.subjects,
        milestones: activeNormalized.milestones,
      });
      hasUnpublishedChanges = draftEtag !== publishedEtag;
    } else {
      hasUnpublishedChanges = true;
    }
  }

  return {
    tablesReady: true,
    seeded: baselineReady,
    baselineReady,
    hasDraftRows: true,
    publishedVersion,
    publishedAt,
    publishedEtag,
    subjects,
    milestones,
    archivedCounts: {
      tracks: archivedTracks,
      levels: archivedLevels,
      lessons: archivedLessons,
      milestones: archivedMilestones,
    },
    hasUnpublishedChanges,
  };
}
