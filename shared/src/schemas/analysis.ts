import { z } from 'zod';

export const StatusEnum = z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']);
export type ItemStatus = z.infer<typeof StatusEnum>;

export const ResolvedItemStatusEnum = z.enum(['CONFIRMED', 'UNCLEAR']);
export type ResolvedItemStatus = z.infer<typeof ResolvedItemStatusEnum>;

export const MatchTypeEnum = z.enum([
  'EXACT',
  'NORMALIZED_WHITESPACE',
  'AMBIGUOUS_DUPLICATE',
  'UNVERIFIED',
]);
export type MatchType = z.infer<typeof MatchTypeEnum>;

export const EvidenceQuoteSchema = z.object({
  quote: z.string().min(1),
  start_char: z.number().int().nonnegative().nullable(),
  end_char: z.number().int().positive().nullable(),
  match_type: MatchTypeEnum,
  occurrence_index: z.number().int().nonnegative().optional(),
  occurrence_count: z.number().int().nonnegative().optional(),
});
export type EvidenceQuote = z.infer<typeof EvidenceQuoteSchema>;

export const ValidationStateEnum = z.enum(['VERIFIED', 'DOWNGRADED', 'REJECTED']);
export type ValidationState = z.infer<typeof ValidationStateEnum>;

export const TrackedItemSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  status: ResolvedItemStatusEnum,
  evidence: z.array(EvidenceQuoteSchema),
  ambiguity_reason: z.string().nullable(),
  vague_terms_detected: z.array(z.string()),
  validation_state: ValidationStateEnum.default('VERIFIED'),
  validation_notes: z.array(z.string()).default([]),
});
export type TrackedItem = z.infer<typeof TrackedItemSchema>;

export const RequirementCategoryEnum = z.enum([
  'FUNCTIONAL',
  'NON_FUNCTIONAL',
  'DESIGN',
  'INTEGRATION',
  'CONTENT',
]);

export const RequirementItemSchema = TrackedItemSchema.extend({
  category: RequirementCategoryEnum,
});
export type RequirementItem = z.infer<typeof RequirementItemSchema>;

export const ConstraintTypeEnum = z.enum([
  'BUDGET',
  'TIMELINE',
  'TECHNICAL',
  'LEGAL_COMPLIANCE',
  'OTHER',
]);

export const ConstraintItemSchema = TrackedItemSchema.extend({
  constraint_type: ConstraintTypeEnum,
  is_tentative_range: z.boolean().optional(),
});
export type ConstraintItem = z.infer<typeof ConstraintItemSchema>;

export const ResponsibilityOwnerEnum = z.enum([
  'CLIENT',
  'VENDOR',
  'SHARED',
  'UNASSIGNED',
]);

export const ResponsibilityItemSchema = TrackedItemSchema.extend({
  owner: ResponsibilityOwnerEnum,
});
export type ResponsibilityItem = z.infer<typeof ResponsibilityItemSchema>;

export const MissingInformationSchema = z.object({
  id: z.string().min(1),
  dimension: z.string().min(1),
  status: z.literal('MISSING'),
  why_it_matters: z.string().min(1),
  evidence: z.null(),
});
export type MissingInformationItem = z.infer<typeof MissingInformationSchema>;

export const ConflictTypeEnum = z.enum(['TIMELINE', 'BUDGET', 'SCOPE', 'OTHER']);
export type ConflictType = z.infer<typeof ConflictTypeEnum>;

export const ConflictItemSchema = z.object({
  id: z.string().min(1),
  dimension: z.string().min(1),
  conflict_type: ConflictTypeEnum.optional(),
  resolution_status: z.literal('UNRESOLVED').default('UNRESOLVED'),
  description: z.string().min(1),
  conflicting_evidence: z.array(EvidenceQuoteSchema).min(2),
  related_item_ids: z.array(z.string()),
});
export type ConflictItem = z.infer<typeof ConflictItemSchema>;

export const QuestionPriorityEnum = z.enum(['HIGH', 'MEDIUM', 'LOW']);
export const QuestionReasonEnum = z.enum(['UNCLEAR', 'MISSING', 'CONFLICT']);

export const ClarificationQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  priority: QuestionPriorityEnum,
  linked_ids: z.array(z.string()).min(1),
  reason_type: QuestionReasonEnum,
  generated_by: z.enum(['AI', 'DETERMINISTIC_FALLBACK']).default('AI'),
});
export type ClarificationQuestion = z.infer<typeof ClarificationQuestionSchema>;

export const ConfirmedScopeEntrySchema = z.object({
  text: z.string().min(1),
  source_item_id: z.string().min(1),
  evidence_quotes: z.array(z.string()).min(1),
});
export type ConfirmedScopeEntry = z.infer<typeof ConfirmedScopeEntrySchema>;

export const OpenItemTbcSchema = z.object({
  topic: z.string().min(1),
  status_label: z.literal('TO BE CONFIRMED'),
  blocking_question_ids: z.array(z.string()),
  source_id: z.string().min(1),
});
export type OpenItemTbc = z.infer<typeof OpenItemTbcSchema>;

export const FinalEditableBriefSchema = z.object({
  title: z.string().min(1),
  overview: z.string().min(1),
  confirmed_scope: z.array(ConfirmedScopeEntrySchema),
  deliverables: z.array(ConfirmedScopeEntrySchema),
  exclusions: z.array(ConfirmedScopeEntrySchema).default([]),
  timeline: z.string().min(1),
  budget: z.string().min(1),
  client_responsibilities: z.array(ConfirmedScopeEntrySchema),
  vendor_responsibilities: z.array(ConfirmedScopeEntrySchema),
  open_items_to_be_confirmed: z.array(OpenItemTbcSchema),
});
export type FinalEditableBrief = z.infer<typeof FinalEditableBriefSchema>;

export const RejectedClaimSchema = z.object({
  item_id: z.string().min(1),
  rule_code: z.string().min(1),
  reason: z.string().min(1),
});
export type RejectedClaim = z.infer<typeof RejectedClaimSchema>;

export const ValidationAuditSchema = z.object({
  passed: z.boolean(),
  downgraded_item_ids: z.array(z.string()),
  rejected_claims: z.array(RejectedClaimSchema),
  checks_executed: z.array(z.string()),
  confirmed_count: z.number().int().nonnegative().default(0),
  unclear_count: z.number().int().nonnegative().default(0),
  missing_count: z.number().int().nonnegative().default(0),
  conflict_count: z.number().int().nonnegative().default(0),
  invariants_verified: z.array(z.string()).default([]),
  entailment_mode: z.literal('CONSERVATIVE_HEURISTIC').default('CONSERVATIVE_HEURISTIC'),
});
export type ValidationAudit = z.infer<typeof ValidationAuditSchema>;

export const ProjectOverviewSchema = z.object({
  project_title: z.string().min(1),
  summary: z.string().min(1),
  project_type: z.string().min(1),
  domain: z.string().min(1),
  status: StatusEnum,
  evidence: z.array(EvidenceQuoteSchema),
});
export type ProjectOverview = z.infer<typeof ProjectOverviewSchema>;

export const BriefReadyAnalysisOutputSchema = z.object({
  schema_version: z.literal('1.0.0'),
  source_metadata: z.object({
    source_hash: z.string().min(1),
    received_at: z.string().min(1),
    character_count: z.number().int().positive(),
  }),
  project_overview: ProjectOverviewSchema,
  requirements: z.array(RequirementItemSchema),
  missing_information: z.array(MissingInformationSchema),
  deliverables: z.array(TrackedItemSchema),
  constraints: z.array(ConstraintItemSchema),
  responsibilities: z.array(ResponsibilityItemSchema),
  conflicts: z.array(ConflictItemSchema),
  exclusions: z.array(TrackedItemSchema).default([]),
  clarification_questions: z.array(ClarificationQuestionSchema),
  final_editable_brief: FinalEditableBriefSchema,
  validation_audit: ValidationAuditSchema,
});
export type BriefReadyAnalysisOutput = z.infer<typeof BriefReadyAnalysisOutputSchema>;

/**
 * Raw extraction payload returned by Gemini before deterministic V-01..V-08 validation
 * and deterministic brief assembly.
 */
export const RawGeminiExtractionSchema = z.object({
  project_overview: z.object({
    project_title: z.string().default('Untitled Project Request'),
    summary: z.string().default(''),
    project_type: z.string().default('TO BE CONFIRMED'),
    domain: z.string().default('TO BE CONFIRMED'),
    status: StatusEnum.default('UNCLEAR'),
    evidence: z
      .array(
        z.object({
          quote: z.string(),
        })
      )
      .default([]),
  }),
  requirements: z
    .array(
      z.object({
        id: z.string().min(1),
        category: RequirementCategoryEnum.default('FUNCTIONAL'),
        statement: z.string().min(1),
        status: ResolvedItemStatusEnum,
        evidence: z.array(z.object({ quote: z.string() })).default([]),
        ambiguity_reason: z.string().nullable().default(null),
        vague_terms_detected: z.array(z.string()).default([]),
      })
    )
    .default([]),
  missing_information: z
    .array(
      z.object({
        id: z.string().min(1),
        dimension: z.string().min(1),
        status: z.literal('MISSING').default('MISSING'),
        why_it_matters: z.string().min(1),
        evidence: z.null().default(null),
      })
    )
    .default([]),
  deliverables: z
    .array(
      z.object({
        id: z.string().min(1),
        statement: z.string().min(1),
        status: ResolvedItemStatusEnum,
        evidence: z.array(z.object({ quote: z.string() })).default([]),
        ambiguity_reason: z.string().nullable().default(null),
        vague_terms_detected: z.array(z.string()).default([]),
      })
    )
    .default([]),
  constraints: z
    .array(
      z.object({
        id: z.string().min(1),
        constraint_type: ConstraintTypeEnum.default('OTHER'),
        statement: z.string().min(1),
        status: ResolvedItemStatusEnum,
        evidence: z.array(z.object({ quote: z.string() })).default([]),
        ambiguity_reason: z.string().nullable().default(null),
        vague_terms_detected: z.array(z.string()).default([]),
        is_tentative_range: z.boolean().optional(),
      })
    )
    .default([]),
  responsibilities: z
    .array(
      z.object({
        id: z.string().min(1),
        owner: ResponsibilityOwnerEnum.default('UNASSIGNED'),
        statement: z.string().min(1),
        status: ResolvedItemStatusEnum,
        evidence: z.array(z.object({ quote: z.string() })).default([]),
        ambiguity_reason: z.string().nullable().default(null),
        vague_terms_detected: z.array(z.string()).default([]),
      })
    )
    .default([]),
  conflicts: z
    .array(
      z.object({
        id: z.string().min(1),
        dimension: z.string().min(1),
        conflict_type: ConflictTypeEnum.optional(),
        description: z.string().min(1),
        conflicting_evidence: z.array(z.object({ quote: z.string() })).min(2),
        related_item_ids: z.array(z.string()).default([]),
      })
    )
    .default([]),
  exclusions: z
    .array(
      z.object({
        id: z.string().min(1),
        statement: z.string().min(1),
        status: ResolvedItemStatusEnum.default('CONFIRMED'),
        evidence: z.array(z.object({ quote: z.string() })).default([]),
        ambiguity_reason: z.string().nullable().default(null),
        vague_terms_detected: z.array(z.string()).default([]),
      })
    )
    .default([]),
  clarification_questions: z
    .array(
      z.object({
        id: z.string().min(1),
        question: z.string().min(1),
        priority: QuestionPriorityEnum.default('MEDIUM'),
        linked_ids: z.array(z.string()).default([]),
        reason_type: QuestionReasonEnum.default('UNCLEAR'),
      })
    )
    .default([]),
});
export type RawGeminiExtraction = z.infer<typeof RawGeminiExtractionSchema>;

export const DEFAULT_MAX_REQUEST_CHARS = 15000;

export function createAnalyzeRequestPayloadSchema(
  maxRequestChars: number = DEFAULT_MAX_REQUEST_CHARS
) {
  const effectiveLimit =
    Number.isSafeInteger(maxRequestChars) && maxRequestChars > 0
      ? maxRequestChars
      : DEFAULT_MAX_REQUEST_CHARS;

  return z.object({
    clientRequest: z
      .string({ required_error: 'Client project request is required.' })
      .transform((val) => val)
      .refine((val) => val.trim().length > 0, {
        message: 'Please enter a non-empty client project request before analyzing.',
      })
      .refine((val) => val.trim().length >= 10, {
        message: 'Please provide at least 10 non-whitespace characters describing the request.',
      })
      .refine((val) => val.length <= effectiveLimit, {
        message: `Client request exceeds maximum allowed length of ${effectiveLimit.toLocaleString('en-US')} characters.`,
      }),
  });
}

export const AnalyzeRequestPayloadSchema = createAnalyzeRequestPayloadSchema(
  DEFAULT_MAX_REQUEST_CHARS
);
export type AnalyzeRequestPayload = z.infer<typeof AnalyzeRequestPayloadSchema>;
