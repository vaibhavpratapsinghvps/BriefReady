import { describe, expect, it } from 'vitest';
import type { RawGeminiExtraction } from '@briefready/shared';
import { validateAndAssembleAnalysis } from '../server/src/validators/briefAssembler.js';

function makeBaseExtraction(overrides: Partial<RawGeminiExtraction> = {}): RawGeminiExtraction {
  return {
    project_overview: {
      project_title: 'Test Project',
      summary: 'AI generated summary that must NEVER bypass V-07 provenance lock.',
      project_type: 'Web Application',
      domain: 'Business',
      status: 'CONFIRMED',
      evidence: [],
    },
    requirements: [],
    missing_information: [],
    deliverables: [],
    constraints: [],
    responsibilities: [],
    conflicts: [],
    clarification_questions: [],
    ...overrides,
  };
}

describe('BriefReady Validation Engine (V-01 through V-08)', () => {
  it('V-01: verifies exact quotes, normalizes whitespace, rejects fabricated/ellipsis quotes, and resolves duplicate spans', () => {
    const rawText =
      'Build a website for Acme Corp. Users must log in with email and password. Also build a website admin panel.';
    const raw = makeBaseExtraction({
      requirements: [
        {
          id: 'REQ-EXACT',
          category: 'FUNCTIONAL',
          statement: 'Users must log in with email and password.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Users must log in with email and password.' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-FABRICATED',
          category: 'FUNCTIONAL',
          statement: 'Users can log in with Google OAuth.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Users can sign in using Google OAuth' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-ELLIPSIS',
          category: 'FUNCTIONAL',
          statement: 'Build a website admin panel.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Build a website ... admin panel.' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-DUP-1',
          category: 'FUNCTIONAL',
          statement: 'Build a website.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'website' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-DUP-2',
          category: 'FUNCTIONAL',
          statement: 'Second website reference.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'website' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);

    const exact = result.requirements.find((r) => r.id === 'REQ-EXACT')!;
    expect(exact.status).toBe('CONFIRMED');
    expect(exact.evidence[0]?.match_type).toBe('EXACT');
    expect(exact.evidence[0]?.start_char).toBe(rawText.indexOf('Users must log in'));

    const fabricated = result.requirements.find((r) => r.id === 'REQ-FABRICATED')!;
    expect(fabricated.status).toBe('UNCLEAR');
    expect(fabricated.evidence[0]?.match_type).toBe('UNVERIFIED');

    const ellipsis = result.requirements.find((r) => r.id === 'REQ-ELLIPSIS')!;
    expect(ellipsis.status).toBe('UNCLEAR');
    expect(ellipsis.evidence[0]?.match_type).toBe('UNVERIFIED');

    const dup1 = result.requirements.find((r) => r.id === 'REQ-DUP-1')!;
    const dup2 = result.requirements.find((r) => r.id === 'REQ-DUP-2')!;
    expect(dup1.evidence[0]?.start_char).not.toBe(dup2.evidence[0]?.start_char);
  });

  it('V-02: blocks CONFIRMED items with empty evidence arrays (preventing Array.every vacuous truth)', () => {
    const rawText = 'We need a booking system for our clinic.';
    const raw = makeBaseExtraction({
      requirements: [
        {
          id: 'REQ-EMPTY-EV',
          category: 'FUNCTIONAL',
          statement: 'Clinic booking system with SMS reminders.',
          status: 'CONFIRMED',
          evidence: [],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    const req = result.requirements[0]!;
    expect(req.status).toBe('UNCLEAR');
    expect(req.validation_state).toBe('DOWNGRADED');
    expect(result.validation_audit.rejected_claims.some((c) => c.rule_code === 'V-02')).toBe(true);
    expect(result.final_editable_brief.confirmed_scope).toHaveLength(0);
  });

  it('V-03: blocks subjective/vague terminology ("modern", "smart", "ASAP", "professional", "user-friendly") from CONFIRMED', () => {
    const rawText =
      'Build a modern, fast, user-friendly website with smart AI features and professional design ASAP.';
    const raw = makeBaseExtraction({
      requirements: [
        {
          id: 'REQ-VAGUE-1',
          category: 'DESIGN',
          statement: 'Modern and professional design.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'modern, fast, user-friendly website' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-VAGUE-SMART',
          category: 'FUNCTIONAL',
          statement: 'Implement smart AI recommendation engine.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'smart AI features' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      constraints: [
        {
          id: 'CON-ASAP',
          constraint_type: 'TIMELINE',
          statement: 'Deliver ASAP.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'ASAP' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.requirements.every((r) => r.status === 'UNCLEAR')).toBe(true);
    expect(result.constraints[0]?.status).toBe('UNCLEAR');
    expect(result.final_editable_brief.timeline).toBe('TO BE CONFIRMED');
    expect(result.final_editable_brief.confirmed_scope).toHaveLength(0);
  });

  it('V-04: catches currency swaps (INR vs USD), altered numbers/deadlines, and ungrounded ownership', () => {
    const rawText =
      'Our budget is ₹1,50,000 and launch date is May 1, 2027. Domain setup will be decided later.';
    const raw = makeBaseExtraction({
      constraints: [
        {
          id: 'CON-CURR',
          constraint_type: 'BUDGET',
          statement: 'Budget is $1,50,000 USD.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'budget is ₹1,50,000' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'CON-DATE',
          constraint_type: 'TIMELINE',
          statement: 'Launch date is June 15, 2027.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'launch date is May 1, 2027' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      responsibilities: [
        {
          id: 'RESP-UNOWNED',
          owner: 'VENDOR',
          statement: 'Vendor handles domain setup.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Domain setup will be decided later.' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.constraints[0]?.status).toBe('UNCLEAR');
    expect(result.constraints[1]?.status).toBe('UNCLEAR');
    expect(result.responsibilities[0]?.status).toBe('UNCLEAR');
    expect(result.responsibilities[0]?.owner).toBe('UNASSIGNED');
    expect(result.final_editable_brief.budget).toBe('TO BE CONFIRMED');
    expect(result.final_editable_brief.timeline).toBe('TO BE CONFIRMED');
  });

  it('V-05: quarantines conflicting deadlines while distinguishing tentative budget ranges', () => {
    const rawText =
      'Deliver the inventory portal by April 30, 2027. Actually we need it live by December 18, 2026. Budget is around 20k-30k INR.';
    const raw = makeBaseExtraction({
      constraints: [
        {
          id: 'CON-T1',
          constraint_type: 'TIMELINE',
          statement: 'Deliver by April 30, 2027.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'by April 30, 2027' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'CON-T2',
          constraint_type: 'TIMELINE',
          statement: 'Live by December 18, 2026.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'by December 18, 2026' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'CON-BUDGET-RANGE',
          constraint_type: 'BUDGET',
          statement: 'Tentative budget around 20k-30k INR.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Budget is around 20k-30k INR.' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      conflicts: [
        {
          id: 'CONF-1',
          dimension: 'TIMELINE',
          description: 'Conflicting deadlines: April 30, 2027 vs December 18, 2026.',
          conflicting_evidence: [
            { quote: 'by April 30, 2027' },
            { quote: 'by December 18, 2026' },
          ],
          related_item_ids: ['CON-T1', 'CON-T2'],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.conflicts).toHaveLength(1);
    expect(result.constraints.find((c) => c.id === 'CON-T1')?.status).toBe('UNCLEAR');
    expect(result.constraints.find((c) => c.id === 'CON-T2')?.status).toBe('UNCLEAR');

    const budget = result.constraints.find((c) => c.id === 'CON-BUDGET-RANGE')!;
    expect(budget.status).toBe('UNCLEAR');
    expect(budget.is_tentative_range).toBe(true);
    expect(result.final_editable_brief.timeline).toBe('TO BE CONFIRMED');
    expect(result.final_editable_brief.budget).toBe('TO BE CONFIRMED');
  });

  it('V-06: downgrades over-specific claims not entailed by their source quote', () => {
    const rawText = 'Customers should be able to pay via Stripe.';
    const raw = makeBaseExtraction({
      requirements: [
        {
          id: 'REQ-OVERREACH',
          category: 'INTEGRATION',
          statement:
            'Integrate Stripe recurring billing subscriptions, automated tax calculation, and multi-currency invoicing.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'pay via Stripe' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    const req = result.requirements[0]!;
    expect(req.status).toBe('UNCLEAR');
    expect(result.validation_audit.rejected_claims.some((c) => c.rule_code === 'V-06')).toBe(true);
  });

  it('V-07 & V-08: prevents Gemini overview contamination and generates fallback questions for newly downgraded items', () => {
    const rawText = 'Build a sleek landing page in Webflow for $1,800.';
    const raw = makeBaseExtraction({
      project_overview: {
        project_title: 'Webflow Landing Page',
        summary:
          'We will build a sleek landing page with custom animations, CMS blog, and SEO analytics.',
        project_type: 'Landing Page',
        domain: 'Marketing',
        status: 'CONFIRMED',
        evidence: [{ quote: 'landing page in Webflow' }],
      },
      requirements: [
        {
          id: 'REQ-SLEEK',
          category: 'DESIGN',
          statement: 'Sleek visual design.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'sleek landing page' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      deliverables: [
        {
          id: 'DEL-WF',
          statement: 'Landing page in Webflow.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'landing page in Webflow' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      clarification_questions: [], // Gemini returned zero questions
    });

    const result = validateAndAssembleAnalysis(rawText, raw);

    // V-07: Freeform Gemini summary ("CMS blog, and SEO analytics") must NOT appear in final brief overview
    expect(result.final_editable_brief.overview).not.toContain('CMS blog');
    expect(result.final_editable_brief.overview).not.toContain('SEO analytics');
    expect(result.final_editable_brief.overview).toContain('Landing page in Webflow');

    // V-08: Downgraded REQ-SLEEK + missing timeline/responsibilities must all have linked questions
    expect(result.clarification_questions.some((q) => q.linked_ids.includes('REQ-SLEEK'))).toBe(
      true
    );
    expect(
      result.clarification_questions.some((q) => q.generated_by === 'DETERMINISTIC_FALLBACK')
    ).toBe(true);
    expect(result.validation_audit.invariants_verified).toHaveLength(5);
    expect(result.validation_audit.passed).toBe(true);
  });

  it('V-03 scoped vague blocker: allows locally measured SLA while blocking unmeasured "modern" even with page counts', () => {
    const rawText =
      'Build a modern 4-page website. API endpoints must be fast under 200ms response time.';
    const raw = makeBaseExtraction({
      requirements: [
        {
          id: 'REQ-MODERN-PAGES',
          category: 'DESIGN',
          statement: 'Modern 4-page website.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'modern 4-page website' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-FAST-MEASURED',
          category: 'NON_FUNCTIONAL',
          statement: 'Fast API under 200ms response time.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'fast under 200ms response time' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.requirements.find((r) => r.id === 'REQ-MODERN-PAGES')?.status).toBe('UNCLEAR');
    expect(result.requirements.find((r) => r.id === 'REQ-FAST-MEASURED')?.status).toBe('CONFIRMED');
  });

  it('V-04 handles Indian (1,50,000) and international (150,000) comma grouping and bidirectional currency checks', () => {
    const rawText = 'Max strict budget is ₹1,50,000 for the core store.';
    const raw = makeBaseExtraction({
      constraints: [
        {
          id: 'CON-INR-NORM',
          constraint_type: 'BUDGET',
          statement: 'Max strict budget is INR 150,000.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Max strict budget is ₹1,50,000' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'CON-CURR-DROPPED',
          constraint_type: 'BUDGET',
          statement: 'Max strict budget is 150,000.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'budget is ₹1,50,000' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
    });

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.constraints.find((c) => c.id === 'CON-INR-NORM')?.status).toBe('CONFIRMED');
    expect(result.constraints.find((c) => c.id === 'CON-CURR-DROPPED')?.status).toBe('UNCLEAR');
  });

  it('V-05 preserves compatible sequential milestones while quarantining inverted milestones and budget/currency conflicts', () => {
    const sequentialText = 'Design due March 10, 2027, final launch by March 31, 2027.';
    const sequentialResult = validateAndAssembleAnalysis(
      sequentialText,
      makeBaseExtraction({
        constraints: [
          {
            id: 'CON-SEQ-1',
            constraint_type: 'TIMELINE',
            statement: 'Design due March 10, 2027.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'Design due March 10, 2027' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
          {
            id: 'CON-SEQ-2',
            constraint_type: 'TIMELINE',
            statement: 'Final launch by March 31, 2027.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'final launch by March 31, 2027' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
        ],
      })
    );
    expect(sequentialResult.conflicts).toHaveLength(0);
    expect(sequentialResult.constraints.every((c) => c.status === 'CONFIRMED')).toBe(true);

    const adversarialText =
      'Max strict budget is ₹1,50,000, though maybe $3,000 if we add mobile later. Design due March 15, final launch by March 10. Exclude blog features.';
    const adversarialResult = validateAndAssembleAnalysis(
      adversarialText,
      makeBaseExtraction({
        constraints: [
          {
            id: 'CON-ADV-B1',
            constraint_type: 'BUDGET',
            statement: 'Max strict budget is ₹1,50,000.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'Max strict budget is ₹1,50,000' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
          {
            id: 'CON-ADV-B2',
            constraint_type: 'BUDGET',
            statement: 'Maybe $3,000 if we add mobile later.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'maybe $3,000 if we add mobile later' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
          {
            id: 'CON-ADV-T1',
            constraint_type: 'TIMELINE',
            statement: 'Design due March 15.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'Design due March 15' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
          {
            id: 'CON-ADV-T2',
            constraint_type: 'TIMELINE',
            statement: 'Final launch by March 10.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'final launch by March 10' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
        ],
      })
    );

    expect(adversarialResult.conflicts.some((c) => c.dimension === 'TIMELINE')).toBe(true);
    expect(adversarialResult.conflicts.some((c) => c.dimension === 'BUDGET')).toBe(true);
    expect(adversarialResult.final_editable_brief.timeline).toBe('TO BE CONFIRMED');
    expect(adversarialResult.final_editable_brief.budget).toBe('TO BE CONFIRMED');
    expect(
      adversarialResult.final_editable_brief.exclusions.some((e) =>
        e.text.toLowerCase().includes('blog')
      )
    ).toBe(true);
  });

  it('V-06 negation polarity check catches inverted inclusion vs exclusion statements', () => {
    const rawText = 'Please build a product catalog without user reviews.';
    const result = validateAndAssembleAnalysis(
      rawText,
      makeBaseExtraction({
        requirements: [
          {
            id: 'REQ-NEG',
            category: 'FUNCTIONAL',
            statement: 'Include user reviews on product catalog.',
            status: 'CONFIRMED',
            evidence: [{ quote: 'product catalog without user reviews' }],
            ambiguity_reason: null,
            vague_terms_detected: [],
          },
        ],
      })
    );

    expect(result.requirements[0]?.status).toBe('UNCLEAR');
    expect(result.validation_audit.rejected_claims.some((c) => c.rule_code === 'V-06')).toBe(true);
  });
});
