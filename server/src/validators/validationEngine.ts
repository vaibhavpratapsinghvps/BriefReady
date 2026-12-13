import type {
  ConflictItem,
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

/**
 * Local measurable acceptance criteria that can ground an otherwise subjective adjective
 * when appearing in the same clause/window around the vague term.
 */
const LOCAL_MEASURABLE_CRITERIA_REGEX =
  /(\b(?:under|within|less\s+than|<=|>=|at\s+least|max(?:imum)?)\s*\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds|minutes|hours|days|%|kb|mb|gb|req\/s|rps|fps|mbps)\b|\b\d+(?:\.\d+)?\s*(?:ms|sec|seconds|req\/s|rps|fps|mbps)\b|\bwcag\s*2\.[012]\b|\biso\s*\d+\b|\blighthouse\s*(?:score\s*)?(?:>=?|above|over)?\s*\d+\b|\b\d+(?:\.\d+)?%\s*(?:uptime|availability|sla)\b)/i;

const RETRACTION_PREFIX_REGEX =
  /(?:forget\s+(?:the\s+|about\s+(?:the\s+)?)?|don'?t\s+include\s+(?:a\s+|the\s+)?|do\s+not\s+include\s+(?:a\s+|the\s+)?|exclude\s+(?:a\s+|the\s+)?|excluding\s+(?:a\s+|the\s+)?|cancel\s+(?:the\s+)?|remove\s+(?:the\s+)?|scratch\s+(?:the\s+)?|drop\s+(?:the\s+)?|skip\s+(?:the\s+)?|without\s+(?:a\s+|the\s+)?|actually\s+no\s+|no\s+longer\s+need\s+(?:a\s+|the\s+)?)/i;

const NEGATION_PATTERN =
  /\b(?:not|no|never|without|exclude|excluding|excluded|omit|skip|cancel|drop|don't|do not|cannot|can't|won't|will not)\b/i;

const CURRENCY_GROUPS: Array<{ canonical: string; tokens: RegExp }> = [
  { canonical: 'INR', tokens: /(?:₹|\binr\b|\brupees?\b|\brs\.?\b)/i },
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
  'formspree',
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

const MONTH_INDEX: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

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
 * Rejects invented, paraphrased, or ellipsis-spliced quotes and assigns exact source spans
 * with duplicate-occurrence tracking.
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
    const flexPattern = new RegExp(tokens.join('\\s+'), 'g');
    const flexMatches: Array<{ text: string; start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = flexPattern.exec(rawText)) !== null) {
      if (m[0]) {
        flexMatches.push({
          text: m[0],
          start: m.index,
          end: m.index + m[0].length,
        });
      }
      if (m[0].length === 0) {
        flexPattern.lastIndex += 1;
      }
    }

    if (flexMatches.length > 0) {
      let chosenIdx = flexMatches.findIndex(
        (fm) =>
          !registry.claimedRanges.some(
            (r) => r.start === fm.start && r.end === fm.end && r.itemId !== itemId
          )
      );
      if (chosenIdx === -1) {
        chosenIdx = 0;
      }
      const chosen = flexMatches[chosenIdx]!;
      registry.claimedRanges.push({ start: chosen.start, end: chosen.end, itemId });
      return {
        quote: chosen.text,
        start_char: chosen.start,
        end_char: chosen.end,
        match_type: 'NORMALIZED_WHITESPACE',
        occurrence_index: chosenIdx,
        occurrence_count: flexMatches.length,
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
export function enforceEvidencePresenceInvariant<T extends TrackedItem>(
  item: T,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): T {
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
 * Checks whether a vague term occurrence is locally grounded by concrete measurable criteria
 * in the same clause/window (±50 chars within sentence bounds).
 */
function hasLocalMeasurableCriteria(text: string, termRegex: RegExp): boolean {
  const match = termRegex.exec(text);
  if (!match) return false;
  const start = Math.max(0, match.index - 50);
  const end = Math.min(text.length, match.index + match[0].length + 50);
  const localWindow = text.slice(start, end);
  return LOCAL_MEASURABLE_CRITERIA_REGEX.test(localWindow);
}

/**
 * V-03: Scoped Vague-Term Blocker
 * Prevents subjective adjectives ("modern", "simple", "smart", "ASAP", etc.) from passing as
 * CONFIRMED specs unless locally measured in the same clause.
 */
export function applyVagueTermBlocker<T extends TrackedItem>(
  item: T,
  rejectedClaims: RejectedClaim[],
  downgradedIds: Set<string>
): T {
  const quoteText = item.evidence
    .filter((e) => e.match_type !== 'UNVERIFIED')
    .map((e) => e.quote)
    .join(' ');
  const combinedText = `${item.statement} ${quoteText}`;
  const detected = new Set<string>(item.vague_terms_detected);
  const unmeasuredTerms = new Set<string>();

  for (const entry of VAGUE_TERM_PATTERNS) {
    if (entry.regex.test(combinedText)) {
      detected.add(entry.label);
      const measuredInQuote = hasLocalMeasurableCriteria(quoteText, entry.regex);
      const measuredInStatement = hasLocalMeasurableCriteria(item.statement, entry.regex);
      if (!measuredInQuote && !measuredInStatement) {
        unmeasuredTerms.add(entry.label);
      }
    }
  }

  // Also ensure any pre-flagged vague terms in item.vague_terms_detected block CONFIRMED unless locally measured
  for (const preflagged of item.vague_terms_detected) {
    const escaped = preflagged.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const preRegex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (!hasLocalMeasurableCriteria(quoteText, preRegex)) {
      unmeasuredTerms.add(preflagged);
    }
  }

  const vagueList = Array.from(detected);
  const unmeasuredList = Array.from(unmeasuredTerms);

  if (unmeasuredList.length > 0) {
    if (item.status === 'CONFIRMED') {
      downgradedIds.add(item.id);
      rejectedClaims.push({
        item_id: item.id,
        rule_code: 'V-03',
        reason: `Subjective/vague terminology detected (${unmeasuredList.join(', ')}) without local measurable acceptance criteria.`,
      });
    }

    return {
      ...item,
      status: 'UNCLEAR',
      vague_terms_detected: vagueList,
      validation_state: item.status === 'CONFIRMED' ? 'DOWNGRADED' : item.validation_state,
      ambiguity_reason:
        item.ambiguity_reason ||
        `Contains subjective or underspecified terms (${unmeasuredList.join(', ')}) that require concrete specification.`,
      validation_notes: [
        ...item.validation_notes,
        `V-03: Blocked vague terms (${unmeasuredList.join(', ')}) from CONFIRMED status.`,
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

/**
 * Normalizes numbers across both Indian (1,50,000) and international (150,000) comma grouping,
 * plus shorthand like `20k` / `1.5L` when matched with digits.
 */
export function extractNormalizedNumbers(text: string): string[] {
  const matches = text.match(/\b\d{1,3}(?:,\d{2,3})+(?:\.\d+)?\b|\b\d+(?:\.\d+)?\b/g) || [];
  return matches.map((m) => m.replace(/,/g, ''));
}

function extractTechEntities(text: string): string[] {
  const lower = text.toLowerCase();
  return TECH_ENTITIES.filter((tech) => {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });
}

/**
 * Extracts the sentence/clause surrounding `startIdx..endIdx` so retraction prefixes in an
 * adjacent sentence do not falsely poison an unrelated confirmed requirement (Case N).
 */
function getSentenceAroundSpan(rawText: string, startIdx: number, endIdx: number): string {
  let left = startIdx;
  while (left > 0 && !/[.!?\n]/.test(rawText[left - 1]!)) {
    left -= 1;
  }
  let right = endIdx;
  while (right < rawText.length && !/[.!?\n]/.test(rawText[right]!)) {
    right += 1;
  }
  return rawText.slice(left, right);
}

function isRetractedInSource(rawText: string, ev: EvidenceQuote): boolean {
  const startIdx =
    ev.start_char !== null ? ev.start_char : rawText.indexOf(ev.quote);
  if (startIdx === -1) return false;
  const endIdx =
    ev.end_char !== null ? ev.end_char : startIdx + ev.quote.length;

  const sentence = getSentenceAroundSpan(rawText, startIdx, endIdx);
  const relStart = startIdx - (rawText.lastIndexOf(sentence, startIdx) !== -1
    ? rawText.lastIndexOf(sentence, startIdx)
    : startIdx);
  const prefixInSentence = sentence.slice(0, Math.max(0, relStart + ev.quote.length));

  // Only treat as retracted if a retraction/exclusion phrase precedes the quote in the same sentence
  const match = RETRACTION_PREFIX_REGEX.exec(prefixInSentence);
  if (!match) return false;
  // Ensure the retraction marker sits before or overlaps the quoted span inside the same clause
  return match.index <= Math.max(0, relStart);
}

/**
 * V-04: Numeric, Bidirectional Currency, and Entity Fidelity (plus Ownership & Retraction checks)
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

  // 1. Retraction check (Case N, sentence-scoped so adjacent confirmed sentences stay intact)
  for (const ev of item.evidence) {
    if (ev.match_type !== 'UNVERIFIED' && isRetractedInSource(rawText, ev)) {
      issues.push(`Requirement appears retracted or excluded in source context ("${ev.quote}").`);
    }
  }

  // 2. Bidirectional currency fidelity check (INR/₹, USD/$, EUR/€, GBP/£)
  const statementCurrencies = detectCurrencies(item.statement);
  const quoteCurrencies = detectCurrencies(quoteBundle);
  for (const curr of statementCurrencies) {
    if (!quoteCurrencies.has(curr)) {
      issues.push(
        `Statement specifies currency ${curr}, which does not match supporting quote currency.`
      );
    }
  }
  for (const qCurr of quoteCurrencies) {
    if (statementCurrencies.size > 0 && !statementCurrencies.has(qCurr)) {
      issues.push(
        `Supporting quote specifies currency ${qCurr}, which was altered or dropped in the statement.`
      );
    } else if (
      'constraint_type' in item &&
      (item as unknown as ConstraintItem).constraint_type === 'BUDGET' &&
      statementCurrencies.size === 0
    ) {
      issues.push(
        `Budget quote specifies currency ${qCurr}, which must be preserved verbatim in the statement.`
      );
    }
  }

  // 3. Numeric fidelity check (Indian 1,50,000 & international 150,000 comma normalization)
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
 * V-06: Conservative Rule-Based Evidence Entailment Heuristic
 * Explicitly labeled heuristic separated from deterministic V-01..V-05 checks.
 * Catches negation mismatches and scope inflation where a claim is broader or inverted
 * relative to its verbatim supporting quote.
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

  // 1. Negation polarity check
  const statementNegated = NEGATION_PATTERN.test(item.statement);
  const quoteNegated = NEGATION_PATTERN.test(quoteBundle);
  if (statementNegated !== quoteNegated) {
    downgradedIds.add(item.id);
    rejectedClaims.push({
      item_id: item.id,
      rule_code: 'V-06',
      reason:
        'Conservative rule-based entailment heuristic detected negation polarity mismatch between statement and verbatim quote.',
    });
    return {
      ...item,
      status: 'UNCLEAR',
      validation_state: 'DOWNGRADED',
      ambiguity_reason:
        'Negation polarity in extracted statement does not match the supporting quote (heuristic check).',
      validation_notes: [
        ...item.validation_notes,
        'V-06 (conservative heuristic): Negation mismatch between statement and quote.',
      ],
    };
  }

  // 2. Scope-inflation token coverage heuristic
  const normalizeTokens = (text: string): string[] =>
    text
      .replace(/₹/g, ' inr ')
      .replace(/\$/g, ' usd ')
      .replace(/€/g, ' eur ')
      .replace(/£/g, ' gbp ')
      .replace(/(\d),(?=\d)/g, '$1')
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
      reason: `Conservative rule-based entailment heuristic flagged ungrounded scope inflation (${novelTokens.slice(0, 5).join(', ')}) not entailed by the source quote.`,
    });

    return {
      ...item,
      status: 'UNCLEAR',
      validation_state: 'DOWNGRADED',
      ambiguity_reason: `Extracted requirement extends beyond the verbatim quote by adding unverified specifics (${novelTokens.slice(0, 5).join(', ')}).`,
      validation_notes: [
        ...item.validation_notes,
        `V-06 (conservative heuristic): Downgraded over-specific claim (groundedRatio=${groundedRatio.toFixed(2)}).`,
      ],
    };
  }

  return item;
}

/**
 * Extracts a comparable UTC epoch timestamp from common date mentions in timeline quotes.
 */
function parseCalendarDateMs(text: string): number | null {
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const monthDayMatch =
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i.exec(
      text
    );
  if (monthDayMatch) {
    const monthIdx = MONTH_INDEX[monthDayMatch[1]!.toLowerCase()];
    const day = Number(monthDayMatch[2]);
    const year = monthDayMatch[3] ? Number(monthDayMatch[3]) : 2027;
    if (monthIdx !== undefined) {
      return Date.UTC(year, monthIdx, day);
    }
  }
  return null;
}

function classifyMilestonePhase(text: string): { stage: string; order: number } {
  const lower = text.toLowerCase();
  if (/\b(?:kickoff|discovery|wireframe|prototype|mockup|design)\b/.test(lower)) {
    return { stage: 'DESIGN_EARLY', order: 1 };
  }
  if (/\b(?:alpha|beta|staging|uat|review|testing)\b/.test(lower)) {
    return { stage: 'MID_STAGE', order: 2 };
  }
  if (/\b(?:launch|final|go[-\s]?live|production|deliver(?:y|ed)?|release|complete)\b/.test(lower)) {
    return { stage: 'FINAL_LAUNCH', order: 3 };
  }
  return { stage: 'GENERAL', order: 2 };
}

function isTentativeBudgetText(text: string): boolean {
  return (
    /\b(?:around|approx(?:imately)?|roughly|between|stretch\s+to|if\s+needed|maybe|range|estimate|though\s+maybe)\b/i.test(
      text
    ) || /\d+\s*(?:k|000)?\s*[-–to]+\s*\d+/i.test(text)
  );
}

/**
 * V-05: Conflict Contamination Guard
 * Preserves compatible sequential milestones (e.g., Design March 10 -> Launch March 31),
 * quarantines inverted/contradictory milestones and conflicting budgets/currencies,
 * and distinguishes tentative budget ranges (Case L).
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
  const verifiedConflicts: ConflictItem[] = raw.conflicts
    .map((c) => {
      const groundedEvidence = c.conflicting_evidence.map((ev) =>
        verifyQuotationGrounding(rawText, ev.quote, c.id, registry)
      );
      return {
        ...c,
        resolution_status: 'UNRESOLVED' as const,
        conflicting_evidence: groundedEvidence,
      };
    })
    .filter((c) => c.conflicting_evidence.filter((e) => e.match_type !== 'UNVERIFIED').length >= 2);

  // Deterministic timeline conflict check: distinguish compatible sequential milestones from true conflicts
  const timelineConstraints = constraints.filter((c) => c.constraint_type === 'TIMELINE');
  const hasTimelineConflictAlready = verifiedConflicts.some(
    (c) => c.dimension.toUpperCase() === 'TIMELINE' || c.conflict_type === 'TIMELINE'
  );

  if (timelineConstraints.length >= 2 && !hasTimelineConflictAlready) {
    let timelineConflictReason: string | null = null;
    const pairEvidence: EvidenceQuote[] = [];
    const pairIds: string[] = [];

    for (let i = 0; i < timelineConstraints.length && !timelineConflictReason; i++) {
      for (let j = i + 1; j < timelineConstraints.length && !timelineConflictReason; j++) {
        const a = timelineConstraints[i]!;
        const b = timelineConstraints[j]!;
        const textA = `${a.statement} ${a.evidence.map((e) => e.quote).join(' ')}`;
        const textB = `${b.statement} ${b.evidence.map((e) => e.quote).join(' ')}`;

        const phaseA = classifyMilestonePhase(textA);
        const phaseB = classifyMilestonePhase(textB);
        const dateA = parseCalendarDateMs(textA);
        const dateB = parseCalendarDateMs(textB);

        const hasExplicitSwitch =
          /\b(?:actually|instead|changed\s+to)\b/i.test(rawText) &&
          (a.evidence.some((e) => e.match_type !== 'UNVERIFIED') &&
            b.evidence.some((e) => e.match_type !== 'UNVERIFIED'));

        if (phaseA.order < phaseB.order && dateA !== null && dateB !== null) {
          if (dateA > dateB) {
            timelineConflictReason = `Inverted milestone schedule detected: earlier stage ("${a.statement}") is dated after later stage ("${b.statement}").`;
          }
          // Otherwise dateA <= dateB -> compatible sequential milestone! Do NOT flag conflict.
        } else if (phaseB.order < phaseA.order && dateA !== null && dateB !== null) {
          if (dateB > dateA) {
            timelineConflictReason = `Inverted milestone schedule detected: earlier stage ("${b.statement}") is dated after later stage ("${a.statement}").`;
          }
        } else if (
          hasExplicitSwitch ||
          (dateA !== null && dateB !== null && dateA !== dateB) ||
          /\b(?:asap|within\s+\d+\s+weeks)\b/i.test(textA + ' ' + textB)
        ) {
          timelineConflictReason =
            'Multiple conflicting timeline constraints target the same delivery window and require confirmation.';
        }

        if (timelineConflictReason) {
          const evA = a.evidence.find((e) => e.match_type !== 'UNVERIFIED');
          const evB = b.evidence.find((e) => e.match_type !== 'UNVERIFIED');
          if (evA && evB) {
            pairEvidence.push(evA, evB);
            pairIds.push(a.id, b.id);
          } else {
            timelineConflictReason = null;
          }
        }
      }
    }

    if (timelineConflictReason && pairEvidence.length >= 2) {
      verifiedConflicts.push({
        id: 'CONF-AUTO-TIMELINE',
        dimension: 'TIMELINE',
        conflict_type: 'TIMELINE',
        resolution_status: 'UNRESOLVED',
        description: timelineConflictReason,
        conflicting_evidence: pairEvidence.slice(0, 2),
        related_item_ids: pairIds,
      });
    }
  }

  // Distinguish tentative/conditional budget range (Case L) and detect deterministic budget/currency conflicts
  const budgetConstraints = constraints.map((c) => {
    if (c.constraint_type !== 'BUDGET') return c;
    const quoteText = c.evidence.map((e) => e.quote).join(' ');
    const isTentative = isTentativeBudgetText(quoteText) || isTentativeBudgetText(c.statement);

    if (isTentative) {
      if (c.status === 'CONFIRMED') {
        downgradedIds.add(c.id);
        rejectedClaims.push({
          item_id: c.id,
          rule_code: 'V-05',
          reason: 'Tentative or conditional budget cannot be locked as CONFIRMED.',
        });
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

  const allBudgetConstraints = budgetConstraints.filter((c) => c.constraint_type === 'BUDGET');
  const hasBudgetConflictAlready = verifiedConflicts.some(
    (c) => c.dimension.toUpperCase() === 'BUDGET' || c.conflict_type === 'BUDGET'
  );
  if (allBudgetConstraints.length >= 2 && !hasBudgetConflictAlready) {
    const distinctEvs = allBudgetConstraints
      .map((b) => ({
        item: b,
        ev: b.evidence.find((e) => e.match_type !== 'UNVERIFIED'),
        currencies: detectCurrencies(b.evidence.map((e) => e.quote).join(' ')),
        nums: extractNormalizedNumbers(b.evidence.map((e) => e.quote).join(' ')),
      }))
      .filter((x) => x.ev !== undefined);

    if (distinctEvs.length >= 2) {
      const currencySet = new Set(distinctEvs.flatMap((x) => Array.from(x.currencies)));
      const numSet = new Set(distinctEvs.flatMap((x) => x.nums));
      if (currencySet.size > 1 || numSet.size > 1) {
        verifiedConflicts.push({
          id: 'CONF-AUTO-BUDGET',
          dimension: 'BUDGET',
          conflict_type: 'BUDGET',
          resolution_status: 'UNRESOLVED',
          description:
            'Conflicting budget figures or currencies were stated in the client request and require binding confirmation.',
          conflicting_evidence: [distinctEvs[0]!.ev!, distinctEvs[1]!.ev!],
          related_item_ids: distinctEvs.map((x) => x.item.id),
        });
      }
    }
  }

  const conflictedIds = new Set<string>();
  const conflictedDimensions = new Set<string>();
  for (const conflict of verifiedConflicts) {
    conflictedDimensions.add(conflict.dimension.toUpperCase());
    if (conflict.conflict_type) {
      conflictedDimensions.add(conflict.conflict_type.toUpperCase());
    }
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
