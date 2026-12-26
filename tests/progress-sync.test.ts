import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  PROGRESS_ALLOWLIST,
  PROGRESS_FORBIDDEN_FIELDS,
  PROGRESS_MIGRATION_RULES,
  PROGRESS_SCHEMA_VERSION,
  mergeProgress,
  planRelink,
  validateProgress,
  type ProgressEvent,
} from '../lib/progress-sync/index';

const fixturePath = fileURLToPath(
  new URL('./fixtures/progress-sync/vectors.json', import.meta.url),
);
const vectors = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
  validEvents: ProgressEvent[];
  invalidPayloads: unknown[];
  divergingDevices: {
    accountId: string;
    local: ProgressEvent[];
    remote: ProgressEvent[];
    expected: {
      duplicates: string[];
      tombstones: string[];
      ignored: Array<{ eventId: string; reason: string }>;
      rejected: Array<{ eventId?: string; reason: string }>;
      conflictReasons: string[];
      state: Record<string, { position?: unknown; dueAt?: unknown; deleted?: boolean }>;
    };
  };
  relink: {
    events: ProgressEvent[];
    availableRefs: string[];
    explicitLinks: Record<string, string>;
    expected: {
      missingRefs: string[];
      acceptedLinks: Record<string, string>;
      rejectedLinks: Array<{ from: string; to: string; reason: string }>;
      unresolvedRefs: string[];
    };
  };
};

test('progress allowlist is versioned and excludes private content fields', () => {
  assert.equal(PROGRESS_SCHEMA_VERSION, 1);
  assert.ok(PROGRESS_ALLOWLIST.includes('documentRef'));
  assert.ok(PROGRESS_ALLOWLIST.includes('eventId'));
  assert.ok(PROGRESS_ALLOWLIST.includes('position'));
  assert.ok(PROGRESS_ALLOWLIST.includes('dueAt'));
  assert.ok(PROGRESS_ALLOWLIST.includes('approvedFields'));
  for (const forbidden of [
    'title',
    'content',
    'filename',
    'fileHash',
    'audio',
    'transcript',
    'answers',
    'conceptLabel',
  ]) {
    assert.ok(PROGRESS_FORBIDDEN_FIELDS.includes(forbidden as never));
    assert.equal(PROGRESS_ALLOWLIST.includes(forbidden as never), false);
  }
  assert.ok(PROGRESS_MIGRATION_RULES.length >= 5);
});

test('validateProgress accepts valid single events, arrays and batches', () => {
  const single = validateProgress(vectors.validEvents[0]);
  assert.equal(single.ok, true);
  if (single.ok) assert.equal(single.events.length, 1);

  const array = validateProgress(vectors.validEvents);
  assert.equal(array.ok, true);
  if (array.ok) assert.equal(array.events.length, vectors.validEvents.length);

  const batch = validateProgress({
    schemaVersion: 1,
    events: vectors.validEvents,
  });
  assert.equal(batch.ok, true);
  if (batch.ok) assert.equal(batch.events.length, vectors.validEvents.length);

  for (const event of vectors.validEvents) {
    for (const key of Object.keys(event)) {
      assert.equal(
        PROGRESS_FORBIDDEN_FIELDS.includes(key as never),
        false,
        `${key} must not appear in valid events`,
      );
    }
  }
});

test('validateProgress rejects forbidden fields, filenames, hashes and malformed payloads', () => {
  for (const payload of vectors.invalidPayloads) {
    const result = validateProgress(payload);
    assert.equal(result.ok, false, `expected invalid payload: ${JSON.stringify(payload)}`);
  }

  const titleResult = validateProgress(vectors.invalidPayloads[0]);
  assert.equal(titleResult.ok, false);
  if (!titleResult.ok) {
    assert.ok(titleResult.errors.some((error) => /title/.test(error)));
  }

  const filenameResult = validateProgress(vectors.invalidPayloads[8]);
  assert.equal(filenameResult.ok, false);
  if (!filenameResult.ok) {
    assert.ok(filenameResult.errors.some((error) => /filename/.test(error)));
  }

  const hashResult = validateProgress(vectors.invalidPayloads[9]);
  assert.equal(hashResult.ok, false);
  if (!hashResult.ok) {
    assert.ok(hashResult.errors.some((error) => /file hash/.test(error)));
  }

  assert.equal(validateProgress(null).ok, false);
  assert.equal(validateProgress('not an event').ok, false);
  assert.equal(validateProgress({ schemaVersion: 2, events: [] }).ok, false);
  assert.equal(
    validateProgress({ schemaVersion: 1, events: [], title: 'private' }).ok,
    false,
  );
});

test('mergeProgress reconciles two diverging devices deterministically', () => {
  const { accountId, local, remote, expected } = vectors.divergingDevices;
  const result = mergeProgress(local, remote, { accountId });
  assert.deepEqual(result.duplicates, expected.duplicates);
  assert.deepEqual(result.tombstones, expected.tombstones);
  assert.deepEqual(result.ignored, expected.ignored);
  assert.deepEqual(result.rejected, expected.rejected);
  assert.deepEqual(
    result.conflicts.map((conflict) => conflict.reason).sort(),
    [...expected.conflictReasons].sort(),
  );
  for (const [ref, state] of Object.entries(expected.state)) {
    assert.ok(result.state[ref], `missing state for ${ref}`);
    if (state.deleted) assert.equal(result.state[ref].deleted, true);
    if (state.position) assert.deepEqual(result.state[ref].position, state.position);
    if (state.dueAt !== undefined) assert.equal(result.state[ref].dueAt, state.dueAt);
  }
  assert.equal(result.state['doc-b'].deleted, true);
  assert.equal(result.state['doc-b'].position, undefined);

  // Forward only local events that are not already in the remote batch.
  assert.deepEqual(
    result.forwarded.map((event) => event.eventId),
    ['evt-2', 'evt-3', 'evt-4', 'evt-11'],
  );

  // Deterministic regardless of remote input order.
  const reversed = mergeProgress(local, [...remote].reverse(), { accountId });
  assert.deepEqual(reversed, result);
});

test('disabling sync stops forwarding queued changes', () => {
  const { accountId, local, remote } = vectors.divergingDevices;
  const result = mergeProgress(local, remote, { accountId, syncEnabled: false });
  assert.deepEqual(result.forwarded, []);
  assert.equal(result.events.length > 0, true);
});

test('queued changes cannot cross accounts', () => {
  const local = vectors.divergingDevices.local.filter((event) => event.accountId === 'acct-a');
  const remote = vectors.divergingDevices.remote;
  const result = mergeProgress(local, remote, { accountId: 'acct-a' });
  assert.ok(result.rejected.some((item) => item.reason === 'account_mismatch'));
  assert.equal(
    result.events.every((event) => event.accountId === 'acct-a'),
    true,
  );
  assert.equal(
    result.forwarded.every((event) => event.accountId === 'acct-a'),
    true,
  );
  assert.equal(
    result.events.some((event) => event.eventId === 'evt-9'),
    false,
  );
});

test('tombstones prevent resurrection even from newer progress events', () => {
  const tombstone: ProgressEvent = {
    schemaVersion: 1,
    eventId: 'tomb-1',
    deviceId: 'device-a',
    accountId: 'acct-a',
    documentRef: 'doc-x',
    kind: 'tombstone',
    updatedAt: 5000,
    deleted: true,
    approvedFields: [],
  };
  const newerProgress: ProgressEvent = {
    schemaVersion: 1,
    eventId: 'progress-1',
    deviceId: 'device-b',
    accountId: 'acct-a',
    documentRef: 'doc-x',
    kind: 'progress',
    position: { page: 9 },
    updatedAt: 6000,
    approvedFields: ['position'],
  };
  const result = mergeProgress([tombstone], [newerProgress], { accountId: 'acct-a' });
  assert.deepEqual(result.tombstones, ['doc-x']);
  assert.equal(result.state['doc-x'].deleted, true);
  assert.equal(result.state['doc-x'].position, undefined);
  assert.deepEqual(result.ignored, [{ eventId: 'progress-1', reason: 'tombstoned' }]);
});

test('out-of-order offline batches merge by updatedAt and eventId', () => {
  const events: ProgressEvent[] = [
    {
      schemaVersion: 1,
      eventId: 'e-late',
      deviceId: 'device-a',
      accountId: 'acct-a',
      documentRef: 'doc-a',
      kind: 'progress',
      position: { page: 20 },
      updatedAt: 3000,
      approvedFields: ['position'],
    },
    {
      schemaVersion: 1,
      eventId: 'e-early',
      deviceId: 'device-a',
      accountId: 'acct-a',
      documentRef: 'doc-a',
      kind: 'progress',
      position: { page: 5 },
      updatedAt: 1000,
      approvedFields: ['position'],
    },
    {
      schemaVersion: 1,
      eventId: 'e-mid',
      deviceId: 'device-a',
      accountId: 'acct-a',
      documentRef: 'doc-a',
      kind: 'progress',
      dueAt: 1700000000000,
      updatedAt: 2000,
      approvedFields: ['dueAt'],
    },
  ];
  const result = mergeProgress([...events].reverse(), [], { accountId: 'acct-a' });
  assert.deepEqual(
    result.events.map((event) => event.eventId),
    ['e-early', 'e-mid', 'e-late'],
  );
  assert.deepEqual(result.state['doc-a'].position, { page: 20 });
  assert.equal(result.state['doc-a'].dueAt, 1700000000000);
  assert.deepEqual(
    result.forwarded.map((event) => event.eventId),
    ['e-early', 'e-mid', 'e-late'],
  );
});

test('duplicate events are deduplicated and conflicting duplicate IDs are reported', () => {
  const event = vectors.validEvents[0];
  const duplicate = mergeProgress([event, event], [event], { accountId: 'acct-a' });
  assert.deepEqual(duplicate.events, [event]);
  assert.deepEqual(duplicate.duplicates, [event.eventId]);

  const conflicting: ProgressEvent = {
    ...event,
    position: { page: 99 },
  };
  const conflict = mergeProgress([event], [conflicting], { accountId: 'acct-a' });
  assert.equal(conflict.events.length, 1);
  assert.equal(conflict.conflicts.length, 1);
  assert.equal(conflict.conflicts[0].reason, 'duplicate_event_id_mismatch');
});

test('planRelink reports missing refs and applies only explicit user links', () => {
  const { events, availableRefs, explicitLinks, expected } = vectors.relink;
  const plan = planRelink(events, { availableRefs, explicitLinks });
  assert.deepEqual(plan.missingRefs, expected.missingRefs);
  assert.deepEqual(plan.acceptedLinks, expected.acceptedLinks);
  assert.deepEqual(plan.rejectedLinks, expected.rejectedLinks);
  assert.deepEqual(plan.unresolvedRefs, expected.unresolvedRefs);
  assert.deepEqual(plan.invalidEvents, []);

  const byId = new Map(plan.events.map((event) => [event.eventId, event]));
  assert.equal(byId.get('relink-1')?.documentRef, 'doc-new');
  assert.equal(byId.get('relink-2')?.documentRef, 'doc-old2');
  assert.equal(byId.get('relink-3')?.documentRef, 'doc-other');
  assert.equal(byId.get('relink-4')?.documentRef, 'doc-new');
  assert.equal(byId.get('relink-5')?.relinkOf, 'doc-old');
});

test('planRelink reports invalid events without guessing links', () => {
  const plan = planRelink(
    [vectors.invalidPayloads[0] as ProgressEvent, vectors.validEvents[0]],
    { availableRefs: ['doc-a'] },
  );
  assert.equal(plan.invalidEvents.length, 1);
  assert.equal(plan.invalidEvents[0].index, 0);
  assert.deepEqual(plan.missingRefs, []);
  assert.deepEqual(plan.acceptedLinks, {});
});

test('mergeProgress rejects malformed events and requires an accountId', () => {
  const result = mergeProgress(
    [vectors.invalidPayloads[0] as ProgressEvent],
    [],
    { accountId: 'acct-a' },
  );
  assert.equal(result.events.length, 0);
  assert.equal(result.rejected.length, 1);
  assert.match(result.rejected[0].reason, /title/);

  assert.throws(() => mergeProgress([], [], { accountId: '   ' }), /accountId/);
});
