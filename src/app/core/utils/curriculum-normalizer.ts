import {
  RESOURCE_CATEGORY_ORDER,
  type ChecklistItem,
  type ExerciseItem,
  type LessonDifficulty,
  type LessonItem,
  type LevelItem,
  type MilestoneItem,
  type ResourceCategory,
  type ResourceItem,
  type ResourceLanguage,
  type RoadmapNote,
  type SubjectItem,
} from '../models/curriculum.models.js';
import {
  buildDeterministicLegacyChecklistId,
  buildDeterministicLegacyExerciseId,
  buildDeterministicLegacyResourceId,
} from './progress-identity.js';

export interface NormalizedCurriculumResult {
  ok: true;
  subjects: SubjectItem[];
  milestones: MilestoneItem[];
  categoryOrder: ResourceCategory[];
}

export interface RejectedCurriculumResult {
  ok: false;
  reason: string;
}

export type CurriculumNormalizationResult =
  | NormalizedCurriculumResult
  | RejectedCurriculumResult;

const VALID_CATEGORY_SET = new Set<string>(RESOURCE_CATEGORY_ORDER);

function isValidHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item || '').trim()).filter(Boolean);
}

export function normalizeDynamicResourceItem(
  raw: unknown,
  lessonId: string,
  defaultLang: ResourceLanguage,
  occurrenceMap?: Map<string, number>,
): ResourceItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const title = String(obj['title'] || '').trim();
  const url = String(obj['url'] || '').trim();
  if (!title || !isValidHttpUrl(url)) return null;

  const language: ResourceLanguage =
    obj['language'] === 'Arabic' || obj['language'] === 'English'
      ? obj['language']
      : defaultLang;

  const rawType = String(obj['type'] || '').trim();
  const type: ResourceCategory = VALID_CATEGORY_SET.has(rawType)
    ? (rawType as ResourceCategory)
    : 'Articles & Tutorials';

  // CRITICAL (B1 Remediation): Dynamic curriculum resources MUST always default
  // `legacyIds` to an explicit `[]` rather than leaving it `undefined`, because
  // `getMainResourceLegacyIds()` only falls back to positional keys when
  // `Array.isArray(resource.legacyIds)` is false.
  const legacyIds = Array.isArray(obj['legacyIds'])
    ? obj['legacyIds'].map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  let id = typeof obj['id'] === 'string' ? obj['id'].trim() : '';
  if (!id) {
    const dedupKey = `${language}\u0000${title.toLowerCase()}\u0000${url}`;
    const occ = occurrenceMap?.get(dedupKey) ?? 0;
    occurrenceMap?.set(dedupKey, occ + 1);
    id = buildDeterministicLegacyResourceId(lessonId, language, title, url, occ);
  }

  const durationRaw = typeof obj['duration'] === 'string' ? obj['duration'].trim() : '';

  return {
    id,
    legacyIds,
    title,
    author: String(obj['author'] || 'Curated Resource').trim() || 'Curated Resource',
    language,
    type,
    format: String(obj['format'] || type).trim() || type,
    ...(durationRaw ? { duration: durationRaw } : {}),
    url,
    why: String(obj['why'] || '').trim(),
    cta: String(obj['cta'] || 'Open Resource').trim() || 'Open Resource',
  };
}

export function normalizeDynamicLessonItem(
  raw: unknown,
  options: { excludeArchived?: boolean } = {},
): LessonItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (options.excludeArchived && obj['isArchived'] === true) return null;

  const id = String(obj['id'] || '').trim();
  const title = String(obj['title'] || '').trim();
  if (!id || !title) return null;

  const difficulty: LessonDifficulty =
    obj['difficulty'] === 'Intermediate' || obj['difficulty'] === 'Advanced'
      ? obj['difficulty']
      : 'Beginner';

  const rawChecklist = Array.isArray(obj['completionChecklist']) ? obj['completionChecklist'] : [];
  const chkOcc = new Map<string, number>();
  const completionChecklist: ChecklistItem[] = rawChecklist
    .map((entry, idx): ChecklistItem | null => {
      if (typeof entry === 'string') {
        const text = entry.trim();
        if (!text) return null;
        const norm = text.toLowerCase();
        const occ = chkOcc.get(norm) ?? 0;
        chkOcc.set(norm, occ + 1);
        return {
          id: buildDeterministicLegacyChecklistId(id, text, occ),
          text,
          legacyKey: `${id}-check-${idx}`,
        };
      }
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const cObj = entry as Record<string, unknown>;
        const text = String(cObj['text'] || '').trim();
        if (!text) return null;
        const explicitId = typeof cObj['id'] === 'string' ? cObj['id'].trim() : '';
        const explicitLegacyKey =
          typeof cObj['legacyKey'] === 'string' ? cObj['legacyKey'].trim() : '';
        if (explicitId) {
          return {
            id: explicitId,
            text,
            ...(explicitLegacyKey ? { legacyKey: explicitLegacyKey } : {}),
          };
        }
        const norm = text.toLowerCase();
        const occ = chkOcc.get(norm) ?? 0;
        chkOcc.set(norm, occ + 1);
        return {
          id: buildDeterministicLegacyChecklistId(id, text, occ),
          text,
          legacyKey: explicitLegacyKey || `${id}-check-${idx}`,
        };
      }
      return null;
    })
    .filter((item): item is ChecklistItem => Boolean(item));

  const mainResObj =
    obj['mainResources'] && typeof obj['mainResources'] === 'object' && !Array.isArray(obj['mainResources'])
      ? (obj['mainResources'] as Record<string, unknown>)
      : {};

  const arOcc = new Map<string, number>();
  const arList = (Array.isArray(mainResObj['ar']) ? mainResObj['ar'] : [])
    .map((r) => normalizeDynamicResourceItem(r, id, 'Arabic', arOcc))
    .filter((r): r is ResourceItem => Boolean(r));

  const enOcc = new Map<string, number>();
  const enList = (Array.isArray(mainResObj['en']) ? mainResObj['en'] : [])
    .map((r) => normalizeDynamicResourceItem(r, id, 'English', enOcc))
    .filter((r): r is ResourceItem => Boolean(r));

  const rawExercises = Array.isArray(obj['exercises']) ? obj['exercises'] : [];
  const exOcc = new Map<string, number>();
  const exercises: ExerciseItem[] = rawExercises
    .map((e, idx): ExerciseItem | null => {
      if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
      const eObj = e as Record<string, unknown>;
      const eTitle = String(eObj['title'] || '').trim();
      if (!eTitle) return null;
      const level: ExerciseItem['level'] =
        eObj['level'] === 'Medium' || eObj['level'] === 'Hard' ? eObj['level'] : 'Easy';
      const rawUrl = String(eObj['url'] || '').trim();
      const explicitId = typeof eObj['id'] === 'string' ? eObj['id'].trim() : '';
      const explicitLegacyKey =
        typeof eObj['legacyKey'] === 'string' ? eObj['legacyKey'].trim() : '';
      let finalId = explicitId;
      let finalLegacyKey = explicitLegacyKey;
      if (!finalId) {
        const norm = eTitle.toLowerCase();
        const occ = exOcc.get(norm) ?? 0;
        exOcc.set(norm, occ + 1);
        finalId = buildDeterministicLegacyExerciseId(id, eTitle, occ);
        if (!finalLegacyKey) {
          finalLegacyKey = `${id}-exercise-${idx}`;
        }
      }
      return {
        id: finalId,
        ...(finalLegacyKey ? { legacyKey: finalLegacyKey } : {}),
        title: eTitle,
        description: String(eObj['description'] || '').trim(),
        level,
        topic: String(eObj['topic'] || 'Practice').trim() || 'Practice',
        url: rawUrl && isValidHttpUrl(rawUrl) ? rawUrl : '',
      };
    })
    .filter((item): item is ExerciseItem => Boolean(item));

  const keywords = normalizeStringArray(obj['keywords']);

  return {
    id,
    title,
    description: String(obj['description'] || '').trim(),
    difficulty,
    studyTime: String(obj['studyTime'] || '45 min').trim() || '45 min',
    keywords: keywords.length ? keywords : [title],
    learningOutcomes: normalizeStringArray(obj['learningOutcomes']),
    completionChecklist,
    mainResources: { ar: arList, en: enList },
    exercises,
  };
}

function normalizeRoadmapNote(raw: unknown): RoadmapNote | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const title = String(obj['title'] || '').trim();
  const text = String(obj['text'] || '').trim();
  if (!title && !text) return undefined;
  const links = Array.isArray(obj['links'])
    ? obj['links']
        .map((lnk) => {
          if (!lnk || typeof lnk !== 'object' || Array.isArray(lnk)) return null;
          const lObj = lnk as Record<string, unknown>;
          const label = String(lObj['label'] || '').trim();
          const subjectId = String(lObj['subjectId'] || '').trim();
          if (!label || !subjectId) return null;
          return { label, subjectId };
        })
        .filter((x): x is { label: string; subjectId: string } => Boolean(x))
    : [];
  return {
    title: title || 'Roadmap Note',
    required: normalizeStringArray(obj['required']),
    text,
    links,
  };
}

export function normalizeDynamicLevelItem(
  raw: unknown,
  options: { excludeArchived?: boolean } = {},
): LevelItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (options.excludeArchived && obj['isArchived'] === true) return null;

  const id = String(obj['id'] || '').trim();
  const name = String(obj['name'] || '').trim();
  if (!id || !name) return null;

  const rawLessons = Array.isArray(obj['lessons']) ? obj['lessons'] : [];
  const seenLessonIds = new Set<string>();
  const lessons: LessonItem[] = [];
  for (const rawLesson of rawLessons) {
    const normalized = normalizeDynamicLessonItem(rawLesson, options);
    if (normalized && !seenLessonIds.has(normalized.id)) {
      seenLessonIds.add(normalized.id);
      lessons.push(normalized);
    }
  }

  const roadmapNote = normalizeRoadmapNote(obj['roadmapNote']);

  return {
    id,
    name,
    description: String(obj['description'] || '').trim(),
    ...(roadmapNote ? { roadmapNote } : {}),
    lessons,
  };
}

export function normalizeDynamicSubjectItem(
  raw: unknown,
  options: { excludeArchived?: boolean } = {},
): SubjectItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (options.excludeArchived && obj['isArchived'] === true) return null;

  const id = String(obj['id'] || '').trim();
  const name = String(obj['name'] || '').trim();
  if (!id || !name) return null;

  const rawLevels = Array.isArray(obj['levels']) ? obj['levels'] : [];
  const seenLevelIds = new Set<string>();
  const levels: LevelItem[] = [];
  for (const rawLevel of rawLevels) {
    const normalized = normalizeDynamicLevelItem(rawLevel, options);
    if (normalized && !seenLevelIds.has(normalized.id)) {
      seenLevelIds.add(normalized.id);
      levels.push(normalized);
    }
  }

  const shortName = String(obj['shortName'] || name).trim() || name;
  const icon = String(obj['icon'] || shortName.slice(0, 2).toUpperCase()).trim() || 'TR';
  const accentColor = String(obj['accentColor'] || '#2563eb').trim() || '#2563eb';
  const rawUrl = String(obj['roadmapUrl'] || '').trim();

  return {
    id,
    name,
    shortName,
    icon,
    accentColor,
    description: String(obj['description'] || '').trim(),
    levels,
    ...(rawUrl && isValidHttpUrl(rawUrl) ? { roadmapUrl: rawUrl } : {}),
  };
}

export function normalizeDynamicMilestoneItem(
  raw: unknown,
  options: { excludeArchived?: boolean } = {},
): MilestoneItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (options.excludeArchived && obj['isArchived'] === true) return null;

  const id = String(obj['id'] || '').trim();
  const title = String(obj['title'] || '').trim();
  const target = String(obj['target'] || '').trim();
  if (!id || !title || !target) return null;

  const secondaryTarget = String(obj['secondaryTarget'] || '').trim();

  return {
    id,
    stage: String(obj['stage'] || 'Stage').trim() || 'Stage',
    title,
    target,
    ...(secondaryTarget ? { secondaryTarget } : {}),
    required: normalizeStringArray(obj['required']),
    recommended: normalizeStringArray(obj['recommended']),
    description: String(obj['description'] || '').trim(),
    prerequisites: normalizeStringArray(obj['prerequisites']),
    skills: normalizeStringArray(obj['skills']),
    next: String(obj['next'] || '').trim(),
    parallel: normalizeStringArray(obj['parallel']),
  };
}

/**
 * Validates and normalizes an official curriculum snapshot atomically.
 * Rejects malformed payloads or snapshots with zero valid tracks so callers
 * can safely retain the last valid snapshot or fall back to static curriculum.
 */
export function normalizeCurriculumSnapshot(
  raw: unknown,
  options: {
    fallbackMilestones?: readonly MilestoneItem[];
    excludeArchived?: boolean;
  } = {},
): CurriculumNormalizationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'Curriculum snapshot must be a non-null object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj['subjects'])) {
    return { ok: false, reason: 'Curriculum snapshot is missing a valid subjects array.' };
  }

  const seenTrackIds = new Set<string>();
  const subjects: SubjectItem[] = [];
  for (const rawSubject of obj['subjects']) {
    const normalized = normalizeDynamicSubjectItem(rawSubject, {
      excludeArchived: options.excludeArchived ?? true,
    });
    if (normalized && !seenTrackIds.has(normalized.id)) {
      seenTrackIds.add(normalized.id);
      subjects.push(normalized);
    }
  }

  if (subjects.length === 0) {
    return { ok: false, reason: 'Curriculum snapshot contains no valid active tracks.' };
  }

  // Verify at least one lesson exists across all active tracks to guard against corrupt empty payloads
  const totalLessons = subjects.reduce(
    (sum, subj) => sum + subj.levels.reduce((lSum, lvl) => lSum + lvl.lessons.length, 0),
    0,
  );
  if (totalLessons === 0) {
    return { ok: false, reason: 'Curriculum snapshot contains zero lessons.' };
  }

  let milestones: MilestoneItem[] = [];
  if (Array.isArray(obj['milestones'])) {
    const seenMilestoneIds = new Set<string>();
    for (const rawM of obj['milestones']) {
      const normalized = normalizeDynamicMilestoneItem(rawM, {
        excludeArchived: options.excludeArchived ?? true,
      });
      if (normalized && !seenMilestoneIds.has(normalized.id)) {
        seenMilestoneIds.add(normalized.id);
        milestones.push(normalized);
      }
    }
  } else if (Array.isArray(options.fallbackMilestones)) {
    milestones = [...options.fallbackMilestones];
  }

  const rawCategoryOrder = Array.isArray(obj['categoryOrder'])
    ? obj['categoryOrder']
        .map((c) => String(c || '').trim())
        .filter((c): c is ResourceCategory => VALID_CATEGORY_SET.has(c))
    : [];

  return {
    ok: true,
    subjects,
    milestones,
    categoryOrder:
      rawCategoryOrder.length > 0 ? rawCategoryOrder : [...RESOURCE_CATEGORY_ORDER],
  };
}
