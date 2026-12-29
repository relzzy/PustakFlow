export const ROOMS_VIEW_STYLES = `
.pf-rooms {
  display: grid;
  gap: 20px;
  color: var(--ink);
  font-family: var(--tools);
  width: 100%;
  min-width: 0;
  padding-bottom: env(safe-area-inset-bottom);
}

.pf-rooms *,
.pf-rooms *::before,
.pf-rooms *::after {
  box-sizing: border-box;
}

.pf-rooms button,
.pf-rooms input,
.pf-rooms textarea,
.pf-rooms select,
.pf-rooms a {
  touch-action: manipulation;
}

.pf-rooms :is(button, a, input, textarea, select):focus-visible {
  outline: 3px solid var(--primary);
  outline-offset: 2px;
}

.pf-rooms-sr-only {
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

.pf-rooms-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.pf-rooms-title-wrap {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.pf-rooms-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.9rem, 3.6vw, 2.5rem);
  font-weight: 560;
  letter-spacing: -0.03em;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.pf-rooms-title svg {
  color: var(--clay);
  flex-shrink: 0;
}

.pf-rooms-subtitle {
  margin: 0;
  color: var(--muted);
  font-size: 0.98rem;
  overflow-wrap: anywhere;
}

.pf-rooms-conn-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
}

.pf-rooms-conn-pill[data-state='online'] {
  color: var(--primary);
}

.pf-rooms-conn-pill[data-state='reconnecting'],
.pf-rooms-conn-pill[data-state='offline'] {
  color: var(--clay);
  border-color: color-mix(in srgb, var(--clay) 45%, var(--line));
}

.pf-rooms-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--recess);
  color: var(--ink);
  font-size: 0.92rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-rooms-banner[data-tone='warn'],
.pf-rooms-banner[data-tone='danger'] {
  border-color: color-mix(in srgb, var(--clay) 50%, var(--line));
  background: color-mix(in srgb, var(--clay) 9%, var(--sheet));
  color: var(--ink);
}

.pf-rooms-banner[data-tone='warn'] svg,
.pf-rooms-banner[data-tone='danger'] svg {
  color: var(--clay);
  flex-shrink: 0;
}

.pf-rooms-banner[data-tone='info'] svg {
  color: var(--primary);
  flex-shrink: 0;
}

.pf-rooms-empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 16px;
  padding: clamp(28px, 5vw, 48px) 22px;
  background: var(--sheet);
  border: 1px solid var(--line);
  border-radius: 16px;
}

.pf-rooms-empty-card h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.35rem, 2.6vw, 1.75rem);
  font-weight: 560;
  letter-spacing: -0.02em;
}

.pf-rooms-empty-card p {
  margin: 0;
  max-width: 48ch;
  color: var(--muted);
  font-size: 0.98rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.pf-rooms-shell {
  display: grid;
  grid-template-columns: minmax(260px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  min-width: 0;
}

.pf-rooms-card {
  background: var(--sheet);
  border: 1px solid var(--line);
  border-radius: 16px;
  min-width: 0;
}

.pf-rooms-sidebar {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.pf-rooms-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 16px 18px 10px;
}

.pf-rooms-section-head h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: 1.18rem;
  font-weight: 600;
  letter-spacing: -0.015em;
}

.pf-rooms-section-count {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
  background: var(--recess);
  border-radius: 999px;
  padding: 2px 9px;
  font-variant-numeric: tabular-nums;
}

.pf-rooms-list {
  list-style: none;
  margin: 0;
  padding: 0 10px 12px;
  display: grid;
  gap: 6px;
}

.pf-rooms-list-btn {
  width: 100%;
  min-height: 52px;
  display: grid;
  gap: 4px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ink);
  transition:
    background-color 160ms cubic-bezier(0.23, 1, 0.32, 1),
    border-color 160ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}

.pf-rooms-list-btn:active:not(:disabled) {
  transform: scale(0.98);
}

@media (hover: hover) and (pointer: fine) {
  .pf-rooms-list-btn:hover:not(:disabled) {
    background: var(--recess);
  }
}

.pf-rooms-list-btn[aria-current='true'] {
  background: var(--recess);
  border-color: var(--primary);
}

.pf-rooms-list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.pf-rooms-list-name {
  font-family: var(--literary);
  font-size: 1.02rem;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
  min-width: 0;
}

.pf-rooms-list-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 0.8rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.pf-rooms-badges {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.pf-rooms-unread {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--clay);
  color: var(--sheet);
  font-size: 0.75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.pf-rooms-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--recess);
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.pf-rooms-chip[data-tone='clay'] {
  color: var(--clay);
  border: 1px solid color-mix(in srgb, var(--clay) 40%, var(--line));
  background: color-mix(in srgb, var(--clay) 8%, var(--sheet));
}

.pf-rooms-chip[data-tone='primary'] {
  color: var(--primary);
  border: 1px solid color-mix(in srgb, var(--primary) 35%, var(--line));
  background: color-mix(in srgb, var(--primary) 8%, var(--sheet));
}

.pf-rooms-guidance {
  padding: 16px 18px;
  display: grid;
  gap: 8px;
  border-left: 3px solid var(--primary);
}

.pf-rooms-guidance h3 {
  margin: 0;
  font-family: var(--literary);
  font-size: 1.05rem;
  font-weight: 600;
}

.pf-rooms-guidance p {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-rooms-main {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.pf-rooms-preview {
  padding: 22px 24px;
  display: grid;
  gap: 18px;
}

.pf-rooms-preview-head {
  display: grid;
  gap: 6px;
}

.pf-rooms-preview-head h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.35rem, 2.5vw, 1.75rem);
  font-weight: 560;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.pf-rooms-preview-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 0.88rem;
}

.pf-rooms-preview-summary {
  margin: 0;
  color: var(--ink);
  font-family: var(--literary);
  font-size: 1.06rem;
  line-height: 1.65;
  max-width: 66ch;
  overflow-wrap: anywhere;
}

.pf-rooms-rules {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--recess);
  border: 1px solid var(--line);
  display: grid;
  gap: 8px;
}

.pf-rooms-rules h3 {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink);
}

.pf-rooms-rules ul {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 5px;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-rooms-join-form {
  display: grid;
  gap: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.pf-rooms-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.pf-rooms-label {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--ink);
}

.pf-rooms-hint {
  font-size: 0.82rem;
  color: var(--muted);
  line-height: 1.45;
  margin: 0;
  overflow-wrap: anywhere;
}

.pf-rooms-error {
  margin: 0;
  color: var(--clay);
  font-size: 0.86rem;
  font-weight: 500;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.pf-rooms-input,
.pf-rooms-textarea,
.pf-rooms-select {
  width: 100%;
  min-height: 46px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--outline);
  background: var(--sheet);
  color: var(--ink);
  font-family: var(--tools);
  font-size: 1rem;
  line-height: 1.45;
}

.pf-rooms-textarea {
  min-height: 84px;
  max-height: 220px;
  resize: vertical;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.pf-rooms-input::placeholder,
.pf-rooms-textarea::placeholder {
  color: var(--muted);
}

.pf-rooms-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-family: var(--tools);
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 160ms cubic-bezier(0.23, 1, 0.32, 1),
    color 160ms cubic-bezier(0.23, 1, 0.32, 1),
    border-color 160ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}

.pf-rooms-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.pf-rooms-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.pf-rooms-btn[data-variant='primary'] {
  background: var(--primary);
  color: var(--on-primary);
  min-height: 46px;
  padding-inline: 20px;
}

.pf-rooms-btn[data-variant='primary']:hover:not(:disabled) {
  background: var(--hover);
}

.pf-rooms-btn[data-variant='outline'] {
  background: transparent;
  color: var(--primary);
  border-color: var(--outline);
}

.pf-rooms-btn[data-variant='outline']:hover:not(:disabled) {
  background: var(--recess);
}

.pf-rooms-btn[data-variant='quiet'] {
  background: transparent;
  color: var(--muted);
}

.pf-rooms-btn[data-variant='quiet']:hover:not(:disabled) {
  background: var(--recess);
  color: var(--ink);
}

.pf-rooms-btn[data-variant='danger'] {
  background: var(--clay);
  color: var(--sheet);
}

.pf-rooms-btn[data-variant='danger']:hover:not(:disabled) {
  background: color-mix(in srgb, var(--clay) 86%, var(--ink));
}

.pf-rooms-btn-sm {
  min-height: 44px;
  padding: 0 11px;
  font-size: 0.84rem;
}

.pf-rooms-thread-card {
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  min-width: 0;
  overflow: hidden;
}

.pf-rooms-thread-head {
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--line);
  display: grid;
  gap: 12px;
}

.pf-rooms-thread-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 16px;
}

.pf-rooms-thread-titles {
  display: grid;
  gap: 4px;
  min-width: 0;
  flex: 1 1 220px;
}

.pf-rooms-thread-titles h2 {
  margin: 0;
  font-family: var(--literary);
  font-size: clamp(1.3rem, 2.2vw, 1.65rem);
  font-weight: 560;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.pf-rooms-thread-titles p {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.pf-rooms-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pf-rooms-confirm-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--clay) 45%, var(--line));
  background: color-mix(in srgb, var(--clay) 8%, var(--sheet));
  font-size: 0.88rem;
  overflow-wrap: anywhere;
}

.pf-rooms-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pf-rooms-thread-status {
  padding: 0 20px;
  display: grid;
  gap: 8px;
}

.pf-rooms-thread-status:not(:empty) {
  padding-top: 12px;
}

.pf-rooms-stream-wrap {
  display: grid;
  gap: 12px;
  padding: 14px 20px 18px;
  min-width: 0;
}

.pf-rooms-older-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-rooms-stream {
  display: grid;
  gap: 12px;
  max-height: clamp(280px, 52vh, 560px);
  overflow-y: auto;
  padding-right: 4px;
  min-width: 0;
}

.pf-rooms-stream-empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--muted);
  background: var(--canvas);
  border: 1px dashed var(--line);
  border-radius: 12px;
  font-size: 0.94rem;
  overflow-wrap: anywhere;
}

.pf-rooms-message {
  display: grid;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--canvas);
  min-width: 0;
}

.pf-rooms-message[data-self='true'] {
  background: color-mix(in srgb, var(--primary) 6%, var(--sheet));
  border-color: color-mix(in srgb, var(--primary) 28%, var(--line));
}

.pf-rooms-message[data-failed='true'] {
  border-color: color-mix(in srgb, var(--clay) 55%, var(--line));
  background: color-mix(in srgb, var(--clay) 6%, var(--sheet));
}

.pf-rooms-message[data-muted='true'],
.pf-rooms-message[data-deleted='true'] {
  background: var(--recess);
}

.pf-rooms-msg-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
  min-width: 0;
}

.pf-rooms-msg-author-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.pf-rooms-alias {
  font-weight: 700;
  font-size: 0.92rem;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.pf-rooms-time {
  font-size: 0.78rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.pf-rooms-reply-quote {
  display: grid;
  gap: 2px;
  padding: 7px 10px;
  border-left: 3px solid var(--clay);
  border-radius: 0 8px 8px 0;
  background: var(--sheet);
  color: var(--muted);
  font-size: 0.84rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.pf-rooms-reply-quote strong {
  color: var(--ink);
  font-size: 0.8rem;
}

.pf-rooms-body {
  margin: 0;
  font-family: var(--literary);
  font-size: 1rem;
  line-height: 1.68;
  color: var(--ink);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: normal;
  max-width: 68ch;
}

.pf-rooms-placeholder {
  margin: 0;
  color: var(--muted);
  font-style: italic;
  font-size: 0.92rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.pf-rooms-msg-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pf-rooms-msg-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.pf-rooms-status-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
}

.pf-rooms-status-tag[data-status='failed'] {
  color: var(--clay);
}

.pf-rooms-status-tag[data-status='sent'] {
  color: var(--primary);
}

.pf-rooms-report-form {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--sheet);
}

.pf-rooms-report-form h4 {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 700;
}

.pf-rooms-composer {
  padding: 14px 20px 18px;
  border-top: 1px solid var(--line);
  background: var(--sheet);
  display: grid;
  gap: 10px;
}

.pf-rooms-reply-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-left: 3px solid var(--primary);
  border-radius: 0 8px 8px 0;
  background: var(--recess);
  font-size: 0.86rem;
  overflow-wrap: anywhere;
}

.pf-rooms-reply-bar-text {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1 1 180px;
}

.pf-rooms-composer-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.pf-rooms-composer-meta {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1 1 200px;
}

.pf-rooms-warning {
  margin: 0;
  color: var(--clay);
  font-size: 0.82rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.pf-rooms-char-count {
  font-size: 0.78rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.pf-rooms-rules-details {
  border-top: 1px solid var(--line);
  padding: 12px 20px 16px;
}

.pf-rooms-rules-details summary {
  cursor: pointer;
  min-height: 44px;
  display: flex;
  align-items: center;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--muted);
}

.pf-rooms-rules-details ul {
  margin: 6px 0 0;
  padding-left: 18px;
  display: grid;
  gap: 4px;
  color: var(--muted);
  font-size: 0.86rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

@media (max-width: 56rem) {
  .pf-rooms-shell {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 44rem) {
  .pf-rooms {
    gap: 14px;
  }

  .pf-rooms-preview,
  .pf-rooms-thread-head,
  .pf-rooms-stream-wrap,
  .pf-rooms-composer {
    padding-inline: 14px;
  }

  .pf-rooms-thread-status {
    padding-inline: 14px;
  }

  .pf-rooms-message {
    padding: 12px;
  }

  .pf-rooms-rules-details {
    padding-inline: 14px;
  }

  .pf-rooms-btn {
    padding-inline: 12px;
  }
}

@media (max-width: 24rem) {
  .pf-rooms-header {
    align-items: flex-start;
  }

  .pf-rooms-preview,
  .pf-rooms-thread-head,
  .pf-rooms-stream-wrap,
  .pf-rooms-composer {
    padding-inline: 12px;
  }

  .pf-rooms-msg-actions {
    width: 100%;
  }
}

.pf-rooms-attachments {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.pf-rooms-attachment-item {
  min-width: 0;
}

.pf-rooms-attachment-image-link {
  display: inline-grid;
  gap: 6px;
  max-width: min(340px, 100%);
  text-decoration: none;
  color: var(--primary);
}

.pf-rooms-attachment-thumb {
  display: block;
  max-width: 100%;
  max-height: 260px;
  width: auto;
  height: auto;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--sheet);
}

.pf-rooms-attachment-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.pf-rooms-attachment-pdf {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--ink);
  min-width: 0;
}

.pf-rooms-attachment-pdf-copy {
  flex: 1 1 160px;
  min-width: 0;
  display: grid;
  gap: 2px;
}

.pf-rooms-attachment-pdf-copy strong {
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}

.pf-rooms-attachment-pdf-copy span {
  font-size: 0.78rem;
  color: var(--muted);
}

.pf-rooms-pending-attachments {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pf-rooms-pending-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 10px;
  border-radius: 999px;
  background: var(--recess);
  border: 1px solid var(--line);
  font-size: 0.82rem;
  color: var(--ink);
  max-width: 100%;
}

.pf-rooms-pending-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
}

.pf-rooms-composer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .pf-rooms *,
  .pf-rooms *::before,
  .pf-rooms *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
