import { computed, Injectable, signal } from '@angular/core';
import {
  MILESTONES,
  OTHER_CATEGORY_ORDER,
  SUBJECTS,
  getOtherResourceSuggestions as resolveOtherResourceSuggestions,
  getSubjectOfLesson as resolveSubjectOfLesson,
} from '../data/curriculum.data';
import type {
  LessonItem,
  LevelItem,
  MilestoneItem,
  ResourceCategory,
  ResourceItem,
  SubjectItem,
} from '../models/curriculum.models';
import { normalizeCurriculumSnapshot } from '../utils/curriculum-normalizer';

export interface OfficialLessonLocation {
  subject: SubjectItem;
  level: LevelItem;
  lesson: LessonItem;
}

export interface OfficialCurriculumSnapshot {
  subjects: readonly SubjectItem[];
  milestones?: readonly MilestoneItem[];
  source?: 'static' | 'database';
  version?: number | null;
  publishedAt?: string | null;
  etag?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CurriculumStoreService {
  private readonly _subjects = signal<SubjectItem[]>(SUBJECTS);
  private readonly _milestones = signal<MilestoneItem[]>(MILESTONES);
  private hydratePromise: Promise<void> | null = null;

  readonly subjects = this._subjects.asReadonly();
  readonly milestones = this._milestones.asReadonly();
  readonly categoryOrder: readonly ResourceCategory[] = OTHER_CATEGORY_ORDER;
  readonly source = signal<'static' | 'database'>('static');
  readonly publishedVersion = signal<number | null>(null);
  readonly publishedAt = signal<string | null>(null);
  readonly etag = signal<string | null>(null);
  readonly loading = signal(false);

  readonly officialTrackIds = computed<ReadonlySet<string>>(
    () => new Set(this.subjects().map((s) => s.id)),
  );

  readonly subjectByIdMap = computed<ReadonlyMap<string, SubjectItem>>(
    () => new Map(this.subjects().map((s) => [s.id, s])),
  );

  readonly allLessons = computed<LessonItem[]>(() =>
    this.subjects().flatMap((s) => s.levels.flatMap((l) => l.lessons)),
  );

  readonly lessonLocationMap = computed<ReadonlyMap<string, OfficialLessonLocation>>(() => {
    const map = new Map<string, OfficialLessonLocation>();
    for (const subject of this.subjects()) {
      for (const level of subject.levels) {
        for (const lesson of level.lessons) {
          if (lesson?.id && !map.has(lesson.id)) {
            map.set(lesson.id, { subject, level, lesson });
          }
        }
      }
    }
    return map;
  });

  getSubjectById(subjectId: string): SubjectItem | undefined {
    return this.subjectByIdMap().get(subjectId);
  }

  isOfficialTrackId(trackId: string): boolean {
    return this.officialTrackIds().has(trackId);
  }

  getSubjectOfLesson(lessonId: string): SubjectItem | undefined {
    return (
      this.lessonLocationMap().get(lessonId)?.subject ??
      resolveSubjectOfLesson(lessonId, this.subjects())
    );
  }

  getOtherResourceSuggestions(item: LessonItem): ResourceItem[] {
    const subjectId = this.getSubjectOfLesson(item.id)?.id;
    return resolveOtherResourceSuggestions(item, subjectId);
  }

  /**
   * Non-blocking client hydration from GET /api/curriculum with ETag support.
   * Safe fallback: retains the bundled static baseline (or last valid snapshot)
   * if offline, unconfigured, 304 Not Modified, or malformed.
   */
  async hydrateFromApi(
    fetchImpl?: typeof fetch,
    force = false,
  ): Promise<void> {
    if (!fetchImpl && typeof window === 'undefined') {
      return;
    }
    if (this.hydratePromise && !force) {
      return this.hydratePromise;
    }
    const doFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
    if (typeof doFetch !== 'function') return;

    this.hydratePromise = (async () => {
      this.loading.set(true);
      try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        const currentEtag = this.etag();
        if (currentEtag) {
          headers['If-None-Match'] = currentEtag;
        }
        const endpoint = force ? '/api/curriculum?fresh=1' : '/api/curriculum';
        const res = await doFetch(endpoint, {
          cache: force ? 'no-store' : 'no-cache',
          headers,
        });
        if (res.status === 304) {
          return;
        }
        if (!res.ok) {
          return;
        }
        const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (!payload || typeof payload !== 'object') return;

        const applied = this.applyDynamicCurriculumSnapshot({
          subjects: Array.isArray(payload['subjects'])
            ? (payload['subjects'] as SubjectItem[])
            : [],
          milestones: Array.isArray(payload['milestones'])
            ? (payload['milestones'] as MilestoneItem[])
            : undefined,
          source: payload['source'] === 'database' ? 'database' : 'static',
          version: typeof payload['version'] === 'number' ? payload['version'] : null,
          publishedAt: typeof payload['publishedAt'] === 'string' ? payload['publishedAt'] : null,
          etag: res.headers.get('etag') || (typeof payload['etag'] === 'string' ? payload['etag'] : null),
        });

        if (!applied && this.source() === 'static') {
          this.resetToStaticBaseline();
        }
      } catch {
        // Silent fallback to static/current valid snapshot
      } finally {
        this.loading.set(false);
        this.hydratePromise = null;
      }
    })();

    return this.hydratePromise;
  }

  /**
   * Validates and atomically applies a dynamic curriculum snapshot.
   * Never mutates student progress; rejects malformed payloads cleanly.
   */
  applyDynamicCurriculumSnapshot(snapshot: OfficialCurriculumSnapshot): boolean {
    const normalized = normalizeCurriculumSnapshot(
      {
        subjects: snapshot.subjects,
        milestones: snapshot.milestones,
      },
      {
        fallbackMilestones: this._milestones(),
        excludeArchived: true,
      },
    );

    if (!normalized.ok) {
      return false;
    }

    this._subjects.set(normalized.subjects);
    if (Array.isArray(snapshot.milestones)) {
      this._milestones.set(normalized.milestones);
    }
    this.source.set(snapshot.source ?? 'database');
    if (snapshot.version !== undefined) {
      this.publishedVersion.set(snapshot.version ?? null);
    }
    if (snapshot.publishedAt !== undefined) {
      this.publishedAt.set(snapshot.publishedAt ?? null);
    }
    if (snapshot.etag !== undefined) {
      this.etag.set(snapshot.etag ?? null);
    }
    return true;
  }

  resetToStaticBaseline(): void {
    this._subjects.set(SUBJECTS);
    this._milestones.set(MILESTONES);
    this.source.set('static');
    this.publishedVersion.set(null);
    this.publishedAt.set(null);
    this.etag.set(null);
  }
}
