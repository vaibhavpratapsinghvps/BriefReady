import React, { useState } from 'react';
import type { EditableQuestion } from '../types/ui';
import { copyToClipboardSafely } from '../utils/clipboard';

interface ClientQuestionsTabProps {
  questions: EditableQuestion[];
  onChangeQuestions: (next: EditableQuestion[]) => void;
}

export function formatClientQuestionsText(questions: EditableQuestion[]): string {
  if (questions.length === 0) {
    return 'No clarification questions required — all items confirmed.';
  }
  const lines = [
    'Hi,',
    '',
    'Thank you for sharing your project details. Before we finalize the scope and timeline, could you please clarify the following points?',
    '',
    ...questions.map(
      (q, idx) => `${idx + 1}. [${q.priority}] ${q.question} (Ref: ${q.linked_ids.join(', ')})`
    ),
    '',
    'Once confirmed, we will update the project brief accordingly.',
  ];
  return lines.join('\n');
}

export const ClientQuestionsTab: React.FC<ClientQuestionsTabProps> = ({
  questions,
  onChangeQuestions,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyFallback, setCopyFallback] = useState<{
    message: string;
    text: string;
  } | null>(null);

  const updateQuestionText = (id: string, question: string) => {
    onChangeQuestions(questions.map((q) => (q.id === id ? { ...q, question } : q)));
  };

  const updatePriority = (id: string, priority: 'HIGH' | 'MEDIUM' | 'LOW') => {
    onChangeQuestions(questions.map((q) => (q.id === id ? { ...q, priority } : q)));
  };

  const removeQuestion = (id: string) => {
    onChangeQuestions(questions.filter((q) => q.id !== id));
  };

  const copyAllQuestions = async () => {
    const formatted = formatClientQuestionsText(questions);
    const result = await copyToClipboardSafely(formatted);
    if (result.ok) {
      setCopyFallback(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      return;
    }
    setCopied(false);
    setCopyFallback({
      message: result.errorMessage || 'Copy failed. Please copy manually below.',
      text: formatted,
    });
  };

  return (
    <div className="questions-container">
      <div className="toolbar-row">
        <div>
          <h3>Prioritised Clarification Questions ({questions.length})</h3>
          <p className="muted-text">
            Every unclear, missing, or conflicting item is linked below. Edit wording or priority before copying to send to your client.
          </p>
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={copyAllQuestions}>
          {copied ? 'Copied Client Questions!' : 'Copy All Questions (Client-Ready)'}
        </button>
      </div>

      {copyFallback && (
        <div className="status-banner status-error copy-fallback-box" role="alert" aria-live="polite">
          <div className="copy-fallback-header">
            <span>
              <strong>Copy Failed:</strong> {copyFallback.message}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setCopyFallback(null)}
            >
              Dismiss
            </button>
          </div>
          <label htmlFor="questions-copy-fallback" className="sr-only">
            Manual copy fallback text
          </label>
          <textarea
            id="questions-copy-fallback"
            className="brief-textarea"
            rows={4}
            readOnly
            value={copyFallback.text}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      {questions.length === 0 ? (
        <p className="empty-state">No open clarification questions.</p>
      ) : (
        <div className="questions-list">
          {questions.map((q) => (
            <article key={q.id} className="question-card">
              <div className="question-top">
                <div className="question-meta">
                  <label htmlFor={`prio-${q.id}`} className="sr-only">
                    Priority for {q.id}
                  </label>
                  <select
                    id={`prio-${q.id}`}
                    className={`priority-select priority-${q.priority.toLowerCase()}`}
                    value={q.priority}
                    onChange={(e) =>
                      updatePriority(q.id, e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')
                    }
                  >
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>

                  <span className="badge badge-neutral">{q.reason_type}</span>
                  <code>{q.id}</code>
                  <span className="muted-text">Links: {q.linked_ids.join(', ')}</span>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => removeQuestion(q.id)}
                  aria-label={`Remove question ${q.id}`}
                >
                  Remove
                </button>
              </div>

              <textarea
                className="brief-textarea"
                rows={2}
                value={q.question}
                onChange={(e) => updateQuestionText(q.id, e.target.value)}
                aria-label={`Question text for ${q.id}`}
              />
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
