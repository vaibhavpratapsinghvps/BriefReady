import React, { useState } from 'react';
import {
  AnalyzeRequestPayloadSchema,
  type BriefReadyAnalysisOutput,
} from '@briefready/shared';
import { analyzeClientRequest, ApiClientError } from './services/apiClient';
import type {
  ActiveHighlight,
  ActiveTab,
  ChecklistTask,
  EditableBriefState,
  EditableQuestion,
} from './types/ui';
import { HeaderBanner } from './components/HeaderBanner';
import { RequestInputPanel } from './components/RequestInputPanel';
import { ValidationAuditBar } from './components/ValidationAuditBar';
import { EvidenceReviewTab } from './components/EvidenceReviewTab';
import { ProjectBriefTab } from './components/ProjectBriefTab';
import { DeliverablesChecklistTab } from './components/DeliverablesChecklistTab';
import { ClientQuestionsTab } from './components/ClientQuestionsTab';

export function buildEditableBriefFromAnalysis(
  analysis: BriefReadyAnalysisOutput
): EditableBriefState {
  const b = analysis.final_editable_brief;
  const exclusions = b.exclusions ?? [];
  return {
    title: b.title,
    overview: b.overview,
    confirmedScopeText:
      b.confirmed_scope.length > 0
        ? b.confirmed_scope.map((s) => `- ${s.text} [${s.source_item_id}]`).join('\n')
        : 'TO BE CONFIRMED — No concrete requirements confirmed yet.',
    deliverablesText:
      b.deliverables.length > 0
        ? b.deliverables.map((d) => `- ${d.text} [${d.source_item_id}]`).join('\n')
        : 'TO BE CONFIRMED — No deliverables confirmed yet.',
    exclusionsText:
      exclusions.length > 0
        ? exclusions.map((e) => `- ${e.text} [${e.source_item_id}]`).join('\n')
        : 'None explicitly stated.',
    timeline: b.timeline,
    budget: b.budget,
    clientResponsibilitiesText:
      b.client_responsibilities.length > 0
        ? b.client_responsibilities.map((r) => `- ${r.text} [${r.source_item_id}]`).join('\n')
        : 'TO BE CONFIRMED',
    vendorResponsibilitiesText:
      b.vendor_responsibilities.length > 0
        ? b.vendor_responsibilities.map((r) => `- ${r.text} [${r.source_item_id}]`).join('\n')
        : 'TO BE CONFIRMED',
    openItemsText:
      b.open_items_to_be_confirmed.length > 0
        ? b.open_items_to_be_confirmed
            .map(
              (o) =>
                `- [${o.status_label}] ${o.topic}${
                  o.blocking_question_ids.length > 0
                    ? ` (Questions: ${o.blocking_question_ids.join(', ')})`
                    : ''
                }`
            )
            .join('\n')
        : 'None',
  };
}

export function buildChecklistFromAnalysis(
  analysis: BriefReadyAnalysisOutput
): ChecklistTask[] {
  return analysis.final_editable_brief.deliverables.map((d, idx) => ({
    id: `CHK-${idx + 1}`,
    text: d.text,
    completed: false,
    sourceItemId: d.source_item_id,
    evidenceQuote: d.evidence_quotes[0] || '',
  }));
}

export const App: React.FC = () => {
  const [requestText, setRequestText] = useState<string>('');
  const [analyzedSourceText, setAnalyzedSourceText] = useState<string>('');
  const [analysis, setAnalysis] = useState<BriefReadyAnalysisOutput | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('evidence');
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);

  const [editableBrief, setEditableBrief] = useState<EditableBriefState | null>(null);
  const [checklistTasks, setChecklistTasks] = useState<ChecklistTask[]>([]);
  const [editableQuestions, setEditableQuestions] = useState<EditableQuestion[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStage, setLoadingStage] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setValidationError(null);
    setApiError(null);

    const check = AnalyzeRequestPayloadSchema.safeParse({ clientRequest: requestText });
    if (!check.success) {
      setValidationError(check.error.issues[0]?.message || 'Please enter a valid project request.');
      return;
    }

    setIsLoading(true);
    setLoadingStage('Sending request to secure backend & extracting requirements...');

    try {
      const result = await analyzeClientRequest(requestText);
      setAnalyzedSourceText(requestText);
      setAnalysis(result);
      setEditableBrief(buildEditableBriefFromAnalysis(result));
      setChecklistTasks(buildChecklistFromAnalysis(result));
      setEditableQuestions(result.clarification_questions);
      setActiveHighlight(null);
      setActiveTab('evidence');
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setApiError(err.message);
      } else {
        setApiError('Unable to complete requirement analysis. Please try again.');
      }
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  };

  const handleReset = () => {
    setRequestText('');
    setAnalyzedSourceText('');
    setAnalysis(null);
    setEditableBrief(null);
    setChecklistTasks([]);
    setEditableQuestions([]);
    setActiveHighlight(null);
    setValidationError(null);
    setApiError(null);
    setActiveTab('evidence');
  };

  const handleRevertBriefEdits = () => {
    if (analysis) {
      setEditableBrief(buildEditableBriefFromAnalysis(analysis));
    }
  };

  return (
    <div className="app-shell">
      <HeaderBanner />

      <main className="main-content">
        <RequestInputPanel
          value={requestText}
          onChange={setRequestText}
          onAnalyze={handleAnalyze}
          onReset={handleReset}
          isLoading={isLoading}
          loadingStage={loadingStage}
          validationError={validationError}
          apiError={apiError}
        />

        {analysis && editableBrief && (
          <>
            <ValidationAuditBar analysis={analysis} />

            <nav className="workspace-tabs" aria-label="BriefReady workspace sections">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'evidence' ? 'active' : ''}`}
                onClick={() => setActiveTab('evidence')}
              >
                1. Review &amp; Evidence
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'brief' ? 'active' : ''}`}
                onClick={() => setActiveTab('brief')}
              >
                2. Project Brief
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'checklist' ? 'active' : ''}`}
                onClick={() => setActiveTab('checklist')}
              >
                3. Deliverables Checklist ({checklistTasks.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
                onClick={() => setActiveTab('questions')}
              >
                4. Client Questions ({editableQuestions.length})
              </button>
            </nav>

            <section className="panel workspace-panel">
              {activeTab === 'evidence' && (
                <EvidenceReviewTab
                  originalText={analyzedSourceText}
                  analysis={analysis}
                  activeHighlight={activeHighlight}
                  onSelectHighlight={setActiveHighlight}
                />
              )}

              {activeTab === 'brief' && (
                <ProjectBriefTab
                  brief={editableBrief}
                  onChange={setEditableBrief}
                  onResetEdits={handleRevertBriefEdits}
                />
              )}

              {activeTab === 'checklist' && (
                <DeliverablesChecklistTab
                  tasks={checklistTasks}
                  onChangeTasks={setChecklistTasks}
                  pendingItems={analysis.final_editable_brief.open_items_to_be_confirmed}
                />
              )}

              {activeTab === 'questions' && (
                <ClientQuestionsTab
                  questions={editableQuestions}
                  onChangeQuestions={setEditableQuestions}
                />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};

export default App;
