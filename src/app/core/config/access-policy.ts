import { SUBJECTS } from '../data/curriculum.data.js';
import type { LessonItem, SubjectItem } from '../models/curriculum.models.js';

/**
 * Future-safe eligibility check: static curriculum lessons are all published;
 * if dynamic curriculum metadata introduces status/isPublished later, only published lessons qualify.
 */
export function isLessonEligibleForGuestPreview(
  lesson: LessonItem & { isPublished?: boolean; status?: string },
): boolean {
  if (!lesson?.id) return false;
  if (lesson.isPublished === false) return false;
  if (typeof lesson.status === 'string' && lesson.status.toLowerCase() !== 'published') {
    return false;
  }
  return true;
}

/**
 * Centralized Guest vs. Registered Student access policy.
 * Marks the first N lesson(s) of each official track as a free preview
 * for unauthenticated Guests (defaults to 1 lesson per track, configurable
 * via platform_settings.guest_preview_mode).
 */
export function buildFreePreviewLessonIds(
  freeLessonsPerTrack = 1,
  enabled = true,
  subjects: readonly SubjectItem[] = SUBJECTS,
): Set<string> {
  if (!enabled || !Number.isFinite(freeLessonsPerTrack) || freeLessonsPerTrack <= 0) {
    return new Set<string>();
  }
  const limit = Math.max(0, Math.min(3, Math.floor(freeLessonsPerTrack)));
  const ids = new Set<string>();
  for (const subject of subjects) {
    const orderedLessons = subject.levels
      .flatMap((lvl) => lvl.lessons)
      .filter((lesson) => isLessonEligibleForGuestPreview(lesson));
    for (const lesson of orderedLessons.slice(0, limit)) {
      if (lesson?.id) {
        ids.add(lesson.id);
      }
    }
  }
  return ids;
}

export const FREE_PREVIEW_LESSON_IDS: ReadonlySet<string> = buildFreePreviewLessonIds(1, true);

export function isLessonFreeForGuest(
  lessonId: string,
  allowedIds: ReadonlySet<string> = FREE_PREVIEW_LESSON_IDS,
): boolean {
  return allowedIds.has(lessonId);
}

export function canAccessLesson(
  lessonId: string,
  isAuthenticated: boolean,
  allowedIds: ReadonlySet<string> = FREE_PREVIEW_LESSON_IDS,
): boolean {
  if (isAuthenticated) return true;
  return isLessonFreeForGuest(lessonId, allowedIds);
}

export function canPersistStudentData(isAuthenticated: boolean): boolean {
  return isAuthenticated;
}
