export interface MilestoneGraphNode {
  id: string;
  title?: string;
  prerequisites: readonly string[];
}

export interface MilestoneCycleCheckResult {
  hasCycle: boolean;
  cyclePath: string[];
}

/**
 * Checks whether adding or updating `candidate` creates a cycle in milestone prerequisites.
 * Follows prerequisite edges (`node -> prereqMilestoneId`) via DFS.
 */
export function detectMilestoneCycle(
  existingMilestones: readonly MilestoneGraphNode[],
  candidate: MilestoneGraphNode,
): MilestoneCycleCheckResult {
  const byId = new Map<string, MilestoneGraphNode>();
  for (const m of existingMilestones) {
    const id = String(m.id || '').trim();
    if (!id) continue;
    byId.set(id, {
      id,
      title: m.title,
      prerequisites: Array.isArray(m.prerequisites)
        ? m.prerequisites.map((p) => String(p || '').trim()).filter(Boolean)
        : [],
    });
  }

  const candId = String(candidate.id || '').trim();
  const candPrereqs = Array.isArray(candidate.prerequisites)
    ? candidate.prerequisites.map((p) => String(p || '').trim()).filter(Boolean)
    : [];

  if (!candId) {
    return { hasCycle: false, cyclePath: [] };
  }

  if (candPrereqs.includes(candId)) {
    return { hasCycle: true, cyclePath: [candId, candId] };
  }

  byId.set(candId, {
    id: candId,
    title: candidate.title,
    prerequisites: candPrereqs,
  });

  const visiting = new Set<string>([candId]);
  const visited = new Set<string>();
  const stack: string[] = [candId];

  const dfs = (currentId: string): string[] | null => {
    const node = byId.get(currentId);
    if (!node) return null;
    for (const prereqId of node.prerequisites) {
      if (!byId.has(prereqId)) continue;
      if (visiting.has(prereqId)) {
        const idx = stack.indexOf(prereqId);
        return idx >= 0 ? [...stack.slice(idx), prereqId] : [candId, prereqId];
      }
      if (!visited.has(prereqId)) {
        visiting.add(prereqId);
        stack.push(prereqId);
        const found = dfs(prereqId);
        if (found) return found;
        stack.pop();
        visiting.delete(prereqId);
      }
    }
    visited.add(currentId);
    return null;
  };

  const cyclePath = dfs(candId);
  return cyclePath ? { hasCycle: true, cyclePath } : { hasCycle: false, cyclePath: [] };
}

export interface MilestoneValidationInput {
  id: string;
  stage: string;
  title: string;
  target: string;
  secondaryTarget?: string;
  required: readonly string[];
  recommended: readonly string[];
  prerequisites: readonly string[];
  next?: string;
}

export interface MilestoneValidationContext {
  validTrackIds: ReadonlySet<string>;
  validLessonIds: ReadonlySet<string>;
  existingMilestones: readonly MilestoneGraphNode[];
  /** Existing milestone prerequisites preserved verbatim on edit (for legacy baseline prose). */
  existingOwnPrerequisites?: ReadonlySet<string>;
  isCreate: boolean;
}

export function validateMilestoneReferences(
  input: MilestoneValidationInput,
  ctx: MilestoneValidationContext,
): string[] {
  const errors: string[] = [];
  const title = (input.title || '').trim();
  const stage = (input.stage || '').trim();
  const target = (input.target || '').trim();
  const secondaryTarget = (input.secondaryTarget || '').trim();

  if (stage.length < 2) {
    errors.push('Stage label must be at least 2 characters.');
  }
  if (title.length < 2) {
    errors.push('Milestone title must be at least 2 characters.');
  }
  if (!target) {
    errors.push('Primary target track is required.');
  } else if (!ctx.validTrackIds.has(target)) {
    errors.push(`Primary target track "${target}" does not exist in draft tracks.`);
  }

  if (secondaryTarget) {
    if (!ctx.validTrackIds.has(secondaryTarget)) {
      errors.push(`Secondary target track "${secondaryTarget}" does not exist in draft tracks.`);
    } else if (secondaryTarget === target) {
      errors.push('Secondary target track must differ from the primary target track.');
    }
  }

  for (const reqId of input.required || []) {
    if (!ctx.validLessonIds.has(reqId)) {
      errors.push(`Required lesson "${reqId}" does not exist in the curriculum.`);
    }
  }

  for (const recId of input.recommended || []) {
    if (!ctx.validLessonIds.has(recId)) {
      errors.push(`Recommended lesson "${recId}" does not exist in the curriculum.`);
    }
  }

  const validMilestoneIds = new Set(ctx.existingMilestones.map((m) => m.id));
  for (const prereq of input.prerequisites || []) {
    if (prereq === input.id && input.id) {
      errors.push('A milestone cannot list itself as a prerequisite.');
      continue;
    }
    const isKnownMilestone = validMilestoneIds.has(prereq);
    const isKnownLesson = ctx.validLessonIds.has(prereq);
    const isPreservedLegacyProse =
      !ctx.isCreate && Boolean(ctx.existingOwnPrerequisites?.has(prereq));

    if (!isKnownMilestone && !isKnownLesson && !isPreservedLegacyProse) {
      errors.push(
        `Prerequisite "${prereq}" is neither a known milestone nor a known lesson ID.`,
      );
    }
  }

  const cycle = detectMilestoneCycle(ctx.existingMilestones, {
    id: input.id,
    title: input.title,
    prerequisites: input.prerequisites,
  });
  if (cycle.hasCycle) {
    errors.push(`Circular prerequisite detected: ${cycle.cyclePath.join(' → ')}.`);
  }

  return errors;
}
