import React, { useState } from 'react';
import type { EditableBriefState } from '../types/ui';
import { copyToClipboardSafely } from '../utils/clipboard';

interface ProjectBriefTabProps {
  brief: EditableBriefState;
  onChange: (next: EditableBriefState) => void;
  onResetEdits: () => void;
}

export function formatCompleteBriefText(brief: EditableBriefState): string {
  return [
    `PROJECT BRIEF: ${brief.title}`,
    `Notice: Draft generated for human review. Unresolved fields are marked TO BE CONFIRMED.`,
    ``,
    `1. PROJECT OVERVIEW`,
    brief.overview,
    ``,
    `2. CONFIRMED SCOPE & REQUIREMENTS`,
    brief.confirmedScopeText || 'TO BE CONFIRMED',
    ``,
    `3. CONFIRMED DELIVERABLES`,
    brief.deliverablesText || 'TO BE CONFIRMED — No deliverables confirmed yet.',
    ``,
    `4. EXPLICIT EXCLUSIONS`,
    brief.exclusionsText || 'None explicitly stated.',
    ``,
    `5. TIMELINE`,
    brief.timeline || 'TO BE CONFIRMED',
    ``,
    `6. BUDGET`,
    brief.budget || 'TO BE CONFIRMED',
    ``,
    `7. CLIENT RESPONSIBILITIES`,
    brief.clientResponsibilitiesText || 'TO BE CONFIRMED',
    ``,
    `8. VENDOR RESPONSIBILITIES`,
    brief.vendorResponsibilitiesText || 'TO BE CONFIRMED',
    ``,
    `9. OPEN ITEMS (TO BE CONFIRMED)`,
    brief.openItemsText || 'None',
  ].join('\n');
}

export const ProjectBriefTab: React.FC<ProjectBriefTabProps> = ({
  brief,
  onChange,
  onResetEdits,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFallback, setCopyFallback] = useState<{
    message: string;
    text: string;
  } | null>(null);

  const copyText = async (key: string, text: string) => {
    const result = await copyToClipboardSafely(text);
    if (result.ok) {
      setCopyFallback(null);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      return;
    }
    setCopiedKey(null);
    setCopyFallback({
      message: result.errorMessage || 'Copy failed. Please copy manually below.',
      text,
    });
  };

  const updateField = <K extends keyof EditableBriefState>(
    field: K,
    value: EditableBriefState[K]
  ) => {
    onChange({
      ...brief,
      [field]: value,
    });
  };

  return (
    <div className="brief-editor-container">
      <div className="toolbar-row">
        <div>
          <h3>Editable Project Brief (Confirmed Facts Only)</h3>
          <p className="muted-text">
            Assembled strictly from verified CONFIRMED items. All unverified, conflicting, or omitted details are marked <strong>TO BE CONFIRMED</strong>.
          </p>
        </div>

        <div className="action-buttons">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onResetEdits}>
            Revert Brief Edits
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => copyText('full', formatCompleteBriefText(brief))}
          >
            {copiedKey === 'full' ? 'Copied Complete Brief!' : 'Copy Complete Brief'}
          </button>
        </div>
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
          <label htmlFor="brief-copy-fallback" className="sr-only">
            Manual copy fallback text
          </label>
          <textarea
            id="brief-copy-fallback"
            className="brief-textarea"
            rows={4}
            readOnly
            value={copyFallback.text}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      <div className="brief-sections">
        <div className="brief-field-card">
          <div className="field-header">
            <label htmlFor="brief-title">Project Title</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('title', brief.title)}
            >
              {copiedKey === 'title' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <input
            id="brief-title"
            type="text"
            className="text-input"
            value={brief.title}
            onChange={(e) => updateField('title', e.target.value)}
          />
        </div>

        <div className="brief-field-card">
          <div className="field-header">
            <label htmlFor="brief-overview">Project Overview</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('overview', brief.overview)}
            >
              {copiedKey === 'overview' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <textarea
            id="brief-overview"
            className="brief-textarea"
            rows={3}
            value={brief.overview}
            onChange={(e) => updateField('overview', e.target.value)}
          />
        </div>

        <div className="brief-field-card">
          <div className="field-header">
            <label htmlFor="brief-scope">Confirmed Scope &amp; Requirements</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('scope', brief.confirmedScopeText)}
            >
              {copiedKey === 'scope' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <textarea
            id="brief-scope"
            className="brief-textarea"
            rows={4}
            value={brief.confirmedScopeText}
            onChange={(e) => updateField('confirmedScopeText', e.target.value)}
          />
        </div>

        <div className="brief-field-card">
          <div className="field-header">
            <label htmlFor="brief-deliverables">Confirmed Deliverables</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('deliverables', brief.deliverablesText)}
            >
              {copiedKey === 'deliverables' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <textarea
            id="brief-deliverables"
            className="brief-textarea"
            rows={3}
            value={brief.deliverablesText}
            onChange={(e) => updateField('deliverablesText', e.target.value)}
          />
        </div>

        <div className="brief-field-card">
          <div className="field-header">
            <label htmlFor="brief-exclusions">Explicit Exclusions (Out of Scope)</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('exclusions', brief.exclusionsText)}
            >
              {copiedKey === 'exclusions' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <textarea
            id="brief-exclusions"
            className="brief-textarea"
            rows={2}
            value={brief.exclusionsText}
            onChange={(e) => updateField('exclusionsText', e.target.value)}
          />
        </div>

        <div className="two-col-fields">
          <div className="brief-field-card">
            <div className="field-header">
              <label htmlFor="brief-timeline">Timeline</label>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => copyText('timeline', brief.timeline)}
              >
                {copiedKey === 'timeline' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <input
              id="brief-timeline"
              type="text"
              className="text-input"
              value={brief.timeline}
              onChange={(e) => updateField('timeline', e.target.value)}
            />
          </div>

          <div className="brief-field-card">
            <div className="field-header">
              <label htmlFor="brief-budget">Budget</label>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => copyText('budget', brief.budget)}
              >
                {copiedKey === 'budget' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <input
              id="brief-budget"
              type="text"
              className="text-input"
              value={brief.budget}
              onChange={(e) => updateField('budget', e.target.value)}
            />
          </div>
        </div>

        <div className="two-col-fields">
          <div className="brief-field-card">
            <div className="field-header">
              <label htmlFor="brief-client-resp">Client Responsibilities</label>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => copyText('clientResp', brief.clientResponsibilitiesText)}
              >
                {copiedKey === 'clientResp' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <textarea
              id="brief-client-resp"
              className="brief-textarea"
              rows={3}
              value={brief.clientResponsibilitiesText}
              onChange={(e) => updateField('clientResponsibilitiesText', e.target.value)}
            />
          </div>

          <div className="brief-field-card">
            <div className="field-header">
              <label htmlFor="brief-vendor-resp">Vendor Responsibilities</label>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => copyText('vendorResp', brief.vendorResponsibilitiesText)}
              >
                {copiedKey === 'vendorResp' ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <textarea
              id="brief-vendor-resp"
              className="brief-textarea"
              rows={3}
              value={brief.vendorResponsibilitiesText}
              onChange={(e) => updateField('vendorResponsibilitiesText', e.target.value)}
            />
          </div>
        </div>

        <div className="brief-field-card card-open-tbc">
          <div className="field-header">
            <label htmlFor="brief-open-items">Open Items — TO BE CONFIRMED</label>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => copyText('openItems', brief.openItemsText)}
            >
              {copiedKey === 'openItems' ? 'Copied!' : 'Copy Section'}
            </button>
          </div>
          <textarea
            id="brief-open-items"
            className="brief-textarea"
            rows={4}
            value={brief.openItemsText}
            onChange={(e) => updateField('openItemsText', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
};
