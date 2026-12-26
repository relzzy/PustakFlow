import {
  PROGRESS_ALLOWLIST,
  PROGRESS_FORBIDDEN_FIELDS,
  PROGRESS_SCHEMA_VERSION,
  type ProgressEvent,
  type ProgressField,
  type ProgressPosition,
  type ProgressValidationResult,
} from './types';

const ALLOWED_KEYS = new Set<string>(PROGRESS_ALLOWLIST);
const FORBIDDEN_KEYS = new Set<string>(PROGRESS_FORBIDDEN_FIELDS);
const POSITION_KEYS = new Set(['page', 'offset', 'mode', 'zoom']);
const APPROVED_FIELDS = new Set<ProgressField>(['position', 'dueAt']);
const ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const FILE_EXTENSION_PATTERN = /\.(pdf|txt|epub|docx?|md|png|jpe?g|webp|gif|mp3|wav|m4a|ogg)$/i;
const HEX_HASH_PATTERN = /^[a-f0-9]{64}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function checkKeys(
  value: Record<string, unknown>,
  allowed: Set<string>,
  path: string,
  errors: string[],
): void {
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      errors.push(`${path}.${key} is a forbidden field`);
    } else if (!allowed.has(key)) {
      errors.push(`${path}.${key} is not in the progress allowlist`);
    }
  }
}

function checkId(value: unknown, name: string, errors: string[]): value is string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    errors.push(`${name} must be an opaque 1-128 character identifier`);
    return false;
  }
  return true;
}

function checkDocumentRef(value: unknown, name: string, errors: string[]): value is string {
  if (!checkId(value, name, errors)) return false;
  if (FILE_EXTENSION_PATTERN.test(value)) {
    errors.push(`${name} must be an opaque reference, not a filename`);
    return false;
  }
  if (HEX_HASH_PATTERN.test(value)) {
    errors.push(`${name} must be an opaque reference, not a file hash`);
    return false;
  }
  return true;
}

function validatePosition(value: unknown, errors: string[]): ProgressPosition | undefined {
  if (!isRecord(value)) {
    errors.push('position must be an object');
    return undefined;
  }
  checkKeys(value, POSITION_KEYS, 'position', errors);
  if (Object.keys(value).length === 0) {
    errors.push('position must include at least one field');
  }
  const position: ProgressPosition = {};
  if (hasOwn(value, 'page')) {
    if (typeof value.page !== 'number' || !Number.isInteger(value.page) || value.page < 0) {
      errors.push('position.page must be a non-negative integer');
    } else {
      position.page = value.page;
    }
  }
  if (hasOwn(value, 'offset')) {
    if (typeof value.offset !== 'number' || !Number.isInteger(value.offset) || value.offset < 0) {
      errors.push('position.offset must be a non-negative integer');
    } else {
      position.offset = value.offset;
    }
  }
  if (hasOwn(value, 'mode')) {
    if (value.mode !== 'Original' && value.mode !== 'Reading') {
      errors.push('position.mode must be Original or Reading');
    } else {
      position.mode = value.mode;
    }
  }
  if (hasOwn(value, 'zoom')) {
    if (typeof value.zoom !== 'number' || !Number.isFinite(value.zoom) || value.zoom <= 0) {
      errors.push('position.zoom must be a positive finite number');
    } else {
      position.zoom = value.zoom;
    }
  }
  return position;
}

function validateEvent(payload: unknown, prefix: string): { event?: ProgressEvent; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(payload)) {
    return { errors: [`${prefix} must be an object`] };
  }
  checkKeys(payload, ALLOWED_KEYS, prefix, errors);

  if (payload.schemaVersion !== PROGRESS_SCHEMA_VERSION) {
    errors.push(`${prefix}.schemaVersion must be ${PROGRESS_SCHEMA_VERSION}`);
  }
  checkId(payload.eventId, `${prefix}.eventId`, errors);
  checkId(payload.deviceId, `${prefix}.deviceId`, errors);
  checkId(payload.accountId, `${prefix}.accountId`, errors);
  checkDocumentRef(payload.documentRef, `${prefix}.documentRef`, errors);

  const kind = payload.kind;
  if (kind !== 'progress' && kind !== 'tombstone' && kind !== 'relink') {
    errors.push(`${prefix}.kind must be progress, tombstone or relink`);
  }

  if (
    typeof payload.updatedAt !== 'number' ||
    !Number.isFinite(payload.updatedAt) ||
    payload.updatedAt < 0
  ) {
    errors.push(`${prefix}.updatedAt must be a non-negative finite timestamp`);
  }

  if (hasOwn(payload, 'deleted') && typeof payload.deleted !== 'boolean') {
    errors.push(`${prefix}.deleted must be a boolean`);
  }

  const approvedFields: ProgressField[] = [];
  if (!Array.isArray(payload.approvedFields)) {
    errors.push(`${prefix}.approvedFields must be an array`);
  } else {
    const seen = new Set<string>();
    for (const field of payload.approvedFields) {
      if (typeof field !== 'string' || !APPROVED_FIELDS.has(field as ProgressField)) {
        errors.push(`${prefix}.approvedFields contains an unsupported field`);
      } else if (seen.has(field)) {
        errors.push(`${prefix}.approvedFields contains a duplicate field`);
      } else {
        seen.add(field);
        approvedFields.push(field as ProgressField);
      }
    }
  }

  let position: ProgressPosition | undefined;
  if (hasOwn(payload, 'position')) {
    position = validatePosition(payload.position, errors);
  }

  let dueAt: number | null | undefined;
  if (hasOwn(payload, 'dueAt')) {
    if (
      payload.dueAt !== null &&
      (typeof payload.dueAt !== 'number' || !Number.isFinite(payload.dueAt) || payload.dueAt < 0)
    ) {
      errors.push(`${prefix}.dueAt must be a non-negative finite timestamp or null`);
    } else {
      dueAt = payload.dueAt as number | null;
    }
  }

  let relinkOf: string | undefined;
  if (hasOwn(payload, 'relinkOf')) {
    if (checkDocumentRef(payload.relinkOf, `${prefix}.relinkOf`, errors)) {
      relinkOf = payload.relinkOf;
    }
  }

  const hasPosition = hasOwn(payload, 'position');
  const hasDueAt = hasOwn(payload, 'dueAt');
  const hasRelinkOf = hasOwn(payload, 'relinkOf');
  const deleted = payload.deleted === true;

  if (kind === 'progress') {
    if (deleted) errors.push(`${prefix}.deleted must be false for progress events`);
    if (approvedFields.length === 0) {
      errors.push(`${prefix}.approvedFields must include at least one field for progress events`);
    }
    if (approvedFields.includes('position') !== hasPosition) {
      errors.push(`${prefix}.position must be present exactly when approvedFields includes position`);
    }
    if (approvedFields.includes('dueAt') !== hasDueAt) {
      errors.push(`${prefix}.dueAt must be present exactly when approvedFields includes dueAt`);
    }
    if (hasRelinkOf) errors.push(`${prefix}.relinkOf is only allowed on relink events`);
  } else if (kind === 'tombstone') {
    if (!deleted) errors.push(`${prefix}.deleted must be true for tombstone events`);
    if (approvedFields.length > 0) {
      errors.push(`${prefix}.approvedFields must be empty for tombstone events`);
    }
    if (hasPosition || hasDueAt) {
      errors.push(`${prefix}.position and dueAt must be absent on tombstone events`);
    }
    if (hasRelinkOf) errors.push(`${prefix}.relinkOf is only allowed on relink events`);
  } else if (kind === 'relink') {
    if (deleted) errors.push(`${prefix}.deleted must be false for relink events`);
    if (approvedFields.length > 0) {
      errors.push(`${prefix}.approvedFields must be empty for relink events`);
    }
    if (hasPosition || hasDueAt) {
      errors.push(`${prefix}.position and dueAt must be absent on relink events`);
    }
    if (!hasRelinkOf) errors.push(`${prefix}.relinkOf is required on relink events`);
    if (relinkOf && relinkOf === payload.documentRef) {
      errors.push(`${prefix}.relinkOf must differ from documentRef`);
    }
  }

  if (errors.length > 0) return { errors };

  const event: ProgressEvent = {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    eventId: payload.eventId as string,
    deviceId: payload.deviceId as string,
    accountId: payload.accountId as string,
    documentRef: payload.documentRef as string,
    kind: kind as ProgressEvent['kind'],
    updatedAt: payload.updatedAt as number,
    approvedFields,
  };
  if (position) event.position = position;
  if (hasDueAt) event.dueAt = dueAt;
  if (hasOwn(payload, 'deleted')) event.deleted = payload.deleted as boolean;
  if (relinkOf) event.relinkOf = relinkOf;
  return { event, errors: [] };
}

export function validateProgress(payload: unknown): ProgressValidationResult {
  if (Array.isArray(payload)) {
    const events: ProgressEvent[] = [];
    const errors: string[] = [];
    payload.forEach((item, index) => {
      const checked = validateEvent(item, `events[${index}]`);
      if (checked.event) events.push(checked.event);
      errors.push(...checked.errors);
    });
    return errors.length > 0 ? { ok: false, errors } : { ok: true, events };
  }

  if (isRecord(payload) && hasOwn(payload, 'events')) {
    const errors: string[] = [];
    checkKeys(payload, new Set(['schemaVersion', 'events']), 'batch', errors);
    if (payload.schemaVersion !== PROGRESS_SCHEMA_VERSION) {
      errors.push(`batch.schemaVersion must be ${PROGRESS_SCHEMA_VERSION}`);
    }
    if (!Array.isArray(payload.events)) {
      errors.push('batch.events must be an array');
      return { ok: false, errors };
    }
    const events: ProgressEvent[] = [];
    payload.events.forEach((item, index) => {
      const checked = validateEvent(item, `events[${index}]`);
      if (checked.event) events.push(checked.event);
      errors.push(...checked.errors);
    });
    return errors.length > 0 ? { ok: false, errors } : { ok: true, events };
  }

  const checked = validateEvent(payload, 'event');
  return checked.event ? { ok: true, events: [checked.event] } : { ok: false, errors: checked.errors };
}
