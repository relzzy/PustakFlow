'use client';

import {
  formatCaseMeta,
  formatModerationReason,
  isCaseStale,
  type ModerationCase,
  type ModerationCaseStatus,
  type ModerationLocale,
  type ModerationQueueFilters,
  type ModerationSeverity,
} from '@/lib/room-moderation';

type CaseListProps = {
  cases: readonly ModerationCase[];
  totalCount: number;
  selectedCaseId?: string;
  staleCaseIds?: readonly string[];
  filters: ModerationQueueFilters;
  locale: ModerationLocale;
  onChangeFilters: (next: ModerationQueueFilters) => void;
  onSelectCase: (caseId: string) => void;
};

export function CaseListSidebar({
  cases,
  totalCount,
  selectedCaseId,
  staleCaseIds,
  filters,
  locale,
  onChangeFilters,
  onSelectCase,
}: CaseListProps) {
  return (
    <aside className="pf-mod-card pf-mod-sidebar" aria-label="Moderation report queue">
      <div className="pf-mod-section-head">
        <h2>Report queue</h2>
        <span className="pf-mod-count" aria-label={`${cases.length} of ${totalCount} cases shown`}>
          {cases.length}/{totalCount}
        </span>
      </div>

      <div className="pf-mod-filters">
        <div className="pf-mod-field">
          <label className="pf-mod-label" htmlFor="pf-mod-search">
            Search queue
          </label>
          <input
            id="pf-mod-search"
            className="pf-mod-input"
            type="search"
            value={filters.query ?? ''}
            onChange={(event) =>
              onChangeFilters({ ...filters, query: event.target.value })
            }
            placeholder="Case ID, room, alias, ಕನ್ನಡ, हिन्दी…"
            autoComplete="off"
            dir="auto"
          />
          <p className="pf-mod-hint">
            Searches metadata and reason labels only; hidden excerpts are excluded.
          </p>
        </div>

        <div className="pf-mod-filter-row">
          <div className="pf-mod-field">
            <label className="pf-mod-label" htmlFor="pf-mod-filter-status">
              Status
            </label>
            <select
              id="pf-mod-filter-status"
              className="pf-mod-select"
              value={filters.status ?? 'all'}
              onChange={(event) =>
                onChangeFilters({
                  ...filters,
                  status: event.target.value as ModerationCaseStatus | 'all',
                })
              }
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="triaged">Triaged</option>
              <option value="escalated">Escalated</option>
              <option value="action_taken">Action taken</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <div className="pf-mod-field">
            <label className="pf-mod-label" htmlFor="pf-mod-filter-severity">
              Severity
            </label>
            <select
              id="pf-mod-filter-severity"
              className="pf-mod-select"
              value={filters.severity ?? 'all'}
              onChange={(event) =>
                onChangeFilters({
                  ...filters,
                  severity: event.target.value as ModerationSeverity | 'all',
                })
              }
            >
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        <div className="pf-mod-field">
          <label className="pf-mod-label" htmlFor="pf-mod-filter-lang">
            Report language
          </label>
          <select
            id="pf-mod-filter-lang"
            className="pf-mod-select"
            value={filters.language ?? 'all'}
            onChange={(event) =>
              onChangeFilters({
                ...filters,
                language: event.target.value as ModerationLocale | 'all',
              })
            }
          >
            <option value="all">All languages</option>
            <option value="en">English</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </select>
        </div>
      </div>

      {cases.length === 0 ? (
        <p className="pf-mod-empty-list">
          No reports match the current filters.
        </p>
      ) : (
        <ul className="pf-mod-list">
          {cases.map((caseItem) => {
            const meta = formatCaseMeta(caseItem);
            const stale = isCaseStale(caseItem, staleCaseIds);
            const selected = caseItem.caseId === selectedCaseId;
            const reasonLabel = formatModerationReason(caseItem.reasonCode, locale);
            const severityTone =
              caseItem.severity === 'critical' || caseItem.severity === 'high'
                ? 'clay'
                : undefined;

            return (
              <li key={caseItem.caseId}>
                <button
                  type="button"
                  className="pf-mod-case-btn"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => onSelectCase(caseItem.caseId)}
                >
                  <span className="pf-mod-case-row">
                    <span className="pf-mod-case-id">
                      {meta.caseLabel} · {meta.versionLabel}
                    </span>
                    <span className="pf-mod-badges">
                      <span className="pf-mod-chip" data-tone={severityTone}>
                        {meta.severityLabel}
                      </span>
                      <span
                        className="pf-mod-chip"
                        data-tone={caseItem.status === 'escalated' ? 'clay' : caseItem.status === 'open' ? 'primary' : undefined}
                      >
                        {meta.statusLabel}
                      </span>
                    </span>
                  </span>

                  <span className="pf-mod-case-reason" lang={locale} dir="auto">
                    {reasonLabel}
                  </span>

                  <span className="pf-mod-case-meta">
                    <span dir="auto">{meta.roomLabel}</span>
                    <span>{meta.languageLabel}</span>
                    <span>{meta.reportedAtLabel}</span>
                  </span>

                  {(stale || caseItem.appealPending) && (
                    <span className="pf-mod-badges">
                      {stale && (
                        <span className="pf-mod-chip" data-tone="clay">
                          Stale · Refresh required
                        </span>
                      )}
                      {caseItem.appealPending && (
                        <span className="pf-mod-chip" data-tone="primary">
                          Appeal pending
                        </span>
                      )}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
