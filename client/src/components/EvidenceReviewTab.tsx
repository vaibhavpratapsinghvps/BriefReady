import React, { useState } from 'react';
import type { BriefReadyAnalysisOutput, EvidenceQuote } from '@briefready/shared';
import type { ActiveHighlight, EvidenceFilter } from '../types/ui';

interface EvidenceReviewTabProps {
  originalText: string;
  analysis: BriefReadyAnalysisOutput;
  activeHighlight: ActiveHighlight | null;
  onSelectHighlight: (highlight: ActiveHighlight) => void;
}

export const EvidenceReviewTab: React.FC<EvidenceReviewTabProps> = ({
  originalText,
  analysis,
  activeHighlight,
  onSelectHighlight,
}) => {
  const [filter, setFilter] = useState<EvidenceFilter>('ALL');

  const unifiedItems = [
    ...analysis.requirements.map((r) => ({
      id: r.id,
      kind: `Requirement · ${r.category}`,
      statement: r.statement,
      status: r.status,
      evidence: r.evidence,
      ambiguityReason: r.ambiguity_reason,
      vagueTerms: r.vague_terms_detected,
      validationNotes: r.validation_notes,
    })),
    ...analysis.deliverables.map((d) => ({
      id: d.id,
      kind: 'Deliverable',
      statement: d.statement,
      status: d.status,
      evidence: d.evidence,
      ambiguityReason: d.ambiguity_reason,
      vagueTerms: d.vague_terms_detected,
      validationNotes: d.validation_notes,
    })),
    ...analysis.constraints.map((c) => ({
      id: c.id,
      kind: `Constraint · ${c.constraint_type}`,
      statement: c.statement,
      status: c.status,
      evidence: c.evidence,
      ambiguityReason: c.ambiguity_reason,
      vagueTerms: c.vague_terms_detected,
      validationNotes: c.validation_notes,
    })),
    ...analysis.responsibilities.map((resp) => ({
      id: resp.id,
      kind: `Responsibility · ${resp.owner}`,
      statement: resp.statement,
      status: resp.status,
      evidence: resp.evidence,
      ambiguityReason: resp.ambiguity_reason,
      vagueTerms: resp.vague_terms_detected,
      validationNotes: resp.validation_notes,
    })),
  ];

  const filteredItems = unifiedItems.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'CONFIRMED') return item.status === 'CONFIRMED';
    if (filter === 'UNCLEAR') return item.status === 'UNCLEAR';
    return false;
  });

  const renderHighlightedSource = () => {
    if (
      !activeHighlight ||
      activeHighlight.quote.start_char === null ||
      activeHighlight.quote.end_char === null
    ) {
      return <span>{originalText}</span>;
    }

    const { start_char, end_char } = activeHighlight.quote;
    const safeStart = Math.max(0, Math.min(start_char, originalText.length));
    const safeEnd = Math.max(safeStart, Math.min(end_char, originalText.length));

    return (
      <>
        <span>{originalText.slice(0, safeStart)}</span>
        <mark className="source-highlight" data-testid="active-source-highlight">
          {originalText.slice(safeStart, safeEnd)}
        </mark>
        <span>{originalText.slice(safeEnd)}</span>
      </>
    );
  };

  const handleQuoteClick = (quote: EvidenceQuote, sourceItemId: string, label: string) => {
    onSelectHighlight({ quote, sourceItemId, label });
  };

  return (
    <div className="evidence-grid">
      <div className="evidence-cards-col">
        <div className="filter-bar" role="group" aria-label="Filter extracted items">
          {(['ALL', 'CONFIRMED', 'UNCLEAR', 'MISSING', 'CONFLICTS'] as EvidenceFilter[]).map(
            (f) => (
              <button
                key={f}
                type="button"
                className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            )
          )}
        </div>

        {(filter === 'ALL' || filter === 'CONFLICTS') && analysis.conflicts.length > 0 && (
          <div className="card-group">
            <h3>Detected Conflicts ({analysis.conflicts.length})</h3>
            {analysis.conflicts.map((conflict) => (
              <article key={conflict.id} className="item-card card-conflict">
                <div className="card-top">
                  <span className="badge badge-conflict">CONFLICT · {conflict.dimension}</span>
                  <code>{conflict.id}</code>
                </div>
                <p className="card-statement">{conflict.description}</p>
                <div className="quote-list">
                  {conflict.conflicting_evidence.map((ev, idx) => (
                    <button
                      key={`${conflict.id}-ev-${idx}`}
                      type="button"
                      className="quote-chip"
                      onClick={() => handleQuoteClick(ev, conflict.id, conflict.dimension)}
                    >
                      &ldquo;{ev.quote}&rdquo;
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}

        {(filter === 'ALL' || filter === 'CONFIRMED' || filter === 'UNCLEAR') && (
          <div className="card-group">
            {filteredItems.length === 0 ? (
              <p className="empty-state">No items match the selected filter.</p>
            ) : (
              filteredItems.map((item) => (
                <article
                  key={item.id}
                  className={`item-card ${
                    item.status === 'CONFIRMED' ? 'card-confirmed' : 'card-unclear'
                  }`}
                >
                  <div className="card-top">
                    <span
                      className={`badge ${
                        item.status === 'CONFIRMED' ? 'badge-confirmed' : 'badge-unclear'
                      }`}
                    >
                      {item.status} · {item.kind}
                    </span>
                    <code>{item.id}</code>
                  </div>

                  <p className="card-statement">{item.statement}</p>

                  {item.ambiguityReason && (
                    <p className="ambiguity-note">
                      <strong>Why Unclear:</strong> {item.ambiguityReason}
                    </p>
                  )}

                  {item.evidence.length > 0 ? (
                    <div className="quote-list">
                      {item.evidence.map((ev, idx) => (
                        <button
                          key={`${item.id}-q-${idx}`}
                          type="button"
                          className="quote-chip"
                          onClick={() => handleQuoteClick(ev, item.id, item.statement)}
                          title="Click to highlight this exact quotation in the original request"
                        >
                          <span>&ldquo;{ev.quote}&rdquo;</span>
                          <small className="match-tag">
                            {ev.match_type}
                            {ev.occurrence_count && ev.occurrence_count > 1
                              ? ` (occurrence ${(ev.occurrence_index ?? 0) + 1} of ${ev.occurrence_count})`
                              : ''}
                          </small>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="ambiguity-note">No verified quotation found in original text.</p>
                  )}
                </article>
              ))
            )}
          </div>
        )}

        {(filter === 'ALL' || filter === 'MISSING') && (
          <div className="card-group">
            <h3>Missing Information ({analysis.missing_information.length})</h3>
            {analysis.missing_information.length === 0 ? (
              <p className="empty-state">No omitted core scoping dimensions detected.</p>
            ) : (
              analysis.missing_information.map((miss) => (
                <article key={miss.id} className="item-card card-missing">
                  <div className="card-top">
                    <span className="badge badge-missing">MISSING · {miss.dimension}</span>
                    <code>{miss.id}</code>
                  </div>
                  <p className="card-statement">{miss.why_it_matters}</p>
                </article>
              ))
            )}
          </div>
        )}
      </div>

      <aside className="source-viewer-col" aria-label="Original request evidence viewer">
        <div className="sticky-viewer">
          <div className="viewer-header">
            <h3>Original Request Evidence Viewer</h3>
            {activeHighlight ? (
              <span className="muted-text">
                Highlighting <code>{activeHighlight.sourceItemId}</code>
              </span>
            ) : (
              <span className="muted-text">Click any quotation chip to inspect its source span</span>
            )}
          </div>

          {activeHighlight?.quote.match_type === 'AMBIGUOUS_DUPLICATE' && (
            <div className="status-banner status-warning">
              Note: This phrase appears multiple times in the original request; showing matched occurrence{' '}
              {(activeHighlight.quote.occurrence_index ?? 0) + 1} of{' '}
              {activeHighlight.quote.occurrence_count}.
            </div>
          )}

          <div className="source-text-box" data-testid="source-text-viewer">
            {renderHighlightedSource()}
          </div>
        </div>
      </aside>
    </div>
  );
};
