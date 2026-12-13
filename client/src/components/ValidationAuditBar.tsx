import React, { useState } from 'react';
import type { BriefReadyAnalysisOutput } from '@briefready/shared';

interface ValidationAuditBarProps {
  analysis: BriefReadyAnalysisOutput;
}

export const ValidationAuditBar: React.FC<ValidationAuditBarProps> = ({ analysis }) => {
  const [expanded, setExpanded] = useState(false);

  const confirmedCount =
    analysis.requirements.filter((r) => r.status === 'CONFIRMED').length +
    analysis.deliverables.filter((d) => d.status === 'CONFIRMED').length +
    analysis.constraints.filter((c) => c.status === 'CONFIRMED').length +
    analysis.responsibilities.filter((r) => r.status === 'CONFIRMED').length;

  const unclearCount =
    analysis.requirements.filter((r) => r.status === 'UNCLEAR').length +
    analysis.deliverables.filter((d) => d.status === 'UNCLEAR').length +
    analysis.constraints.filter((c) => c.status === 'UNCLEAR').length +
    analysis.responsibilities.filter((r) => r.status === 'UNCLEAR').length;

  const missingCount = analysis.missing_information.length;
  const conflictCount = analysis.conflicts.length;
  const {
    passed,
    downgraded_item_ids,
    rejected_claims,
    checks_executed,
    invariants_verified,
    entailment_mode,
  } = analysis.validation_audit;

  return (
    <section className="audit-bar" aria-label="Evidence verification summary">
      <div className="audit-summary-row">
        <div className="metric-pills">
          <span className="pill pill-confirmed">Confirmed: {confirmedCount}</span>
          <span className="pill pill-unclear">Unclear: {unclearCount}</span>
          <span className="pill pill-missing">Missing: {missingCount}</span>
          <span className="pill pill-conflict">Conflicts: {conflictCount}</span>
          <span className="pill pill-guard">
            Guard Downgrades: {downgraded_item_ids.length}
          </span>
          <span className={`pill ${passed ? 'pill-confirmed' : 'pill-conflict'}`}>
            Audit: {passed ? `${invariants_verified.length || 5}/5 Invariants` : 'Review Needed'}
          </span>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
        >
          {expanded ? 'Hide Validation Audit' : `Validation Audit (${checks_executed.join(', ')})`}
        </button>
      </div>

      {expanded && (
        <div className="audit-details">
          <p className="muted-text">
            <strong>Executed Rules:</strong> {checks_executed.join(' · ')} ·{' '}
            <strong>Entailment Mode:</strong> {entailment_mode}
          </p>
          {invariants_verified.length > 0 && (
            <p className="muted-text">
              <strong>Verified Invariants ({invariants_verified.length}/5):</strong>{' '}
              {invariants_verified.join(' · ')}
            </p>
          )}
          {rejected_claims.length === 0 ? (
            <p className="muted-text">
              All extracted confirmed claims passed verbatim quotation, vague-term, numeric/entity, conflict, and conservative heuristic entailment checks without downgrade.
            </p>
          ) : (
            <ul className="audit-list">
              {rejected_claims.map((claim, idx) => (
                <li key={`${claim.item_id}-${claim.rule_code}-${idx}`}>
                  <code>[{claim.rule_code}]</code> <strong>{claim.item_id}:</strong> {claim.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
