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

const EXPLICIT_EXCLUSION_CLAUSE_REGEX =
  /\b(?:exclude|excluding|do\s+not\s+include|don't\s+include|no\s+longer\s+need|forget\s+(?:the\s+)?|without)\s+([^.;!\n]+)/gi;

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
  exclusions: TrackedItem[];
  missingInformation: MissingInformationItem[];
  conflicts: ConflictItem[];
  questions: ClarificationQuestion[];
}): FinalEditableBrief {
  const confirmedReqs = params.requirements.filter(isVerifiedConfirmed);
  const confirmedDeliverables = params.deliverables.filter(isVerifiedConfirmed);
  const confirmedConstraints = params.constraints.filter(isVerifiedConfirmed);
  const confirmedResponsibilities = params.responsibilities.filter(isVerifiedConfirmed);
  const confirmedExclusions = params.exclusions.filter(isVerifiedConfirmed);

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
  if (confirmedExclusions.length > 0) {
    confirmedSentences.push(
      `Explicit exclusions: ${confirmedExclusions.map((e) => e.statement).join('; ')}.`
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
    (c) => c.dimension.toUpperCase() === 'TIMELINE' || c.conflict_type === 'TIMELINE'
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
    (c) => c.dimension.toUpperCase() === 'BUDGET' || c.conflict_type === 'BUDGET'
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
    exclusions: confirmedExclusions.map(toConfirmedEntry),
    timeline,
    budget,
    client_responsibilities: clientResponsibilities,
    vendor_responsibilities: vendorResponsibilities,
    open_items_to_be_confirmed: openItems,
  };
}

type RawTrackedInput<T extends TrackedItem> = Omit<
  T,
  'evidence' | 'validation_state' | 'validation_notes'
> & {
  evidence: Array<{ quote: string }>;
};

/**
 * Verifies the 5 structural invariants required by the validation_audit gate.
 */
function verifyFiveInvariants(params: {
  allTracked: TrackedItem[];
  missingInformation: MissingInformationItem[];
  conflicts: ConflictItem[];
  questions: ClarificationQuestion[];
  finalBrief: FinalEditableBrief;
}): { passed: boolean; verifiedLabels: string[] } {
  const confirmedItems = params.allTracked.filter((i) => i.status === 'CONFIRMED');
  const confirmedIds = new Set(confirmedItems.map((i) => i.id));

  // Inv 1: Every CONFIRMED item has >= 1 verified verbatim quotation
  const inv1 = confirmedItems.every((i) =>
    i.evidence.some((e) => e.match_type !== 'UNVERIFIED')
  );

  // Inv 2: Every CONFIRMED item has validation_state === 'VERIFIED' (zero downgraded/vague items)
  const inv2 = confirmedItems.every((i) => i.validation_state === 'VERIFIED');

  // Inv 3: Zero CONFIRMED items are linked to an active conflict
  const conflictedIds = new Set(params.conflicts.flatMap((c) => c.related_item_ids));
  const inv3 = confirmedItems.every((i) => !conflictedIds.has(i.id));

  // Inv 4: Brief provenance lock — every confirmed brief entry traces back to a CONFIRMED item ID
  const inv4 = [
    ...params.finalBrief.confirmed_scope,
    ...params.finalBrief.deliverables,
    ...params.finalBrief.client_responsibilities,
    ...params.finalBrief.vendor_responsibilities,
  ].every((entry) => confirmedIds.has(entry.source_item_id));

  // Inv 5: Every UNCLEAR, MISSING, and CONFLICT item is covered by >= 1 clarification question
  const coveredIds = new Set(params.questions.flatMap((q) => q.linked_ids));
  const unresolvedIds = [
    ...params.allTracked.filter((i) => i.status === 'UNCLEAR').map((i) => i.id),
    ...params.missingInformation.map((m) => m.id),
    ...params.conflicts.map((c) => c.id),
  ];
  const inv5 = unresolvedIds.every((id) => coveredIds.has(id));

  const verifiedLabels: string[] = [];
  if (inv1) verifiedLabels.push('INV-1_CONFIRMED_HAVE_VERIFIED_EVIDENCE');
  if (inv2) verifiedLabels.push('INV-2_CONFIRMED_VERIFIED_STATE_ONLY');
  if (inv3) verifiedLabels.push('INV-3_NO_CONFLICTED_IN_CONFIRMED');
  if (inv4) verifiedLabels.push('INV-4_BRIEF_PROVENANCE_LOCK');
  if (inv5) verifiedLabels.push('INV-5_UNRESOLVED_LINKED_QUESTIONS');

  return {
    passed: inv1 && inv2 && inv3 && inv4 && inv5,
    verifiedLabels,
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

  const validateItemPipeline = <T extends TrackedItem>(
    rawItem: RawTrackedInput<T>
  ): T => {
    // V-01: Ground every quote against rawText
    const groundedEvidence = rawItem.evidence.map((ev) =>
      verifyQuotationGrounding(rawText, ev.quote, rawItem.id, registry)
    );

    let current = {
      ...rawItem,
      evidence: groundedEvidence,
      validation_state: 'VERIFIED' as const,
      validation_notes: [] as string[],
    } as unknown as T;

    // V-02: Enforce non-empty verified evidence invariant
    current = enforceEvidencePresenceInvariant(current, rejectedClaims, downgradedIds);

    // V-03: Block vague/subjective terminology from CONFIRMED
    current = applyVagueTermBlocker(current, rejectedClaims, downgradedIds);

    // V-04: Verify numeric, currency, entity, ownership, and retraction fidelity
    current = verifyNumericAndEntityFidelity(current, rawText, rejectedClaims, downgradedIds);

    // V-06: Conservative rule-based semantic entailment heuristic
    current = evaluateEvidenceEntailment(current, rejectedClaims, downgradedIds);

    return current;
  };

  const validatedRequirements: RequirementItem[] = rawExtraction.requirements.map((r) =>
    validateItemPipeline<RequirementItem>(r)
  );

  const validatedDeliverables: TrackedItem[] = rawExtraction.deliverables.map((d) =>
    validateItemPipeline<TrackedItem>(d)
  );

  const validatedConstraints: ConstraintItem[] = rawExtraction.constraints.map((c) =>
    validateItemPipeline<ConstraintItem>(c)
  );

  const validatedResponsibilities: ResponsibilityItem[] = rawExtraction.responsibilities.map(
    (resp) => validateItemPipeline<ResponsibilityItem>(resp)
  );

  // Ground explicit exclusions (from AI output + deterministic explicit exclusion detector)
  const rawExclusions = rawExtraction.exclusions ?? [];
  const groundedExclusions: TrackedItem[] = rawExclusions.map((ex) => {
    const groundedEvidence = ex.evidence.map((ev) =>
      verifyQuotationGrounding(rawText, ev.quote, ex.id, registry)
    );
    const hasVerified = groundedEvidence.some((e) => e.match_type !== 'UNVERIFIED');
    return {
      ...ex,
      status: hasVerified ? 'CONFIRMED' : 'UNCLEAR',
      evidence: groundedEvidence,
      validation_state: hasVerified ? 'VERIFIED' : 'DOWNGRADED',
      validation_notes: hasVerified
        ? ['V-01: Exclusion quote verified verbatim.']
        : ['V-02: Exclusion lacked verified verbatim quote.'],
    };
  });

  // Deterministic exclusion fallback detector (e.g., "Exclude blog features.", "do not include a blog")
  let autoExclCounter = 1;
  EXPLICIT_EXCLUSION_CLAUSE_REGEX.lastIndex = 0;
  let exclMatch: RegExpExecArray | null;
  while ((exclMatch = EXPLICIT_EXCLUSION_CLAUSE_REGEX.exec(rawText)) !== null) {
    const fullQuote = exclMatch[0].trim();
    const subject = (exclMatch[1] ?? '').trim();
    if (!subject) continue;
    const alreadyCovered = groundedExclusions.some((ex) =>
      ex.evidence.some(
        (e) =>
          e.quote.toLowerCase().includes(subject.toLowerCase()) ||
          subject.toLowerCase().includes(e.quote.toLowerCase())
      )
    );
    if (!alreadyCovered) {
      const id = `EXCL-AUTO-${String(autoExclCounter).padStart(2, '0')}`;
      const ev = verifyQuotationGrounding(rawText, fullQuote, id, registry);
      if (ev.match_type !== 'UNVERIFIED') {
        groundedExclusions.push({
          id,
          statement: `Exclude ${subject}`,
          status: 'CONFIRMED',
          evidence: [ev],
          ambiguity_reason: null,
          vague_terms_detected: [],
          validation_state: 'VERIFIED',
          validation_notes: ['Deterministic exclusion clause grounded verbatim.'],
        });
        autoExclCounter += 1;
      }
    }
  }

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
    exclusions: groundedExclusions,
    missingInformation: missingItems,
    conflicts: postConflict.conflicts,
    questions: linkedQuestions,
  });

  const allTracked: TrackedItem[] = [
    ...postConflict.requirements,
    ...postConflict.deliverables,
    ...postConflict.constraints,
    ...postConflict.responsibilities,
  ];
  const confirmedCount = allTracked.filter((i) => i.status === 'CONFIRMED').length;
  const unclearCount = allTracked.filter((i) => i.status === 'UNCLEAR').length;

  const invariantCheck = verifyFiveInvariants({
    allTracked,
    missingInformation: missingItems,
    conflicts: postConflict.conflicts,
    questions: linkedQuestions,
    finalBrief,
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
    exclusions: groundedExclusions,
    clarification_questions: linkedQuestions,
    final_editable_brief: finalBrief,
    validation_audit: {
      passed: invariantCheck.passed,
      downgraded_item_ids: Array.from(downgradedIds),
      rejected_claims: rejectedClaims,
      checks_executed: ['V-01', 'V-02', 'V-03', 'V-04', 'V-05', 'V-06', 'V-07', 'V-08'],
      confirmed_count: confirmedCount,
      unclear_count: unclearCount,
      missing_count: missingItems.length,
      conflict_count: postConflict.conflicts.length,
      invariants_verified: invariantCheck.verifiedLabels,
      entailment_mode: 'CONSERVATIVE_HEURISTIC',
    },
  };

  return BriefReadyAnalysisOutputSchema.parse(output);
}
