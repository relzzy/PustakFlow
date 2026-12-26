'use client';

import { useState, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flag,
  MessageSquareText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  BAN_DURATION_PRESETS,
  MAX_AUDIT_NOTE_LENGTH,
  MAX_REPORTER_FEEDBACK_LENGTH,
  MODERATION_REASON_OPTIONS,
  REPORTER_FEEDBACK_TEMPLATES,
  SLOW_MODE_PRESETS,
  buildModerationActionIntent,
  formatCaseMeta,
  formatDurationSeconds,
  formatModerationReason,
  formatModerationTimestamp,
  hasCapabilityForAction,
  isCaseActionBusy,
  isCaseRefreshing,
  isCaseStale,
  requiresConfirmation,
  sanitizeReporterRef,
  sanitizeSensitiveExcerpt,
  validateReporterFeedback,
  type ModerationAccessState,
  type ModerationActionIntent,
  type ModerationActionType,
  type ModerationBusyState,
  type ModerationCapabilities,
  type ModerationCase,
  type ModerationLocale,
  type ModerationReasonCode,
} from '@/lib/room-moderation';

type ActionMeta = {
  action: ModerationActionType;
  label: string;
  confirmLabel: string;
  description: string;
  destructive: boolean;
};

const ACTION_META: readonly ActionMeta[] = [
  {
    action: 'triage',
    label: 'Triage',
    confirmLabel: 'Save triage',
    description: 'Mark this report as reviewed and record your triage reason code.',
    destructive: false,
  },
  {
    action: 'set_slow_mode',
    label: 'Slow mode',
    confirmLabel: 'Apply slow mode',
    description: 'Temporarily pace posting in this study room. Every update is version-checked and audited.',
    destructive: false,
  },
  {
    action: 'send_reporter_feedback',
    label: 'Send reporter feedback',
    confirmLabel: 'Send feedback',
    description: 'Send a non-revealing update to the reporter. Never disclose ban durations, warnings, or internal notes.',
    destructive: false,
  },
  {
    action: 'remove_content',
    label: 'Remove content',
    confirmLabel: 'Confirm remove content',
    description: 'Removing the reported message hides it for all room participants. Confirm only after checking the case version.',
    destructive: true,
  },
  {
    action: 'ban_member',
    label: 'Ban member',
    confirmLabel: 'Confirm ban member',
    description: 'Banning removes this member’s posting access for the selected bounded duration. Requires a documented reason code.',
    destructive: true,
  },
  {
    action: 'escalate',
    label: 'Escalate / Appeal',
    confirmLabel: 'Confirm escalate',
    description: 'Route this case to the escalation or independent appeal reviewer with a neutral reason code.',
    destructive: true,
  },
  {
    action: 'close_case',
    label: 'Close case',
    confirmLabel: 'Confirm close case',
    description: 'Close this report after confirming server actions and feedback are complete.',
    destructive: true,
  },
];

function renderActionIcon(action: ModerationActionType) {
  switch (action) {
    case 'triage':
      return <Flag size={16} aria-hidden="true" />;
    case 'remove_content':
      return <Trash2 size={16} aria-hidden="true" />;
    case 'set_slow_mode':
      return <Clock size={16} aria-hidden="true" />;
    case 'ban_member':
      return <Ban size={16} aria-hidden="true" />;
    case 'escalate':
      return <ArrowUpCircle size={16} aria-hidden="true" />;
    case 'close_case':
      return <CheckCircle2 size={16} aria-hidden="true" />;
    case 'send_reporter_feedback':
      return <MessageSquareText size={16} aria-hidden="true" />;
  }
}

type CaseDetailPanelProps = {
  access: ModerationAccessState;
  capabilities: ModerationCapabilities;
  caseItem: ModerationCase;
  staleCaseIds?: readonly string[];
  busy?: ModerationBusyState;
  locale: ModerationLocale;
  now?: string | number;
  createClientActionId?: () => string;
  onAction: (intent: ModerationActionIntent) => void;
  onRefreshCase?: (caseId: string) => void;
  onAnnounce: (message: string) => void;
};

export function CaseDetailPanel({
  access,
  capabilities,
  caseItem,
  staleCaseIds,
  busy,
  locale,
  now,
  createClientActionId,
  onAction,
  onRefreshCase,
  onAnnounce,
}: CaseDetailPanelProps) {
  const [excerptRevealed, setExcerptRevealed] = useState(false);
  const [showUnredactedExcerpt, setShowUnredactedExcerpt] = useState(false);
  const [activeAction, setActiveAction] = useState<ModerationActionType | null>(null);
  const [reasonCode, setReasonCode] = useState<ModerationReasonCode>(caseItem.reasonCode);
  const [auditNote, setAuditNote] = useState('');
  const [slowModeSeconds, setSlowModeSeconds] = useState<number>(
    caseItem.roomSlowModeSeconds && caseItem.roomSlowModeSeconds > 0
      ? caseItem.roomSlowModeSeconds
      : 60,
  );
  const [banDurationSeconds, setBanDurationSeconds] = useState<number>(86400);
  const [reporterFeedback, setReporterFeedback] = useState<string>(
    REPORTER_FEEDBACK_TEMPLATES[0].text,
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const meta = formatCaseMeta(caseItem);
  const stale = isCaseStale(caseItem, staleCaseIds);
  const anyBusy = isCaseActionBusy(busy, caseItem.caseId);
  const refreshing = isCaseRefreshing(busy, caseItem.caseId);
  const reasonLabel = formatModerationReason(caseItem.reasonCode, locale);
  const visibleActions = ACTION_META.filter((entry) =>
    hasCapabilityForAction(capabilities, entry.action),
  );
  const activeMeta = activeAction
    ? visibleActions.find((entry) => entry.action === activeAction)
    : undefined;

  const safeReporterNote = caseItem.reporterNote
    ? sanitizeSensitiveExcerpt(caseItem.reporterNote, { showSensitiveContent: false })
    : '';
  const displayedExcerpt = excerptRevealed
    ? sanitizeSensitiveExcerpt(caseItem.excerpt, {
        showSensitiveContent: showUnredactedExcerpt,
      })
    : '';

  const feedbackCheck =
    activeAction === 'send_reporter_feedback'
      ? validateReporterFeedback(reporterFeedback)
      : undefined;

  function openAction(action: ModerationActionType) {
    if (stale || anyBusy || !hasCapabilityForAction(capabilities, action)) return;
    setLocalError(null);
    setReasonCode(caseItem.reasonCode);
    setAuditNote('');
    if (action === 'set_slow_mode') {
      setSlowModeSeconds(
        caseItem.roomSlowModeSeconds && caseItem.roomSlowModeSeconds > 0
          ? caseItem.roomSlowModeSeconds
          : 60,
      );
    }
    setActiveAction(action);
  }

  function closeActionPanel() {
    setActiveAction(null);
    setLocalError(null);
    onAnnounce('Action cancelled.');
  }

  function handlePanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeActionPanel();
    }
  }

  function submitActiveAction() {
    if (!activeMeta) return;
    if (isCaseActionBusy(busy, caseItem.caseId, activeMeta.action)) {
      setLocalError('An action is already in flight for this case.');
      return;
    }

    const requestedAt =
      typeof now === 'number'
        ? new Date(now).toISOString()
        : typeof now === 'string' && Number.isFinite(Date.parse(now))
          ? new Date(Date.parse(now)).toISOString()
          : new Date().toISOString();

    const result = buildModerationActionIntent({
      access,
      capabilities,
      caseItem,
      staleCaseIds,
      busy,
      action: activeMeta.action,
      reasonCode,
      note: auditNote,
      durationSeconds:
        activeMeta.action === 'set_slow_mode'
          ? slowModeSeconds
          : activeMeta.action === 'ban_member'
            ? banDurationSeconds
            : undefined,
      reporterFeedback:
        activeMeta.action === 'send_reporter_feedback' ? reporterFeedback : undefined,
      clientActionId: createClientActionId?.(),
      requestedAt,
    });

    if (!result.ok) {
      setLocalError(result.error);
      onAnnounce(result.error);
      return;
    }

    setLocalError(null);
    setActiveAction(null);
    setAuditNote('');
    onAction(result.intent);
    onAnnounce(`${activeMeta.label} submitted for ${meta.caseLabel}.`);
  }

  const severityTone =
    caseItem.severity === 'critical' || caseItem.severity === 'high'
      ? 'clay'
      : undefined;

  return (
    <article
      className="pf-mod-card pf-mod-detail"
      aria-labelledby={`pf-mod-case-heading-${caseItem.caseId}`}
    >
      <header className="pf-mod-detail-head">
        <div className="pf-mod-detail-title-row">
          <h2
            id={`pf-mod-case-heading-${caseItem.caseId}`}
            className="pf-mod-detail-title"
            lang={locale}
            dir="auto"
          >
            {reasonLabel}
          </h2>
          <div className="pf-mod-badges">
            <span className="pf-mod-chip" data-tone={severityTone}>
              {meta.severityLabel}
            </span>
            <span
              className="pf-mod-chip"
              data-tone={
                caseItem.status === 'escalated'
                  ? 'clay'
                  : caseItem.status === 'open'
                    ? 'primary'
                    : undefined
              }
            >
              {meta.statusLabel}
            </span>
            <span className="pf-mod-chip">{meta.versionLabel}</span>
            {caseItem.appealPending && (
              <span className="pf-mod-chip" data-tone="primary">
                Appeal pending
              </span>
            )}
          </div>
        </div>

        <dl className="pf-mod-meta-grid">
          <div className="pf-mod-meta-item">
            <dt>Case ID</dt>
            <dd>{meta.caseLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Report ID</dt>
            <dd>{meta.reportLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Study room</dt>
            <dd dir="auto">{meta.roomLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Reported alias</dt>
            <dd dir="auto">{meta.authorLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Reporter ref (opaque)</dt>
            <dd>{meta.reporterLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Language</dt>
            <dd>{meta.languageLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Reported at</dt>
            <dd>{meta.reportedAtLabel}</dd>
          </div>
          <div className="pf-mod-meta-item">
            <dt>Room slow mode</dt>
            <dd>{formatDurationSeconds(caseItem.roomSlowModeSeconds)}</dd>
          </div>
        </dl>
      </header>

      {stale && (
        <div className="pf-mod-banner" data-tone="warn" role="alert">
          <div className="pf-mod-banner-content">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>
              This report is stale because a newer case version exists on the server.
              Mutating actions are paused until you refresh this case.
            </span>
          </div>
          {onRefreshCase && (
            <button
              type="button"
              className="pf-mod-btn"
              data-variant="outline"
              disabled={refreshing}
              onClick={() => onRefreshCase(caseItem.caseId)}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {refreshing ? 'Refreshing…' : 'Refresh case'}
            </button>
          )}
        </div>
      )}

      {safeReporterNote && (
        <section className="pf-mod-section" aria-label="Reporter context">
          <h3>Reporter note</h3>
          <p className="pf-mod-note-box" lang={caseItem.language} dir="auto">
            {safeReporterNote}
          </p>
        </section>
      )}

      {caseItem.excerpt && (
        <section className="pf-mod-excerpt-box" aria-label="Reported message excerpt">
          <div className="pf-mod-excerpt-head">
            <h3>Reported excerpt</h3>
            <button
              type="button"
              className="pf-mod-btn"
              data-variant="outline"
              aria-expanded={excerptRevealed}
              onClick={() => {
                setExcerptRevealed((prev) => {
                  const next = !prev;
                  if (!next) setShowUnredactedExcerpt(false);
                  return next;
                });
              }}
            >
              {excerptRevealed ? (
                <>
                  <EyeOff size={16} aria-hidden="true" />
                  Hide reported excerpt
                </>
              ) : (
                <>
                  <Eye size={16} aria-hidden="true" />
                  Reveal reported excerpt
                </>
              )}
            </button>
          </div>

          {excerptRevealed ? (
            <>
              <blockquote
                className="pf-mod-excerpt-body"
                lang={caseItem.language}
                dir="auto"
              >
                {displayedExcerpt || 'No text excerpt recorded.'}
              </blockquote>
              <div className="pf-mod-panel-actions">
                <button
                  type="button"
                  className="pf-mod-btn"
                  data-variant="quiet"
                  aria-pressed={showUnredactedExcerpt}
                  onClick={() => setShowUnredactedExcerpt((prev) => !prev)}
                >
                  {showUnredactedExcerpt
                    ? 'Redact contact details'
                    : 'Show redacted contact details'}
                </button>
              </div>
            </>
          ) : (
            <p className="pf-mod-hint">
              Hidden by default to limit exposure to harmful or private text. Reveal only when needed for review.
            </p>
          )}
        </section>
      )}

      <section className="pf-mod-section" aria-label="Moderation actions">
        <h3>Moderator actions</h3>
        {visibleActions.length === 0 ? (
          <p className="pf-mod-hint">
            Read-only access: no mutating moderation capabilities were granted for this session.
          </p>
        ) : (
          <div className="pf-mod-actions-grid">
            {visibleActions.map((entry) => {
              const disabled =
                stale || isCaseActionBusy(busy, caseItem.caseId, entry.action) || anyBusy;
              const variant =
                activeAction === entry.action
                  ? entry.destructive
                    ? 'danger'
                    : 'primary'
                  : 'outline';
              return (
                <button
                  key={entry.action}
                  type="button"
                  className="pf-mod-btn"
                  data-variant={variant}
                  disabled={disabled}
                  aria-expanded={activeAction === entry.action}
                  onClick={() => openAction(entry.action)}
                >
                  {renderActionIcon(entry.action)}
                  {isCaseActionBusy(busy, caseItem.caseId, entry.action)
                    ? 'Working…'
                    : entry.label}
                </button>
              );
            })}
          </div>
        )}

        {activeMeta && (
          <div
            className="pf-mod-panel"
            data-destructive={activeMeta.destructive ? 'true' : 'false'}
            role="region"
            aria-label={`${activeMeta.label} confirmation`}
            onKeyDown={handlePanelKeyDown}
          >
            <div className="pf-mod-panel-head">
              <h4>
                {requiresConfirmation(activeMeta.action)
                  ? `Confirm: ${activeMeta.label}`
                  : activeMeta.label}
              </h4>
              <span className="pf-mod-chip">{meta.versionLabel}</span>
            </div>

            <p className="pf-mod-hint">{activeMeta.description}</p>

            <div className="pf-mod-field">
              <label className="pf-mod-label" htmlFor="pf-mod-reason-select">
                Reason code
              </label>
              <select
                id="pf-mod-reason-select"
                className="pf-mod-select"
                value={reasonCode}
                onChange={(event) =>
                  setReasonCode(event.target.value as ModerationReasonCode)
                }
              >
                {MODERATION_REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.localizedLabels[locale] ?? opt.label}
                  </option>
                ))}
              </select>
            </div>

            {activeMeta.action === 'set_slow_mode' && (
              <div className="pf-mod-field">
                <label className="pf-mod-label" htmlFor="pf-mod-slow-mode">
                  Slow-mode interval
                </label>
                <select
                  id="pf-mod-slow-mode"
                  className="pf-mod-select"
                  value={slowModeSeconds}
                  onChange={(event) => setSlowModeSeconds(Number(event.target.value))}
                >
                  {SLOW_MODE_PRESETS.map((preset) => (
                    <option key={preset.seconds} value={preset.seconds}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeMeta.action === 'ban_member' && (
              <div className="pf-mod-field">
                <label className="pf-mod-label" htmlFor="pf-mod-ban-duration">
                  Ban duration (bounded)
                </label>
                <select
                  id="pf-mod-ban-duration"
                  className="pf-mod-select"
                  value={banDurationSeconds}
                  onChange={(event) => setBanDurationSeconds(Number(event.target.value))}
                >
                  {BAN_DURATION_PRESETS.map((preset) => (
                    <option key={preset.seconds} value={preset.seconds}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeMeta.action === 'send_reporter_feedback' && (
              <div className="pf-mod-field">
                <span className="pf-mod-label">Non-revealing templates</span>
                <div className="pf-mod-templates">
                  {REPORTER_FEEDBACK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className="pf-mod-btn"
                      data-variant={reporterFeedback === tpl.text ? 'primary' : 'outline'}
                      onClick={() => {
                        setReporterFeedback(tpl.text);
                        setLocalError(null);
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
                <label className="pf-mod-label" htmlFor="pf-mod-feedback-text">
                  Reporter feedback message
                </label>
                <textarea
                  id="pf-mod-feedback-text"
                  className="pf-mod-textarea"
                  value={reporterFeedback}
                  maxLength={MAX_REPORTER_FEEDBACK_LENGTH}
                  dir="auto"
                  onChange={(event) => {
                    setReporterFeedback(event.target.value);
                    setLocalError(null);
                  }}
                />
                {feedbackCheck && !feedbackCheck.ok && (
                  <p className="pf-mod-error" role="alert">
                    {feedbackCheck.reason}
                  </p>
                )}
              </div>
            )}

            <div className="pf-mod-field">
              <label className="pf-mod-label" htmlFor="pf-mod-audit-note">
                Internal audit note (optional, never sent to reporter)
              </label>
              <textarea
                id="pf-mod-audit-note"
                className="pf-mod-textarea"
                value={auditNote}
                maxLength={MAX_AUDIT_NOTE_LENGTH}
                dir="auto"
                placeholder="Add concise neutral context for the audit log…"
                onChange={(event) => setAuditNote(event.target.value)}
              />
            </div>

            {localError && (
              <p className="pf-mod-error" role="alert">
                {localError}
              </p>
            )}

            <div className="pf-mod-panel-actions">
              <button
                type="button"
                className="pf-mod-btn"
                data-variant="quiet"
                onClick={closeActionPanel}
              >
                Cancel
              </button>
              <button
                type="button"
                className="pf-mod-btn"
                data-variant={activeMeta.destructive ? 'danger' : 'primary'}
                disabled={
                  stale ||
                  anyBusy ||
                  (activeMeta.action === 'send_reporter_feedback' &&
                    feedbackCheck !== undefined &&
                    !feedbackCheck.ok)
                }
                onClick={submitActiveAction}
              >
                {activeMeta.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </section>

      {caseItem.auditTrail && caseItem.auditTrail.length > 0 && (
        <section className="pf-mod-section" aria-label="Case audit history">
          <h3>Audit history</h3>
          <ol className="pf-mod-audit-list">
            {caseItem.auditTrail.map((entry) => (
              <li key={entry.entryId} className="pf-mod-audit-item">
                <div className="pf-mod-audit-top">
                  <strong>
                    {entry.action.replace(/_/g, ' ')} · {sanitizeReporterRef(entry.actorRef)}
                  </strong>
                  <span className="pf-mod-audit-time">
                    {formatModerationTimestamp(entry.occurredAt)}
                  </span>
                </div>
                <span dir="auto">{sanitizeSensitiveExcerpt(entry.summary, { showSensitiveContent: false })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
