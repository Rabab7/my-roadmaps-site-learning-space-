import type {
  ChecklistEntry,
  ChecklistItem,
  CustomResource,
  ExerciseItem,
  LessonItem,
  ResourceItem,
} from '../models/curriculum.models.js';

export function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildDeterministicLegacyChecklistId(
  lessonId: string,
  text: string,
  occurrenceIndex: number,
): string {
  const normalizedText = text.trim().toLowerCase();
  const digest = fnv1a32(`${lessonId}\u0000${normalizedText}\u0000${occurrenceIndex}`);
  return `${lessonId}-chk-leg-${digest}`;
}

export function buildDeterministicLegacyExerciseId(
  lessonId: string,
  title: string,
  occurrenceIndex: number,
): string {
  const normalizedTitle = title.trim().toLowerCase();
  const digest = fnv1a32(`${lessonId}\u0000${normalizedTitle}\u0000${occurrenceIndex}`);
  return `${lessonId}-ex-leg-${digest}`;
}

export function buildDeterministicLegacyCustomTrackId(
  name: string,
  occurrenceIndex: number,
): string {
  const normalized = name.trim().toLowerCase();
  const digest = fnv1a32(`${normalized}\u0000${occurrenceIndex}`);
  return `ctrack-leg-${digest}`;
}

export function buildDeterministicLegacyLevelId(
  ownerScope: string,
  name: string,
  occurrenceIndex: number,
): string {
  const normalized = name.trim().toLowerCase();
  const digest = fnv1a32(`${ownerScope}\u0000${normalized}\u0000${occurrenceIndex}`);
  return `clvl-leg-${digest}`;
}

export function buildDeterministicLegacyLessonId(
  levelId: string,
  title: string,
  occurrenceIndex: number,
): string {
  const normalized = title.trim().toLowerCase();
  const digest = fnv1a32(`${levelId}\u0000${normalized}\u0000${occurrenceIndex}`);
  return `cles-leg-${digest}`;
}

export function buildDeterministicLegacyResourceId(
  lessonId: string,
  language: string,
  title: string,
  url: string,
  occurrenceIndex: number,
): string {
  const digest = fnv1a32(
    `${lessonId}\u0000${language.trim().toLowerCase()}\u0000${title.trim().toLowerCase()}\u0000${url.trim()}\u0000${occurrenceIndex}`,
  );
  return `cres-leg-${digest}`;
}

export function buildDeterministicLegacyCustomResourceId(
  lessonId: string,
  name: string,
  url: string,
  occurrenceIndex: number,
): string {
  const digest = fnv1a32(
    `${lessonId}\u0000${name.trim().toLowerCase()}\u0000${url.trim()}\u0000${occurrenceIndex}`,
  );
  return `custom-leg-${digest}`;
}

export function createUniqueCustomChecklistId(lessonId: string): string {
  return `${lessonId}-chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createUniqueCustomExerciseId(lessonId: string): string {
  return `${lessonId}-ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isChecklistItemObject(entry: ChecklistEntry): entry is ChecklistItem {
  return typeof entry === 'object' && entry !== null;
}

export function getChecklistItemText(entry: ChecklistEntry): string {
  if (typeof entry === 'string') return entry;
  return typeof entry?.text === 'string' ? entry.text : '';
}

export function getChecklistCanonicalId(
  lessonId: string,
  entry: ChecklistEntry,
  index: number,
): string {
  if (isChecklistItemObject(entry) && typeof entry.id === 'string' && entry.id.trim()) {
    return entry.id.trim();
  }
  return `${lessonId}-check-${index}`;
}

export function getChecklistLegacyIds(
  _lessonId: string,
  entry: ChecklistEntry,
  _index: number,
): string[] {
  if (
    isChecklistItemObject(entry) &&
    typeof entry.id === 'string' &&
    entry.id.trim() &&
    typeof entry.legacyKey === 'string' &&
    entry.legacyKey.trim()
  ) {
    return [entry.legacyKey.trim()];
  }
  return [];
}

export function getExerciseCanonicalId(
  lessonId: string,
  exercise: ExerciseItem,
  index: number,
): string {
  if (exercise && typeof exercise.id === 'string' && exercise.id.trim()) {
    return exercise.id.trim();
  }
  return `${lessonId}-exercise-${index}`;
}

export function getExerciseLegacyIds(
  _lessonId: string,
  exercise: ExerciseItem,
  _index: number,
): string[] {
  if (
    exercise &&
    typeof exercise.id === 'string' &&
    exercise.id.trim() &&
    typeof exercise.legacyKey === 'string' &&
    exercise.legacyKey.trim()
  ) {
    return [exercise.legacyKey.trim()];
  }
  return [];
}

/**
 * Resolves historical positional resource keys for backward compatibility.
 *
 * Positional fallback compatibility note (when `resource.legacyIds` is undefined):
 * - Verified against pre-B1 test suite fixtures:
 *   1) `${lessonId}-videos-ar-0` -> mainResources.ar[0]
 *   2) `${lessonId}-articles-en-0` -> mainResources.en[0]
 *   3) `${lessonId}-visual-en-0` -> mainResources.en[1]
 * - Retained defensively (unconfirmed in pre-B1 repo because Git history is absent):
 *   4) `${lessonId}-articles-ar-0` -> mainResources.ar[0]
 *   5) `${lessonId}-visual-ar-0` -> mainResources.ar[0]
 *   6) `${lessonId}-videos-en-0` -> mainResources.en[0]
 *
 * Dynamic curriculum loaders MUST initialize `legacyIds` as an explicit array (`[]` when none)
 * so new or reordered dynamic resources do NOT accidentally inherit positional aliases.
 */
export function getMainResourceLegacyIds(
  lessonId: string,
  lang: 'ar' | 'en',
  resource: ResourceItem,
  index: number,
): string[] {
  if (Array.isArray(resource.legacyIds)) {
    return [...resource.legacyIds];
  }
  if (lang === 'ar') {
    return index === 0
      ? [`${lessonId}-videos-ar-0`, `${lessonId}-articles-ar-0`, `${lessonId}-visual-ar-0`]
      : [];
  }
  return index === 0
    ? [`${lessonId}-articles-en-0`, `${lessonId}-videos-en-0`]
    : index === 1
      ? [`${lessonId}-visual-en-0`]
      : [];
}

/**
 * Non-loss completion check across canonical and legacy progress keys.
 * Returns true if either canonicalId OR any legacy alias is explicitly true.
 * Never uses `stableValue ?? legacyValue`.
 */
export function isKeyGroupCompleted(
  map: Record<string, boolean> | undefined | null,
  canonicalId: string,
  legacyIds: readonly string[] = [],
): boolean {
  if (!map) return false;
  if (map[canonicalId] === true) return true;
  return legacyIds.some((lid) => map[lid] === true);
}

export function countCanonicalChecklists(
  checklistsMap: Record<string, boolean> | undefined | null,
  lessons: readonly LessonItem[],
): number {
  if (!checklistsMap) return 0;
  const countedKeys = new Set<string>();
  const countedCanonical = new Set<string>();
  let count = 0;

  for (const lesson of lessons) {
    const list = lesson.completionChecklist || [];
    for (let idx = 0; idx < list.length; idx++) {
      const entry = list[idx];
      const canonicalId = getChecklistCanonicalId(lesson.id, entry, idx);
      const legacyIds = getChecklistLegacyIds(lesson.id, entry, idx);
      if (!countedCanonical.has(canonicalId)) {
        countedCanonical.add(canonicalId);
        if (isKeyGroupCompleted(checklistsMap, canonicalId, legacyIds)) {
          count++;
        }
      }
      countedKeys.add(canonicalId);
      for (const lid of legacyIds) {
        countedKeys.add(lid);
      }
    }
  }

  for (const [key, val] of Object.entries(checklistsMap)) {
    if (val === true && !countedKeys.has(key)) {
      count++;
    }
  }

  return count;
}

export function countCanonicalExercises(
  exercisesMap: Record<string, boolean> | undefined | null,
  lessons: readonly LessonItem[],
): number {
  if (!exercisesMap) return 0;
  const countedKeys = new Set<string>();
  const countedCanonical = new Set<string>();
  let count = 0;

  for (const lesson of lessons) {
    const list = lesson.exercises || [];
    for (let idx = 0; idx < list.length; idx++) {
      const ex = list[idx];
      const canonicalId = getExerciseCanonicalId(lesson.id, ex, idx);
      const legacyIds = getExerciseLegacyIds(lesson.id, ex, idx);
      if (!countedCanonical.has(canonicalId)) {
        countedCanonical.add(canonicalId);
        if (isKeyGroupCompleted(exercisesMap, canonicalId, legacyIds)) {
          count++;
        }
      }
      countedKeys.add(canonicalId);
      for (const lid of legacyIds) {
        countedKeys.add(lid);
      }
    }
  }

  for (const [key, val] of Object.entries(exercisesMap)) {
    if (val === true && !countedKeys.has(key)) {
      count++;
    }
  }

  return count;
}

export function countCanonicalResources(
  resourcesMap: Record<string, boolean> | undefined | null,
  lessons: readonly LessonItem[],
  getOtherSuggestions?: (lesson: LessonItem) => readonly ResourceItem[],
  customResources?: Record<string, readonly CustomResource[]>,
): number {
  if (!resourcesMap) return 0;
  const countedKeys = new Set<string>();
  const countedTrackIds = new Set<string>();
  let count = 0;

  for (const lesson of lessons) {
    const arList = lesson.mainResources?.ar || [];
    for (let idx = 0; idx < arList.length; idx++) {
      const r = arList[idx];
      const trackId = `${lesson.id}-main-ar-${r.id}`;
      const legacyIds = getMainResourceLegacyIds(lesson.id, 'ar', r, idx);
      if (!countedTrackIds.has(trackId)) {
        countedTrackIds.add(trackId);
        if (isKeyGroupCompleted(resourcesMap, trackId, legacyIds)) {
          count++;
        }
      }
      countedKeys.add(trackId);
      for (const lid of legacyIds) {
        countedKeys.add(lid);
      }
    }

    const enList = lesson.mainResources?.en || [];
    for (let idx = 0; idx < enList.length; idx++) {
      const r = enList[idx];
      const trackId = `${lesson.id}-main-en-${r.id}`;
      const legacyIds = getMainResourceLegacyIds(lesson.id, 'en', r, idx);
      if (!countedTrackIds.has(trackId)) {
        countedTrackIds.add(trackId);
        if (isKeyGroupCompleted(resourcesMap, trackId, legacyIds)) {
          count++;
        }
      }
      countedKeys.add(trackId);
      for (const lid of legacyIds) {
        countedKeys.add(lid);
      }
    }

    if (getOtherSuggestions) {
      for (const r of getOtherSuggestions(lesson)) {
        const oid = `${lesson.id}-other-${r.id}`;
        if (!countedKeys.has(oid) && resourcesMap[oid] === true) {
          count++;
        }
        countedKeys.add(oid);
      }
    }

    if (customResources && Array.isArray(customResources[lesson.id])) {
      for (const cr of customResources[lesson.id]) {
        const oid = `${lesson.id}-other-${cr.id}`;
        if (!countedKeys.has(oid) && resourcesMap[oid] === true) {
          count++;
        }
        countedKeys.add(oid);
      }
    }
  }

  for (const [key, val] of Object.entries(resourcesMap)) {
    if (val === true && !countedKeys.has(key)) {
      count++;
    }
  }

  return count;
}
