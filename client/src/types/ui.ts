import type { ClarificationQuestion, EvidenceQuote } from '@briefready/shared';

export type ActiveTab = 'evidence' | 'brief' | 'checklist' | 'questions';

export type EvidenceFilter = 'ALL' | 'CONFIRMED' | 'UNCLEAR' | 'MISSING' | 'CONFLICTS';

export interface ActiveHighlight {
  quote: EvidenceQuote;
  sourceItemId: string;
  label: string;
}

export interface EditableBriefState {
  title: string;
  overview: string;
  confirmedScopeText: string;
  deliverablesText: string;
  exclusionsText: string;
  timeline: string;
  budget: string;
  clientResponsibilitiesText: string;
  vendorResponsibilitiesText: string;
  openItemsText: string;
}

export interface ChecklistTask {
  id: string;
  text: string;
  completed: boolean;
  sourceItemId: string;
  evidenceQuote: string;
}

export type EditableQuestion = ClarificationQuestion;
