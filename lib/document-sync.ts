export const USER_DOCUMENTS_BUCKET = 'user-documents' as const;
export const MAX_USER_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
export const DIRECT_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MB (fits serverless body caps)
export const MAX_DOCUMENT_FILENAME_CHARS = 160;
export const MAX_DOCUMENT_TITLE_CHARS = 240;
export const MAX_DOCUMENT_EXCERPT_CHARS = 600;
export const MAX_CLIENT_DOC_ID_CHARS = 128;
export const DOCUMENT_SIGNED_URL_TTL_SECONDS = 300;

export type UserDocumentKind = 'PDF' | 'TXT';
export type AllowedDocumentMime = 'application/pdf' | 'text/plain';
export type AllowedDocumentExtension = 'pdf' | 'txt';

export const ALLOWED_DOCUMENT_MIMES: readonly AllowedDocumentMime[] = [
  'application/pdf',
  'text/plain',
];

export type UserDocumentSummary = {
  id: string;
  clientDocId?: string;
  title: string;
  filename: string;
  kind: UserDocumentKind;
  mimeType: AllowedDocumentMime;
  byteSize: number;
  sha256: string;
  pageCount?: number;
  excerpt?: string;
  downloadUrl: string;
  createdAt: string;
  updatedAt: string;
};

export type ValidatedDocumentUpload = {
  kind: UserDocumentKind;
  mimeType: AllowedDocumentMime;
  extension: AllowedDocumentExtension;
  safeFilename: string;
  title: string;
  byteSize: number;
};

export type DocumentValidationResult =
  | { ok: true; value: ValidatedDocumentUpload }
  | { ok: false; status: 400 | 413 | 415; reason: string };

export type DocumentSyncFailureReason =
  | 'unauthenticated'
  | 'unconfigured'
  | 'offline'
  | 'network'
  | 'invalid'
  | 'too_large'
  | 'unsupported'
  | 'not_found'
  | 'server';

export type DocumentSyncResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: DocumentSyncFailureReason;
      message: string;
      status?: number;
    };

export type UploadDocumentInput = {
  file: File | Blob;
  filename?: string;
  title?: string;
  clientDocId?: string;
  pageCount?: number;
  excerpt?: string;
  signal?: AbortSignal;
};

export type SignedUploadInstructions = {
  documentId: string;
  storagePath: string;
  extension: AllowedDocumentExtension;
  mimeType: AllowedDocumentMime;
  safeFilename: string;
  title: string;
  uploadUrl: string;
  token: string;
  expiresInSeconds: number;
};

export type CloudDocumentUrlResult = {
  url: string;
  expiresInSeconds: number;
  filename?: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|txt)$/;
const CLIENT_DOC_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;

const DISALLOWED_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'application/x-msdownload',
  'application/x-executable',
  'application/x-sh',
  'application/php',
  'text/x-php',
]);

const DISALLOWED_EXT_RE = /\.(svgz?|html?|xhtml|m?js|cjs|jsx|tsx|php|py|sh|bat|cmd|ps1|exe|dll|so|dylib|bin|jar|apk|msi)$/i;

const CONTROL_AND_BIDI_RE = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

export function isValidDocumentUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function hasBinarySignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 2) return false;
  // PE/MZ executable
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) return true;
  if (bytes.byteLength < 4) return false;
  // ELF executable
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) return true;
  // ZIP / OOXML / JAR
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return true;
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
  // RIFF (WebP / WAV / AVI)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  // Mach-O
  if (
    (bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa && (bytes[3] === 0xce || bytes[3] === 0xcf)) ||
    (bytes[0] === 0xcf && bytes[1] === 0xfa && bytes[2] === 0xed && bytes[3] === 0xfe)
  ) {
    return true;
  }
  return false;
}

/**
 * Checks that bytes represent valid UTF-8 plain text without NUL bytes or
 * disguised binary/PDF/executable headers. Fully supports Indic scripts.
 */
export function isLikelyPlainText(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return false;
  if (isPdfMagicBytes(bytes) || hasBinarySignature(bytes)) return false;

  const probeLen = Math.min(bytes.byteLength, 8192);
  for (let i = 0; i < probeLen; i++) {
    if (bytes[i] === 0x00) return false;
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    // Decode a bounded window (avoid cutting a multi-byte UTF-8 sequence at the boundary).
    const sample = bytes.byteLength <= 65536 ? bytes : bytes.subarray(0, 65536);
    if (bytes.byteLength > 65536) {
      let end = sample.byteLength;
      while (end > 0 && (sample[end - 1] & 0xc0) === 0x80) end--;
      if (end > 0 && (sample[end - 1] & 0x80) !== 0) end--;
      decoder.decode(sample.subarray(0, end));
    } else {
      decoder.decode(sample);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitizes an untrusted filename for display metadata only (never used as a storage key).
 * Strips directory segments, path traversal tokens, control characters, and bidi overrides.
 */
export function sanitizeDocumentFilename(raw: string, fallbackExt: AllowedDocumentExtension): string {
  const base = (raw || '').split(/[\\/]/).pop() ?? '';
  let cleaned = base
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading dots so filenames cannot look hidden or equal '.' / '..'.
  cleaned = cleaned.replace(/^\.+/, '').trim();

  if (!cleaned) {
    return `document.${fallbackExt}`;
  }

  const targetSuffix = `.${fallbackExt}`;
  const lower = cleaned.toLowerCase();
  if (!lower.endsWith(targetSuffix)) {
    const dot = cleaned.lastIndexOf('.');
    const stem = dot > 0 ? cleaned.slice(0, dot).trimEnd() : cleaned;
    cleaned = `${stem || 'document'}${targetSuffix}`;
  }

  if (cleaned.length <= MAX_DOCUMENT_FILENAME_CHARS) {
    return cleaned;
  }

  const stemMax = Math.max(1, MAX_DOCUMENT_FILENAME_CHARS - targetSuffix.length);
  const stem = cleaned.slice(0, cleaned.length - targetSuffix.length);
  return `${trimIncompleteSurrogate(stem.slice(0, stemMax)).trimEnd() || 'document'}${targetSuffix}`;
}

function trimIncompleteSurrogate(text: string): string {
  if (!text) return text;
  const last = text.charCodeAt(text.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    return text.slice(0, -1);
  }
  return text;
}

export function sanitizeDocumentTitle(raw: string | undefined | null, safeFilename: string): string {
  const cleaned = (raw ?? '')
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  const fallback = safeFilename.replace(/\.(pdf|txt)$/i, '').trim() || 'Untitled document';
  const candidate = cleaned || fallback;
  if (candidate.length <= MAX_DOCUMENT_TITLE_CHARS) return candidate;
  return trimIncompleteSurrogate(candidate.slice(0, MAX_DOCUMENT_TITLE_CHARS)).trimEnd() || fallback;
}

export function sanitizeClientDocId(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_CLIENT_DOC_ID_CHARS) return null;
  return CLIENT_DOC_ID_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeDocumentExcerpt(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  if (cleaned.length <= MAX_DOCUMENT_EXCERPT_CHARS) return cleaned;
  return trimIncompleteSurrogate(cleaned.slice(0, MAX_DOCUMENT_EXCERPT_CHARS)).trimEnd();
}

export function validateDocumentMetadata(input: {
  filename: string;
  declaredMime?: string | null;
  byteSize: number;
  title?: string;
}): DocumentValidationResult {
  const { filename, declaredMime, byteSize, title } = input;
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return { ok: false, status: 400, reason: 'File is empty.' };
  }
  if (byteSize > MAX_USER_DOCUMENT_BYTES) {
    return { ok: false, status: 413, reason: 'Documents must be 25 MB or smaller.' };
  }

  const normalizedMime = (declaredMime ?? '').split(';')[0].trim().toLowerCase();
  const baseName = (filename || '').split(/[\\/]/).pop() ?? '';

  if (DISALLOWED_MIMES.has(normalizedMime) || DISALLOWED_EXT_RE.test(baseName)) {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
    };
  }

  const isPdfMime = normalizedMime === 'application/pdf';
  const isTxtMime = normalizedMime === 'text/plain';
  const isPdfExt = /\.pdf$/i.test(baseName);
  const isTxtExt = /\.txt$/i.test(baseName);

  if (
    normalizedMime &&
    normalizedMime !== 'application/octet-stream' &&
    !isPdfMime &&
    !isTxtMime
  ) {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
    };
  }

  if (isPdfMime || (!isTxtMime && isPdfExt)) {
    const safeFilename = sanitizeDocumentFilename(filename, 'pdf');
    return {
      ok: true,
      value: {
        kind: 'PDF',
        mimeType: 'application/pdf',
        extension: 'pdf',
        safeFilename,
        title: sanitizeDocumentTitle(title, safeFilename),
        byteSize: Math.floor(byteSize),
      },
    };
  }

  if (isTxtMime || isTxtExt) {
    const safeFilename = sanitizeDocumentFilename(filename, 'txt');
    return {
      ok: true,
      value: {
        kind: 'TXT',
        mimeType: 'text/plain',
        extension: 'txt',
        safeFilename,
        title: sanitizeDocumentTitle(title, safeFilename),
        byteSize: Math.floor(byteSize),
      },
    };
  }

  return {
    ok: false,
    status: 415,
    reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
  };
}

export function validateDocumentUpload(input: {
  filename: string;
  declaredMime?: string | null;
  bytes: Uint8Array;
  title?: string;
}): DocumentValidationResult {
  const { filename, declaredMime, bytes, title } = input;
  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, status: 400, reason: 'File is empty.' };
  }
  if (bytes.byteLength > MAX_USER_DOCUMENT_BYTES) {
    return { ok: false, status: 413, reason: 'Documents must be 25 MB or smaller.' };
  }

  const normalizedMime = (declaredMime ?? '').split(';')[0].trim().toLowerCase();
  const baseName = (filename || '').split(/[\\/]/).pop() ?? '';

  if (DISALLOWED_MIMES.has(normalizedMime) || DISALLOWED_EXT_RE.test(baseName)) {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
    };
  }

  const looksLikePdf = isPdfMagicBytes(bytes);

  if (looksLikePdf) {
    if (normalizedMime && normalizedMime !== 'application/pdf' && normalizedMime !== 'application/octet-stream') {
      return {
        ok: false,
        status: 415,
        reason: 'File content does not match its declared type.',
      };
    }
    const safeFilename = sanitizeDocumentFilename(filename, 'pdf');
    return {
      ok: true,
      value: {
        kind: 'PDF',
        mimeType: 'application/pdf',
        extension: 'pdf',
        safeFilename,
        title: sanitizeDocumentTitle(title, safeFilename),
        byteSize: bytes.byteLength,
      },
    };
  }

  // Non-PDF bytes claiming to be application/pdf must be rejected.
  if (normalizedMime === 'application/pdf') {
    return {
      ok: false,
      status: 415,
      reason: 'File content does not appear to be a valid PDF.',
    };
  }

  if (normalizedMime && normalizedMime !== 'text/plain' && normalizedMime !== 'application/octet-stream') {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
    };
  }

  const isTxtDeclaredOrExt = normalizedMime === 'text/plain' || /\.txt$/i.test(baseName);
  if (!isTxtDeclaredOrExt || !isLikelyPlainText(bytes)) {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Upload a PDF or plain text (.txt) file.',
    };
  }

  const safeFilename = sanitizeDocumentFilename(filename, 'txt');
  return {
    ok: true,
    value: {
      kind: 'TXT',
      mimeType: 'text/plain',
      extension: 'txt',
      safeFilename,
      title: sanitizeDocumentTitle(title, safeFilename),
      byteSize: bytes.byteLength,
    },
  };
}

/**
 * Builds the canonical owner-scoped storage key: `<ownerId>/<documentId>.<pdf|txt>`.
 * Rejects non-UUID segments to prevent path traversal and cross-owner writes.
 */
export function buildUserDocumentStoragePath(args: {
  ownerId: string;
  documentId: string;
  extension: AllowedDocumentExtension;
}): string {
  if (!isValidDocumentUuid(args.ownerId) || !isValidDocumentUuid(args.documentId)) {
    throw new Error('Invalid owner or document identifier.');
  }
  const ext = args.extension === 'pdf' ? 'pdf' : args.extension === 'txt' ? 'txt' : null;
  if (!ext) {
    throw new Error('Unsupported document extension.');
  }
  return `${args.ownerId.toLowerCase()}/${args.documentId.toLowerCase()}.${ext}`;
}

export function isStoragePathOwnedByUser(storagePath: string, ownerId: string): boolean {
  if (!isValidDocumentUuid(ownerId)) return false;
  if (typeof storagePath !== 'string' || !STORAGE_PATH_RE.test(storagePath)) return false;
  return storagePath.startsWith(`${ownerId.toLowerCase()}/`);
}

export function toUserDocumentSummary(row: {
  id: string;
  client_doc_id?: string | null;
  title: string;
  original_filename: string;
  kind: UserDocumentKind;
  mime_type: AllowedDocumentMime;
  byte_size: number;
  sha256: string;
  page_count?: number | null;
  excerpt?: string | null;
  created_at: string;
  updated_at?: string | null;
}): UserDocumentSummary {
  return {
    id: row.id,
    ...(row.client_doc_id ? { clientDocId: row.client_doc_id } : {}),
    title: row.title,
    filename: row.original_filename,
    kind: row.kind,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    sha256: row.sha256,
    ...(typeof row.page_count === 'number' ? { pageCount: row.page_count } : {}),
    ...(row.excerpt ? { excerpt: row.excerpt } : {}),
    downloadUrl: `/api/documents/${encodeURIComponent(row.id)}`,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

export function formatDocumentByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function failureFromStatus(status: number, fallbackMessage?: string): DocumentSyncResult<never> {
  const message =
    fallbackMessage && fallbackMessage.length <= 240
      ? fallbackMessage
      : status === 401
        ? 'Sign in to sync documents across devices.'
        : status === 404
          ? 'Document not found.'
          : status === 413
            ? 'Documents must be 25 MB or smaller.'
            : status === 415
              ? 'Upload a PDF or plain text (.txt) file.'
              : status === 503
                ? 'Cloud storage is currently unavailable. Your document remains on this device.'
                : 'Could not sync your document right now.';

  const reason: DocumentSyncFailureReason =
    status === 401
      ? 'unauthenticated'
      : status === 404
        ? 'not_found'
        : status === 413
          ? 'too_large'
          : status === 415
            ? 'unsupported'
            : status === 400
              ? 'invalid'
              : status === 503
                ? 'unconfigured'
                : 'server';

  return { ok: false, reason, message, status };
}

async function safeReadJsonError(response: Response): Promise<string | undefined> {
  try {
    const data = (await response.json()) as { error?: unknown } | null;
    return typeof data?.error === 'string' && data.error.trim() ? data.error.trim() : undefined;
  } catch {
    return undefined;
  }
}

export async function listCloudDocuments(options?: {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<DocumentSyncResult<UserDocumentSummary[]>> {
  if (isBrowserOffline()) {
    return {
      ok: false,
      reason: 'offline',
      message: 'You are offline. Showing documents saved on this device.',
    };
  }

  const doFetch = options?.fetchImpl ?? globalThis.fetch;
  if (typeof doFetch !== 'function') {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'Cloud sync is unavailable in this environment.',
    };
  }

  try {
    const res = await doFetch('/api/documents', {
      method: 'GET',
      headers: { 'X-PustakFlow': '1' },
      cache: 'no-store',
      signal: options?.signal,
    });

    if (!res.ok) {
      return failureFromStatus(res.status, await safeReadJsonError(res));
    }

    const body = (await res.json()) as { documents?: unknown };
    const documents = Array.isArray(body?.documents)
      ? (body.documents as UserDocumentSummary[])
      : [];
    return { ok: true, data: documents };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Could not reach cloud storage. Your documents remain available on this device.',
    };
  }
}

export async function uploadDocumentToCloud(
  input: UploadDocumentInput,
  options?: { fetchImpl?: typeof fetch; directUploadMaxBytes?: number },
): Promise<DocumentSyncResult<UserDocumentSummary>> {
  if (isBrowserOffline()) {
    return {
      ok: false,
      reason: 'offline',
      message: 'You are offline. Your document is saved on this device.',
    };
  }

  const doFetch = options?.fetchImpl ?? globalThis.fetch;
  if (typeof doFetch !== 'function') {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'Cloud sync is unavailable in this environment.',
    };
  }

  const filename =
    input.filename ?? (input.file instanceof File ? input.file.name : 'document.pdf');
  const declaredMime = input.file.type || undefined;
  const metaCheck = validateDocumentMetadata({
    filename,
    declaredMime,
    byteSize: input.file.size,
    title: input.title,
  });

  if (!metaCheck.ok) {
    return failureFromStatus(metaCheck.status, metaCheck.reason);
  }

  const directThreshold = options?.directUploadMaxBytes ?? DIRECT_UPLOAD_MAX_BYTES;
  const clientDocId = sanitizeClientDocId(input.clientDocId);
  const excerpt = sanitizeDocumentExcerpt(input.excerpt);
  const pageCount =
    typeof input.pageCount === 'number' && Number.isInteger(input.pageCount) && input.pageCount >= 0
      ? input.pageCount
      : undefined;

  try {
    // Files up to 4 MB use a single FormData POST.
    if (input.file.size <= directThreshold) {
      const form = new FormData();
      form.append('file', input.file, metaCheck.value.safeFilename);
      form.append('title', metaCheck.value.title);
      if (clientDocId) form.append('clientDocId', clientDocId);
      if (pageCount !== undefined) form.append('pageCount', String(pageCount));
      if (excerpt) form.append('excerpt', excerpt);

      const res = await doFetch('/api/documents', {
        method: 'POST',
        headers: { 'X-PustakFlow': '1' },
        body: form,
        signal: input.signal,
      });

      if (!res.ok) {
        return failureFromStatus(res.status, await safeReadJsonError(res));
      }

      const body = (await res.json()) as { document?: UserDocumentSummary };
      if (!body?.document) {
        return {
          ok: false,
          reason: 'server',
          message: 'Could not confirm document upload.',
        };
      }
      return { ok: true, data: body.document };
    }

    // Larger PDFs (4 MB–25 MB) use the signed-upload flow to avoid serverless body limits.
    const prepareRes = await doFetch('/api/documents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PustakFlow': '1',
      },
      body: JSON.stringify({
        action: 'prepare_upload',
        filename: metaCheck.value.safeFilename,
        mimeType: metaCheck.value.mimeType,
        byteSize: input.file.size,
        title: metaCheck.value.title,
        ...(clientDocId ? { clientDocId } : {}),
        ...(pageCount !== undefined ? { pageCount } : {}),
        ...(excerpt ? { excerpt } : {}),
      }),
      signal: input.signal,
    });

    if (!prepareRes.ok) {
      return failureFromStatus(prepareRes.status, await safeReadJsonError(prepareRes));
    }

    const prepared = (await prepareRes.json()) as { upload?: SignedUploadInstructions };
    const upload = prepared?.upload;
    if (!upload?.uploadUrl || !upload?.documentId) {
      return {
        ok: false,
        reason: 'server',
        message: 'Could not start document upload.',
      };
    }

    const putRes = await doFetch(upload.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': upload.mimeType,
        'x-upsert': 'false',
      },
      body: input.file,
      signal: input.signal,
    });

    if (!putRes.ok) {
      return {
        ok: false,
        reason: 'server',
        message: 'Could not upload document file.',
        status: putRes.status,
      };
    }

    const confirmRes = await doFetch('/api/documents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PustakFlow': '1',
      },
      body: JSON.stringify({
        action: 'confirm_upload',
        documentId: upload.documentId,
        extension: upload.extension,
        filename: upload.safeFilename,
        title: upload.title,
        ...(clientDocId ? { clientDocId } : {}),
        ...(pageCount !== undefined ? { pageCount } : {}),
        ...(excerpt ? { excerpt } : {}),
      }),
      signal: input.signal,
    });

    if (!confirmRes.ok) {
      return failureFromStatus(confirmRes.status, await safeReadJsonError(confirmRes));
    }

    const confirmed = (await confirmRes.json()) as { document?: UserDocumentSummary };
    if (!confirmed?.document) {
      return {
        ok: false,
        reason: 'server',
        message: 'Could not finalize document upload.',
      };
    }
    return { ok: true, data: confirmed.document };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Could not upload right now. Your document is saved on this device.',
    };
  }
}

export async function deleteCloudDocument(
  docId: string,
  options?: { signal?: AbortSignal; fetchImpl?: typeof fetch },
): Promise<DocumentSyncResult<{ id: string; deleted: true }>> {
  if (!isValidDocumentUuid(docId)) {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Invalid document identifier.',
      status: 400,
    };
  }

  if (isBrowserOffline()) {
    return {
      ok: false,
      reason: 'offline',
      message: 'You are offline. Reconnect to remove this document from the cloud.',
    };
  }

  const doFetch = options?.fetchImpl ?? globalThis.fetch;
  if (typeof doFetch !== 'function') {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'Cloud sync is unavailable in this environment.',
    };
  }

  try {
    const res = await doFetch(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers: { 'X-PustakFlow': '1' },
      signal: options?.signal,
    });

    if (!res.ok) {
      return failureFromStatus(res.status, await safeReadJsonError(res));
    }

    return { ok: true, data: { id: docId, deleted: true } };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Could not remove the document from cloud storage right now.',
    };
  }
}

export async function fetchCloudDocumentUrl(
  docId: string,
  options?: { download?: boolean; signal?: AbortSignal; fetchImpl?: typeof fetch },
): Promise<DocumentSyncResult<CloudDocumentUrlResult>> {
  if (!isValidDocumentUuid(docId)) {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Invalid document identifier.',
      status: 400,
    };
  }

  if (isBrowserOffline()) {
    return {
      ok: false,
      reason: 'offline',
      message: 'You are offline. Open the copy saved on this device.',
    };
  }

  const doFetch = options?.fetchImpl ?? globalThis.fetch;
  if (typeof doFetch !== 'function') {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'Cloud sync is unavailable in this environment.',
    };
  }

  try {
    const query = options?.download ? '?format=json&download=1' : '?format=json';
    const res = await doFetch(`/api/documents/${encodeURIComponent(docId)}${query}`, {
      method: 'GET',
      headers: { 'X-PustakFlow': '1' },
      cache: 'no-store',
      signal: options?.signal,
    });

    if (!res.ok) {
      return failureFromStatus(res.status, await safeReadJsonError(res));
    }

    const body = (await res.json()) as {
      url?: unknown;
      expiresInSeconds?: unknown;
      document?: { filename?: unknown };
    };

    if (typeof body?.url !== 'string' || !body.url) {
      return {
        ok: false,
        reason: 'server',
        message: 'Could not open this document right now.',
      };
    }

    return {
      ok: true,
      data: {
        url: body.url,
        expiresInSeconds:
          typeof body.expiresInSeconds === 'number'
            ? body.expiresInSeconds
            : DOCUMENT_SIGNED_URL_TTL_SECONDS,
        ...(typeof body.document?.filename === 'string'
          ? { filename: body.document.filename }
          : {}),
      },
    };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Could not reach cloud storage right now.',
    };
  }
}
