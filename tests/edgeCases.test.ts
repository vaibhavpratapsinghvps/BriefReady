import { describe, expect, it } from 'vitest';
import { AnalyzeRequestPayloadSchema, type RawGeminiExtraction } from '@briefready/shared';
import { validateAndAssembleAnalysis } from '../server/src/validators/briefAssembler.js';
import { parseSafeGeminiJson } from '../server/src/services/geminiService.js';

describe('BriefReady Edge Cases (Cases A through N)', () => {
  it('Cases A & B: rejects empty and whitespace-only inputs without calling Gemini', () => {
    expect(AnalyzeRequestPayloadSchema.safeParse({ clientRequest: '' }).success).toBe(false);
    expect(AnalyzeRequestPayloadSchema.safeParse({ clientRequest: '   \n\t  ' }).success).toBe(
      false
    );
  });

  it('Case F: handles zero confirmed deliverables without fabricating checklist tasks', () => {
    const rawText =
      'Our support team gets too many refund emails. Budget is $5,000 for Q1 2027.';
    const raw: RawGeminiExtraction = {
      project_overview: {
        project_title: 'Support Workflow Inquiry',
        summary: 'Support inquiry',
        project_type: 'TO BE CONFIRMED',
        domain: 'Customer Support',
        status: 'UNCLEAR',
        evidence: [],
      },
      requirements: [],
      missing_information: [
        {
          id: 'MISS-DEL',
          dimension: 'Deliverables',
          status: 'MISSING',
          why_it_matters: 'No concrete software artifact was specified.',
          evidence: null,
        },
      ],
      deliverables: [],
      constraints: [
        {
          id: 'CON-B',
          constraint_type: 'BUDGET',
          statement: 'Budget is $5,000.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'Budget is $5,000' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      responsibilities: [],
      conflicts: [],
      clarification_questions: [],
    };

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.final_editable_brief.deliverables).toHaveLength(0);
    expect(
      result.final_editable_brief.open_items_to_be_confirmed.some((o) =>
        o.topic.toLowerCase().includes('deliverables')
      )
    ).toBe(true);
  });

  it('Case N: blocks retracted requirements from remaining CONFIRMED', () => {
    const rawText =
      'We need 5 portfolio pages and a contact form. Actually forget the blog section, do not include a blog.';
    const raw: RawGeminiExtraction = {
      project_overview: {
        project_title: 'Portfolio Site',
        summary: '',
        project_type: 'Website',
        domain: 'Architecture',
        status: 'CONFIRMED',
        evidence: [{ quote: '5 portfolio pages and a contact form' }],
      },
      requirements: [
        {
          id: 'REQ-PAGES',
          category: 'FUNCTIONAL',
          statement: '5 portfolio pages and a contact form.',
          status: 'CONFIRMED',
          evidence: [{ quote: '5 portfolio pages and a contact form' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
        {
          id: 'REQ-BLOG',
          category: 'FUNCTIONAL',
          statement: 'Include a blog section.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'blog section' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      missing_information: [],
      deliverables: [],
      constraints: [],
      responsibilities: [],
      conflicts: [],
      clarification_questions: [],
    };

    const result = validateAndAssembleAnalysis(rawText, raw);
    expect(result.requirements.find((r) => r.id === 'REQ-PAGES')?.status).toBe('CONFIRMED');
    expect(result.requirements.find((r) => r.id === 'REQ-BLOG')?.status).toBe('UNCLEAR');
    expect(
      result.final_editable_brief.confirmed_scope.some((s) => s.source_item_id === 'REQ-BLOG')
    ).toBe(false);
  });

  it('Case J: safely parses markdown-fenced JSON and throws controlled errors on malformed/truncated JSON', () => {
    const fenced = '```json\n{"ok": true, "count": 2}\n```';
    expect(parseSafeGeminiJson(fenced)).toEqual({ ok: true, count: 2 });

    expect(() => parseSafeGeminiJson('{"unterminated": [1, 2')).toThrowError(
      /could not be parsed/i
    );
    expect(() => parseSafeGeminiJson('')).toThrowError(/empty response/i);
  });
});
