import React from 'react';

export const HeaderBanner: React.FC = () => {
  return (
    <header className="app-header">
      <div className="header-top">
        <div className="brand-block">
          <div className="brand-badge">BriefReady</div>
          <div>
            <h1>Project Brief Review &amp; Requirement Clarification</h1>
            <p className="subtitle">
              Evidence-grounded scoping assistant — separates confirmed facts from assumptions before development begins.
            </p>
          </div>
        </div>
      </div>

      <div className="responsible-ai-banner" role="note" aria-label="Responsible AI and Human Review Notice">
        <strong>Human Review Required:</strong> BriefReady highlights confirmed statements, ambiguities, and missing decisions for review. Generated briefs and checklists are <strong>not automatically approved contracts or binding project agreements</strong>. Do not paste confidential third-party client data without permission.
      </div>
    </header>
  );
};
