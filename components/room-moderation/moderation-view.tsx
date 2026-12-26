'use client';

import { useState } from 'react';
import { AlertCircle, Clock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  canAccessModerationQueue,
  filterModerationCases,
  getModerationQueueCounts,
  resolveCapabilities,
  sortModerationCases,
  type ModerationCapabilities,
  type ModerationQueueFilters,
} from '@/lib/room-moderation';
import { CaseDetailPanel } from './case-detail';
import { CaseListSidebar } from './case-list';
import { CoverageChecklistPanel } from './checklist-panel';
import { ROOM_MODERATION_STYLES } from './styles';
import type { ModerationProps } from './types';

function ModerationWorkspace(
  props: ModerationProps & { resolvedCapabilities: ModerationCapabilities },
) {
  const {
    access,
    resolvedCapabilities,
    cases,
    selectedCaseId,
    staleCaseIds,
    busy,
    statusMessage,
    errorMessage,
    locale = 'en',
    now,
    createClientActionId,
    onSelectCase,
    onAction,
    onRefreshCase,
    onRefreshQueue,
  } = props;

  const [filters, setFilters] = useState<ModerationQueueFilters>({
    query: '',
    status: 'all',
    severity: 'all',
    language: 'all',
  });
  const [localAnnouncement, setLocalAnnouncement] = useState('');

  const authorized = canAccessModerationQueue(access, resolvedCapabilities);
  const orderedCases = sortModerationCases(cases);
  const filteredCases = filterModerationCases(orderedCases, filters);
  const counts = getModerationQueueCounts(orderedCases, staleCaseIds);

  const activeCase =
    filteredCases.find((item) => item.caseId === selectedCaseId) ??
    orderedCases.find((item) => item.caseId === selectedCaseId) ??
    filteredCases[0] ??
    orderedCases[0];

  const liveNotice = errorMessage || statusMessage || localAnnouncement;

  return (
    <div className="pf-mod">
      <style>{ROOM_MODERATION_STYLES}</style>

      <div className="pf-mod-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveNotice}
      </div>

      <header className="pf-mod-header">
        <div className="pf-mod-title-wrap">
          <h1 className="pf-mod-title">
            <ShieldCheck size={28} aria-hidden="true" />
            Moderation queue
          </h1>
          <p className="pf-mod-subtitle">
            Triage room reports, protect reporter identity, and record audited actions.
          </p>
        </div>

        {authorized && onRefreshQueue && (
          <div className="pf-mod-header-actions">
            <button
              type="button"
              className="pf-mod-btn"
              data-variant="outline"
              disabled={busy?.refreshingQueue || busy?.global}
              onClick={onRefreshQueue}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {busy?.refreshingQueue ? 'Refreshing…' : 'Refresh queue'}
            </button>
          </div>
        )}
      </header>

      {errorMessage && (
        <div className="pf-mod-banner" data-tone="danger" role="alert">
          <div className="pf-mod-banner-content">
            <AlertCircle size={18} aria-hidden="true" />
            <span dir="auto">{errorMessage}</span>
          </div>
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div className="pf-mod-banner" data-tone="info">
          <div className="pf-mod-banner-content">
            <AlertCircle size={18} aria-hidden="true" />
            <span dir="auto">{statusMessage}</span>
          </div>
        </div>
      )}

      {access === 'pending' && (
        <section className="pf-mod-guard-card" aria-label="Checking moderator access">
          <span className="pf-mod-guard-icon">
            <Clock size={24} aria-hidden="true" />
          </span>
          <h2>Verifying moderator permissions</h2>
          <p>
            Checking explicit server capabilities before loading any reports or sensitive details.
          </p>
        </section>
      )}

      {access !== 'pending' && !authorized && (
        <section
          className="pf-mod-guard-card"
          data-tone="danger"
          role="alert"
          aria-label="Moderator access unavailable"
        >
          <span className="pf-mod-guard-icon">
            <ShieldAlert size={24} aria-hidden="true" />
          </span>
          <h2>
            {access === 'revoked'
              ? 'Moderator access was revoked'
              : 'Moderator queue access required'}
          </h2>
          <p>
            {access === 'revoked'
              ? 'Your session no longer holds active moderator capabilities. All queued cases, drafts, and revealed details have been cleared immediately.'
              : 'This account does not have server-granted permission to view the moderation queue. No report details or actions are available.'}
          </p>
        </section>
      )}

      {authorized && (
        <>
          <div className="pf-mod-stats" aria-label="Queue summary">
            <span className="pf-mod-stat-pill">
              Total <strong>{counts.total}</strong>
            </span>
            <span className="pf-mod-stat-pill">
              Open <strong>{counts.open}</strong>
            </span>
            <span className="pf-mod-stat-pill" data-tone={counts.criticalOrHigh > 0 ? 'clay' : undefined}>
              Critical / High <strong>{counts.criticalOrHigh}</strong>
            </span>
            <span className="pf-mod-stat-pill" data-tone={counts.escalated > 0 ? 'clay' : undefined}>
              Escalated <strong>{counts.escalated}</strong>
            </span>
            {counts.stale > 0 && (
              <span className="pf-mod-stat-pill" data-tone="clay">
                Stale <strong>{counts.stale}</strong>
              </span>
            )}
          </div>

          <CoverageChecklistPanel />

          {orderedCases.length === 0 ? (
            <section className="pf-mod-guard-card" aria-label="Empty moderation queue">
              <span className="pf-mod-guard-icon">
                <ShieldCheck size={24} aria-hidden="true" />
              </span>
              <h2>Queue is clear</h2>
              <p>
                There are no reported study-room items awaiting moderator review right now.
              </p>
            </section>
          ) : (
            <div className="pf-mod-shell">
              <CaseListSidebar
                cases={filteredCases}
                totalCount={orderedCases.length}
                selectedCaseId={activeCase?.caseId}
                staleCaseIds={staleCaseIds}
                filters={filters}
                locale={locale}
                onChangeFilters={setFilters}
                onSelectCase={onSelectCase}
              />

              <div className="pf-mod-main">
                {activeCase ? (
                  <CaseDetailPanel
                    key={`${activeCase.caseId}\u0000${activeCase.caseVersion}`}
                    access={access}
                    capabilities={resolvedCapabilities}
                    caseItem={activeCase}
                    staleCaseIds={staleCaseIds}
                    busy={busy}
                    locale={locale}
                    now={now}
                    createClientActionId={createClientActionId}
                    onAction={onAction}
                    onRefreshCase={onRefreshCase}
                    onAnnounce={setLocalAnnouncement}
                  />
                ) : (
                  <section className="pf-mod-card pf-mod-detail">
                    <p className="pf-mod-empty-list">
                      Select a report from the queue to inspect metadata and available actions.
                    </p>
                  </section>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Controlled moderator triage, content removal, slow-mode, ban, escalation,
 * and reporter feedback view.
 *
 * Fail-closed: requires explicit `access === 'authorized'` and
 * `capabilities.canViewQueue === true` from the server. Keyed on `scopeKey`,
 * `access`, and `canViewQueue` so account switches or revocations immediately
 * wipe all local drafts, confirmations, and revealed excerpts.
 */
export function ModerationView(props: ModerationProps) {
  const resolvedCapabilities = resolveCapabilities(props.capabilities);
  const workspaceKey = `${props.scopeKey ?? ''}\u0000${props.access}\u0000${resolvedCapabilities.canViewQueue ? '1' : '0'}`;
  return (
    <ModerationWorkspace
      key={workspaceKey}
      {...props}
      resolvedCapabilities={resolvedCapabilities}
    />
  );
}
