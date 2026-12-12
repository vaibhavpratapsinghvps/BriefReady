import React from 'react';
import { SAMPLE_REQUESTS } from '../data/sampleRequests';

interface RequestInputPanelProps {
  value: string;
  onChange: (next: string) => void;
  onAnalyze: () => void;
  onReset: () => void;
  isLoading: boolean;
  loadingStage: string;
  validationError: string | null;
  apiError: string | null;
}

export const RequestInputPanel: React.FC<RequestInputPanelProps> = ({
  value,
  onChange,
  onAnalyze,
  onReset,
  isLoading,
  loadingStage,
  validationError,
  apiError,
}) => {
  const charCount = value.length;

  return (
    <section className="panel input-panel" aria-labelledby="input-heading">
      <div className="panel-header-row">
        <div>
          <h2 id="input-heading">1. Original Client Project Request</h2>
          <p className="muted-text">
            Paste the client&apos;s raw email, chat message, or project notes below. Every confirmed requirement will be verified against this exact text.
          </p>
        </div>

        <div className="sample-buttons" aria-label="Sample requests">
          {SAMPLE_REQUESTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onChange(sample.text)}
              disabled={isLoading}
              title={sample.description}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      <label htmlFor="client-request-textarea" className="sr-only">
        Client project request text
      </label>
      <textarea
        id="client-request-textarea"
        className="request-textarea"
        rows={6}
        placeholder="Paste client message here (e.g., 'Hi, we need a modern website for our business by next month...')"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={isLoading}
      />

      <div className="input-footer-row">
        <span className="char-counter">{charCount.toLocaleString()} / 15,000 characters</span>

        <div className="action-buttons">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onReset}
            disabled={isLoading && !value}
          >
            Clear &amp; Reset
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAnalyze}
            disabled={isLoading}
          >
            {isLoading ? 'Analysing Request...' : 'Analyse Request'}
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="status-banner status-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span>{loadingStage}</span>
        </div>
      )}

      {validationError && (
        <div className="status-banner status-error" role="alert">
          <strong>Input Check:</strong> {validationError}
        </div>
      )}

      {apiError && (
        <div className="status-banner status-error" role="alert">
          <strong>Analysis Error:</strong> {apiError}
        </div>
      )}
    </section>
  );
};
