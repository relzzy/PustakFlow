export const CASUAL_CHAT_STYLES = `
.pf-cc-shell {
  display: flex;
  flex-direction: column;
  height: min(calc(100dvh - 8.2rem), 780px);
  min-height: 480px;
  max-width: 920px;
  width: 100%;
  margin: -18px auto -24px;
  border: 1px solid var(--line);
  border-radius: 20px;
  overflow: hidden;
  background: var(--sheet);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.06);
  position: relative;
}

.pf-cc-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--sheet);
  border-bottom: 1px solid var(--line);
  flex: none;
  z-index: 3;
}

.pf-cc-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--primary);
  color: var(--on-primary);
  display: grid;
  place-items: center;
  font: 700 0.92rem var(--tools);
  letter-spacing: -0.02em;
  flex: none;
}

.pf-cc-headMeta {
  min-width: 0;
  flex: 1;
}

.pf-cc-title {
  margin: 0;
  font: 650 1.05rem/1.2 var(--tools);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pf-cc-status {
  margin: 2px 0 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pf-cc-dotOffline {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: var(--clay);
}

.pf-cc-headActions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.pf-cc-iconBtn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition:
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
}

.pf-cc-iconBtn:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-iconBtn:hover {
    background: var(--recess);
    color: var(--ink);
  }
}

.pf-cc-infoPopover {
  position: absolute;
  top: 64px;
  right: 12px;
  width: min(320px, calc(100% - 24px));
  background: var(--sheet);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 14px 16px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.14);
  z-index: 10;
  display: grid;
  gap: 10px;
  font-size: 0.85rem;
}

.pf-cc-infoPopover p {
  margin: 0;
  color: var(--muted);
  line-height: 1.45;
}

.pf-cc-infoPopover ul {
  margin: 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 4px;
  color: var(--muted);
  font-size: 0.81rem;
}

.pf-cc-changeTrackLink {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--canvas);
  color: var(--primary);
  font-weight: 600;
  font-size: 0.84rem;
  text-decoration: none;
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-changeTrackLink:hover {
    border-color: var(--primary);
  }
}

.pf-cc-alertStrip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: var(--recess);
  border-bottom: 1px solid var(--line);
  font-size: 0.82rem;
  color: var(--ink);
  flex: none;
}

.pf-cc-alertStrip svg {
  color: var(--clay);
  flex: none;
}

.pf-cc-stream {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 14px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background-color: var(--canvas);
  background-image: radial-gradient(color-mix(in srgb, var(--ink) 7%, transparent) 1px, transparent 1px);
  background-size: 18px 18px;
}

.pf-cc-loadOlder {
  align-self: center;
  margin-bottom: 8px;
  padding: 5px 14px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-loadOlder:hover {
    color: var(--ink);
    border-color: var(--outline);
  }
}

.pf-cc-dayPill {
  align-self: center;
  margin: 10px 0 6px;
  padding: 4px 12px;
  border-radius: 99px;
  background: color-mix(in srgb, var(--sheet) 88%, transparent);
  border: 1px solid var(--line);
  color: var(--muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.pf-cc-empty {
  margin: auto;
  text-align: center;
  padding: 24px 20px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--sheet) 86%, transparent);
  border: 1px solid var(--line);
  max-width: 300px;
}

.pf-cc-empty h3 {
  margin: 0 0 6px;
  font: 600 1.05rem var(--tools);
  color: var(--ink);
}

.pf-cc-empty p {
  margin: 0;
  font-size: 0.85rem;
  color: var(--muted);
  line-height: 1.45;
}

.pf-cc-row,
.pf-cc-rowSelf {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  max-width: 100%;
}

.pf-cc-row {
  justify-content: flex-start;
}

.pf-cc-rowSelf {
  justify-content: flex-end;
}

.pf-cc-senderDot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font: 700 0.7rem var(--tools);
  color: #fff;
  flex: none;
  margin-bottom: 2px;
}

.pf-cc-bubbleWrap {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  max-width: min(76%, 540px);
}

.pf-cc-rowSelf .pf-cc-bubbleWrap {
  flex-direction: row-reverse;
}

.pf-cc-bubble,
.pf-cc-bubbleSelf {
  padding: 8px 12px 6px;
  border-radius: 16px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: 1.42;
  font-size: 0.94rem;
  position: relative;
  min-width: 72px;
}

.pf-cc-bubble {
  background: var(--sheet);
  color: var(--ink);
  border: 1px solid color-mix(in srgb, var(--line) 80%, transparent);
  border-bottom-left-radius: 4px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.pf-cc-bubbleSelf {
  background: var(--primary);
  color: var(--on-primary);
  border-bottom-right-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.pf-cc-senderName {
  display: block;
  font-size: 0.74rem;
  font-weight: 700;
  margin-bottom: 2px;
}

.pf-cc-replyQuote {
  display: block;
  padding: 4px 8px;
  margin-bottom: 5px;
  border-radius: 8px;
  border-left: 3px solid currentColor;
  background: color-mix(in srgb, currentColor 10%, transparent);
  font-size: 0.78rem;
  opacity: 0.9;
}

.pf-cc-replyQuote strong {
  display: block;
  font-size: 0.72rem;
}

.pf-cc-text {
  margin: 0;
}

.pf-cc-deleted {
  margin: 0;
  font-style: italic;
  opacity: 0.7;
  font-size: 0.86rem;
}

.pf-cc-attachments {
  display: grid;
  gap: 6px;
  margin-bottom: 5px;
}

.pf-cc-attImgLink {
  display: block;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, currentColor 15%, transparent);
  text-decoration: none;
  color: inherit;
}

.pf-cc-attImg {
  display: block;
  max-width: 260px;
  max-height: 240px;
  width: 100%;
  object-fit: cover;
}

.pf-cc-attFile {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  color: inherit;
  text-decoration: none;
  font-size: 0.81rem;
  min-width: 0;
}

.pf-cc-attFile span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.pf-cc-attFile small {
  opacity: 0.75;
  flex: none;
}

.pf-cc-meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 3px;
  font-size: 0.68rem;
  opacity: 0.72;
  line-height: 1;
}

.pf-cc-quickActions {
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  transition: opacity 140ms cubic-bezier(0.23, 1, 0.32, 1);
  flex: none;
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-row:hover .pf-cc-quickActions,
  .pf-cc-rowSelf:hover .pf-cc-quickActions {
    opacity: 1;
  }
}

.pf-cc-row:focus-within .pf-cc-quickActions,
.pf-cc-rowSelf:focus-within .pf-cc-quickActions {
  opacity: 1;
}

.pf-cc-tinyBtn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 0;
  background: color-mix(in srgb, var(--sheet) 88%, transparent);
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.pf-cc-tinyBtn:active {
  transform: scale(0.95);
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-tinyBtn:hover {
    color: var(--primary);
    background: var(--sheet);
  }
}

.pf-cc-retryBtn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 0.7rem;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  padding: 0;
}

.pf-cc-composerZone {
  background: var(--sheet);
  border-top: 1px solid var(--line);
  padding: 8px 12px 10px;
  display: grid;
  gap: 6px;
  flex: none;
}

.pf-cc-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--canvas);
  border-left: 3px solid var(--primary);
  font-size: 0.8rem;
}

.pf-cc-strip span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pf-cc-stripErr {
  color: var(--clay);
  font-size: 0.78rem;
  padding: 0 6px;
  margin: 0;
}

.pf-cc-pendingChips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pf-cc-pendingChip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 99px;
  border: 1px solid var(--line);
  background: var(--canvas);
  font-size: 0.78rem;
  max-width: 240px;
}

.pf-cc-pendingChip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pf-cc-pendingChip button,
.pf-cc-strip button {
  border: 0;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}

.pf-cc-bar {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.pf-cc-pill {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 4px 6px 4px 6px;
  border-radius: 24px;
  background: var(--canvas);
  border: 1px solid var(--line);
}

.pf-cc-pill:focus-within {
  border-color: var(--primary);
}

.pf-cc-attachBtn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}

.pf-cc-attachBtn:active:not(:disabled) {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-attachBtn:hover:not(:disabled) {
    background: var(--recess);
    color: var(--primary);
  }
}

.pf-cc-attachBtn:disabled {
  opacity: 0.45;
  cursor: default;
}

.pf-cc-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink);
  font: 400 0.96rem/1.38 var(--tools);
  resize: none;
  max-height: 112px;
  padding: 7px 6px 7px 2px;
}

.pf-cc-input::placeholder {
  color: var(--muted);
}

.pf-cc-sendBtn {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0;
  background: var(--primary);
  color: var(--on-primary);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
  transition:
    transform 140ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.pf-cc-sendBtn:active:not(:disabled) {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .pf-cc-sendBtn:hover:not(:disabled) {
    background: var(--hover);
    transform: scale(1.03);
  }
}

.pf-cc-sendBtn:disabled {
  opacity: 0.42;
  cursor: default;
}

.pf-cc-reportBox {
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--line);
  font-size: 0.8rem;
}

.pf-cc-reportBox select,
.pf-cc-reportBox input {
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--ink);
  font: inherit;
}

.pf-cc-reportActions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.pf-cc-reportActions button {
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--ink);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.pf-cc-reportActions button[data-primary='true'] {
  background: var(--primary);
  color: var(--on-primary);
  border-color: var(--primary);
}

.pf-cc-hiddenInput {
  display: none;
}

@media (max-width: 44rem) {
  .pf-cc-shell {
    border-radius: 0;
    border-inline: 0;
    border-top: 0;
    height: calc(100dvh - 64px - 67px - env(safe-area-inset-bottom));
    min-height: 360px;
    margin: -34px -20px calc(-104px - env(safe-area-inset-bottom));
    width: calc(100% + 40px);
    box-shadow: none;
  }

  .pf-cc-quickActions {
    opacity: 0.85;
  }

  .pf-cc-bubbleWrap {
    max-width: 84%;
  }

  .pf-cc-attImg {
    max-width: 210px;
    max-height: 200px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pf-cc-iconBtn,
  .pf-cc-quickActions,
  .pf-cc-sendBtn {
    transition: none;
  }

  .pf-cc-iconBtn:active,
  .pf-cc-tinyBtn:active,
  .pf-cc-attachBtn:active,
  .pf-cc-sendBtn:active,
  .pf-cc-sendBtn:hover {
    transform: none;
  }
}
`;
