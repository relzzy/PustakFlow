import { MODERATOR_COVERAGE_CHECKLIST } from '@/lib/room-moderation';

export function CoverageChecklistPanel() {
  return (
    <details className="pf-mod-card pf-mod-checklist">
      <summary className="pf-mod-checklist-summary">
        <span>Moderator coverage &amp; response checklist</span>
        <span className="pf-mod-count">{MODERATOR_COVERAGE_CHECKLIST.length} steps</span>
      </summary>
      <div className="pf-mod-checklist-grid">
        {MODERATOR_COVERAGE_CHECKLIST.map((item) => (
          <section key={item.id} className="pf-mod-checklist-item" aria-labelledby={`pf-mod-chk-${item.id}`}>
            <span className="pf-mod-checklist-meta">
              {item.phase} · {item.targetSla}
            </span>
            <h4 id={`pf-mod-chk-${item.id}`}>{item.title}</h4>
            <p className="pf-mod-hint">Owner: {item.ownerRole}</p>
            <ul>
              {item.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
            {item.escalationNote && (
              <p className="pf-mod-hint">{item.escalationNote}</p>
            )}
          </section>
        ))}
      </div>
    </details>
  );
}
