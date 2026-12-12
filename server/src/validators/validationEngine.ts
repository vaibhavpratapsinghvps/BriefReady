import type {
  ConstraintItem,
  EvidenceQuote,
  RawGeminiExtraction,
  RejectedClaim,
  RequirementItem,
  ResponsibilityItem,
  TrackedItem,
} from '@briefready/shared';

export interface SpanRegistry {
  claimedRanges: Array<{ start: number; end: number; itemId: string }>;
}

const VAGUE_TERM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'modern', regex: /\bmodern(?:ize|ized|ising|izing)?\b/i },
  { label: 'fast', regex: /\bfast(?:er|est)?\b/i },
  { label: 'advanced', regex: /\badvanced\b/i },
  { label: 'smart', regex: /\bsmart(?:er|est)?\b/i },
  { label: 'professional', regex: /\bprofessional(?:ly)?\b/i },
  { label: 'user-friendly', regex: /\buser[-\s]?friendly\b/i },
  { label: 'intelligent', regex: /\bintelligent(?:ly)?\b/i },
  { label: 'powerful', regex: /\bpowerful\b/i },
  { label: 'ASAP', regex: /\basap\b|\bas soon as possible\b/i },
  { label: 'soon', regex: /\bsoon\b|\bsometime\b/i },
  { label: 'simple', regex: /\bsimpl(?:e|er|est|y)\b/i },
  { label: 'clean', regex: /\bclean(?:er|est|ly)?\b/i },
  { label: 'sleek', regex: /\bsleek\b/i },
  { label: 'minimalist', regex: /\bminimalist\b/i },
  { label: 'seamless', regex: /\bseamless(?:ly)?\b/i },
  { label: 'intuitive', regex: /\bintuitive(?:ly)?\b/i },
  { label: 'scalable', regex: /\bscalab(?:le|ility)\b/i },
  { label: 'robust', regex: /\brobust\b/i },
  { label: 'high-quality', regex: /\bhigh[-\s]?quality\b/i },
  { label: 'next-gen', regex: /\bnext[-\s]?gen(?:eration)?\b/i },
  { label: 'cutting-edge', regex: /\bcutting[-\s]?edge\b/i },
];

const MEASURABLE_CRITERIA_REGEX =
  /(\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds|minutes|hours|days|weeks|months|pages|users|%|kb|mb|gb)\b|\bwcag\s*2\.[01]\b|\biso\s*\d+\b)/i;

const RETRACTION_PREFIX_REGEX =
  /(?:forget\s+(?:the\s+)?|don'?t\s+include\s+(?:a\s+|the\s+)?|do\s+not\s+include\s+(?:a\s+|the\s+)?|cancel\s+(?:the\s+)?|remove\s+(?:the\s+)?|scratch\s+(?:the\s+)?|actually\s+no\s+)/i;

const CURRENCY_GROUPS: Array<{ canonical: string; tokens: RegExp }> = [
  { canonical: 'INR', tokens: /(?:₹|\binr\b|\brupees?\b)/i },
  { canonical: 'USD', tokens: /(?:\$|\busd\b|\bdollars?\b)/i },
  { canonical: 'EUR', tokens: /(?:€|\beur\b|\beuros?\b)/i },
  { canonical: 'GBP', tokens: /(?:£|\bgbp\b|\bpounds?\b)/i },
];

const TECH_ENTITIES = [
  'react',
  'next.js',
  'nextjs',
  'vue',
  'angular',
  'node.js',
  'nodejs',
  'express',
  'postgresql',
  'postgres',
  'mysql',
  'mongodb',
  'firebase',
  'supabase',
  'aws',
  'ec2',
  'vercel',
  'shopify',
  'webflow',
  'wordpress',
  'woocommerce',
  'stripe',
  'razorpay',
  'paypal',
  'salesforce',
  'hubspot',
  'oauth',
  'saml',
  'sso',
  'graphql',
  'rest',
  'tailwind',
  'typescript',
  'python',
  'django',
  'flutter',
  'ios',
  'android',
];

const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'to',
  'for',
  'of',
  'in',
  'on',
  'with',
  'by',
  'is',
  'are',
  'be',
  'must',
  'should',
  'will',
  'can',
  'via',
  'from',
  'that',
  'this',
  'it',
  'our',
  'your',
  'we',
  'users',
  'user',
  'system',
  'application',
  'website',
  'app',
  'page',
  'pages',
  'feature',
  'features',
  'support',
  'able',
]);

/**
 * Finds all exact non-overlapping occurrences of `needle` inside `haystack`.
 */
function findAllOccurrences(haystack: string, needle: string): number[] {
  const positions: number[] = [];
  if (!needle) return positions;
  let fromIndex = 0;
  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) break;
    positions.push(idx);
    fromIndex = idx + Math.max(1, needle.length);
  }
  return positions;
}

/**
 * V-01: Verbatim Quotation Grounding
 * Rejects invented, paraphrased, or ellipsis-spliced quotes and assigns exact source spans.
 */
export function verifyQuotationGrounding(
  rawText: string,
  quoteText: string,
  itemId: string,
  registry: SpanRegistry
): EvidenceQuote {
  const cleaned = quoteText.trim();
  if (!cleaned || cleaned.includes('...') || cleaned.includes('…')) {
    return {
      quote: quoteText,
      start_char: null,
      end_char: null,
      match_type: 'UNVERIFIED',
    };
  }

  const exactPositions = findAllOccurrences(rawText, cleaned);
  if (exactPositions.length > 0) {
    // Prefer an occurrence that has not yet been claimed by another item
    let chosenIdx = exactPositions.findIndex(
      (pos) =>
        !registry.claimedRanges.some(
          (r) => r.start === pos && r.end === pos + cleaned.length && r.itemId !== itemId
        )
    );
    const hasUnclaimed = chosenIdx !== -1;
    if (!hasUnclaimed) {
      chosenIdx = 0;
    }

    const startChar = exactPositions[chosenIdx]!;
    const endChar = startChar + cleaned.length;
    registry.claimedRanges.push({ start: startChar, end: endChar, itemId });

    return {
      quote: cleaned,
      start_char: startChar,
      end_char: endChar,
      match_type:
        exactPositions.length > 1 && !hasUnclaimed ? 'AMBIGUOUS_DUPLICATE' : 'EXACT',
      occurrence_index: chosenIdx,
      occurrence_count: exactPositions.length,
    };
  }

  // Normalized whitespace fallback (collapses internal runs of whitespace to single spaces)
  const normQuote = cleaned.replace(/\s+/g, ' ');
  const tokens = normQuote.split(' ').map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length > 0) {
    const flexPattern = new RegExp(tokens.join('\\s+'));
    const match = flexPattern.exec(rawText);
    if (match && match[0]) {
      const startChar = match.index;
      const endChar = startChar + match[0].length;
      registry.claimedRanges.push({ start: startChar, end: endChar, itemId });
      return {
        quote: match[0],
        start_char: startChar,
        end_char: endChar,
        match_type: 'NORMALIZED_WHITESPACE',
        occurrence_index: 0,
        occurrence_count: 1,
      };
    }
  }

  return {
    quote: quoteText,
    start_char: null,
    end_char: null,
    match_type: 'UNVERIFIED',
  };
}

/**
 * V-02: Evidence Presence Invariant
 * Never allows an empty evidence array or zero verified quotes to pass for CONFIRMED items.
 */
export function enforceEvidencePresenceInvariant(
  item: TrackedItem,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): TrackedItem {
  const hasArray = Array.isArray(item.evidence) && item.evidence.length > 0;
  const verifiedQuotes = hasArray
    ? item.evidence.filter((e) => e.match_type !== 'UNVERIFIED')
    : [];

  if (!hasArray || verifiedQuotes.length === 0) {
    if (item.status === 'CONFIRMED') {
      downgradedIds.add(item.id);
      rejectedClaims.push({
        item_id: item.id,
        rule_code: 'V-02',
        reason:
          'CONFIRMED item lacked at least one verbatim verified quotation in the original client input.',
      });
      return {
        ...item,
        status: 'UNCLEAR',
        validation_state: 'DOWNGRADED',
        ambiguity_reason:
          item.ambiguity_reason ||
          'No verbatim supporting quotation was verified in the original request.',
        validation_notes: [
          ...item.validation_notes,
          'V-02: Downgraded from CONFIRMED due to missing or unverified quotation evidence.',
        ],
      };
    }

    return {
      ...item,
      validation_state: hasArray ? 'REJECTED' : item.validation_state,
      validation_notes: [
        ...item.validation_notes,
        'V-02: No verified verbatim quotation attached.',
      ],
    };
  }

  return item;
}

/**
 * V-03: Vague-Term Blocker
 * Prevents subjective adjectives ("modern", "smart", "ASAP", etc.) from passing as CONFIRMED specs.
 */
export function applyVagueTermBlocker<T extends TrackedItem>(
  item: T,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): T {
  const combinedText = `${item.statement} ${item.evidence.map((e) => e.quote).join(' ')}`;
  const detected = new Set<string>(item.vague_terms_detected);

  for (const entry of VAGUE_TERM_PATTERNS) {
    if (entry.regex.test(combinedText)) {
      detected.add(entry.label);
    }
  }

  const vagueList = Array.from(detected);
  const hasMeasurableOverride = MEASURABLE_CRITERIA_REGEX.test(
    item.evidence.map((e) => e.quote).join(' ')
  );

  if (vagueList.length > 0 && !hasMeasurableOverride) {
    if (item.status === 'CONFIRMED') {
      downgradedIds.add(item.id);
      rejectedClaims.push({
        item_id: item.id,
        rule_code: 'V-03',
        reason: `Subjective/vague terminology detected (${vagueList.join(', ')}) without measurable acceptance criteria.`,
      });
    }

    return {
      ...item,
      status: 'UNCLEAR',
      vague_terms_detected: vagueList,
      validation_state: item.status === 'CONFIRMED' ? 'DOWNGRADED' : item.validation_state,
      ambiguity_reason:
        item.ambiguity_reason ||
        `Contains subjective or underspecified terms (${vagueList.join(', ')}) that require concrete specification.`,
      validation_notes: [
        ...item.validation_notes,
        `V-03: Blocked vague terms (${vagueList.join(', ')}) from CONFIRMED status.`,
      ],
    };
  }

  return {
    ...item,
    vague_terms_detected: vagueList,
  };
}

function detectCurrencies(text: string): Set<string> {
  const found = new Set<string>();
  for (const c of CURRENCY_GROUPS) {
    if (c.tokens.test(text)) {
      found.add(c.canonical);
    }
  }
  return found;
}

function extractNormalizedNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:,\d{3})*(?:\.\d+)?\b/g) || [];
  return matches.map((m) => m.replace(/,/g, ''));
}

function extractTechEntities(text: string): string[] {
  const lower = text.toLowerCase();
  return TECH_ENTITIES.filter((tech) => {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });
}

function isRetractedInSource(rawText: string, quoteText: string): boolean {
  const idx = rawText.indexOf(quoteText);
  if (idx === -1) return false;
  const windowStart = Math.max(0, idx - 60);
  const windowEnd = Math.min(rawText.length, idx + quoteText.length + 60);
  const surrounding = rawText.slice(windowStart, windowEnd);
  return RETRACTION_PREFIX_REGEX.test(surrounding);
}

/**
 * V-04: Numeric and Entity Fidelity (plus Ownership & Retraction checks)
 */
export function verifyNumericAndEntityFidelity<T extends TrackedItem>(
  item: T,
  rawText: string,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): T {
  const quoteBundle = item.evidence
    .filter((e) => e.match_type !== 'UNVERIFIED')
    .map((e) => e.quote)
    .join(' ');

  if (!quoteBundle) return item;

  const issues: string[] = [];

  // 1. Retraction check (Case N)
  for (const ev of item.evidence) {
    if (ev.match_type !== 'UNVERIFIED' && isRetractedInSource(rawText, ev.quote)) {
      issues.push(`Requirement appears retracted or excluded in source context ("${ev.quote}").`);
    }
  }

  // 2. Currency fidelity check
  const statementCurrencies = detectCurrencies(item.statement);
  const quoteCurrencies = detectCurrencies(quoteBundle);
  for (const curr of statementCurrencies) {
    if (!quoteCurrencies.has(curr)) {
      issues.push(
        `Statement specifies currency ${curr}, which does not match supporting quote currency.`
      );
    }
  }

  // 3. Numeric fidelity check (prices, quantities, dates, percentages)
  const statementNums = extractNormalizedNumbers(item.statement);
  const quoteNums = new Set(extractNormalizedNumbers(quoteBundle));
  for (const num of statementNums) {
    if (!quoteNums.has(num)) {
      issues.push(`Numeric value "${num}" in statement is not present in supporting quote.`);
    }
  }

  // 4. Technology / platform entity fidelity check
  const statementTech = extractTechEntities(item.statement);
  const quoteTech = new Set(extractTechEntities(quoteBundle));
  for (const tech of statementTech) {
    if (!quoteTech.has(tech)) {
      issues.push(`Technology/entity "${tech}" in statement is not mentioned in supporting quote.`);
    }
  }

  // 5. Ownership assignment check (Case M)
  if ('owner' in item) {
    const respItem = item as unknown as ResponsibilityItem;
    if (respItem.owner === 'CLIENT') {
      const hasClientMarker = /\b(?:client|we|our\s+team|our\s+side|customer)\b/i.test(
        quoteBundle
      );
      if (!hasClientMarker) {
        issues.push('Client responsibility assigned without explicit client ownership in quote.');
      }
    } else if (respItem.owner === 'VENDOR') {
      const hasVendorMarker =
        /\b(?:vendor|your\s+team|you|developer|agency|contractor)\b/i.test(quoteBundle);
      if (!hasVendorMarker) {
        issues.push('Vendor responsibility assigned without explicit vendor ownership in quote.');
      }
    }
  }

  if (issues.length > 0) {
    if (item.status === 'CONFIRMED') {
      downgradedIds.add(item.id);
      rejectedClaims.push({
        item_id: item.id,
        rule_code: 'V-04',
        reason: issues.join(' '),
      });
    }

    const updated: T = {
      ...item,
      status: 'UNCLEAR',
      validation_state: item.status === 'CONFIRMED' ? 'DOWNGRADED' : item.validation_state,
      ambiguity_reason: issues.join(' '),
      validation_notes: [...item.validation_notes, `V-04: ${issues.join(' ')}`],
    };

    if ('owner' in updated) {
      (updated as unknown as ResponsibilityItem).owner = 'UNASSIGNED';
    }

    return updated;
  }

  return item;
}

/**
 * V-06: Conservative Semantic Evidence Entailment Check
 * Deliberately separated from deterministic V-01..V-05 checks.
 * Ensures the extracted claim is not broader or more specific than the supporting quote.
 */
export function evaluateEvidenceEntailment<T extends TrackedItem>(
  item: T,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): T {
  if (item.status !== 'CONFIRMED') return item;

  const quoteBundle = item.evidence
    .filter((e) => e.match_type !== 'UNVERIFIED')
    .map((e) => e.quote)
    .join(' ');

  if (!quoteBundle) return item;

  const normalizeTokens = (text: string): string[] =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((tok) => tok.length > 2 && !STOPWORDS.has(tok));

  const quoteTokens = new Set(normalizeTokens(quoteBundle));
  const statementTokens = normalizeTokens(item.statement);

  if (statementTokens.length === 0) return item;

  const novelTokens = statementTokens.filter((tok) => !quoteTokens.has(tok));
  const groundedRatio = (statementTokens.length - novelTokens.length) / statementTokens.length;

  // Conservative threshold: if >35% of content words in the claim do not appear in the quote,
  // the AI likely expanded or over-specified the client's statement.
  if (groundedRatio < 0.65 && novelTokens.length >= 2) {
    downgradedIds.add(item.id);
    rejectedClaims.push({
      item_id: item.id,
      rule_code: 'V-06',
      reason: `Claim introduces ungrounded concepts (${novelTokens.slice(0, 5).join(', ')}) not entailed by the source quote.`,
    });

    return {
      ...item,
      status: 'UNCLEAR',
      validation_state: 'DOWNGRADED',
      ambiguity_reason: `Extracted requirement extends beyond the verbatim quote by adding unverified specifics (${novelTokens.slice(0, 5).join(', ')}).`,
      validation_notes: [
        ...item.validation_notes,
        `V-06: Conservative entailment check downgraded over-specific claim (groundedRatio=${groundedRatio.toFixed(2)}).`,
      ],
    };
  }

  return item;
}

/**
 * V-05: Conflict Contamination Guard
 * Detects contradictory deadlines/budgets while distinguishing tentative budget ranges (Case L).
 */
export function applyConflictContaminationGuard(
  rawText: string,
  raw: RawGeminiExtraction,
  requirements: RequirementItem[],
  deliverables: TrackedItem[],
  constraints: ConstraintItem[],
  responsibilities: ResponsibilityItem[],
  registry: SpanRegistry,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
) {
  const verifiedConflicts = raw.conflicts
    .map((c) => {
      const groundedEvidence = c.conflicting_evidence.map((ev) =>
        verifyQuotationGrounding(rawText, ev.quote, c.id, registry)
      );
      return {
        ...c,
        conflicting_evidence: groundedEvidence,
      };
    })
    .filter((c) => c.conflicting_evidence.filter((e) => e.match_type !== 'UNVERIFIED').length >= 2);

  // Also detect deterministic timeline conflicts across multiple distinct timeline constraints
  const timelineConstraints = constraints.filter((c) => c.constraint_type === 'TIMELINE');
  if (timelineConstraints.length >= 2 && verifiedConflicts.length === 0) {
    const distinctQuotes = timelineConstraints.flatMap((c) =>
      c.evidence.filter((e) => e.match_type !== 'UNVERIFIED')
    );
    if (distinctQuotes.length >= 2) {
      verifiedConflicts.push({
        id: 'CONF-AUTO-TIMELINE',
        dimension: 'TIMELINE',
        description:
          'Multiple distinct timeline constraints were detected in the request and require confirmation.',
        conflicting_evidence: distinctQuotes.slice(0, 2),
        related_item_ids: timelineConstraints.map((c) => c.id),
      });
    }
  }

  // Distinguish tentative/conditional budget range (Case L) from true budget conflict
  const budgetConstraints = constraints.map((c) => {
    if (c.constraint_type !== 'BUDGET') return c;
    const quoteText = c.evidence.map((e) => e.quote).join(' ');
    const isTentative =
      /\b(?:around|approx(?:imately)?|roughly|between|stretch\s+to|if\s+needed|maybe|range|estimate)\b/i.test(
        quoteText
      ) || /\d+\s*(?:k|000)?\s*[-–to]+\s*\d+/i.test(quoteText);

    if (isTentative) {
      if (c.status === 'CONFIRMED') {
        downgradedIds.add(c.id);
      }
      return {
        ...c,
        status: 'UNCLEAR' as const,
        is_tentative_range: true,
        validation_state: c.status === 'CONFIRMED' ? ('DOWNGRADED' as const) : c.validation_state,
        ambiguity_reason:
          c.ambiguity_reason ||
          'Budget is expressed as a tentative or conditional range rather than a fixed figure.',
        validation_notes: [
          ...c.validation_notes,
          'V-05/Case-L: Tentative or conditional budget classified as UNCLEAR pending confirmation.',
        ],
      };
    }
    return c;
  });

  const conflictedIds = new Set<string>();
  const conflictedDimensions = new Set<string>();
  for (const conflict of verifiedConflicts) {
    conflictedDimensions.add(conflict.dimension.toUpperCase());
    for (const id of conflict.related_item_ids) {
      conflictedIds.add(id);
    }
  }

  const blockConflicted = <T extends TrackedItem>(item: T, dimensionHint?: string): T => {
    const isDirectlyConflicted = conflictedIds.has(item.id);
    const isDimensionConflicted =
      dimensionHint !== undefined && conflictedDimensions.has(dimensionHint.toUpperCase());

    if (isDirectlyConflicted || isDimensionConflicted) {
      if (item.status === 'CONFIRMED') {
        downgradedIds.add(item.id);
        rejectedClaims.push({
          item_id: item.id,
          rule_code: 'V-05',
          reason: `Item blocked from CONFIRMED status due to active conflict (${dimensionHint || item.id}).`,
        });
      }
      return {
        ...item,
        status: 'UNCLEAR',
        validation_state: item.status === 'CONFIRMED' ? 'DOWNGRADED' : item.validation_state,
        ambiguity_reason:
          item.ambiguity_reason ||
          'Blocked due to conflicting statements in the original client request.',
        validation_notes: [
          ...item.validation_notes,
          'V-05: Quarantined due to unresolved conflict in source message.',
        ],
      };
    }
    return item;
  };

  return {
    conflicts: verifiedConflicts,
    requirements: requirements.map((r) => blockConflicted(r, r.category)),
    deliverables: deliverables.map((d) => blockConflicted(d, 'DELIVERABLES')),
    constraints: budgetConstraints.map((c) => blockConflicted(c, c.constraint_type)),
    responsibilities: responsibilities.map((resp) => blockConflicted(resp, 'RESPONSIBILITIES')),
  };
}
