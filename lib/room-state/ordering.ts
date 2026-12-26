import type { MessageCursor, OptimisticMessage } from './types';

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Parse an ISO-8601 UTC timestamp string into epoch milliseconds.
 * Returns null if the string cannot be parsed as a finite instant.
 */
export function parseTimestampMs(isoTimestamp: string): number | null {
  const parsed = Date.parse(isoTimestamp);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Deterministic ascending comparison for `(serverTimestamp, messageId)` cursors.
 * Compares parsed UTC instants first and tie-breaks lexicographically by
 * `messageId` (code-unit order, independent of runtime locale).
 */
export function compareCursors(a: MessageCursor, b: MessageCursor): number {
  const msA = parseTimestampMs(a.serverTimestamp);
  const msB = parseTimestampMs(b.serverTimestamp);

  if (msA !== null && msB !== null && msA !== msB) {
    return msA - msB;
  }
  if (msA === null || msB === null) {
    const tsOrder = compareStrings(a.serverTimestamp, b.serverTimestamp);
    if (tsOrder !== 0) return tsOrder;
  }

  return compareStrings(a.messageId, b.messageId);
}

/**
 * Deterministic ascending message order: `serverTimestamp` instant ascending,
 * then `messageId` lexicographically ascending.
 */
export function compareMessages(a: MessageCursor, b: MessageCursor): number {
  return compareCursors(a, b);
}

/**
 * Deterministic ascending order for local optimistic sends.
 */
export function compareOptimisticMessages(
  a: Pick<OptimisticMessage, 'createdAt' | 'clientSendId'>,
  b: Pick<OptimisticMessage, 'createdAt' | 'clientSendId'>,
): number {
  const msA = parseTimestampMs(a.createdAt);
  const msB = parseTimestampMs(b.createdAt);

  if (msA !== null && msB !== null && msA !== msB) {
    return msA - msB;
  }
  if (msA === null || msB === null) {
    const tsOrder = compareStrings(a.createdAt, b.createdAt);
    if (tsOrder !== 0) return tsOrder;
  }

  return compareStrings(a.clientSendId, b.clientSendId);
}

export function cursorFromMessage(message: MessageCursor): MessageCursor {
  return {
    serverTimestamp: message.serverTimestamp,
    messageId: message.messageId,
  };
}

export function isCursorAfter(candidate: MessageCursor, reference: MessageCursor): boolean {
  return compareCursors(candidate, reference) > 0;
}

export function isCursorBefore(candidate: MessageCursor, reference: MessageCursor): boolean {
  return compareCursors(candidate, reference) < 0;
}

export function minCursor(
  a: MessageCursor | undefined,
  b: MessageCursor | undefined,
): MessageCursor | undefined {
  if (!a) return b;
  if (!b) return a;
  return compareCursors(a, b) <= 0 ? a : b;
}

export function maxCursor(
  a: MessageCursor | undefined,
  b: MessageCursor | undefined,
): MessageCursor | undefined {
  if (!a) return b;
  if (!b) return a;
  return compareCursors(a, b) >= 0 ? a : b;
}

export function cursorKey(cursor: MessageCursor | undefined): string {
  return cursor ? `${cursor.serverTimestamp}#${cursor.messageId}` : '*';
}
