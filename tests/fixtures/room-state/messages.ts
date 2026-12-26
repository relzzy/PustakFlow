import type { PersistedRoomMessage } from '../../../lib/room-state';

export const ACCOUNT_A = 'acct-alpha';
export const ACCOUNT_B = 'acct-beta';

export const ROOM_ONE = 'room-synthetic-01';
export const ROOM_TWO = 'room-synthetic-02';

export const AUTHOR_A = {
  authorId: 'member-a',
  alias: 'Reader Owl',
} as const;

export const AUTHOR_B = {
  authorId: 'member-b',
  alias: 'Reader Fox',
} as const;

export const AUTHOR_C = {
  authorId: 'member-c',
  alias: 'Reader Wren',
} as const;

export function makeMessage(
  overrides: Partial<PersistedRoomMessage> & {
    messageId: string;
    serverTimestamp: string;
  },
): PersistedRoomMessage {
  return {
    roomId: ROOM_ONE,
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: `Synthetic message ${overrides.messageId}`,
    ...overrides,
  };
}

export const SYNTHETIC_TIMELINE: readonly PersistedRoomMessage[] = [
  makeMessage({
    messageId: 'msg-001',
    serverTimestamp: '2026-12-26T10:00:01.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'First synthetic note',
  }),
  makeMessage({
    messageId: 'msg-002',
    serverTimestamp: '2026-12-26T10:00:02.000Z',
    authorId: AUTHOR_B.authorId,
    alias: AUTHOR_B.alias,
    body: 'Reply from Fox',
    replyToId: 'msg-001',
  }),
  makeMessage({
    messageId: 'msg-003',
    serverTimestamp: '2026-12-26T10:00:03.000Z',
    authorId: AUTHOR_C.authorId,
    alias: AUTHOR_C.alias,
    body: 'Third synthetic note',
  }),
  makeMessage({
    messageId: 'msg-004',
    serverTimestamp: '2026-12-26T10:00:04.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'Fourth synthetic note',
  }),
  makeMessage({
    messageId: 'msg-005',
    serverTimestamp: '2026-12-26T10:00:05.000Z',
    authorId: AUTHOR_B.authorId,
    alias: AUTHOR_B.alias,
    body: 'Fifth synthetic note',
  }),
  makeMessage({
    messageId: 'msg-006',
    serverTimestamp: '2026-12-26T10:00:06.000Z',
    authorId: AUTHOR_A.authorId,
    alias: AUTHOR_A.alias,
    body: 'Sixth synthetic note',
  }),
];
