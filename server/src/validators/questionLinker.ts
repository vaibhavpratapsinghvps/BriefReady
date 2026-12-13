import type {
  ClarificationQuestion,
  ConflictItem,
  ConstraintItem,
  MissingInformationItem,
  RequirementItem,
  ResponsibilityItem,
  TrackedItem,
} from '@briefready/shared';

interface UnresolvedTarget {
  id: string;
  reasonType: 'UNCLEAR' | 'MISSING' | 'CONFLICT';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  label: string;
  contextDetail: string;
  actionObjectKey: string;
}

const QUESTION_STOPWORDS = new Set([
  'what',
  'which',
  'when',
  'where',
  'who',
  'could',
  'would',
  'please',
  'clarify',
  'confirm',
  'specify',
  'should',
  'treated',
  'about',
  'before',
  'development',
  'begins',
  'regarding',
  'exact',
  'expectations',
  'your',
  'requirements',
  'details',
  'the',
  'and',
  'for',
  'with',
  'this',
  'that',
]);

function extractActionObjectKey(text: string): string {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !QUESTION_STOPWORDS.has(t));
  return Array.from(new Set(tokens)).sort().slice(0, 6).join('|');
}

/**
 * V-08: ID-Linked Action/Object Question Linker
 * Runs AFTER V-01..V-06 classification changes.
 * Recalculates all unresolved gaps, strips questions targeting only CONFIRMED items,
 * deduplicates overlapping action/object questions, and synthesizes deterministic fallback
 * questions for newly downgraded or orphaned gaps.
 */
export function recalculateAndLinkQuestions(params: {
  existingQuestions: Array<{
    id: string;
    question: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    linked_ids: string[];
    reason_type: 'UNCLEAR' | 'MISSING' | 'CONFLICT';
  }>;
  requirements: RequirementItem[];
  deliverables: TrackedItem[];
  constraints: ConstraintItem[];
  responsibilities: ResponsibilityItem[];
  missingInformation: MissingInformationItem[];
  conflicts: ConflictItem[];
}): ClarificationQuestion[] {
  const unresolvedTargets = new Map<string, UnresolvedTarget>();

  for (const conflict of params.conflicts) {
    unresolvedTargets.set(conflict.id, {
      id: conflict.id,
      reasonType: 'CONFLICT',
      priority: 'HIGH',
      label: conflict.dimension,
      contextDetail: conflict.description,
      actionObjectKey: extractActionObjectKey(`${conflict.dimension} ${conflict.description}`),
    });
  }

  for (const req of params.requirements) {
    if (req.status === 'UNCLEAR') {
      unresolvedTargets.set(req.id, {
        id: req.id,
        reasonType: 'UNCLEAR',
        priority:
          req.category === 'FUNCTIONAL' || req.category === 'INTEGRATION' ? 'HIGH' : 'MEDIUM',
        label: req.statement,
        contextDetail:
          req.ambiguity_reason || 'Please specify concrete acceptance criteria for this requirement.',
        actionObjectKey: extractActionObjectKey(req.statement),
      });
    }
  }

  for (const del of params.deliverables) {
    if (del.status === 'UNCLEAR') {
      unresolvedTargets.set(del.id, {
        id: del.id,
        reasonType: 'UNCLEAR',
        priority: 'HIGH',
        label: del.statement,
        contextDetail:
          del.ambiguity_reason || 'Please clarify the exact deliverable artifact expected.',
        actionObjectKey: extractActionObjectKey(del.statement),
      });
    }
  }

  for (const con of params.constraints) {
    if (con.status === 'UNCLEAR') {
      unresolvedTargets.set(con.id, {
        id: con.id,
        reasonType: 'UNCLEAR',
        priority:
          con.constraint_type === 'TIMELINE' || con.constraint_type === 'BUDGET'
            ? 'HIGH'
            : 'MEDIUM',
        label: con.statement,
        contextDetail:
          con.ambiguity_reason ||
          `Please confirm the exact ${con.constraint_type.toLowerCase()} constraint.`,
        actionObjectKey: extractActionObjectKey(`${con.constraint_type} ${con.statement}`),
      });
    }
  }

  for (const resp of params.responsibilities) {
    if (resp.status === 'UNCLEAR') {
      unresolvedTargets.set(resp.id, {
        id: resp.id,
        reasonType: 'UNCLEAR',
        priority: 'MEDIUM',
        label: resp.statement,
        contextDetail:
          resp.ambiguity_reason ||
          'Please confirm whether the client or vendor is responsible for this item.',
        actionObjectKey: extractActionObjectKey(resp.statement),
      });
    }
  }

  for (const miss of params.missingInformation) {
    unresolvedTargets.set(miss.id, {
      id: miss.id,
      reasonType: 'MISSING',
      priority: 'HIGH',
      label: miss.dimension,
      contextDetail: miss.why_it_matters,
      actionObjectKey: extractActionObjectKey(miss.dimension),
    });
  }

  const coveredTargetIds = new Set<string>();
  const seenNormalizedQuestions = new Set<string>();
  const seenActionObjectPairs = new Set<string>();
  const linkedQuestions: ClarificationQuestion[] = [];

  for (const q of params.existingQuestions) {
    // Keep only links pointing to genuinely unresolved IDs
    const validLinkedIds = q.linked_ids.filter((id) => unresolvedTargets.has(id));
    if (validLinkedIds.length === 0) {
      continue;
    }

    const normText = q.question.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenNormalizedQuestions.has(normText)) {
      continue;
    }

    const linkSig = `${validLinkedIds.slice().sort().join(',')}:${extractActionObjectKey(q.question)}`;
    if (seenActionObjectPairs.has(linkSig)) {
      continue;
    }

    seenNormalizedQuestions.add(normText);
    seenActionObjectPairs.add(linkSig);

    for (const id of validLinkedIds) {
      coveredTargetIds.add(id);
    }

    linkedQuestions.push({
      id: q.id,
      question: q.question.trim(),
      priority: q.priority,
      linked_ids: validLinkedIds,
      reason_type: q.reason_type,
      generated_by: 'AI',
    });
  }

  // Synthesize deterministic fallback questions for any newly downgraded or uncovered gap
  let fallbackCounter = 1;
  for (const [targetId, target] of unresolvedTargets.entries()) {
    if (coveredTargetIds.has(targetId)) {
      continue;
    }

    const fallbackQuestionText = buildDeterministicQuestion(target);
    const normText = fallbackQuestionText.toLowerCase();
    if (seenNormalizedQuestions.has(normText)) {
      continue;
    }
    seenNormalizedQuestions.add(normText);
    coveredTargetIds.add(targetId);

    linkedQuestions.push({
      id: `Q-AUTO-${String(fallbackCounter).padStart(2, '0')}`,
      question: fallbackQuestionText,
      priority: target.priority,
      linked_ids: [targetId],
      reason_type: target.reasonType,
      generated_by: 'DETERMINISTIC_FALLBACK',
    });
    fallbackCounter += 1;
  }

  const priorityRank: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = {
    HIGH: 0,
    MEDIUM: 1,
    LOW: 2,
  };

  return linkedQuestions.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
}

function buildDeterministicQuestion(target: UnresolvedTarget): string {
  if (target.reasonType === 'CONFLICT') {
    return `Regarding ${target.label}: ${target.contextDetail} Which instruction should be treated as binding?`;
  }
  if (target.reasonType === 'MISSING') {
    return `Could you confirm your requirements for ${target.label}? (${target.contextDetail})`;
  }
  return `Regarding "${target.label}": ${target.contextDetail} Could you specify the exact expectations before development begins?`;
}
