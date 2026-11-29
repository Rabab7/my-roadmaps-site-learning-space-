import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  OTHER_CATEGORY_ORDER,
} from '../src/app/core/data/curriculum.data.js';
import {
  RESOURCE_CATEGORY_ORDER,
  type ChecklistItem,
  type ExerciseItem,
  type LessonDifficulty,
  type LessonItem,
  type LevelItem,
  type ResourceCategory,
  type ResourceItem,
  type RoadmapNote,
  type SubjectItem,
} from '../src/app/core/models/curriculum.models.js';
import { normalizeCurriculumSnapshot } from '../src/app/core/utils/curriculum-normalizer.js';
import { validateMilestoneReferences } from '../src/app/core/utils/milestone-validation.js';
import {
  createUniqueCustomChecklistId,
  createUniqueCustomExerciseId,
} from '../src/app/core/utils/progress-identity.js';
import {
  JsonBodyError,
  getAdminIdsSet,
  isMissingRelationOrColumnError,
  readJsonBody,
  recordAdminAuditLog,
  sendJson,
  type VerifiedAdminContext,
} from './admin-auth.js';
import {
  buildStaticBaselineSeedRows,
  computeCurriculumEtag,
  invalidateOfficialCurriculumCache,
  loadAdminDraftWorkspace,
} from './curriculum-store.js';

export interface CurriculumCmsDeps {
  getAdminIds?: (supabaseAdmin: SupabaseClient) => Promise<Set<string>>;
  recordAuditLog?: typeof recordAdminAuditLog;
}

const VALID_CATEGORIES = new Set<string>(RESOURCE_CATEGORY_ORDER);

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function cleanStringArray(raw: unknown, maxItems = 60, maxLen = 300): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, maxItems)
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean);
}

function validateOptionalHttpUrl(
  raw: unknown,
  fieldLabel: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const val = cleanText(raw, 1000);
  if (!val) return { ok: true, url: '' };
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { ok: true, url: parsed.toString() };
    }
    return { ok: false, error: `${fieldLabel} must start with http:// or https://.` };
  } catch {
    return { ok: false, error: `${fieldLabel} must be a valid http:// or https:// URL.` };
  }
}

function slugifyBase(raw: unknown): string {
  return cleanText(raw, 80)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
}

function slugifyId(raw: unknown, prefix: string): string {
  const base = slugifyBase(raw);
  if (base) return base;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function resolveUniqueSlugId(
  supabaseAdmin: SupabaseClient,
  table: 'curriculum_tracks' | 'curriculum_levels' | 'curriculum_lessons' | 'curriculum_milestones',
  explicitRaw: unknown,
  preferredRaw: unknown,
  fallbackPrefix: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const explicit = cleanText(explicitRaw, 100);
  const { data: rows, error } = await supabaseAdmin.from(table).select('id');
  if (error) {
    return { ok: false, error: `Failed to verify unique ID in ${table}.` };
  }
  const existingIds = new Set(
    ((rows || []) as Array<Record<string, unknown>>).map((r) => String(r['id'] || '').toLowerCase()),
  );

  if (explicit) {
    const cleanExplicit = slugifyId(explicit, fallbackPrefix);
    if (existingIds.has(cleanExplicit.toLowerCase())) {
      return { ok: false, error: `ID "${cleanExplicit}" already exists.` };
    }
    return { ok: true, id: cleanExplicit };
  }

  const base = slugifyBase(preferredRaw) || `${fallbackPrefix}-${Date.now().toString(36)}`;
  if (!existingIds.has(base.toLowerCase())) {
    return { ok: true, id: base };
  }

  for (let suffix = 2; suffix <= 99; suffix++) {
    const candidate = `${base.slice(0, 40)}-${suffix}`;
    if (!existingIds.has(candidate.toLowerCase())) {
      return { ok: true, id: candidate };
    }
  }

  const randomCandidate = `${base.slice(0, 32)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  return { ok: true, id: randomCandidate };
}

function sanitizeRoadmapNoteInput(
  raw: unknown,
): { ok: true; note: RoadmapNote | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, note: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Level roadmapNote must be an object or null.' };
  }
  const obj = raw as Record<string, unknown>;
  const title = cleanText(obj['title'], 160);
  const text = cleanText(obj['text'], 1000);
  const required = cleanStringArray(obj['required'], 60, 100);
  const rawLinks = Array.isArray(obj['links']) ? obj['links'] : [];
  const links: Array<{ label: string; subjectId: string }> = [];

  for (let i = 0; i < rawLinks.length && i < 20; i++) {
    const entry = rawLinks[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const label = cleanText(rec['label'], 80);
    const subjectId = cleanText(rec['subjectId'], 80);
    if ((label && !subjectId) || (!label && subjectId)) {
      return {
        ok: false,
        error: `Roadmap note link #${i + 1} must include both label and target track.`,
      };
    }
    if (label && subjectId) {
      links.push({ label, subjectId });
    }
  }

  if (!title && !text && required.length === 0 && links.length === 0) {
    return { ok: true, note: null };
  }

  return {
    ok: true,
    note: {
      title: title || 'Roadmap Note',
      text,
      required,
      links,
    },
  };
}

function sanitizeHexColor(raw: unknown): string {
  const clean = cleanText(raw, 20);
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : '#2563eb';
}

function isUniqueViolationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '23505') return true;
  return /duplicate key|unique constraint/i.test(String(err.message || ''));
}

async function getPublishedSnapshotIdSets(supabaseAdmin: SupabaseClient): Promise<{
  trackIds: Set<string>;
  levelIds: Set<string>;
  lessonIds: Set<string>;
  milestoneIds: Set<string>;
}> {
  const trackIds = new Set<string>();
  const levelIds = new Set<string>();
  const lessonIds = new Set<string>();
  const milestoneIds = new Set<string>();

  const { data } = await supabaseAdmin
    .from('curriculum_releases')
    .select('snapshot')
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  const snapshot = (data as Record<string, unknown> | null)?.['snapshot'] as
    | Record<string, unknown>
    | undefined;
  if (!snapshot) return { trackIds, levelIds, lessonIds, milestoneIds };

  const subjects = Array.isArray(snapshot['subjects'])
    ? (snapshot['subjects'] as Array<Record<string, unknown>>)
    : [];
  for (const subj of subjects) {
    const tid = String(subj['id'] || '');
    if (tid) trackIds.add(tid);
    const levels = Array.isArray(subj['levels']) ? (subj['levels'] as Array<Record<string, unknown>>) : [];
    for (const lvl of levels) {
      const lid = String(lvl['id'] || '');
      if (lid) levelIds.add(lid);
      const lessons = Array.isArray(lvl['lessons']) ? (lvl['lessons'] as Array<Record<string, unknown>>) : [];
      for (const les of lessons) {
        const lesId = String(les['id'] || '');
        if (lesId) lessonIds.add(lesId);
      }
    }
  }

  const milestones = Array.isArray(snapshot['milestones'])
    ? (snapshot['milestones'] as Array<Record<string, unknown>>)
    : [];
  for (const ms of milestones) {
    const mid = String(ms['id'] || '');
    if (mid) milestoneIds.add(mid);
  }

  return { trackIds, levelIds, lessonIds, milestoneIds };
}

async function countStudentReferencesForLessons(
  supabaseAdmin: SupabaseClient,
  adminIds: Set<string>,
  lessonIds: ReadonlySet<string>,
): Promise<{ studentsWithProgress: number; customResourcesCount: number }> {
  if (lessonIds.size === 0) {
    return { studentsWithProgress: 0, customResourcesCount: 0 };
  }

  const [progressRes, customResRes] = await Promise.all([
    supabaseAdmin.from('user_progress').select('user_id, lessons, resources, exercises, checklists'),
    supabaseAdmin.from('custom_resources').select('user_id, lesson_id'),
  ]);

  const students = new Set<string>();
  const prefixes = Array.from(lessonIds).map((id) => `${id}-`);

  if (!progressRes.error) {
    for (const row of progressRes.data || []) {
      const rec = row as Record<string, unknown>;
      const uid = String(rec['user_id'] || '');
      if (!uid || adminIds.has(uid)) continue;

      const lessonsMap = (rec['lessons'] as Record<string, unknown>) || {};
      let matched = false;
      for (const lid of lessonIds) {
        if (lessonsMap[lid] === true) {
          matched = true;
          break;
        }
      }

      if (!matched) {
        for (const col of ['resources', 'exercises', 'checklists'] as const) {
          const map = (rec[col] as Record<string, unknown>) || {};
          for (const key of Object.keys(map)) {
            if (map[key] === true && prefixes.some((p) => key.startsWith(p))) {
              matched = true;
              break;
            }
          }
          if (matched) break;
        }
      }

      if (matched) students.add(uid);
    }
  }

  let customResourcesCount = 0;
  if (!customResRes.error) {
    for (const row of customResRes.data || []) {
      const rec = row as Record<string, unknown>;
      const uid = String(rec['user_id'] || '');
      const lid = String(rec['lesson_id'] || '');
      if (uid && !adminIds.has(uid) && lessonIds.has(lid)) {
        customResourcesCount++;
      }
    }
  }

  return { studentsWithProgress: students.size, customResourcesCount };
}

function buildLessonChecklistForSave(
  rawList: unknown,
  lessonId: string,
): { items: ChecklistItem[]; errors: string[] } {
  if (rawList === undefined) return { items: [], errors: [] };
  if (!Array.isArray(rawList)) {
    return { items: [], errors: ['Completion checklist must be an array.'] };
  }
  const seenIds = new Set<string>();
  const items: ChecklistItem[] = [];
  const errors: string[] = [];

  rawList.slice(0, 60).forEach((entry, idx) => {
    const rowNum = idx + 1;
    if (typeof entry === 'string') {
      const text = cleanText(entry, 300);
      if (!text) {
        errors.push(`Checklist item #${rowNum}: text is required.`);
        return;
      }
      const id = createUniqueCustomChecklistId(lessonId);
      seenIds.add(id);
      items.push({ id, text });
      return;
    }
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const obj = entry as Record<string, unknown>;
      const text = cleanText(obj['text'], 300);
      if (!text) {
        errors.push(`Checklist item #${rowNum}: text is required.`);
        return;
      }
      let id = cleanText(obj['id'], 120);
      if (!id || seenIds.has(id)) {
        id = createUniqueCustomChecklistId(lessonId);
      }
      seenIds.add(id);
      const legacyKey = cleanText(obj['legacyKey'], 120);
      items.push({
        id,
        text,
        ...(legacyKey ? { legacyKey } : {}),
      });
      return;
    }
    errors.push(`Checklist item #${rowNum}: invalid entry.`);
  });

  return { items, errors };
}

function buildLessonResourcesForSave(
  rawList: unknown,
  lessonId: string,
  lang: 'ar' | 'en',
): { items: ResourceItem[]; errors: string[] } {
  if (rawList === undefined) return { items: [], errors: [] };
  const label = lang === 'ar' ? 'Arabic Resource' : 'English Resource';
  if (!Array.isArray(rawList)) {
    return { items: [], errors: [`${label} list must be an array.`] };
  }
  const language = lang === 'ar' ? 'Arabic' : 'English';
  const seenIds = new Set<string>();
  const items: ResourceItem[] = [];
  const errors: string[] = [];

  rawList.slice(0, 60).forEach((raw, idx) => {
    const rowNum = idx + 1;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`${label} #${rowNum}: invalid resource object.`);
      return;
    }
    const obj = raw as Record<string, unknown>;
    const title = cleanText(obj['title'], 200);
    const rawUrl = cleanText(obj['url'], 1000);
    if (!title) {
      errors.push(`${label} #${rowNum}: title is required.`);
    }
    if (!rawUrl) {
      errors.push(`${label} #${rowNum}: URL is required.`);
    }
    const urlCheck = validateOptionalHttpUrl(rawUrl, `${label} #${rowNum} URL`);
    if (rawUrl && !urlCheck.ok) {
      errors.push(urlCheck.error);
    }
    if (!title || !rawUrl || !urlCheck.ok) {
      return;
    }

    let id = cleanText(obj['id'], 120);
    if (!id || seenIds.has(id)) {
      id = `res-${lessonId}-${lang}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    }
    seenIds.add(id);

    const rawType = cleanText(obj['type'], 80);
    const type: ResourceCategory = VALID_CATEGORIES.has(rawType)
      ? (rawType as ResourceCategory)
      : 'Articles & Tutorials';

    // CRITICAL (B1 Remediation): Explicitly default legacyIds to [] so new/reordered
    // dynamic resources never inherit positional aliases from legacy arrays.
    const legacyIds = Array.isArray(obj['legacyIds'])
      ? obj['legacyIds'].map((v) => cleanText(v, 120)).filter(Boolean)
      : [];

    const duration = cleanText(obj['duration'], 60);

    items.push({
      id,
      legacyIds,
      title,
      author: cleanText(obj['author'], 120) || 'Curated Resource',
      language,
      type,
      format: cleanText(obj['format'], 80) || type,
      ...(duration ? { duration } : {}),
      url: urlCheck.url,
      why: cleanText(obj['why'], 500),
      cta: cleanText(obj['cta'], 80) || 'Open Resource',
    });
  });

  return { items, errors };
}

function buildLessonExercisesForSave(
  rawList: unknown,
  lessonId: string,
): { items: ExerciseItem[]; errors: string[] } {
  if (rawList === undefined) return { items: [], errors: [] };
  if (!Array.isArray(rawList)) {
    return { items: [], errors: ['Exercises must be an array.'] };
  }
  const seenIds = new Set<string>();
  const items: ExerciseItem[] = [];
  const errors: string[] = [];

  rawList.slice(0, 60).forEach((raw, idx) => {
    const rowNum = idx + 1;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`Exercise #${rowNum}: invalid exercise object.`);
      return;
    }
    const obj = raw as Record<string, unknown>;
    const title = cleanText(obj['title'], 200);
    if (!title) {
      errors.push(`Exercise #${rowNum}: title is required.`);
    }
    const rawUrl = cleanText(obj['url'], 1000);
    const urlCheck = validateOptionalHttpUrl(rawUrl, `Exercise #${rowNum} URL`);
    if (!urlCheck.ok) {
      errors.push(urlCheck.error);
    }
    if (!title || !urlCheck.ok) {
      return;
    }

    let id = cleanText(obj['id'], 120);
    if (!id || seenIds.has(id)) {
      id = createUniqueCustomExerciseId(lessonId);
    }
    seenIds.add(id);

    const legacyKey = cleanText(obj['legacyKey'], 120);
    const level: ExerciseItem['level'] =
      obj['level'] === 'Medium' || obj['level'] === 'Hard' ? obj['level'] : 'Easy';

    items.push({
      id,
      ...(legacyKey ? { legacyKey } : {}),
      title,
      description: cleanText(obj['description'], 800),
      level,
      topic: cleanText(obj['topic'], 120) || 'Practice',
      url: urlCheck.url,
    });
  });

  return { items, errors };
}

function validateDraftForPublish(subjects: readonly SubjectItem[]): string | null {
  const activeTracks = subjects.filter((t) => !t.isArchived);
  if (activeTracks.length === 0) {
    return 'Cannot publish: Curriculum draft has zero active tracks.';
  }
  for (const track of activeTracks) {
    const activeLevels = track.levels.filter(
      (lvl) => !(lvl as LevelItem & { isArchived?: boolean }).isArchived,
    );
    if (activeLevels.length === 0) {
      return `Cannot publish: Track "${track.name}" (${track.id}) has zero active levels.`;
    }
    for (const lvl of activeLevels) {
      const activeLessons = lvl.lessons.filter(
        (les) => !(les as LessonItem & { isArchived?: boolean }).isArchived,
      );
      if (activeLessons.length === 0) {
        return `Cannot publish: Level "${lvl.name}" (${lvl.id}) in track "${track.name}" (${track.id}) has zero active lessons.`;
      }
    }
  }
  return null;
}

function sendMigration006Required(res: ServerResponse): void {
  sendJson(res, 503, {
    code: 'MIGRATION_006_REQUIRED',
    error: 'Dynamic curriculum tables (Migration 006) are not applied in Supabase yet.',
  });
}

async function ensureDraftTablesReady(supabaseAdmin: SupabaseClient): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('curriculum_tracks')
    .select('id', { count: 'exact', head: true });
  return !isMissingRelationOrColumnError(error);
}

async function fetchNextSortOrder(
  supabaseAdmin: SupabaseClient,
  table: 'curriculum_tracks' | 'curriculum_levels' | 'curriculum_lessons' | 'curriculum_milestones',
  filterCol?: string,
  filterVal?: string,
): Promise<number> {
  let query = supabaseAdmin.from(table).select('sort_order').order('sort_order', { ascending: false }).limit(1);
  if (filterCol && filterVal) {
    query = query.eq(filterCol, filterVal);
  }
  const { data } = await query.maybeSingle();
  const top = Number((data as Record<string, unknown> | null)?.['sort_order']);
  return Number.isFinite(top) ? top + 1 : 0;
}

async function executeBatchSortOrderUpdate(opts: {
  supabaseAdmin: SupabaseClient;
  table: 'curriculum_tracks' | 'curriculum_levels' | 'curriculum_lessons' | 'curriculum_milestones';
  orderedIds: string[];
  scopeCol?: string;
  scopeVal?: string;
  entityLabel: string;
}): Promise<{ ok: true; finalOrder: string[] } | { ok: false; status: number; error: string }> {
  const { supabaseAdmin, table, orderedIds, scopeCol, scopeVal, entityLabel } = opts;
  if (new Set(orderedIds).size !== orderedIds.length) {
    return { ok: false, status: 400, error: `Duplicate ${entityLabel} IDs are not allowed in orderedIds.` };
  }

  let fetchQuery = supabaseAdmin
    .from(table)
    .select('id, sort_order')
    .order('sort_order', { ascending: true });
  if (scopeCol && scopeVal) {
    fetchQuery = fetchQuery.eq(scopeCol, scopeVal);
  }

  const { data: existingRows, error: fetchErr } = await fetchQuery;
  if (fetchErr) {
    return { ok: false, status: 500, error: `Failed to inspect existing ${entityLabel} order.` };
  }
  const existing = (existingRows || []) as Array<{ id: unknown; sort_order: unknown }>;
  if (existing.length === 0) {
    return { ok: false, status: 404, error: `No ${entityLabel} rows found to reorder.` };
  }

  const originalOrderMap = new Map<string, number>();
  for (const row of existing) {
    const id = String(row.id || '');
    if (id) originalOrderMap.set(id, Number(row.sort_order ?? 0));
  }

  for (const id of orderedIds) {
    if (!originalOrderMap.has(id)) {
      return {
        ok: false,
        status: 400,
        error: `Unknown or out-of-scope ${entityLabel} ID "${id}" in orderedIds.`,
      };
    }
  }

  // Append any omitted/archived siblings preserving their relative sort_order so no sibling collides.
  const providedSet = new Set(orderedIds);
  const trailingIds = existing
    .map((r) => String(r.id || ''))
    .filter((id) => id && !providedSet.has(id));
  const finalOrder = [...orderedIds, ...trailingIds];

  const results = await Promise.all(
    finalOrder.map((id, idx) => {
      let updateQuery = supabaseAdmin.from(table).update({ sort_order: idx }).eq('id', id);
      if (scopeCol && scopeVal) {
        updateQuery = updateQuery.eq(scopeCol, scopeVal);
      }
      return updateQuery.select('id');
    }),
  );

  const failedIdx = results.findIndex(
    (r) => Boolean(r.error) || !Array.isArray(r.data) || r.data.length === 0,
  );
  if (failedIdx !== -1) {
    // Best-effort rollback of rows that succeeded before failing explicitly
    await Promise.all(
      finalOrder.map((id, idx) => {
        const res = results[idx];
        if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
          let rollbackQuery = supabaseAdmin
            .from(table)
            .update({ sort_order: originalOrderMap.get(id) ?? idx })
            .eq('id', id);
          if (scopeCol && scopeVal) {
            rollbackQuery = rollbackQuery.eq(scopeCol, scopeVal);
          }
          return rollbackQuery;
        }
        return Promise.resolve();
      }),
    ).catch(() => undefined);

    return {
      ok: false,
      status: 500,
      error: `Failed to update sort_order for ${entityLabel} "${finalOrder[failedIdx]}". Multi-row reorder was aborted and rollback was attempted (true multi-row atomicity requires a database RPC).`,
    };
  }

  return { ok: true, finalOrder };
}

export async function handleAdminCurriculumMutation(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: VerifiedAdminContext,
  deps: CurriculumCmsDeps = {},
): Promise<void> {
  const getAdminsFn = deps.getAdminIds ?? getAdminIdsSet;
  const auditFn = deps.recordAuditLog ?? recordAdminAuditLog;
  const { supabaseAdmin, user } = ctx;

  let body: Record<string, unknown> | null = null;
  try {
    body = await readJsonBody<Record<string, unknown>>(req, 131072);
  } catch (err) {
    if (err instanceof JsonBodyError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const action = cleanText(body?.['action'], 80);
  if (!action) {
    sendJson(res, 400, { error: 'Curriculum action is required.' });
    return;
  }

  try {
    // 1. Impact warning check (works even pre-Migration-006 against static/published fallback)
    if (action === 'checkImpact') {
      const entityType = cleanText(body?.['entityType'], 32);
      const targetId = cleanText(body?.['targetId'], 120);
      if (
        (entityType !== 'track' && entityType !== 'level' && entityType !== 'lesson') ||
        !targetId
      ) {
        sendJson(res, 400, { error: 'Valid entityType and targetId are required.' });
        return;
      }

      const workspace = await loadAdminDraftWorkspace(supabaseAdmin);
      const lessonIds = new Set<string>();

      for (const track of workspace.subjects) {
        if (entityType === 'track' && track.id === targetId) {
          for (const lvl of track.levels) {
            for (const les of lvl.lessons) lessonIds.add(les.id);
          }
        } else {
          for (const lvl of track.levels) {
            if (entityType === 'level' && lvl.id === targetId) {
              for (const les of lvl.lessons) lessonIds.add(les.id);
            } else if (entityType === 'lesson') {
              for (const les of lvl.lessons) {
                if (les.id === targetId) lessonIds.add(les.id);
              }
            }
          }
        }
      }

      if (entityType === 'lesson') {
        lessonIds.add(targetId);
      }

      const [adminIds, progressRes, customResRes] = await Promise.all([
        getAdminsFn(supabaseAdmin),
        supabaseAdmin.from('user_progress').select('user_id, lessons'),
        supabaseAdmin.from('custom_resources').select('user_id, lesson_id'),
      ]);

      const impactedStudents = new Set<string>();
      if (!progressRes.error) {
        for (const row of progressRes.data || []) {
          const rec = row as Record<string, unknown>;
          const uid = String(rec['user_id'] || '');
          if (!uid || adminIds.has(uid)) continue;
          const lessonsMap = (rec['lessons'] as Record<string, unknown>) || {};
          for (const lid of lessonIds) {
            if (lessonsMap[lid] === true) {
              impactedStudents.add(uid);
              break;
            }
          }
        }
      }

      let customResourcesCount = 0;
      if (!customResRes.error) {
        for (const row of customResRes.data || []) {
          const rec = row as Record<string, unknown>;
          const uid = String(rec['user_id'] || '');
          const lid = String(rec['lesson_id'] || '');
          if (uid && !adminIds.has(uid) && lessonIds.has(lid)) {
            customResourcesCount++;
          }
        }
      }

      sendJson(res, 200, {
        ok: true,
        entityType,
        targetId,
        affectedLessonsCount: lessonIds.size,
        studentsWithProgressCount: impactedStudents.size,
        customResourcesCount,
      });
      return;
    }

    const tablesReady = await ensureDraftTablesReady(supabaseAdmin);
    if (!tablesReady) {
      sendMigration006Required(res);
      return;
    }

    // 2. Idempotent seed of official static baseline into draft tables + release v1
    if (action === 'seedBaseline') {
      const seed = buildStaticBaselineSeedRows();
      const [existingTracks, existingLevels, existingLessons, existingMilestones, existingRelease] =
        await Promise.all([
          supabaseAdmin.from('curriculum_tracks').select('id'),
          supabaseAdmin.from('curriculum_levels').select('id'),
          supabaseAdmin.from('curriculum_lessons').select('id'),
          supabaseAdmin.from('curriculum_milestones').select('id'),
          supabaseAdmin
            .from('curriculum_releases')
            .select('version')
            .order('version', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

      if (
        isMissingRelationOrColumnError(existingTracks.error) ||
        isMissingRelationOrColumnError(existingLevels.error) ||
        isMissingRelationOrColumnError(existingLessons.error) ||
        isMissingRelationOrColumnError(existingMilestones.error) ||
        isMissingRelationOrColumnError(existingRelease.error)
      ) {
        sendMigration006Required(res);
        return;
      }

      if (
        existingTracks.error ||
        existingLevels.error ||
        existingLessons.error ||
        existingMilestones.error ||
        existingRelease.error
      ) {
        sendJson(res, 500, { error: 'Failed to inspect existing curriculum baseline state.' });
        return;
      }

      const existingTrackIds = new Set((existingTracks.data || []).map((r) => String(r.id)));
      const existingLevelIds = new Set((existingLevels.data || []).map((r) => String(r.id)));
      const existingLessonIds = new Set((existingLessons.data || []).map((r) => String(r.id)));
      const existingMilestoneIds = new Set((existingMilestones.data || []).map((r) => String(r.id)));

      const newTracks = seed.tracks.filter((t) => !existingTrackIds.has(t.id));
      const newLevels = seed.levels.filter((l) => !existingLevelIds.has(l.id));
      const newLessons = seed.lessons.filter((l) => !existingLessonIds.has(l.id));
      const newMilestones = seed.milestones.filter((m) => !existingMilestoneIds.has(m.id));

      if (newTracks.length) {
        const { error } = await supabaseAdmin.from('curriculum_tracks').insert(newTracks);
        if (error) {
          sendJson(res, 500, { error: 'Failed to seed curriculum tracks.' });
          return;
        }
      }
      if (newLevels.length) {
        const { error } = await supabaseAdmin.from('curriculum_levels').insert(newLevels);
        if (error) {
          sendJson(res, 500, { error: 'Failed to seed curriculum levels.' });
          return;
        }
      }
      if (newLessons.length) {
        const { error } = await supabaseAdmin.from('curriculum_lessons').insert(newLessons);
        if (error) {
          sendJson(res, 500, { error: 'Failed to seed curriculum lessons.' });
          return;
        }
      }
      if (newMilestones.length) {
        const { error } = await supabaseAdmin.from('curriculum_milestones').insert(newMilestones);
        if (error) {
          sendJson(res, 500, { error: 'Failed to seed curriculum milestones.' });
          return;
        }
      }

      let version = existingRelease.data ? Number(existingRelease.data['version']) || 1 : null;
      if (!version) {
        const workspace = await loadAdminDraftWorkspace(supabaseAdmin);
        const normalized = normalizeCurriculumSnapshot(
          { subjects: workspace.subjects, milestones: workspace.milestones },
          { fallbackMilestones: workspace.milestones, excludeArchived: true },
        );
        if (!normalized.ok) {
          sendJson(res, 500, {
            error: `Baseline rows seeded, but initial release validation failed: ${normalized.reason}`,
            partialSeed: true,
          });
          return;
        }

        version = 1;
        const etag = computeCurriculumEtag({
          version,
          source: 'database',
          subjects: normalized.subjects,
          milestones: normalized.milestones,
        });
        const { error: releaseInsertErr } = await supabaseAdmin.from('curriculum_releases').insert({
          version,
          snapshot: {
            subjects: normalized.subjects,
            milestones: normalized.milestones,
            categoryOrder: OTHER_CATEGORY_ORDER,
          },
          etag,
          notes: 'Initial official baseline seed',
          published_by: user.id,
        });

        if (releaseInsertErr) {
          if (isUniqueViolationError(releaseInsertErr)) {
            const { data: latestRel, error: latestErr } = await supabaseAdmin
              .from('curriculum_releases')
              .select('version')
              .order('version', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (!latestErr && latestRel && Number(latestRel['version']) > 0) {
              version = Number(latestRel['version']);
            } else {
              sendJson(res, 500, {
                error: 'Baseline rows seeded, but initial curriculum release conflict could not be resolved.',
                partialSeed: true,
              });
              return;
            }
          } else {
            sendJson(res, 500, {
              error: 'Baseline rows seeded, but failed to publish initial curriculum release v1.',
              partialSeed: true,
            });
            return;
          }
        }
        invalidateOfficialCurriculumCache();
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.baseline.seeded',
        targetType: 'curriculum_releases',
        targetId: String(version || 1),
        metadata: {
          seededTracks: newTracks.length,
          seededLevels: newLevels.length,
          seededLessons: newLessons.length,
          seededMilestones: newMilestones.length,
        },
      });

      sendJson(res, 200, {
        ok: true,
        seededTracks: newTracks.length,
        seededLevels: newLevels.length,
        seededLessons: newLessons.length,
        seededMilestones: newMilestones.length,
        version,
        auditLogged: audit.logged,
      });
      return;
    }

    // 2b. Sync latest official topic-specific resources & no-login exercises into draft baseline lessons
    if (action === 'syncBaselineResources') {
      const seed = buildStaticBaselineSeedRows();
      const [existingTracks, existingLevels, existingLessons, existingMilestones] =
        await Promise.all([
          supabaseAdmin.from('curriculum_tracks').select('id'),
          supabaseAdmin.from('curriculum_levels').select('id'),
          supabaseAdmin.from('curriculum_lessons').select('id'),
          supabaseAdmin.from('curriculum_milestones').select('id'),
        ]);

      if (
        isMissingRelationOrColumnError(existingTracks.error) ||
        isMissingRelationOrColumnError(existingLevels.error) ||
        isMissingRelationOrColumnError(existingLessons.error) ||
        isMissingRelationOrColumnError(existingMilestones.error)
      ) {
        sendMigration006Required(res);
        return;
      }

      if (
        existingTracks.error ||
        existingLevels.error ||
        existingLessons.error ||
        existingMilestones.error
      ) {
        sendJson(res, 500, { error: 'Failed to inspect existing curriculum baseline state.' });
        return;
      }

      const existingTrackIds = new Set((existingTracks.data || []).map((r) => String(r.id)));
      const existingLevelIds = new Set((existingLevels.data || []).map((r) => String(r.id)));
      const existingLessonIds = new Set((existingLessons.data || []).map((r) => String(r.id)));
      const existingMilestoneIds = new Set((existingMilestones.data || []).map((r) => String(r.id)));

      const newTracks = seed.tracks.filter((t) => !existingTrackIds.has(t.id));
      const newLevels = seed.levels.filter((l) => !existingLevelIds.has(l.id));
      const newLessons = seed.lessons.filter((l) => !existingLessonIds.has(l.id));
      const newMilestones = seed.milestones.filter((m) => !existingMilestoneIds.has(m.id));
      const existingBaselineLessons = seed.lessons.filter((l) => existingLessonIds.has(l.id));

      if (newTracks.length) {
        const { error } = await supabaseAdmin.from('curriculum_tracks').insert(newTracks);
        if (error) {
          sendJson(res, 500, { error: 'Failed to insert missing baseline curriculum tracks.' });
          return;
        }
      }
      if (newLevels.length) {
        const { error } = await supabaseAdmin.from('curriculum_levels').insert(newLevels);
        if (error) {
          sendJson(res, 500, { error: 'Failed to insert missing baseline curriculum levels.' });
          return;
        }
      }
      if (newLessons.length) {
        const { error } = await supabaseAdmin.from('curriculum_lessons').insert(newLessons);
        if (error) {
          sendJson(res, 500, { error: 'Failed to insert missing baseline curriculum lessons.' });
          return;
        }
      }
      if (newMilestones.length) {
        const { error } = await supabaseAdmin.from('curriculum_milestones').insert(newMilestones);
        if (error) {
          sendJson(res, 500, { error: 'Failed to insert missing baseline curriculum milestones.' });
          return;
        }
      }

      const CHUNK_SIZE = 15;
      for (let i = 0; i < existingBaselineLessons.length; i += CHUNK_SIZE) {
        const chunk = existingBaselineLessons.slice(i, i + CHUNK_SIZE);
        const results = await Promise.all(
          chunk.map((les) =>
            supabaseAdmin
              .from('curriculum_lessons')
              .update({
                main_resources: les.main_resources,
                exercises: les.exercises,
              })
              .eq('id', les.id)
              .select('id'),
          ),
        );
        const failed = results.find((r) => Boolean(r.error));
        if (failed?.error) {
          sendJson(res, 500, { error: 'Failed to sync official resources for baseline lessons.' });
          return;
        }
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.baseline.resources_synced',
        targetType: 'curriculum_lessons',
        targetId: 'official-baseline',
        metadata: {
          updatedLessons: existingBaselineLessons.length,
          insertedMissingTracks: newTracks.length,
          insertedMissingLevels: newLevels.length,
          insertedMissingLessons: newLessons.length,
          insertedMissingMilestones: newMilestones.length,
        },
      });

      sendJson(res, 200, {
        ok: true,
        updatedLessons: existingBaselineLessons.length,
        insertedMissingLessons: newLessons.length,
        auditLogged: audit.logged,
      });
      return;
    }

    // 3. Publish current active draft to curriculum_releases
    if (action === 'publishDraft') {
      const workspace = await loadAdminDraftWorkspace(supabaseAdmin);
      if (!workspace.baselineReady) {
        sendJson(res, 400, {
          error: 'Curriculum official baseline is not fully seeded yet. Seed the official baseline before publishing.',
        });
        return;
      }

      const structureErr = validateDraftForPublish(workspace.subjects);
      if (structureErr) {
        sendJson(res, 400, { error: structureErr });
        return;
      }

      const normalized = normalizeCurriculumSnapshot(
        {
          subjects: workspace.subjects,
          milestones: workspace.milestones,
          categoryOrder: OTHER_CATEGORY_ORDER,
        },
        {
          fallbackMilestones: workspace.milestones,
          excludeArchived: true,
        },
      );

      if (!normalized.ok) {
        sendJson(res, 400, { error: `Draft validation failed: ${normalized.reason}` });
        return;
      }

      const nextVersion = (workspace.publishedVersion ?? 0) + 1;
      const notes = cleanText(body?.['notes'], 300) || `Release v${nextVersion}`;
      const etag = computeCurriculumEtag({
        version: nextVersion,
        source: 'database',
        subjects: normalized.subjects,
        milestones: normalized.milestones,
      });

      const { data: inserted, error: releaseErr } = await supabaseAdmin
        .from('curriculum_releases')
        .insert({
          version: nextVersion,
          snapshot: {
            subjects: normalized.subjects,
            milestones: normalized.milestones,
            categoryOrder: normalized.categoryOrder,
          },
          etag,
          notes,
          published_by: user.id,
        })
        .select('version, etag, published_at')
        .single();

      if (releaseErr || !inserted) {
        if (isUniqueViolationError(releaseErr)) {
          sendJson(res, 409, {
            code: 'PUBLISH_VERSION_CONFLICT',
            error: `Release v${nextVersion} was already published concurrently. Refresh the draft workspace and publish again.`,
          });
          return;
        }
        sendJson(res, 500, { error: 'Failed to publish curriculum release.' });
        return;
      }

      invalidateOfficialCurriculumCache();

      const totalLessons = normalized.subjects.reduce(
        (acc, subj) => acc + subj.levels.reduce((lAcc, lvl) => lAcc + lvl.lessons.length, 0),
        0,
      );

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.release.published',
        targetType: 'curriculum_releases',
        targetId: String(nextVersion),
        metadata: {
          version: nextVersion,
          etag,
          tracksCount: normalized.subjects.length,
          lessonsCount: totalLessons,
          notes,
        },
      });

      sendJson(res, 200, {
        ok: true,
        version: nextVersion,
        etag,
        publishedAt: String(inserted['published_at'] || new Date().toISOString()),
        auditLogged: audit.logged,
      });
      return;
    }

    // 4. Track Actions
    if (action === 'createTrack') {
      const name = cleanText(body?.['name'], 120);
      if (name.length < 2) {
        sendJson(res, 400, { error: 'Track name must be at least 2 characters.' });
        return;
      }
      const roadmapUrlCheck = validateOptionalHttpUrl(body?.['roadmapUrl'], 'Roadmap URL');
      if (!roadmapUrlCheck.ok) {
        sendJson(res, 400, { error: roadmapUrlCheck.error });
        return;
      }
      const idRes = await resolveUniqueSlugId(
        supabaseAdmin,
        'curriculum_tracks',
        body?.['id'],
        body?.['shortName'] || name,
        'track',
      );
      if (!idRes.ok) {
        sendJson(res, 400, { error: idRes.error });
        return;
      }
      const id = idRes.id;
      const shortName = cleanText(body?.['shortName'], 40) || name;
      const icon = cleanText(body?.['icon'], 8) || shortName.slice(0, 2).toUpperCase();
      const accentColor = sanitizeHexColor(body?.['accentColor']);
      const description = cleanText(body?.['description'], 600);
      const sortOrder = await fetchNextSortOrder(supabaseAdmin, 'curriculum_tracks');

      const { error } = await supabaseAdmin.from('curriculum_tracks').insert({
        id,
        name,
        short_name: shortName,
        icon,
        accent_color: accentColor,
        description,
        roadmap_url: roadmapUrlCheck.url,
        sort_order: sortOrder,
        is_archived: false,
      });

      if (error) {
        sendJson(res, 400, { error: 'Unable to create track (check that Track ID is unique).' });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.track.created',
        targetType: 'curriculum_tracks',
        targetId: id,
        metadata: { name, shortName },
      });

      sendJson(res, 200, { ok: true, id, auditLogged: audit.logged });
      return;
    }

    if (action === 'updateTrack') {
      const trackId = cleanText(body?.['trackId'], 80);
      const name = cleanText(body?.['name'], 120);
      if (!trackId || name.length < 2) {
        sendJson(res, 400, { error: 'Valid trackId and name are required.' });
        return;
      }
      const hasRoadmapUrlField = body !== null && Object.prototype.hasOwnProperty.call(body, 'roadmapUrl');
      let validatedRoadmapUrl: string | undefined;
      if (hasRoadmapUrlField && body['roadmapUrl'] !== undefined) {
        const roadmapUrlCheck = validateOptionalHttpUrl(body['roadmapUrl'], 'Roadmap URL');
        if (!roadmapUrlCheck.ok) {
          sendJson(res, 400, { error: roadmapUrlCheck.error });
          return;
        }
        validatedRoadmapUrl = roadmapUrlCheck.url;
      }

      const shortName = cleanText(body?.['shortName'], 40) || name;
      const icon = cleanText(body?.['icon'], 8) || shortName.slice(0, 2).toUpperCase();
      const accentColor = sanitizeHexColor(body?.['accentColor']);
      const description = cleanText(body?.['description'], 600);

      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_tracks')
        .update({
          name,
          short_name: shortName,
          icon,
          accent_color: accentColor,
          description,
          ...(validatedRoadmapUrl !== undefined ? { roadmap_url: validatedRoadmapUrl } : {}),
        })
        .eq('id', trackId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update track.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Track "${trackId}" was not found.` });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.track.updated',
        targetType: 'curriculum_tracks',
        targetId: trackId,
        metadata: { name, shortName },
      });
      sendJson(res, 200, { ok: true, id: trackId, auditLogged: audit.logged });
      return;
    }

    if (action === 'archiveTrack' || action === 'restoreTrack') {
      const trackId = cleanText(body?.['trackId'], 80);
      if (!trackId) {
        sendJson(res, 400, { error: 'trackId is required.' });
        return;
      }
      const archived = action === 'archiveTrack';
      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_tracks')
        .update({ is_archived: archived })
        .eq('id', trackId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update track archive state.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Track "${trackId}" was not found.` });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: archived ? 'curriculum.track.archived' : 'curriculum.track.restored',
        targetType: 'curriculum_tracks',
        targetId: trackId,
      });
      sendJson(res, 200, { ok: true, id: trackId, isArchived: archived, auditLogged: audit.logged });
      return;
    }

    if (action === 'reorderTracks') {
      const orderedIds = cleanStringArray(body?.['orderedIds'], 100, 80);
      if (!orderedIds.length) {
        sendJson(res, 400, { error: 'orderedIds array is required.' });
        return;
      }
      const reorderResult = await executeBatchSortOrderUpdate({
        supabaseAdmin,
        table: 'curriculum_tracks',
        orderedIds,
        entityLabel: 'track',
      });
      if (!reorderResult.ok) {
        sendJson(res, reorderResult.status, { error: reorderResult.error });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.track.reordered',
        targetType: 'curriculum_tracks',
        targetId: 'tracks',
        metadata: { orderedIds: reorderResult.finalOrder },
      });
      sendJson(res, 200, { ok: true, orderedIds: reorderResult.finalOrder, auditLogged: audit.logged });
      return;
    }

    if (action === 'deleteTrack') {
      const trackId = cleanText(body?.['trackId'], 80);
      if (!trackId) {
        sendJson(res, 400, { error: 'trackId is required.' });
        return;
      }

      const { data: existingTrack, error: trErr } = await supabaseAdmin
        .from('curriculum_tracks')
        .select('id, name')
        .eq('id', trackId)
        .maybeSingle();
      if (trErr) {
        sendJson(res, 500, { error: 'Failed to inspect track before deletion.' });
        return;
      }
      if (!existingTrack) {
        sendJson(res, 404, { error: `Track "${trackId}" was not found.` });
        return;
      }

      const [{ data: childLevels }, { data: childLessons }, { data: allMilestones }] = await Promise.all([
        supabaseAdmin.from('curriculum_levels').select('id').eq('track_id', trackId),
        supabaseAdmin.from('curriculum_lessons').select('id').eq('track_id', trackId),
        supabaseAdmin
          .from('curriculum_milestones')
          .select('id, target, secondary_target, required, recommended, prerequisites'),
      ]);

      const childLevelIds = new Set(
        ((childLevels || []) as Array<Record<string, unknown>>)
          .map((r) => String(r['id'] || ''))
          .filter(Boolean),
      );
      const childLessonIds = new Set(
        ((childLessons || []) as Array<Record<string, unknown>>)
          .map((r) => String(r['id'] || ''))
          .filter(Boolean),
      );

      const [publishedIds, adminIds] = await Promise.all([
        getPublishedSnapshotIdSets(supabaseAdmin),
        getAdminsFn(supabaseAdmin),
      ]);
      const refs = await countStudentReferencesForLessons(supabaseAdmin, adminIds, childLessonIds);

      const isPublished =
        publishedIds.trackIds.has(trackId) ||
        Array.from(childLevelIds).some((lid) => publishedIds.levelIds.has(lid)) ||
        Array.from(childLessonIds).some((lid) => publishedIds.lessonIds.has(lid));

      const referencingMilestone = ((allMilestones || []) as Array<Record<string, unknown>>).find((m) => {
        if (String(m['target'] || '') === trackId || String(m['secondary_target'] || '') === trackId) {
          return true;
        }
        for (const col of ['required', 'recommended', 'prerequisites'] as const) {
          const list = cleanStringArray(m[col], 100, 200);
          if (list.some((id) => childLessonIds.has(id))) {
            return true;
          }
        }
        return false;
      });

      if (
        isPublished ||
        referencingMilestone ||
        refs.studentsWithProgress > 0 ||
        refs.customResourcesCount > 0
      ) {
        sendJson(res, 409, {
          code: 'ARCHIVE_REQUIRED',
          error: referencingMilestone
            ? `Track "${trackId}" is referenced by milestone "${String(referencingMilestone['id'])}". Archive the track or update that milestone instead.`
            : 'This track is already published or referenced by student progress/resources. Archive it instead of deleting so student records remain intact.',
        });
        return;
      }

      if (childLessonIds.size > 0) {
        const { error: delLessonsErr } = await supabaseAdmin
          .from('curriculum_lessons')
          .delete()
          .eq('track_id', trackId);
        if (delLessonsErr) {
          sendJson(res, 500, { error: 'Failed to delete unpublished draft lessons in track.' });
          return;
        }
      }

      if (childLevelIds.size > 0) {
        const { error: delLevelsErr } = await supabaseAdmin
          .from('curriculum_levels')
          .delete()
          .eq('track_id', trackId);
        if (delLevelsErr) {
          sendJson(res, 500, { error: 'Failed to delete unpublished draft levels in track.' });
          return;
        }
      }

      const { data: deletedRows, error: delErr } = await supabaseAdmin
        .from('curriculum_tracks')
        .delete()
        .eq('id', trackId)
        .select('id');
      if (delErr || !deletedRows || deletedRows.length === 0) {
        sendJson(res, 500, { error: 'Failed to delete unpublished draft track.' });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.track.deleted',
        targetType: 'curriculum_tracks',
        targetId: trackId,
        metadata: {
          deletedLevelsCount: childLevelIds.size,
          deletedLessonsCount: childLessonIds.size,
        },
      });
      sendJson(res, 200, {
        ok: true,
        id: trackId,
        deleted: true,
        deletedLevelsCount: childLevelIds.size,
        deletedLessonsCount: childLessonIds.size,
        auditLogged: audit.logged,
      });
      return;
    }

    // 5. Level Actions
    if (action === 'createLevel') {
      const trackId = cleanText(body?.['trackId'], 80);
      const name = cleanText(body?.['name'], 160);
      if (!trackId || name.length < 2) {
        sendJson(res, 400, { error: 'trackId and level name are required.' });
        return;
      }
      const { data: parentTrack, error: parentTrackErr } = await supabaseAdmin
        .from('curriculum_tracks')
        .select('id')
        .eq('id', trackId)
        .maybeSingle();
      if (parentTrackErr) {
        sendJson(res, 500, { error: 'Failed to verify parent track.' });
        return;
      }
      if (!parentTrack) {
        sendJson(res, 404, { error: `Parent track "${trackId}" was not found in draft tables.` });
        return;
      }

      const noteCheck = sanitizeRoadmapNoteInput(body?.['roadmapNote']);
      if (!noteCheck.ok) {
        sendJson(res, 400, { error: noteCheck.error });
        return;
      }

      const idRes = await resolveUniqueSlugId(
        supabaseAdmin,
        'curriculum_levels',
        body?.['id'],
        `${trackId}-${name}`,
        `${trackId}-lvl`,
      );
      if (!idRes.ok) {
        sendJson(res, 400, { error: idRes.error });
        return;
      }
      const id = idRes.id;
      const description = cleanText(body?.['description'], 600);
      const sortOrder = await fetchNextSortOrder(supabaseAdmin, 'curriculum_levels', 'track_id', trackId);

      const { error } = await supabaseAdmin.from('curriculum_levels').insert({
        id,
        track_id: trackId,
        name,
        description,
        roadmap_note: noteCheck.note,
        sort_order: sortOrder,
        is_archived: false,
      });

      if (error) {
        sendJson(res, 400, { error: 'Failed to create level.' });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.level.created',
        targetType: 'curriculum_levels',
        targetId: id,
        metadata: { trackId, name },
      });
      sendJson(res, 200, { ok: true, id, auditLogged: audit.logged });
      return;
    }

    if (action === 'updateLevel') {
      const levelId = cleanText(body?.['levelId'], 80);
      const name = cleanText(body?.['name'], 160);
      if (!levelId || name.length < 2) {
        sendJson(res, 400, { error: 'levelId and name are required.' });
        return;
      }
      const hasNoteField = body !== null && Object.prototype.hasOwnProperty.call(body, 'roadmapNote');
      let validatedNote: RoadmapNote | null | undefined;
      if (hasNoteField && body['roadmapNote'] !== undefined) {
        const noteCheck = sanitizeRoadmapNoteInput(body['roadmapNote']);
        if (!noteCheck.ok) {
          sendJson(res, 400, { error: noteCheck.error });
          return;
        }
        validatedNote = noteCheck.note;
      }

      const description = cleanText(body?.['description'], 600);
      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_levels')
        .update({
          name,
          description,
          ...(validatedNote !== undefined ? { roadmap_note: validatedNote } : {}),
        })
        .eq('id', levelId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update level.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Level "${levelId}" was not found.` });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.level.updated',
        targetType: 'curriculum_levels',
        targetId: levelId,
        metadata: { name },
      });
      sendJson(res, 200, { ok: true, id: levelId, auditLogged: audit.logged });
      return;
    }

    if (action === 'deleteLevel') {
      const levelId = cleanText(body?.['levelId'], 80);
      if (!levelId) {
        sendJson(res, 400, { error: 'levelId is required.' });
        return;
      }
      const { data: existingLevel, error: lvlErr } = await supabaseAdmin
        .from('curriculum_levels')
        .select('id, name')
        .eq('id', levelId)
        .maybeSingle();
      if (lvlErr) {
        sendJson(res, 500, { error: 'Failed to inspect level before deletion.' });
        return;
      }
      if (!existingLevel) {
        sendJson(res, 404, { error: `Level "${levelId}" was not found.` });
        return;
      }

      const { data: childLessons } = await supabaseAdmin
        .from('curriculum_lessons')
        .select('id')
        .eq('level_id', levelId);
      const childLessonIds = new Set(
        ((childLessons || []) as Array<Record<string, unknown>>)
          .map((r) => String(r['id'] || ''))
          .filter(Boolean),
      );

      const [publishedIds, adminIds] = await Promise.all([
        getPublishedSnapshotIdSets(supabaseAdmin),
        getAdminsFn(supabaseAdmin),
      ]);
      const refs = await countStudentReferencesForLessons(supabaseAdmin, adminIds, childLessonIds);
      const isPublished =
        publishedIds.levelIds.has(levelId) ||
        Array.from(childLessonIds).some((lid) => publishedIds.lessonIds.has(lid));

      if (isPublished || refs.studentsWithProgress > 0 || refs.customResourcesCount > 0) {
        sendJson(res, 409, {
          code: 'ARCHIVE_REQUIRED',
          error:
            'This level is already published or referenced by student progress/resources. Archive it instead of deleting so student records remain intact.',
        });
        return;
      }

      const { data: deletedRows, error: delErr } = await supabaseAdmin
        .from('curriculum_levels')
        .delete()
        .eq('id', levelId)
        .select('id');
      if (delErr || !deletedRows || deletedRows.length === 0) {
        sendJson(res, 500, { error: 'Failed to delete unpublished draft level.' });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.level.deleted',
        targetType: 'curriculum_levels',
        targetId: levelId,
        metadata: { deletedLessonsCount: childLessonIds.size },
      });
      sendJson(res, 200, { ok: true, id: levelId, deleted: true, auditLogged: audit.logged });
      return;
    }

    if (action === 'archiveLevel' || action === 'restoreLevel') {
      const levelId = cleanText(body?.['levelId'], 80);
      if (!levelId) {
        sendJson(res, 400, { error: 'levelId is required.' });
        return;
      }
      const archived = action === 'archiveLevel';
      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_levels')
        .update({ is_archived: archived })
        .eq('id', levelId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update level archive state.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Level "${levelId}" was not found.` });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: archived ? 'curriculum.level.archived' : 'curriculum.level.restored',
        targetType: 'curriculum_levels',
        targetId: levelId,
      });
      sendJson(res, 200, { ok: true, id: levelId, isArchived: archived, auditLogged: audit.logged });
      return;
    }

    if (action === 'reorderLevels') {
      const trackId = cleanText(body?.['trackId'], 80);
      const orderedIds = cleanStringArray(body?.['orderedIds'], 100, 80);
      if (!trackId || !orderedIds.length) {
        sendJson(res, 400, { error: 'trackId and orderedIds are required.' });
        return;
      }
      const reorderResult = await executeBatchSortOrderUpdate({
        supabaseAdmin,
        table: 'curriculum_levels',
        orderedIds,
        scopeCol: 'track_id',
        scopeVal: trackId,
        entityLabel: 'level',
      });
      if (!reorderResult.ok) {
        sendJson(res, reorderResult.status, { error: reorderResult.error });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.level.reordered',
        targetType: 'curriculum_levels',
        targetId: trackId,
        metadata: { orderedIds: reorderResult.finalOrder },
      });
      sendJson(res, 200, { ok: true, orderedIds: reorderResult.finalOrder, auditLogged: audit.logged });
      return;
    }

    // 6. Lesson Actions
    if (action === 'createLesson' || action === 'updateLesson') {
      const isCreate = action === 'createLesson';
      const trackId = cleanText(body?.['trackId'], 80);
      const levelId = cleanText(body?.['levelId'], 80);
      const title = cleanText(body?.['title'], 200);

      if (title.length < 2 || (isCreate && (!trackId || !levelId))) {
        sendJson(res, 400, { error: 'Valid lesson identifiers and title are required.' });
        return;
      }

      if (isCreate) {
        const { data: parentLevel, error: parentLevelErr } = await supabaseAdmin
          .from('curriculum_levels')
          .select('id, track_id')
          .eq('id', levelId)
          .maybeSingle();
        if (parentLevelErr) {
          sendJson(res, 500, { error: 'Failed to verify parent level.' });
          return;
        }
        if (!parentLevel) {
          sendJson(res, 404, { error: `Parent level "${levelId}" was not found in draft tables.` });
          return;
        }
        if (String((parentLevel as Record<string, unknown>)['track_id'] || '') !== trackId) {
          sendJson(res, 400, {
            error: `Parent level "${levelId}" does not belong to track "${trackId}".`,
          });
          return;
        }
      }

      let lessonId = cleanText(body?.['lessonId'], 100);
      if (isCreate) {
        const idRes = await resolveUniqueSlugId(
          supabaseAdmin,
          'curriculum_lessons',
          body?.['id'],
          `${trackId}-${title}`,
          `${trackId}-les`,
        );
        if (!idRes.ok) {
          sendJson(res, 400, { error: idRes.error });
          return;
        }
        lessonId = idRes.id;
      }

      if (!lessonId) {
        sendJson(res, 400, { error: 'Valid lesson identifiers and title are required.' });
        return;
      }

      const difficulty: LessonDifficulty =
        body?.['difficulty'] === 'Intermediate' || body?.['difficulty'] === 'Advanced'
          ? body['difficulty']
          : 'Beginner';
      const studyTime = cleanText(body?.['studyTime'], 60) || '45 min';
      const description = cleanText(body?.['description'], 1500);
      const keywords = cleanStringArray(body?.['keywords'], 30, 80);
      const learningOutcomes = cleanStringArray(body?.['learningOutcomes'], 40, 300);

      const checklistRes = buildLessonChecklistForSave(body?.['completionChecklist'], lessonId);
      const mainResRaw =
        body?.['mainResources'] && typeof body['mainResources'] === 'object'
          ? (body['mainResources'] as Record<string, unknown>)
          : {};
      const arRes = buildLessonResourcesForSave(mainResRaw['ar'], lessonId, 'ar');
      const enRes = buildLessonResourcesForSave(mainResRaw['en'], lessonId, 'en');
      const exercisesRes = buildLessonExercisesForSave(body?.['exercises'], lessonId);

      const validationErrors = [
        ...checklistRes.errors,
        ...arRes.errors,
        ...enRes.errors,
        ...exercisesRes.errors,
      ];
      if (validationErrors.length > 0) {
        sendJson(res, 400, {
          error: validationErrors[0],
          validationErrors,
        });
        return;
      }

      const completionChecklist = checklistRes.items;
      const mainResources = {
        ar: arRes.items,
        en: enRes.items,
      };
      const exercises = exercisesRes.items;

      if (isCreate) {
        const sortOrder = await fetchNextSortOrder(
          supabaseAdmin,
          'curriculum_lessons',
          'level_id',
          levelId,
        );
        const { error } = await supabaseAdmin.from('curriculum_lessons').insert({
          id: lessonId,
          track_id: trackId,
          level_id: levelId,
          title,
          description,
          difficulty,
          study_time: studyTime,
          keywords: keywords.length ? keywords : [title],
          learning_outcomes: learningOutcomes,
          completion_checklist: completionChecklist,
          main_resources: mainResources,
          exercises,
          sort_order: sortOrder,
          is_archived: false,
        });

        if (error) {
          sendJson(res, 400, { error: 'Failed to create lesson (check that Lesson ID is unique).' });
          return;
        }
        const audit = await auditFn(supabaseAdmin, {
          adminUserId: user.id,
          action: 'curriculum.lesson.created',
          targetType: 'curriculum_lessons',
          targetId: lessonId,
          metadata: { trackId, levelId, title },
        });
        sendJson(res, 200, { ok: true, id: lessonId, auditLogged: audit.logged });
        return;
      }

      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_lessons')
        .update({
          title,
          description,
          difficulty,
          study_time: studyTime,
          keywords: keywords.length ? keywords : [title],
          learning_outcomes: learningOutcomes,
          completion_checklist: completionChecklist,
          main_resources: mainResources,
          exercises,
        })
        .eq('id', lessonId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update lesson.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Lesson "${lessonId}" was not found.` });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.lesson.updated',
        targetType: 'curriculum_lessons',
        targetId: lessonId,
        metadata: {
          title,
          checklistCount: completionChecklist.length,
          arCount: mainResources.ar.length,
          enCount: mainResources.en.length,
          exercisesCount: exercises.length,
        },
      });
      sendJson(res, 200, { ok: true, id: lessonId, auditLogged: audit.logged });
      return;
    }

    if (action === 'archiveLesson' || action === 'restoreLesson') {
      const lessonId = cleanText(body?.['lessonId'], 100);
      if (!lessonId) {
        sendJson(res, 400, { error: 'lessonId is required.' });
        return;
      }
      const archived = action === 'archiveLesson';
      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_lessons')
        .update({ is_archived: archived })
        .eq('id', lessonId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update lesson archive state.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Lesson "${lessonId}" was not found.` });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: archived ? 'curriculum.lesson.archived' : 'curriculum.lesson.restored',
        targetType: 'curriculum_lessons',
        targetId: lessonId,
      });
      sendJson(res, 200, { ok: true, id: lessonId, isArchived: archived, auditLogged: audit.logged });
      return;
    }

    if (action === 'reorderLessons') {
      const levelId = cleanText(body?.['levelId'], 80);
      const orderedIds = cleanStringArray(body?.['orderedIds'], 200, 100);
      if (!levelId || !orderedIds.length) {
        sendJson(res, 400, { error: 'levelId and orderedIds are required.' });
        return;
      }
      const reorderResult = await executeBatchSortOrderUpdate({
        supabaseAdmin,
        table: 'curriculum_lessons',
        orderedIds,
        scopeCol: 'level_id',
        scopeVal: levelId,
        entityLabel: 'lesson',
      });
      if (!reorderResult.ok) {
        sendJson(res, reorderResult.status, { error: reorderResult.error });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.lesson.reordered',
        targetType: 'curriculum_lessons',
        targetId: levelId,
        metadata: { orderedIds: reorderResult.finalOrder },
      });
      sendJson(res, 200, { ok: true, orderedIds: reorderResult.finalOrder, auditLogged: audit.logged });
      return;
    }

    if (action === 'deleteLesson') {
      const lessonId = cleanText(body?.['lessonId'], 100);
      if (!lessonId) {
        sendJson(res, 400, { error: 'lessonId is required.' });
        return;
      }
      const { data: existingLesson, error: lesErr } = await supabaseAdmin
        .from('curriculum_lessons')
        .select('id')
        .eq('id', lessonId)
        .maybeSingle();
      if (lesErr) {
        sendJson(res, 500, { error: 'Failed to inspect lesson before deletion.' });
        return;
      }
      if (!existingLesson) {
        sendJson(res, 404, { error: `Lesson "${lessonId}" was not found.` });
        return;
      }

      const [publishedIds, adminIds] = await Promise.all([
        getPublishedSnapshotIdSets(supabaseAdmin),
        getAdminsFn(supabaseAdmin),
      ]);
      const refs = await countStudentReferencesForLessons(
        supabaseAdmin,
        adminIds,
        new Set([lessonId]),
      );

      if (
        publishedIds.lessonIds.has(lessonId) ||
        refs.studentsWithProgress > 0 ||
        refs.customResourcesCount > 0
      ) {
        sendJson(res, 409, {
          code: 'ARCHIVE_REQUIRED',
          error:
            'This lesson is already published or referenced by student progress/resources. Archive it instead of deleting so student progress stays safe.',
        });
        return;
      }

      const { data: deletedRows, error: delErr } = await supabaseAdmin
        .from('curriculum_lessons')
        .delete()
        .eq('id', lessonId)
        .select('id');
      if (delErr || !deletedRows || deletedRows.length === 0) {
        sendJson(res, 500, { error: 'Failed to delete unpublished draft lesson.' });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.lesson.deleted',
        targetType: 'curriculum_lessons',
        targetId: lessonId,
      });
      sendJson(res, 200, { ok: true, id: lessonId, deleted: true, auditLogged: audit.logged });
      return;
    }

    // 7. Milestone Actions
    if (action === 'createMilestone' || action === 'updateMilestone') {
      const isCreate = action === 'createMilestone';
      const title = cleanText(body?.['title'], 200);
      const target = cleanText(body?.['target'], 80);

      if (title.length < 2 || !target) {
        sendJson(res, 400, { error: 'Milestone title and target track are required.' });
        return;
      }

      const hasParallelField =
        body !== null &&
        Object.prototype.hasOwnProperty.call(body, 'parallel') &&
        body['parallel'] !== undefined;
      if (hasParallelField && !Array.isArray(body['parallel'])) {
        sendJson(res, 400, { error: 'Milestone parallel recommendations must be an array of strings.' });
        return;
      }

      const [tracksRes, lessonsRes, milestonesRes] = await Promise.all([
        supabaseAdmin.from('curriculum_tracks').select('id'),
        supabaseAdmin.from('curriculum_lessons').select('id'),
        supabaseAdmin.from('curriculum_milestones').select('*'),
      ]);

      if (tracksRes.error || lessonsRes.error || milestonesRes.error) {
        sendJson(res, 500, { error: 'Failed to validate milestone references against curriculum draft.' });
        return;
      }

      const validTrackIds = new Set(
        ((tracksRes.data || []) as Array<Record<string, unknown>>)
          .map((r) => String(r['id'] || ''))
          .filter(Boolean),
      );
      const validLessonIds = new Set(
        ((lessonsRes.data || []) as Array<Record<string, unknown>>)
          .map((r) => String(r['id'] || ''))
          .filter(Boolean),
      );
      const allMilestones = (milestonesRes.data || []) as Array<Record<string, unknown>>;

      let id = cleanText(body?.['milestoneId'], 100);
      let existingRow: Record<string, unknown> | undefined;

      if (isCreate) {
        const idRes = await resolveUniqueSlugId(
          supabaseAdmin,
          'curriculum_milestones',
          body?.['id'],
          body?.['stage'] ? `${body['stage']}-${title}` : title,
          'ms',
        );
        if (!idRes.ok) {
          sendJson(res, 400, { error: idRes.error });
          return;
        }
        id = idRes.id;
      } else {
        if (!id) {
          sendJson(res, 400, { error: 'milestoneId is required.' });
          return;
        }
        existingRow = allMilestones.find((m) => String(m['id'] || '') === id);
        if (!existingRow) {
          sendJson(res, 404, { error: `Milestone "${id}" was not found.` });
          return;
        }
      }

      const hasProp = (prop: string) =>
        body !== null && Object.prototype.hasOwnProperty.call(body, prop) && body[prop] !== undefined;

      const stage = hasProp('stage')
        ? cleanText(body?.['stage'], 80) || 'Stage'
        : String(existingRow?.['stage'] || 'Stage');
      const secondaryTarget = hasProp('secondaryTarget')
        ? cleanText(body?.['secondaryTarget'], 80)
        : String(existingRow?.['secondary_target'] || '');
      const required = hasProp('required')
        ? cleanStringArray(body?.['required'], 100, 100)
        : cleanStringArray(existingRow?.['required'], 100, 100);
      const recommended = hasProp('recommended')
        ? cleanStringArray(body?.['recommended'], 100, 100)
        : cleanStringArray(existingRow?.['recommended'], 100, 100);
      const description = hasProp('description')
        ? cleanText(body?.['description'], 800)
        : String(existingRow?.['description'] || '');
      const prerequisites = hasProp('prerequisites')
        ? cleanStringArray(body?.['prerequisites'], 40, 200)
        : cleanStringArray(existingRow?.['prerequisites'], 40, 200);
      const skills = hasProp('skills')
        ? cleanStringArray(body?.['skills'], 40, 160)
        : cleanStringArray(existingRow?.['skills'], 40, 160);
      const next = hasProp('next')
        ? cleanText(body?.['next'], 400)
        : String(existingRow?.['next'] || '');

      const existingOwnPrerequisites = new Set(
        cleanStringArray(existingRow?.['prerequisites'], 40, 200),
      );
      const validationErrors = validateMilestoneReferences(
        {
          id,
          stage,
          title,
          target,
          secondaryTarget,
          required,
          recommended,
          prerequisites,
          next,
        },
        {
          validTrackIds,
          validLessonIds,
          existingMilestones: allMilestones.map((m) => ({
            id: String(m['id'] || ''),
            title: String(m['title'] || ''),
            prerequisites: cleanStringArray(m['prerequisites'], 40, 200),
          })),
          existingOwnPrerequisites,
          isCreate,
        },
      );

      if (validationErrors.length > 0) {
        sendJson(res, 400, {
          error: validationErrors[0],
          validationErrors,
        });
        return;
      }

      const baseRecord = {
        stage,
        title,
        target,
        secondary_target: secondaryTarget,
        required,
        recommended,
        description,
        prerequisites,
        skills,
        next,
      };

      if (isCreate) {
        const sortOrder = await fetchNextSortOrder(supabaseAdmin, 'curriculum_milestones');
        const { error } = await supabaseAdmin.from('curriculum_milestones').insert({
          id,
          ...baseRecord,
          parallel: hasParallelField ? cleanStringArray(body?.['parallel'], 20, 300) : [],
          sort_order: sortOrder,
          is_archived: false,
        });
        if (error) {
          sendJson(res, 400, { error: 'Failed to create milestone.' });
          return;
        }
        const audit = await auditFn(supabaseAdmin, {
          adminUserId: user.id,
          action: 'curriculum.milestone.created',
          targetType: 'curriculum_milestones',
          targetId: id,
          metadata: { title, target },
        });
        sendJson(res, 200, { ok: true, id, auditLogged: audit.logged });
        return;
      }

      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_milestones')
        .update({
          ...baseRecord,
          ...(hasParallelField
            ? { parallel: cleanStringArray(body?.['parallel'], 20, 300) }
            : {}),
        })
        .eq('id', id)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update milestone.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Milestone "${id}" was not found.` });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.milestone.updated',
        targetType: 'curriculum_milestones',
        targetId: id,
        metadata: { title, target },
      });
      sendJson(res, 200, { ok: true, id, auditLogged: audit.logged });
      return;
    }

    if (action === 'archiveMilestone' || action === 'restoreMilestone') {
      const milestoneId = cleanText(body?.['milestoneId'], 100);
      if (!milestoneId) {
        sendJson(res, 400, { error: 'milestoneId is required.' });
        return;
      }
      const archived = action === 'archiveMilestone';
      const { data: updated, error } = await supabaseAdmin
        .from('curriculum_milestones')
        .update({ is_archived: archived })
        .eq('id', milestoneId)
        .select('id');

      if (error) {
        sendJson(res, 400, { error: 'Failed to update milestone archive state.' });
        return;
      }
      if (!updated || updated.length === 0) {
        sendJson(res, 404, { error: `Milestone "${milestoneId}" was not found.` });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: archived ? 'curriculum.milestone.archived' : 'curriculum.milestone.restored',
        targetType: 'curriculum_milestones',
        targetId: milestoneId,
      });
      sendJson(res, 200, { ok: true, id: milestoneId, isArchived: archived, auditLogged: audit.logged });
      return;
    }

    if (action === 'deleteMilestone') {
      const milestoneId = cleanText(body?.['milestoneId'], 100);
      if (!milestoneId) {
        sendJson(res, 400, { error: 'milestoneId is required.' });
        return;
      }
      const { data: allMilestones, error: msErr } = await supabaseAdmin
        .from('curriculum_milestones')
        .select('id, prerequisites');
      if (msErr) {
        sendJson(res, 500, { error: 'Failed to inspect milestones before deletion.' });
        return;
      }
      const rows = (allMilestones || []) as Array<Record<string, unknown>>;
      const exists = rows.some((m) => String(m['id'] || '') === milestoneId);
      if (!exists) {
        sendJson(res, 404, { error: `Milestone "${milestoneId}" was not found.` });
        return;
      }

      const dependent = rows.find(
        (m) =>
          String(m['id'] || '') !== milestoneId &&
          cleanStringArray(m['prerequisites'], 40, 200).includes(milestoneId),
      );
      if (dependent) {
        sendJson(res, 409, {
          code: 'ARCHIVE_REQUIRED',
          error: `Milestone "${String(dependent['id'])}" lists "${milestoneId}" as a prerequisite. Remove that prerequisite or archive this milestone instead.`,
        });
        return;
      }

      const publishedIds = await getPublishedSnapshotIdSets(supabaseAdmin);
      if (publishedIds.milestoneIds.has(milestoneId)) {
        sendJson(res, 409, {
          code: 'ARCHIVE_REQUIRED',
          error:
            'This milestone is included in a published release. Archive it instead of permanently deleting it.',
        });
        return;
      }

      const { data: deletedRows, error: delErr } = await supabaseAdmin
        .from('curriculum_milestones')
        .delete()
        .eq('id', milestoneId)
        .select('id');
      if (delErr || !deletedRows || deletedRows.length === 0) {
        sendJson(res, 500, { error: 'Failed to delete unpublished draft milestone.' });
        return;
      }

      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.milestone.deleted',
        targetType: 'curriculum_milestones',
        targetId: milestoneId,
      });
      sendJson(res, 200, { ok: true, id: milestoneId, deleted: true, auditLogged: audit.logged });
      return;
    }

    if (action === 'reorderMilestones') {
      const orderedIds = cleanStringArray(body?.['orderedIds'], 100, 100);
      if (!orderedIds.length) {
        sendJson(res, 400, { error: 'orderedIds array is required.' });
        return;
      }
      const reorderResult = await executeBatchSortOrderUpdate({
        supabaseAdmin,
        table: 'curriculum_milestones',
        orderedIds,
        entityLabel: 'milestone',
      });
      if (!reorderResult.ok) {
        sendJson(res, reorderResult.status, { error: reorderResult.error });
        return;
      }
      const audit = await auditFn(supabaseAdmin, {
        adminUserId: user.id,
        action: 'curriculum.milestone.reordered',
        targetType: 'curriculum_milestones',
        targetId: 'milestones',
        metadata: { orderedIds: reorderResult.finalOrder },
      });
      sendJson(res, 200, { ok: true, orderedIds: reorderResult.finalOrder, auditLogged: audit.logged });
      return;
    }

    sendJson(res, 400, { error: `Unsupported curriculum action "${action}".` });
  } catch {
    sendJson(res, 500, { error: 'Unable to complete curriculum CMS operation.' });
  }
}
