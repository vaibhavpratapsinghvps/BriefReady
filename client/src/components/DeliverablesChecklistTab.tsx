import React, { useState } from 'react';
import type { OpenItemTbc } from '@briefready/shared';
import type { ChecklistTask } from '../types/ui';
import { copyToClipboardSafely } from '../utils/clipboard';

interface DeliverablesChecklistTabProps {
  tasks: ChecklistTask[];
  onChangeTasks: (next: ChecklistTask[]) => void;
  pendingItems: OpenItemTbc[];
}

export const DeliverablesChecklistTab: React.FC<DeliverablesChecklistTabProps> = ({
  tasks,
  onChangeTasks,
  pendingItems,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyFallback, setCopyFallback] = useState<{
    message: string;
    text: string;
  } | null>(null);

  const toggleTask = (id: string) => {
    onChangeTasks(
      tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const updateTaskText = (id: string, text: string) => {
    onChangeTasks(tasks.map((t) => (t.id === id ? { ...t, text } : t)));
  };

  const copyChecklist = async () => {
    const lines =
      tasks.length === 0
        ? ['CONFIRMED DELIVERABLES CHECKLIST', 'No deliverables have been confirmed yet (TO BE CONFIRMED).']
        : [
            'CONFIRMED DELIVERABLES CHECKLIST',
            ...tasks.map((t) => `- [${t.completed ? 'x' : ' '}] ${t.text} (${t.sourceItemId})`),
          ];
    const formatted = lines.join('\n');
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
    <div className="checklist-container">
      <div className="toolbar-row">
        <div>
          <h3>Deliverables Checklist</h3>
          <p className="muted-text">
            Only verified confirmed deliverables appear as actionable tasks. Assumed or ambiguous items remain excluded until confirmed.
          </p>
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={copyChecklist}>
          {copied ? 'Copied Checklist!' : 'Copy Confirmed Checklist'}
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
          <label htmlFor="checklist-copy-fallback" className="sr-only">
            Manual copy fallback text
          </label>
          <textarea
            id="checklist-copy-fallback"
            className="brief-textarea"
            rows={4}
            readOnly
            value={copyFallback.text}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      <section className="checklist-section" aria-labelledby="confirmed-deliv-heading">
        <h4 id="confirmed-deliv-heading">Confirmed Deliverables ({tasks.length})</h4>

        {tasks.length === 0 ? (
          <div className="empty-state-box" data-testid="zero-deliverables-notice">
            <strong>No deliverables have been confirmed yet.</strong>
            <p className="muted-text">
              The client request did not specify concrete, unambiguous deliverables. Review the Clarification Questions tab before adding tasks.
            </p>
          </div>
        ) : (
          <ul className="task-list">
            {tasks.map((task) => (
              <li key={task.id} className="task-row">
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => toggleTask(task.id)}
                  aria-label={`Mark ${task.text} complete`}
                />
                <input
                  type="text"
                  className="text-input task-text-input"
                  value={task.text}
                  onChange={(e) => updateTaskText(task.id, e.target.value)}
                />
                <span className="badge badge-confirmed">{task.sourceItemId}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="checklist-section excluded-section" aria-labelledby="pending-deliv-heading">
        <h4 id="pending-deliv-heading">
          Excluded / Pending Confirmation ({pendingItems.length})
        </h4>
        {pendingItems.length === 0 ? (
          <p className="muted-text">No pending items.</p>
        ) : (
          <ul className="pending-list">
            {pendingItems.map((item) => (
              <li key={item.source_id} className="pending-row">
                <span className="badge badge-unclear">TO BE CONFIRMED</span>
                <span>{item.topic}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
