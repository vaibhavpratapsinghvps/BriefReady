import crypto from 'node:crypto';
import {
  BriefReadyAnalysisOutputSchema,
  type BriefReadyAnalysisOutput,
  type ClarificationQuestion,
  type ConflictItem,
  type ConfirmedScopeEntry,
  type ConstraintItem,
  type FinalEditableBrief,
  type MissingInformationItem,
  type OpenItemTbc,
  type RawGeminiExtraction,
  type RejectedClaim,
  type RequirementItem,
  type ResponsibilityItem,
  type TrackedItem,
} from '@briefready/shared';
import {
  applyConflictContaminationGuard,
  applyVagueTermBlocker,
  enforceEvidencePresenceInvariant,
  evaluateEvidenceEntailment,
  verifyNumericAndEntityFidelity,
  verifyQuotationGrounding,
  type SpanRegistry,
} from './validationEngine.js';
import { recalculateAndLinkQuestions } from './questionLinker.js';

const DEFAULT_MISSING_RUBRIC: Array<{
  dimension: string;
  keywords: RegExp;
  whyItMatters: string;
}> = [
  {
    dimension: 'Delivery Timeline & Milestones',
    keywords: /\b(?:deadline|by\s+[a-z]+\s+\d+|weeks?|months?|days?|launch|timeline|schedule|q[1-4])\b/i,
    whyItMatters: 'No concrete target completion date or delivery milestone is confirmed.',
  },
  {
    dimension: 'Budget & Commercial Terms',
    keywords: /(?:\$|₹|€|£|\bbudget\b|\binr\b|\busd\b|\bcost\b|\bprice\b|\bfee\b)/i,
    whyItMatters: 'No confirmed budget cap or payment structure is specified.',
  },
  {
    dimension: 'Explicit Deliverables',
    keywords: /\b(?:deliverable|website|web\s*app|mobile\s*app|dashboard|portal|landing\s*page|store|api|design|deployment)\b/i,
    whyItMatters: 'Specific output artifacts to be handed over have not been explicitly defined.',
  },
  {
    dimension: 'Content, Assets & Responsibility Split',
    keywords: /\b(?:provide|supply|content|copy|photos?|images?|assets?|hosting|domain|credentials|responsible|handles)\b/i,
    whyItMatters: 'Ownership of content, media assets, accounts, and deployment tasks is not assigned.',
  },
  {
    dimension: 'Completion & Acceptance Criteria',
    keywords: /\b(?:acceptance|testing|qa|sign[-\s]?off|criteria|complete|done|warranty|support|maintenance)\b/i,
    whyItMatters: 'Conditions that determine successful project completion and post-launch support are unstated.',
  },
];

function isVerifiedConfirmed(item: TrackedItem): boolean {
  return (
    item.status === 'CONFIRMED' &&
    item.validation_state === 'VERIFIED' &&
    item.evidence.some((e) => e.match_type !== 'UNVERIFIED')
  );
}

function toConfirmedEntry(item: TrackedItem): ConfirmedScopeEntry {
  return {
    text: item.statement,
    source_item_id: item.id,
    evidence_quotes: item.evidence
      .filter((e) => e.match_type !== 'UNVERIFIED')
      .map((e) => e.quote),
  };
}

/**
 * V-07: Brief Provenance Lock
 * Deterministically assembles `final_editable_brief` strictly from verified CONFIRMED items.
 * Never trusts Gemini's freeform `project_overview.summary`.
 */
export function assembleDeterministicBrief(params: {
  rawTitle: string;
  requirements: RequirementItem[];
  deliverables: TrackedItem[];
  constraints: ConstraintItem[];
  responsibilities: ResponsibilityItem[];
  missingInformation: MissingInformationItem[];
  conflicts: ConflictItem[];
  questions: ClarificationQuestion[];
}): FinalEditableBrief {
  const confirmedReqs = params.requirements.filter(isVerifiedConfirmed);
  const confirmedDeliverables = params.deliverables.filter(isVerifiedConfirmed);
  const confirmedConstraints = params.constraints.filter(isVerifiedConfirmed);
  const confirmedResponsibilities = params.responsibilities.filter(isVerifiedConfirmed);

  // Deterministic overview assembled strictly from validated CONFIRMED statements
  const confirmedSentences: string[] = [];
  if (confirmedDeliverables.length > 0) {
    confirmedSentences.push(
      `Confirmed deliverables: ${confirmedDeliverables.map((d) => d.statement).join('; ')}.`
    );
  }
  if (confirmedReqs.length > 0) {
    confirmedSentences.push(
      `Confirmed requirements (${confirmedReqs.length}): ${confirmedReqs
        .map((r) => r.statement)
        .join('; ')}.`
    );
  }

  const unresolvedCount =
    params.requirements.filter((r) => r.status === 'UNCLEAR').length +
    params.deliverables.filter((d) => d.status === 'UNCLEAR').length +
    params.constraints.filter((c) => c.status === 'UNCLEAR').length +
    params.responsibilities.filter((r) => r.status === 'UNCLEAR').length +
    params.missingInformation.length +
    params.conflicts.length;

  const overview =
    confirmedSentences.length > 0
      ? `${confirmedSentences.join(' ')}${
          unresolvedCount > 0
            ? ` (${unresolvedCount} unresolved item(s) remain TO BE CONFIRMED before development begins.)`
            : ''
        }`
      : 'TO BE CONFIRMED — No concrete scope or requirements were verified from the client request yet.';

  // Timeline projection
  const hasTimelineConflict = params.conflicts.some(
    (c) => c.dimension.toUpperCase() === 'TIMELINE'
  );
  const confirmedTimelines = confirmedConstraints.filter(
    (c) => c.constraint_type === 'TIMELINE'
  );
  const timeline =
    !hasTimelineConflict && confirmedTimelines.length > 0
      ? confirmedTimelines.map((t) => `${t.statement} [${t.id}]`).join('; ')
      : 'TO BE CONFIRMED';

  // Budget projection
  const hasBudgetConflict = params.conflicts.some(
    (c) => c.dimension.toUpperCase() === 'BUDGET'
  );
  const confirmedBudgets = confirmedConstraints.filter((c) => c.constraint_type === 'BUDGET');
  const budget =
    !hasBudgetConflict && confirmedBudgets.length > 0
      ? confirmedBudgets.map((b) => `${b.statement} [${b.id}]`).join('; ')
      : 'TO BE CONFIRMED';

  const clientResponsibilities = confirmedResponsibilities
    .filter((r) => r.owner === 'CLIENT' || r.owner === 'SHARED')
    .map(toConfirmedEntry);

  const vendorResponsibilities = confirmedResponsibilities
    .filter((r) => r.owner === 'VENDOR' || r.owner === 'SHARED')
    .map(toConfirmedEntry);

  const findBlockingQuestionIds = (targetId: string): string[] =>
    params.questions.filter((q) => q.linked_ids.includes(targetId)).map((q) => q.id);

  const openItems: OpenItemTbc[] = [];

  for (const conflict of params.conflicts) {
    openItems.push({
      topic: `Conflict (${conflict.dimension}): ${conflict.description}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(conflict.id),
      source_id: conflict.id,
    });
  }

  for (const req of params.requirements.filter((r) => r.status === 'UNCLEAR')) {
    openItems.push({
      topic: `Unclear requirement: ${req.statement}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(req.id),
      source_id: req.id,
    });
  }

  for (const del of params.deliverables.filter((d) => d.status === 'UNCLEAR')) {
    openItems.push({
      topic: `Unclear deliverable: ${del.statement}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(del.id),
      source_id: del.id,
    });
  }

  for (const con of params.constraints.filter((c) => c.status === 'UNCLEAR')) {
    openItems.push({
      topic: `Unclear ${con.constraint_type.toLowerCase()} constraint: ${con.statement}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(con.id),
      source_id: con.id,
    });
  }

  for (const resp of params.responsibilities.filter((r) => r.status === 'UNCLEAR')) {
    openItems.push({
      topic: `Unassigned/unclear responsibility: ${resp.statement}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(resp.id),
      source_id: resp.id,
    });
  }

  for (const miss of params.missingInformation) {
    openItems.push({
      topic: `Missing: ${miss.dimension}`,
      status_label: 'TO BE CONFIRMED',
      blocking_question_ids: findBlockingQuestionIds(miss.id),
      source_id: miss.id,
    });
  }

  const safeTitle =
    params.rawTitle && params.rawTitle.trim().length > 0
      ? params.rawTitle.trim()
      : 'Project Brief (Draft — Subject to Human Review)';

  return {
    title: safeTitle,
    overview,
    confirmed_scope: confirmedReqs.map(toConfirmedEntry),
    deliverables: confirmedDeliverables.map(toConfirmedEntry),
    timeline,
    budget,
    client_responsibilities: clientResponsibilities,
    vendor_responsibilities: vendorResponsibilities,
    open_items_to_be_confirmed: openItems,
  };
}

/**
 * Executes the complete V-01 through V-08 validation & assembly pipeline on raw Gemini extraction.
 */
export function validateAndAssembleAnalysis(
  rawText: string,
  rawExtraction: RawGeminiExtraction,
  receivedAtIso: string = new Date().toISOString()
): BriefReadyAnalysisOutput {
  const registry: SpanRegistry = { claimedRanges: [] };
  const rejectedClaims: RejectedClaim[] = [];
  const downgradedIds = new Set<string>();

  const validateItemPipeline = <T extends TrackedItem>(item: T): T => {
    // V-01: Ground every quote against rawText
    const groundedEvidence = item.evidence.map((ev) =>
      verifyQuotationGrounding(rawText, ev.quote, item.id, registry)
    );

    let current: T = {
      ...item,
      evidence: groundedEvidence,
      validation_state: 'VERIFIED',
      validation_notes: [],
    };

    // V-02: Enforce non-empty verified evidence invariant
    current = enforceEvidencePresenceInvariant(current, rejectedClaims, downgradedIds) as T;

    // V-03: Block vague/subjective terminology from CONFIRMED
    current = applyVagueTermBlocker(current, rejectedClaims, downgradedIds);

    // V-04: Verify numeric, currency, entity, ownership, and retraction fidelity
    current = verifyNumericAndEntityFidelity(current, rawText, rejectedClaims, downgradedIds);

    // V-06: Conservative semantic entailment check (separate from deterministic checks)
    current = evaluateEvidenceEntailment(current, rejectedClaims, downgradedIds);

    return current;
  };

  const validatedRequirements: RequirementItem[] = rawExtraction.requirements.map((r) =>
    validateItemPipeline({
      ...r,
      validation_state: 'VERIFIED',
      validation_notes: [],
    })
  );

  const validatedDeliverables: TrackedItem[] = rawExtraction.deliverables.map((d) =>
    validateItemPipeline({
      ...d,
      validation_state: 'VERIFIED',
      validation_notes: [],
    })
  );

  const validatedConstraints: ConstraintItem[] = rawExtraction.constraints.map((c) =>
    validateItemPipeline({
      ...c,
      validation_state: 'VERIFIED',
      validation_notes: [],
    })
  );

  const validatedResponsibilities: ResponsibilityItem[] = rawExtraction.responsibilities.map(
    (resp) =>
      validateItemPipeline({
        ...resp,
        validation_state: 'VERIFIED',
        validation_notes: [],
      })
  );

  // V-05: Conflict contamination guard
  const postConflict = applyConflictContaminationGuard(
    rawText,
    rawExtraction,
    validatedRequirements,
    validatedDeliverables,
    validatedConstraints,
    validatedResponsibilities,
    registry,
    rejectedClaims,
    downgradedIds
  );

  // Ensure critical omitted scoping dimensions are represented in missing_information
  const missingItems: MissingInformationItem[] = rawExtraction.missing_information.map((m) => ({
    ...m,
    status: 'MISSING',
    evidence: null,
  }));

  let autoMissCounter = 1;
  for (const rubric of DEFAULT_MISSING_RUBRIC) {
    const alreadyListed = missingItems.some((m) =>
      m.dimension.toLowerCase().includes(rubric.dimension.split(' ')[0]!.toLowerCase())
    );
    const mentionedInText = rubric.keywords.test(rawText);
    if (!alreadyListed && !mentionedInText) {
      missingItems.push({
        id: `MISS-AUTO-${String(autoMissCounter).padStart(2, '0')}`,
        dimension: rubric.dimension,
        status: 'MISSING',
        why_it_matters: rubric.whyItMatters,
        evidence: null,
      });
      autoMissCounter += 1;
    }
  }

  // V-08: Recalculate unresolved gaps and repair/generate linked clarification questions
  const linkedQuestions = recalculateAndLinkQuestions({
    existingQuestions: rawExtraction.clarification_questions,
    requirements: postConflict.requirements,
    deliverables: postConflict.deliverables,
    constraints: postConflict.constraints,
    responsibilities: postConflict.responsibilities,
    missingInformation: missingItems,
    conflicts: postConflict.conflicts,
  });

  // Ground overview evidence quotes (never trusting raw summary prose for the final brief)
  const overviewEvidence = rawExtraction.project_overview.evidence
    .map((ev) => verifyQuotationGrounding(rawText, ev.quote, 'OVERVIEW', registry))
    .filter((ev) => ev.match_type !== 'UNVERIFIED');

  // V-07: Deterministic final brief assembly
  const finalBrief = assembleDeterministicBrief({
    rawTitle: rawExtraction.project_overview.project_title,
    requirements: postConflict.requirements,
    deliverables: postConflict.deliverables,
    constraints: postConflict.constraints,
    responsibilities: postConflict.responsibilities,
    missingInformation: missingItems,
    conflicts: postConflict.conflicts,
    questions: linkedQuestions,
  });

  const sourceHash = `sha256:${crypto.createHash('sha256').update(rawText).digest('hex')}`;

  const output: BriefReadyAnalysisOutput = {
    schema_version: '1.0.0',
    source_metadata: {
      source_hash: sourceHash,
      received_at: receivedAtIso,
      character_count: rawText.length,
    },
    project_overview: {
      project_title: finalBrief.title,
      summary: finalBrief.overview,
      project_type: rawExtraction.project_overview.project_type || 'TO BE CONFIRMED',
      domain: rawExtraction.project_overview.domain || 'TO BE CONFIRMED',
      status: overviewEvidence.length > 0 ? 'CONFIRMED' : 'UNCLEAR',
      evidence: overviewEvidence,
    },
    requirements: postConflict.requirements,
    missing_information: missingItems,
    deliverables: postConflict.deliverables,
    constraints: postConflict.constraints,
    responsibilities: postConflict.responsibilities,
    conflicts: postConflict.conflicts,
    clarification_questions: linkedQuestions,
    final_editable_brief: finalBrief,
    validation_audit: {
      passed: true,
      downgraded_item_ids: Array.from(downgradedIds),
      rejected_claims: rejectedClaims,
      checks_executed: ['V-01', 'V-02', 'V-03', 'V-04', 'V-05', 'V-06', 'V-07', 'V-08'],
    },
  };

  return BriefReadyAnalysisOutputSchema.parse(output);
}
