import { describe, expect, it } from 'vitest';
import {
  buildChecklistFromAnalysis,
  buildEditableBriefFromAnalysis,
} from '../client/src/App.js';
import { formatCompleteBriefText } from '../client/src/components/ProjectBriefTab.js';
import { formatClientQuestionsText } from '../client/src/components/ClientQuestionsTab.js';
import { copyToClipboardSafely } from '../client/src/utils/clipboard.js';
import { validateAndAssembleAnalysis } from '../server/src/validators/briefAssembler.js';

describe('Frontend Brief State, Editing & Copy Formatting', () => {
  it('formats edited project brief and edited clarification questions using latest user modifications', () => {
    const rawText =
      'Build a 4-page website for Apex Plumbing by February 20, 2027. Budget is $2,500.';
    const analysis = validateAndAssembleAnalysis(rawText, {
      project_overview: {
        project_title: 'Apex Plumbing Website',
        summary: '',
        project_type: 'Website',
        domain: 'Plumbing',
        status: 'CONFIRMED',
        evidence: [{ quote: '4-page website for Apex Plumbing' }],
      },
      requirements: [
        {
          id: 'REQ-1',
          category: 'FUNCTIONAL',
          statement: '4-page website for Apex Plumbing.',
          status: 'CONFIRMED',
          evidence: [{ quote: '4-page website for Apex Plumbing' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      missing_information: [
        {
          id: 'MISS-1',
          dimension: 'Content Ownership',
          status: 'MISSING',
          why_it_matters: 'Clarify who supplies copy and photos.',
          evidence: null,
        },
      ],
      deliverables: [
        {
          id: 'DEL-1',
          statement: '4-page website.',
          status: 'CONFIRMED',
          evidence: [{ quote: '4-page website' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      constraints: [
        {
          id: 'CON-1',
          constraint_type: 'TIMELINE',
          statement: 'Delivery by February 20, 2027.',
          status: 'CONFIRMED',
          evidence: [{ quote: 'by February 20, 2027' }],
          ambiguity_reason: null,
          vague_terms_detected: [],
        },
      ],
      responsibilities: [],
      conflicts: [],
      clarification_questions: [
        {
          id: 'Q-1',
          question: 'Who will provide the text and photos for the 4 pages?',
          priority: 'HIGH',
          linked_ids: ['MISS-1'],
          reason_type: 'MISSING',
        },
      ],
    });

    const initialBrief = buildEditableBriefFromAnalysis(analysis);
    const checklist = buildChecklistFromAnalysis(analysis);
    expect(checklist).toHaveLength(1);

    // Simulate user editing brief fields
    const editedBrief = {
      ...initialBrief,
      title: 'Apex Plumbing — Confirmed Phase 1 Brief',
      budget: '$2,500 (50% deposit confirmed with client)',
    };

    const copiedBrief = formatCompleteBriefText(editedBrief);
    expect(copiedBrief).toContain('PROJECT BRIEF: Apex Plumbing — Confirmed Phase 1 Brief');
    expect(copiedBrief).toContain('$2,500 (50% deposit confirmed with client)');
    expect(copiedBrief).toContain('EXPLICIT EXCLUSIONS');
    expect(copiedBrief).toContain('TO BE CONFIRMED');

    // Simulate user editing clarification question text & priority
    const editedQuestions = analysis.clarification_questions.map((q) => ({
      ...q,
      priority: 'MEDIUM' as const,
      question: 'Please confirm whether Apex Plumbing will supply all service photos by Jan 25.',
    }));

    const copiedQuestions = formatClientQuestionsText(editedQuestions);
    expect(copiedQuestions).toContain('[MEDIUM]');
    expect(copiedQuestions).toContain(
      'Please confirm whether Apex Plumbing will supply all service photos by Jan 25.'
    );
  });

  it('handles successful and failed clipboard operations cleanly without throwing', async () => {
    let writtenValue = '';
    const okResult = await copyToClipboardSafely('Brief text payload', {
      async writeText(val: string) {
        writtenValue = val;
      },
    });
    expect(okResult).toEqual({ ok: true, errorMessage: null });
    expect(writtenValue).toBe('Brief text payload');

    const deniedResult = await copyToClipboardSafely('Brief text payload', {
      async writeText() {
        throw new Error('NotAllowedError');
      },
    });
    expect(deniedResult.ok).toBe(false);
    expect(deniedResult.errorMessage).toMatch(/denied or failed/i);

    const unavailableResult = await copyToClipboardSafely('Brief text payload', null);
    expect(unavailableResult.ok).toBe(false);
    expect(unavailableResult.errorMessage).toMatch(/unavailable/i);
  });
});
