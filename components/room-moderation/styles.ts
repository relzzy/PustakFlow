export const ROOM_MODERATION_STYLES = `
.pf-mod {
  display: grid;
  gap: 20px;
  color: var(--ink);
  font-family: var(--tools);
  width: 100%;
  min-width: 0;
  padding-bottom: env(safe-area-inset-bottom);
}

.pf-mod *,
.pf-mod *::before,
.pf-mod *::after {
  box-sizing: border-box;
}

.pf-mod button,
.pf-mod input,
.pf-mod textarea,
.pf-mod select,
.pf-mod a {
  touch-action: manipulation;
}

.pf-mod :is(button, a, input, textarea, select, summary):focus-visible {
  outline: 3px solid var(--primary);
  outline-offset: 2px;
}

.pf-mod-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.pf-mod-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 16px;
}

.pf-mod-title-wrap {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.pf-mod-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.85rem, 3.4vw, 2.45rem);
  font-weight: 560;
  letter-spacing: -0.03em;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.pf-mod-title svg {
  color: var(--primary);
  flex-shrink: 0;
}

.pf-mod-subtitle {
  margin: 0;
  color: var(--muted);
  font-size: 0.96rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-mod-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pf-mod-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pf-mod-stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  font-size: 0.84rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.pf-mod-stat-pill strong {
  color: var(--ink);
}

.pf-mod-stat-pill[data-tone='clay'] {
  color: var(--clay);
  border-color: color-mix(in srgb, var(--clay) 45%, var(--line));
  background: color-mix(in srgb, var(--clay) 8%, var(--sheet));
}

.pf-mod-stat-pill[data-tone='clay'] strong {
  color: var(--clay);
}

.pf-mod-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--recess);
  color: var(--ink);
  font-size: 0.92rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-mod-banner-content {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1 1 220px;
}

.pf-mod-banner svg {
  flex-shrink: 0;
  margin-top: 2px;
}

.pf-mod-banner[data-tone='warn'],
.pf-mod-banner[data-tone='danger'] {
  border-color: color-mix(in srgb, var(--clay) 50%, var(--line));
  background: color-mix(in srgb, var(--clay) 9%, var(--sheet));
}

.pf-mod-banner[data-tone='warn'] svg,
.pf-mod-banner[data-tone='danger'] svg {
  color: var(--clay);
}

.pf-mod-banner[data-tone='info'] svg {
  color: var(--primary);
}

.pf-mod-guard-card {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 14px;
  padding: clamp(28px, 5vw, 48px) 22px;
  background: var(--sheet);
  border: 1px solid var(--line);
  border-radius: 16px;
}

.pf-mod-guard-card[data-tone='danger'] {
  border-color: color-mix(in srgb, var(--clay) 45%, var(--line));
}

.pf-mod-guard-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 999px;
  background: var(--recess);
  color: var(--primary);
}

.pf-mod-guard-card[data-tone='danger'] .pf-mod-guard-icon {
  background: color-mix(in srgb, var(--clay) 12%, var(--sheet));
  color: var(--clay);
}

.pf-mod-guard-card h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.3rem, 2.5vw, 1.7rem);
  font-weight: 560;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.pf-mod-guard-card p {
  margin: 0;
  max-width: 52ch;
  color: var(--muted);
  font-size: 0.96rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.pf-mod-shell {
  display: grid;
  grid-template-columns: minmax(270px, 340px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  min-width: 0;
}

.pf-mod-card {
  background: var(--sheet);
  border: 1px solid var(--line);
  border-radius: 16px;
  min-width: 0;
}

.pf-mod-sidebar {
  display: grid;
  gap: 14px;
  padding: 16px;
  min-width: 0;
}

.pf-mod-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-mod-section-head h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: 1.2rem;
  font-weight: 600;
  letter-spacing: -0.015em;
}

.pf-mod-count {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
  background: var(--recess);
  border-radius: 999px;
  padding: 2px 9px;
  font-variant-numeric: tabular-nums;
}

.pf-mod-filters {
  display: grid;
  gap: 10px;
}

.pf-mod-filter-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.pf-mod-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.pf-mod-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink);
}

.pf-mod-hint {
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.pf-mod-input,
.pf-mod-select,
.pf-mod-textarea {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--outline);
  background: var(--sheet);
  color: var(--ink);
  font-family: var(--tools);
  font-size: 1rem;
  line-height: 1.45;
}

.pf-mod-textarea {
  min-height: 92px;
  max-height: 240px;
  resize: vertical;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.pf-mod-input::placeholder,
.pf-mod-textarea::placeholder {
  color: var(--muted);
}

.pf-mod-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.pf-mod-case-btn {
  width: 100%;
  min-height: 52px;
  display: grid;
  gap: 6px;
  text-align: left;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--canvas);
  color: var(--ink);
  cursor: pointer;
  transition: background-color 0.16s var(--ease), border-color 0.16s var(--ease);
}

.pf-mod-case-btn:hover:not(:disabled) {
  background: var(--recess);
  border-color: var(--outline);
}

.pf-mod-case-btn[aria-current='true'] {
  background: var(--sheet);
  border-color: var(--primary);
  box-shadow: inset 3px 0 0 var(--primary);
}

.pf-mod-case-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 8px;
  min-width: 0;
}

.pf-mod-case-id {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.pf-mod-case-reason {
  font-family: var(--literary);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.pf-mod-case-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 0.8rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.pf-mod-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--recess);
  color: var(--muted);
  font-size: 0.74rem;
  font-weight: 650;
  white-space: nowrap;
}

.pf-mod-chip[data-tone='clay'] {
  color: var(--clay);
  border: 1px solid color-mix(in srgb, var(--clay) 42%, var(--line));
  background: color-mix(in srgb, var(--clay) 9%, var(--sheet));
}

.pf-mod-chip[data-tone='primary'] {
  color: var(--primary);
  border: 1px solid color-mix(in srgb, var(--primary) 36%, var(--line));
  background: color-mix(in srgb, var(--primary) 9%, var(--sheet));
}

.pf-mod-main {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.pf-mod-detail {
  display: grid;
  gap: 18px;
  padding: 20px 22px;
  min-width: 0;
}

.pf-mod-detail-head {
  display: grid;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.pf-mod-detail-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 14px;
}

.pf-mod-detail-title {
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.32rem, 2.3vw, 1.65rem);
  font-weight: 560;
  line-height: 1.28;
  overflow-wrap: anywhere;
}

.pf-mod-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pf-mod-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px 14px;
  margin: 0;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--canvas);
  border: 1px solid var(--line);
}

.pf-mod-meta-item {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.pf-mod-meta-item dt {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--muted);
}

.pf-mod-meta-item dd {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.pf-mod-section {
  display: grid;
  gap: 10px;
  padding-top: 4px;
}

.pf-mod-section h3 {
  margin: 0;
  font-family: var(--literary);
  font-size: 1.08rem;
  font-weight: 600;
}

.pf-mod-note-box {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--canvas);
  font-family: var(--literary);
  font-size: 0.98rem;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.pf-mod-excerpt-box {
  display: grid;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--recess);
}

.pf-mod-excerpt-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-mod-excerpt-body {
  margin: 0;
  padding: 12px 14px;
  border-left: 3px solid var(--clay);
  border-radius: 0 10px 10px 0;
  background: var(--sheet);
  color: var(--ink);
  font-family: var(--literary);
  font-size: 1rem;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.pf-mod-actions-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pf-mod-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 15px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-family: var(--tools);
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s var(--ease), color 0.16s var(--ease), border-color 0.16s var(--ease);
}

.pf-mod-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.pf-mod-btn[data-variant='primary'] {
  background: var(--primary);
  color: var(--on-primary);
  min-height: 46px;
}

.pf-mod-btn[data-variant='primary']:hover:not(:disabled) {
  background: var(--hover);
}

.pf-mod-btn[data-variant='outline'] {
  background: transparent;
  color: var(--primary);
  border-color: var(--outline);
}

.pf-mod-btn[data-variant='outline']:hover:not(:disabled) {
  background: var(--recess);
}

.pf-mod-btn[data-variant='quiet'] {
  background: transparent;
  color: var(--muted);
}

.pf-mod-btn[data-variant='quiet']:hover:not(:disabled) {
  background: var(--recess);
  color: var(--ink);
}

.pf-mod-btn[data-variant='danger'] {
  background: var(--clay);
  color: var(--sheet);
  min-height: 46px;
}

.pf-mod-btn[data-variant='danger']:hover:not(:disabled) {
  background: color-mix(in srgb, var(--clay) 86%, var(--ink));
}

.pf-mod-panel {
  display: grid;
  gap: 12px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--outline);
  background: var(--canvas);
}

.pf-mod-panel[data-destructive='true'] {
  border-color: color-mix(in srgb, var(--clay) 60%, var(--outline));
  background: color-mix(in srgb, var(--clay) 6%, var(--sheet));
}

.pf-mod-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-mod-panel-head h4 {
  margin: 0;
  font-family: var(--literary);
  font-size: 1.06rem;
  font-weight: 600;
}

.pf-mod-panel-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.pf-mod-error {
  margin: 0;
  color: var(--clay);
  font-size: 0.88rem;
  font-weight: 500;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.pf-mod-templates {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pf-mod-audit-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.pf-mod-audit-item {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--canvas);
  font-size: 0.86rem;
  overflow-wrap: anywhere;
}

.pf-mod-audit-top {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.pf-mod-audit-time {
  color: var(--muted);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.pf-mod-checklist {
  padding: 0 20px 16px;
}

.pf-mod-checklist-summary {
  cursor: pointer;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: var(--literary);
  font-size: 1.06rem;
  font-weight: 600;
  color: var(--ink);
  list-style: none;
}

.pf-mod-checklist-summary::-webkit-details-marker {
  display: none;
}

.pf-mod-checklist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
  margin-top: 10px;
}

.pf-mod-checklist-item {
  display: grid;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--canvas);
  overflow-wrap: anywhere;
}

.pf-mod-checklist-item h4 {
  margin: 0;
  font-family: var(--literary);
  font-size: 0.98rem;
  font-weight: 600;
}

.pf-mod-checklist-meta {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--primary);
}

.pf-mod-checklist-item ul {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 4px;
  font-size: 0.84rem;
  color: var(--muted);
  line-height: 1.45;
}

.pf-mod-empty-list {
  margin: 0;
  padding: 20px 14px;
  border-radius: 12px;
  border: 1px dashed var(--line);
  background: var(--canvas);
  color: var(--muted);
  font-size: 0.92rem;
  text-align: center;
  overflow-wrap: anywhere;
}

@media (max-width: 56rem) {
  .pf-mod-shell {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 44rem) {
  .pf-mod {
    gap: 14px;
  }

  .pf-mod-sidebar,
  .pf-mod-detail {
    padding: 14px;
  }

  .pf-mod-checklist {
    padding: 0 14px 12px;
  }

  .pf-mod-filter-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .pf-mod-btn {
    padding-inline: 12px;
  }
}

@media (max-width: 24rem) {
  .pf-mod-header {
    align-items: flex-start;
  }

  .pf-mod-sidebar,
  .pf-mod-detail {
    padding: 12px;
  }

  .pf-mod-panel {
    padding: 12px;
  }

  .pf-mod-panel-actions {
    width: 100%;
    justify-content: stretch;
  }

  .pf-mod-panel-actions .pf-mod-btn {
    flex: 1 1 auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pf-mod *,
  .pf-mod *::before,
  .pf-mod *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
