import {
  RESOURCE_CATEGORY_ORDER,
  type AdminCurriculumLesson,
  type AdminCurriculumTrack,
  type ChecklistItem,
  type ExerciseItem,
  type LessonDifficulty,
  type ResourceCategory,
  type ResourceItem,
  type RoadmapNote,
} from '../../core/models/curriculum.models';

export const ACCENT_COLOR_PRESETS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Rose', value: '#e11d48' },
  { label: 'Cyan', value: '#0891b2' },
  { label: 'Teal', value: '#0f766e' },
  { label: 'Indigo', value: '#4f46e5' },
];

export type BuilderSaveState = 'saved' | 'unsaved' | 'saving' | 'error';

export interface RoadmapNoteLinkDraft {
  label: string;
  subjectId: string;
}

export interface RoadmapNoteDraft {
  enabled: boolean;
  title: string;
  text: string;
  required: string[];
  links: RoadmapNoteLinkDraft[];
}

export interface DraftLessonNode {
  clientKey: string;
  savedId?: string;
  isPersisted: boolean;
  isDirty: boolean;
  isArchived?: boolean;
  saveState: BuilderSaveState;
  saveError?: string;
  expanded: boolean;
  title: string;
  description: string;
  difficulty: LessonDifficulty;
  studyTime: string;
  keywords: string[];
  learningOutcomes: string[];
  completionChecklist: Array<{ id?: string; legacyKey?: string; text: string }>;
  arResources: Array<Partial<ResourceItem>>;
  enResources: Array<Partial<ResourceItem>>;
  exercises: Array<Partial<ExerciseItem>>;
}

export interface DraftLevelNode {
  clientKey: string;
  savedId?: string;
  isPersisted: boolean;
  isDirty: boolean;
  isArchived?: boolean;
  saveState: BuilderSaveState;
  saveError?: string;
  expanded: boolean;
  name: string;
  description: string;
  roadmapNote: RoadmapNoteDraft;
  lessons: DraftLessonNode[];
  originalLessonOrder: string[];
}

export interface DraftTrackBuilderState {
  mode: 'create' | 'edit';
  savedTrackId?: string;
  isPersisted: boolean;
  isDirty: boolean;
  isArchived?: boolean;
  saveState: BuilderSaveState;
  saveError?: string;
  name: string;
  shortName: string;
  icon: string;
  accentColor: string;
  roadmapUrl: string;
  description: string;
  levels: DraftLevelNode[];
  originalLevelOrder: string[];
}

let clientKeyCounter = 0;
export function nextBuilderClientKey(prefix: string): string {
  clientKeyCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${clientKeyCounter}`;
}

export function isValidOptionalHttpUrl(raw: string): boolean {
  const clean = (raw || '').trim();
  if (!clean) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildSlugPreview(raw: string, fallbackPrefix = 'item'): string {
  const clean = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return clean || `${fallbackPrefix}-auto`;
}

export function deriveShortName(name: string, shortName: string): string {
  const explicit = (shortName || '').trim();
  if (explicit) return explicit;
  const trimmed = (name || '').trim();
  if (!trimmed) return '';
  return trimmed.slice(0, 24);
}

export function deriveTrackIcon(name: string, shortName: string, icon: string): string {
  const explicit = (icon || '').trim();
  if (explicit) return explicit.slice(0, 8);
  const source = (shortName || name || '').trim();
  if (!source) return 'TR';
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const pair = `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
    if (/^[A-Z0-9]{2}$/.test(pair)) return pair;
  }
  const alnum = source.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (alnum.length >= 2) return alnum.slice(0, 2);
  if (alnum.length === 1) return alnum;
  return source.slice(0, 2).toUpperCase() || 'TR';
}

export function createEmptyLessonDraft(partial: Partial<DraftLessonNode> = {}): DraftLessonNode {
  return {
    clientKey: nextBuilderClientKey('les'),
    isPersisted: false,
    isDirty: true,
    saveState: 'unsaved',
    expanded: true,
    title: '',
    description: '',
    difficulty: 'Beginner',
    studyTime: '45 min',
    keywords: [],
    learningOutcomes: [],
    completionChecklist: [],
    arResources: [],
    enResources: [],
    exercises: [],
    ...partial,
  };
}

export function createEmptyRoadmapNoteDraft(): RoadmapNoteDraft {
  return {
    enabled: false,
    title: '',
    text: '',
    required: [],
    links: [],
  };
}

export function createEmptyLevelDraft(partial: Partial<DraftLevelNode> = {}): DraftLevelNode {
  return {
    clientKey: nextBuilderClientKey('lvl'),
    isPersisted: false,
    isDirty: true,
    saveState: 'unsaved',
    expanded: true,
    name: '',
    description: '',
    roadmapNote: createEmptyRoadmapNoteDraft(),
    lessons: [],
    originalLessonOrder: [],
    ...partial,
  };
}

export function createEmptyTrackBuilder(): DraftTrackBuilderState {
  return {
    mode: 'create',
    isPersisted: false,
    isDirty: true,
    saveState: 'unsaved',
    name: '',
    shortName: '',
    icon: '',
    accentColor: ACCENT_COLOR_PRESETS[0].value,
    roadmapUrl: '',
    description: '',
    levels: [],
    originalLevelOrder: [],
  };
}

export function hydrateTrackBuilderFromTrack(track: AdminCurriculumTrack): DraftTrackBuilderState {
  const levels: DraftLevelNode[] = track.levels.map((lvl) => {
    const lessons: DraftLessonNode[] = lvl.lessons.map((lesItem) => {
      const les = lesItem.lesson;
      return {
        clientKey: `persisted-${les.id}`,
        savedId: les.id,
        isPersisted: true,
        isDirty: false,
        isArchived: Boolean(lesItem.isArchived),
        saveState: 'saved',
        expanded: false,
        title: les.title || '',
        description: les.description || '',
        difficulty: les.difficulty || 'Beginner',
        studyTime: les.studyTime || '45 min',
        keywords: [...(les.keywords || [])],
        learningOutcomes: [...(les.learningOutcomes || [])],
        completionChecklist: (les.completionChecklist || []).map((entry) =>
          typeof entry === 'string'
            ? { text: entry }
            : { id: entry.id, legacyKey: entry.legacyKey, text: entry.text },
        ),
        arResources: (les.mainResources?.ar || []).map((r) => ({
          ...r,
          legacyIds: [...(r.legacyIds || [])],
        })),
        enResources: (les.mainResources?.en || []).map((r) => ({
          ...r,
          legacyIds: [...(r.legacyIds || [])],
        })),
        exercises: (les.exercises || []).map((ex) => ({ ...ex })),
      };
    });

    const note = lvl.roadmapNote;
    return {
      clientKey: `persisted-${lvl.id}`,
      savedId: lvl.id,
      isPersisted: true,
      isDirty: false,
      isArchived: Boolean(lvl.isArchived),
      saveState: 'saved',
      expanded: false,
      name: lvl.name || '',
      description: lvl.description || '',
      roadmapNote: note
        ? {
            enabled: true,
            title: note.title || '',
            text: note.text || '',
            required: [...(note.required || [])],
            links: (note.links || []).map((l) => ({ label: l.label, subjectId: l.subjectId })),
          }
        : createEmptyRoadmapNoteDraft(),
      lessons,
      originalLessonOrder: lessons.map((l) => l.savedId || '').filter(Boolean),
    };
  });

  if (levels.length === 1) {
    levels[0].expanded = true;
  }

  return {
    mode: 'edit',
    savedTrackId: track.trackId,
    isPersisted: true,
    isDirty: false,
    isArchived: Boolean(track.isArchived),
    saveState: 'saved',
    name: track.trackName || '',
    shortName: track.shortName || '',
    icon: track.icon || '',
    accentColor: track.accentColor || '#2563eb',
    roadmapUrl: track.roadmapUrl || '',
    description: track.description || '',
    levels,
    originalLevelOrder: levels.map((l) => l.savedId || '').filter(Boolean),
  };
}

export function validateTrackBuilderState(draft: DraftTrackBuilderState): string[] {
  const errors: string[] = [];
  if (draft.name.trim().length < 2) {
    errors.push('Track name must be at least 2 characters.');
  }
  if (!isValidOptionalHttpUrl(draft.roadmapUrl)) {
    errors.push('Track External Roadmap URL must start with http:// or https://.');
  }
  if (draft.accentColor.trim() && !/^#[0-9a-fA-F]{6}$/.test(draft.accentColor.trim())) {
    errors.push('Accent color must be a valid 6-digit hex code like #2563eb.');
  }

  draft.levels.forEach((lvl, lIdx) => {
    const lvlLabel = `Level #${lIdx + 1}`;
    if (lvl.name.trim().length < 2) {
      errors.push(`${lvlLabel}: Level name must be at least 2 characters.`);
    }
    if (lvl.roadmapNote.enabled) {
      if (!lvl.roadmapNote.title.trim() && !lvl.roadmapNote.text.trim()) {
        errors.push(`${lvlLabel} Roadmap Note: enter a title or note text, or turn off Roadmap Note.`);
      }
      lvl.roadmapNote.links.forEach((lnk, linkIdx) => {
        if ((lnk.label.trim() && !lnk.subjectId.trim()) || (!lnk.label.trim() && lnk.subjectId.trim())) {
          errors.push(`${lvlLabel} Roadmap Note Link #${linkIdx + 1}: both label and target track are required.`);
        }
      });
    }

    lvl.lessons.forEach((les, lesIdx) => {
      const lesLabel = `${lvlLabel} · Lesson #${lesIdx + 1}`;
      if (les.title.trim().length < 2) {
        errors.push(`${lesLabel}: Lesson title must be at least 2 characters.`);
      }
      les.completionChecklist.forEach((chk, cIdx) => {
        if (!chk.text.trim()) {
          errors.push(`${lesLabel} · Checklist #${cIdx + 1}: text is required.`);
        }
      });
      const checkResources = (list: Array<Partial<ResourceItem>>, langLabel: string) => {
        list.forEach((res, rIdx) => {
          const rowLabel = `${lesLabel} · ${langLabel} #${rIdx + 1}`;
          if (!(res.title || '').trim()) {
            errors.push(`${rowLabel}: title is required.`);
          }
          const url = (res.url || '').trim();
          if (!url) {
            errors.push(`${rowLabel}: URL is required.`);
          } else if (!isValidOptionalHttpUrl(url)) {
            errors.push(`${rowLabel}: URL must start with http:// or https://.`);
          }
        });
      };
      checkResources(les.arResources, 'Arabic Resource');
      checkResources(les.enResources, 'English Resource');

      les.exercises.forEach((ex, eIdx) => {
        const exLabel = `${lesLabel} · Exercise #${eIdx + 1}`;
        if (!(ex.title || '').trim()) {
          errors.push(`${exLabel}: title is required.`);
        }
        const url = (ex.url || '').trim();
        if (url && !isValidOptionalHttpUrl(url)) {
          errors.push(`${exLabel}: URL must start with http:// or https://.`);
        }
      });
    });
  });

  return errors;
}

export interface NestedSaveSummary {
  savedSteps: string[];
  failedStep: string | null;
  pendingSteps: string[];
  errorMessage: string | null;
}

export interface NestedSaveResult {
  ok: boolean;
  draft: DraftTrackBuilderState;
  summary: NestedSaveSummary;
}

export type MutateCurriculumFn = (
  action: string,
  payload: Record<string, unknown>,
  method: 'POST' | 'PATCH',
) => Promise<{ ok: boolean; id?: string }>;

function serializeRoadmapNoteForApi(note: RoadmapNoteDraft): RoadmapNote | null {
  if (!note.enabled) return null;
  const title = note.title.trim();
  const text = note.text.trim();
  if (!title && !text) return null;
  return {
    title: title || 'Roadmap Note',
    text,
    required: note.required.map((r) => r.trim()).filter(Boolean),
    links: note.links
      .map((l) => ({ label: l.label.trim(), subjectId: l.subjectId.trim() }))
      .filter((l) => l.label && l.subjectId),
  };
}

function serializeLessonPayload(les: DraftLessonNode): Record<string, unknown> {
  return {
    title: les.title.trim(),
    difficulty: les.difficulty,
    studyTime: les.studyTime.trim() || '45 min',
    description: les.description.trim(),
    keywords: les.keywords.map((k) => k.trim()).filter(Boolean),
    learningOutcomes: les.learningOutcomes.map((o) => o.trim()).filter(Boolean),
    completionChecklist: les.completionChecklist.map((c) => ({
      ...(c.id ? { id: c.id } : {}),
      ...(c.legacyKey ? { legacyKey: c.legacyKey } : {}),
      text: c.text.trim(),
    })),
    mainResources: {
      ar: les.arResources.map((r) => ({ ...r })),
      en: les.enResources.map((r) => ({ ...r })),
    },
    exercises: les.exercises.map((ex) => ({ ...ex })),
  };
}

function collectPendingStepLabels(draft: DraftTrackBuilderState): string[] {
  const pending: string[] = [];
  if (!draft.savedTrackId || draft.isDirty) {
    pending.push(`Track "${draft.name.trim() || 'Untitled Track'}"`);
  }
  draft.levels.forEach((lvl, lIdx) => {
    if (!lvl.savedId || lvl.isDirty) {
      pending.push(`Level ${lIdx + 1}: "${lvl.name.trim() || 'Untitled Level'}"`);
    }
    lvl.lessons.forEach((les, lesIdx) => {
      if (!les.savedId || les.isDirty) {
        pending.push(`Lesson ${lIdx + 1}.${lesIdx + 1}: "${les.title.trim() || 'Untitled Lesson'}"`);
      }
    });
  });
  return pending;
}

/**
 * Persists Track -> Levels -> Lessons sequentially, mutating a cloned draft snapshot
 * after each successful server call so partial failures never duplicate already-created
 * records on retry/resume.
 */
export async function saveNestedTrackDraft(
  initialDraft: DraftTrackBuilderState,
  mutate: MutateCurriculumFn,
  onProgress?: (snapshot: DraftTrackBuilderState) => void,
): Promise<NestedSaveResult> {
  let draft: DraftTrackBuilderState = structuredClone(initialDraft);
  const savedSteps: string[] = [];
  const notify = () => onProgress?.(structuredClone(draft));

  // Step 1: Track create or update
  if (!draft.savedTrackId || draft.isDirty) {
    const stepLabel = `Track "${draft.name.trim()}"`;
    draft = { ...draft, saveState: 'saving', saveError: undefined };
    notify();
    try {
      const isCreate = !draft.savedTrackId;
      const shortName = deriveShortName(draft.name, draft.shortName);
      const icon = deriveTrackIcon(draft.name, shortName, draft.icon);
      const res = await mutate(
        isCreate ? 'createTrack' : 'updateTrack',
        {
          ...(isCreate ? {} : { trackId: draft.savedTrackId }),
          name: draft.name.trim(),
          shortName,
          icon,
          accentColor: draft.accentColor.trim() || '#2563eb',
          roadmapUrl: draft.roadmapUrl.trim(),
          description: draft.description.trim(),
        },
        isCreate ? 'POST' : 'PATCH',
      );
      const resolvedTrackId = draft.savedTrackId || res.id;
      if (!resolvedTrackId) {
        throw new Error('Server did not return a Track ID.');
      }
      draft = {
        ...draft,
        mode: 'edit',
        savedTrackId: resolvedTrackId,
        isPersisted: true,
        isDirty: false,
        saveState: 'saved',
        saveError: undefined,
      };
      savedSteps.push(stepLabel);
      notify();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save track.';
      draft = { ...draft, saveState: 'error', saveError: message };
      notify();
      return {
        ok: false,
        draft,
        summary: {
          savedSteps,
          failedStep: stepLabel,
          pendingSteps: collectPendingStepLabels(draft).filter((s) => s !== stepLabel),
          errorMessage: message,
        },
      };
    }
  }

  const trackId = draft.savedTrackId!;

  // Step 2: Levels and their nested Lessons
  for (let lIdx = 0; lIdx < draft.levels.length; lIdx++) {
    const lvl = draft.levels[lIdx];
    const lvlLabel = `Level ${lIdx + 1}: "${lvl.name.trim()}"`;

    if (!lvl.savedId || lvl.isDirty) {
      lvl.saveState = 'saving';
      lvl.saveError = undefined;
      notify();
      try {
        const isCreate = !lvl.savedId;
        const roadmapNote = serializeRoadmapNoteForApi(lvl.roadmapNote);
        const res = await mutate(
          isCreate ? 'createLevel' : 'updateLevel',
          {
            ...(isCreate ? { trackId } : { levelId: lvl.savedId }),
            name: lvl.name.trim(),
            description: lvl.description.trim(),
            roadmapNote,
          },
          isCreate ? 'POST' : 'PATCH',
        );
        const resolvedLevelId = lvl.savedId || res.id;
        if (!resolvedLevelId) {
          throw new Error('Server did not return a Level ID.');
        }
        lvl.savedId = resolvedLevelId;
        lvl.isPersisted = true;
        lvl.isDirty = false;
        lvl.saveState = 'saved';
        lvl.saveError = undefined;
        savedSteps.push(lvlLabel);
        notify();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to save level.';
        lvl.saveState = 'error';
        lvl.saveError = message;
        notify();
        return {
          ok: false,
          draft,
          summary: {
            savedSteps,
            failedStep: lvlLabel,
            pendingSteps: collectPendingStepLabels(draft).filter((s) => s !== lvlLabel),
            errorMessage: message,
          },
        };
      }
    }

    const levelId = lvl.savedId!;

    for (let lesIdx = 0; lesIdx < lvl.lessons.length; lesIdx++) {
      const les = lvl.lessons[lesIdx];
      const lesLabel = `Lesson ${lIdx + 1}.${lesIdx + 1}: "${les.title.trim()}"`;
      if (!les.savedId || les.isDirty) {
        les.saveState = 'saving';
        les.saveError = undefined;
        notify();
        try {
          const isCreate = !les.savedId;
          const payload = serializeLessonPayload(les);
          const res = await mutate(
            isCreate ? 'createLesson' : 'updateLesson',
            {
              ...(isCreate ? { trackId, levelId } : { lessonId: les.savedId }),
              ...payload,
            },
            isCreate ? 'POST' : 'PATCH',
          );
          const resolvedLessonId = les.savedId || res.id;
          if (!resolvedLessonId) {
            throw new Error('Server did not return a Lesson ID.');
          }
          les.savedId = resolvedLessonId;
          les.isPersisted = true;
          les.isDirty = false;
          les.saveState = 'saved';
          les.saveError = undefined;
          savedSteps.push(lesLabel);
          notify();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed to save lesson.';
          les.saveState = 'error';
          les.saveError = message;
          notify();
          return {
            ok: false,
            draft,
            summary: {
              savedSteps,
              failedStep: lesLabel,
              pendingSteps: collectPendingStepLabels(draft).filter((s) => s !== lesLabel),
              errorMessage: message,
            },
          };
        }
      }
    }

    // Reorder lessons if order changed among persisted lessons
    const currentLessonIds = lvl.lessons.map((l) => l.savedId || '').filter(Boolean);
    if (
      currentLessonIds.length > 1 &&
      lvl.originalLessonOrder.length > 0 &&
      currentLessonIds.join('|') !== lvl.originalLessonOrder.join('|')
    ) {
      await mutate('reorderLessons', { levelId, orderedIds: currentLessonIds }, 'PATCH');
      lvl.originalLessonOrder = [...currentLessonIds];
    } else if (currentLessonIds.length > 0 && lvl.originalLessonOrder.length === 0) {
      lvl.originalLessonOrder = [...currentLessonIds];
    }
  }

  // Reorder levels if order changed
  const currentLevelIds = draft.levels.map((l) => l.savedId || '').filter(Boolean);
  if (
    currentLevelIds.length > 1 &&
    draft.originalLevelOrder.length > 0 &&
    currentLevelIds.join('|') !== draft.originalLevelOrder.join('|')
  ) {
    await mutate('reorderLevels', { trackId, orderedIds: currentLevelIds }, 'PATCH');
    draft.originalLevelOrder = [...currentLevelIds];
  } else if (currentLevelIds.length > 0 && draft.originalLevelOrder.length === 0) {
    draft.originalLevelOrder = [...currentLevelIds];
  }

  return {
    ok: true,
    draft,
    summary: {
      savedSteps,
      failedStep: null,
      pendingSteps: [],
      errorMessage: null,
    },
  };
}

export function countSavedVsUnsavedNodes(draft: DraftTrackBuilderState): {
  totalLevels: number;
  totalLessons: number;
  unsavedItems: number;
  errorItems: number;
} {
  let unsavedItems = !draft.savedTrackId || draft.isDirty ? 1 : 0;
  let errorItems = draft.saveState === 'error' ? 1 : 0;
  let totalLessons = 0;

  for (const lvl of draft.levels) {
    if (!lvl.savedId || lvl.isDirty) unsavedItems++;
    if (lvl.saveState === 'error') errorItems++;
    for (const les of lvl.lessons) {
      totalLessons++;
      if (!les.savedId || les.isDirty) unsavedItems++;
      if (les.saveState === 'error') errorItems++;
    }
  }

  return {
    totalLevels: draft.levels.length,
    totalLessons,
    unsavedItems,
    errorItems,
  };
}

export function buildAdminPreviewLesson(les: DraftLessonNode): AdminCurriculumLesson {
  const checklist: ChecklistItem[] = les.completionChecklist
    .filter((c) => c.text.trim())
    .map((c, idx) => ({
      id: c.id || `preview-chk-${idx}`,
      text: c.text.trim(),
      ...(c.legacyKey ? { legacyKey: c.legacyKey } : {}),
    }));

  const mapResources = (rows: Array<Partial<ResourceItem>>, lang: 'ar' | 'en'): ResourceItem[] =>
    rows
      .filter((r) => r.title?.trim() && r.url?.trim())
      .map((r, idx) => ({
        id: r.id || `preview-res-${lang}-${idx}`,
        legacyIds: Array.isArray(r.legacyIds) ? r.legacyIds : [],
        title: (r.title || '').trim(),
        author: (r.author || 'Curated Resource').trim(),
        language: lang === 'ar' ? 'Arabic' : 'English',
        type: (r.type as ResourceCategory) || RESOURCE_CATEGORY_ORDER[0],
        format: (r.format || 'Guide').trim(),
        ...(r.duration?.trim() ? { duration: r.duration.trim() } : {}),
        url: (r.url || '').trim(),
        why: (r.why || '').trim(),
        cta: (r.cta || 'Open Resource').trim(),
      }));

  const exercises: ExerciseItem[] = les.exercises
    .filter((ex) => ex.title?.trim())
    .map((ex, idx) => ({
      id: ex.id || `preview-ex-${idx}`,
      ...(ex.legacyKey ? { legacyKey: ex.legacyKey } : {}),
      title: (ex.title || '').trim(),
      description: (ex.description || '').trim(),
      level: ex.level === 'Medium' || ex.level === 'Hard' ? ex.level : 'Easy',
      topic: (ex.topic || 'Practice').trim(),
      url: (ex.url || '').trim(),
    }));

  const ar = mapResources(les.arResources, 'ar');
  const en = mapResources(les.enResources, 'en');
  const id = les.savedId || 'draft-lesson-preview';
  const title = les.title.trim() || 'Untitled Draft Lesson';

  return {
    id,
    title,
    description: les.description.trim(),
    difficulty: les.difficulty,
    studyTime: les.studyTime.trim() || '45 min',
    keywords: les.keywords.length ? les.keywords : [title],
    learningOutcomesCount: les.learningOutcomes.length,
    checklistCount: checklist.length,
    arabicResourcesCount: ar.length,
    englishResourcesCount: en.length,
    exercisesCount: exercises.length,
    guestPreviewEligible: false,
    completedStudentsCount: 0,
    completionRatePct: 0,
    customResourcesCount: 0,
    lesson: {
      id,
      title,
      description: les.description.trim(),
      difficulty: les.difficulty,
      studyTime: les.studyTime.trim() || '45 min',
      keywords: les.keywords.length ? les.keywords : [title],
      learningOutcomes: les.learningOutcomes,
      completionChecklist: checklist,
      mainResources: { ar, en },
      exercises,
    },
  };
}
