import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  DOCUMENT_SIGNED_URL_TTL_SECONDS,
  MAX_CLIENT_DOC_ID_CHARS,
  MAX_DOCUMENT_EXCERPT_CHARS,
  MAX_DOCUMENT_FILENAME_CHARS,
  MAX_DOCUMENT_TITLE_CHARS,
  MAX_USER_DOCUMENT_BYTES,
  USER_DOCUMENTS_BUCKET,
  buildUserDocumentStoragePath,
  isStoragePathOwnedByUser,
  isValidDocumentUuid,
  sanitizeClientDocId,
  sanitizeDocumentExcerpt,
  toUserDocumentSummary,
  validateDocumentMetadata,
  validateDocumentUpload,
  type AllowedDocumentExtension,
  type AllowedDocumentMime,
  type SignedUploadInstructions,
  type UserDocumentKind,
  type UserDocumentSummary,
} from '@/lib/document-sync';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';

export const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

const MULTIPART_OVERHEAD_ALLOWANCE_BYTES = 256 * 1024;
const MAX_JSON_BODY_BYTES = 64 * 1024;
const DOCUMENT_SELECT_COLUMNS =
  'id, owner_id, client_doc_id, title, original_filename, kind, mime_type, storage_path, byte_size, sha256, page_count, excerpt, created_at, updated_at';

export type DocumentDbRow = {
  id: string;
  owner_id: string;
  client_doc_id: string | null;
  title: string;
  original_filename: string;
  kind: UserDocumentKind;
  mime_type: AllowedDocumentMime;
  storage_path: string;
  byte_size: number;
  sha256: string;
  page_count: number | null;
  excerpt: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentsDeps = {
  getVerifiedUser?: typeof getVerifiedServerUser;
  createClient?: () => Promise<SupabaseClient | null>;
  generateId?: () => string;
};

export class DocumentServiceError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 404 | 413 | 415 | 502 | 503,
  ) {
    super(message);
    this.name = 'DocumentServiceError';
  }
}

const prepareUploadSchema = z
  .object({
    action: z.literal('prepare_upload'),
    filename: z.string().min(1).max(MAX_DOCUMENT_FILENAME_CHARS * 2),
    mimeType: z.string().max(120).optional(),
    byteSize: z.number().int().positive(),
    title: z.string().max(MAX_DOCUMENT_TITLE_CHARS * 2).optional(),
    clientDocId: z.string().max(MAX_CLIENT_DOC_ID_CHARS).optional(),
    pageCount: z.number().int().min(0).max(50000).optional(),
    excerpt: z.string().max(MAX_DOCUMENT_EXCERPT_CHARS * 2).optional(),
  })
  .strict();

const confirmUploadSchema = z
  .object({
    action: z.literal('confirm_upload'),
    documentId: z.string().uuid(),
    extension: z.enum(['pdf', 'txt']),
    filename: z.string().min(1).max(MAX_DOCUMENT_FILENAME_CHARS * 2),
    title: z.string().max(MAX_DOCUMENT_TITLE_CHARS * 2).optional(),
    clientDocId: z.string().max(MAX_CLIENT_DOC_ID_CHARS).optional(),
    pageCount: z.number().int().min(0).max(50000).optional(),
    excerpt: z.string().max(MAX_DOCUMENT_EXCERPT_CHARS * 2).optional(),
  })
  .strict();

const jsonPostSchema = z.discriminatedUnion('action', [prepareUploadSchema, confirmUploadSchema]);

export async function requireAuthenticatedDocumentContext(deps?: DocumentsDeps): Promise<{
  client: SupabaseClient;
  userId: string;
}> {
  const verify = deps?.getVerifiedUser ?? getVerifiedServerUser;
  const auth = await verify();

  if (!auth.configured || !auth.user) {
    throw new DocumentServiceError('Sign in to access your documents.', 401);
  }

  if (!isValidDocumentUuid(auth.user.id)) {
    throw new DocumentServiceError('Invalid account identifier.', 401);
  }

  const getClient = deps?.createClient ?? createSupabaseServerClient;
  const client = await getClient();
  if (!client) {
    throw new DocumentServiceError('Document storage is currently unavailable.', 503);
  }

  return { client, userId: auth.user.id.toLowerCase() };
}

function parseOptionalPageCount(raw: FormDataEntryValue | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(value) || value < 0 || value > 50000) return null;
  return value;
}

function parseOptionalString(raw: FormDataEntryValue | string | null | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined;
  return raw;
}

function buildContentDisposition(filename: string, asAttachment: boolean): string {
  const mode = asAttachment ? 'attachment' : 'inline';
  const asciiFallback = filename
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '')
    .trim() || 'document';
  const encoded = encodeURIComponent(filename);
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function listUserDocuments(deps?: DocumentsDeps): Promise<UserDocumentSummary[]> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);

  const { data, error } = await client
    .from('user_documents')
    .select(DOCUMENT_SELECT_COLUMNS)
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new DocumentServiceError('Could not load your documents.', 502);
  }

  return ((data ?? []) as DocumentDbRow[]).map((row) => toUserDocumentSummary(row));
}

export async function uploadUserDocument(
  input: {
    filename: string;
    declaredMime?: string | null;
    bytes: Uint8Array;
    title?: string;
    clientDocId?: string | null;
    pageCount?: number | null;
    excerpt?: string | null;
  },
  deps?: DocumentsDeps,
): Promise<{ document: UserDocumentSummary; deduplicated: boolean }> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);

  const validated = validateDocumentUpload({
    filename: input.filename,
    declaredMime: input.declaredMime,
    bytes: input.bytes,
    title: input.title,
  });

  if (!validated.ok) {
    throw new DocumentServiceError(validated.reason, validated.status);
  }

  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  const clientDocId = sanitizeClientDocId(input.clientDocId);
  const excerpt = sanitizeDocumentExcerpt(input.excerpt);
  const pageCount = parseOptionalPageCount(input.pageCount);

  let existingRow: DocumentDbRow | null = null;
  if (clientDocId) {
    const { data } = await client
      .from('user_documents')
      .select(DOCUMENT_SELECT_COLUMNS)
      .eq('owner_id', userId)
      .eq('client_doc_id', clientDocId)
      .maybeSingle();

    existingRow = (data as DocumentDbRow | null) ?? null;
    if (existingRow && existingRow.sha256 === sha256) {
      return { document: toUserDocumentSummary(existingRow), deduplicated: true };
    }
  }

  const makeId = deps?.generateId ?? randomUUID;
  const documentId = makeId();
  const storagePath = buildUserDocumentStoragePath({
    ownerId: userId,
    documentId,
    extension: validated.value.extension,
  });

  const { error: uploadErr } = await client.storage
    .from(USER_DOCUMENTS_BUCKET)
    .upload(storagePath, input.bytes, {
      contentType: validated.value.mimeType,
      upsert: false,
    });

  if (uploadErr) {
    throw new DocumentServiceError('Could not save the document file.', 502);
  }

  if (existingRow) {
    const previousPath = existingRow.storage_path;
    const { data: updated, error: updateErr } = await client
      .from('user_documents')
      .update({
        title: validated.value.title,
        original_filename: validated.value.safeFilename,
        kind: validated.value.kind,
        mime_type: validated.value.mimeType,
        storage_path: storagePath,
        byte_size: validated.value.byteSize,
        sha256,
        page_count: pageCount ?? existingRow.page_count,
        excerpt: excerpt ?? existingRow.excerpt,
      })
      .eq('id', existingRow.id)
      .eq('owner_id', userId)
      .select(DOCUMENT_SELECT_COLUMNS)
      .single();

    if (updateErr || !updated) {
      await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
      throw new DocumentServiceError('Could not update document details.', 502);
    }

    if (previousPath !== storagePath && isStoragePathOwnedByUser(previousPath, userId)) {
      await client.storage.from(USER_DOCUMENTS_BUCKET).remove([previousPath]).catch(() => {});
    }

    return { document: toUserDocumentSummary(updated as DocumentDbRow), deduplicated: false };
  }

  const { data: row, error: rowErr } = await client
    .from('user_documents')
    .insert({
      id: documentId,
      owner_id: userId,
      client_doc_id: clientDocId,
      title: validated.value.title,
      original_filename: validated.value.safeFilename,
      kind: validated.value.kind,
      mime_type: validated.value.mimeType,
      storage_path: storagePath,
      byte_size: validated.value.byteSize,
      sha256,
      page_count: pageCount,
      excerpt,
    })
    .select(DOCUMENT_SELECT_COLUMNS)
    .single();

  if (rowErr || !row) {
    await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
    throw new DocumentServiceError('Could not save document details.', 502);
  }

  return { document: toUserDocumentSummary(row as DocumentDbRow), deduplicated: false };
}

export async function prepareSignedDocumentUpload(
  input: z.infer<typeof prepareUploadSchema>,
  deps?: DocumentsDeps,
): Promise<SignedUploadInstructions> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);

  const meta = validateDocumentMetadata({
    filename: input.filename,
    declaredMime: input.mimeType,
    byteSize: input.byteSize,
    title: input.title,
  });

  if (!meta.ok) {
    throw new DocumentServiceError(meta.reason, meta.status);
  }

  const makeId = deps?.generateId ?? randomUUID;
  const documentId = makeId().toLowerCase();
  const storagePath = buildUserDocumentStoragePath({
    ownerId: userId,
    documentId,
    extension: meta.value.extension,
  });

  const { data, error } = await client.storage
    .from(USER_DOCUMENTS_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl || !data?.token) {
    throw new DocumentServiceError('Could not prepare document upload.', 502);
  }

  return {
    documentId,
    storagePath,
    extension: meta.value.extension,
    mimeType: meta.value.mimeType,
    safeFilename: meta.value.safeFilename,
    title: meta.value.title,
    uploadUrl: data.signedUrl,
    token: data.token,
    expiresInSeconds: DOCUMENT_SIGNED_URL_TTL_SECONDS,
  };
}

export async function confirmSignedDocumentUpload(
  input: z.infer<typeof confirmUploadSchema>,
  deps?: DocumentsDeps,
): Promise<{ document: UserDocumentSummary; deduplicated: boolean }> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);

  const storagePath = buildUserDocumentStoragePath({
    ownerId: userId,
    documentId: input.documentId,
    extension: input.extension as AllowedDocumentExtension,
  });

  const { data: blob, error: downloadErr } = await client.storage
    .from(USER_DOCUMENTS_BUCKET)
    .download(storagePath);

  if (downloadErr || !blob) {
    throw new DocumentServiceError('Uploaded file was not found.', 404);
  }

  if (blob.size > MAX_USER_DOCUMENT_BYTES) {
    await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
    throw new DocumentServiceError('Documents must be 25 MB or smaller.', 413);
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const declaredMime: AllowedDocumentMime =
    input.extension === 'pdf' ? 'application/pdf' : 'text/plain';

  const validated = validateDocumentUpload({
    filename: input.filename,
    declaredMime,
    bytes,
    title: input.title,
  });

  if (!validated.ok) {
    await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
    throw new DocumentServiceError(validated.reason, validated.status);
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const clientDocId = sanitizeClientDocId(input.clientDocId);
  const excerpt = sanitizeDocumentExcerpt(input.excerpt);
  const pageCount = parseOptionalPageCount(input.pageCount);

  if (clientDocId) {
    const { data: existing } = await client
      .from('user_documents')
      .select(DOCUMENT_SELECT_COLUMNS)
      .eq('owner_id', userId)
      .eq('client_doc_id', clientDocId)
      .maybeSingle();

    const existingRow = existing as DocumentDbRow | null;
    if (existingRow) {
      if (existingRow.sha256 === sha256) {
        if (existingRow.storage_path !== storagePath) {
          await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
        }
        return { document: toUserDocumentSummary(existingRow), deduplicated: true };
      }

      const previousPath = existingRow.storage_path;
      const { data: updated, error: updateErr } = await client
        .from('user_documents')
        .update({
          title: validated.value.title,
          original_filename: validated.value.safeFilename,
          kind: validated.value.kind,
          mime_type: validated.value.mimeType,
          storage_path: storagePath,
          byte_size: validated.value.byteSize,
          sha256,
          page_count: pageCount ?? existingRow.page_count,
          excerpt: excerpt ?? existingRow.excerpt,
        })
        .eq('id', existingRow.id)
        .eq('owner_id', userId)
        .select(DOCUMENT_SELECT_COLUMNS)
        .single();

      if (updateErr || !updated) {
        await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
        throw new DocumentServiceError('Could not finalize document upload.', 502);
      }

      if (previousPath !== storagePath && isStoragePathOwnedByUser(previousPath, userId)) {
        await client.storage.from(USER_DOCUMENTS_BUCKET).remove([previousPath]).catch(() => {});
      }

      return { document: toUserDocumentSummary(updated as DocumentDbRow), deduplicated: false };
    }
  }

  const { data: row, error: rowErr } = await client
    .from('user_documents')
    .insert({
      id: input.documentId.toLowerCase(),
      owner_id: userId,
      client_doc_id: clientDocId,
      title: validated.value.title,
      original_filename: validated.value.safeFilename,
      kind: validated.value.kind,
      mime_type: validated.value.mimeType,
      storage_path: storagePath,
      byte_size: validated.value.byteSize,
      sha256,
      page_count: pageCount,
      excerpt,
    })
    .select(DOCUMENT_SELECT_COLUMNS)
    .single();

  if (rowErr || !row) {
    await client.storage.from(USER_DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
    throw new DocumentServiceError('Could not save document details.', 502);
  }

  return { document: toUserDocumentSummary(row as DocumentDbRow), deduplicated: false };
}

async function getOwnedDocumentRow(
  client: SupabaseClient,
  userId: string,
  docId: string,
): Promise<DocumentDbRow> {
  if (!isValidDocumentUuid(docId)) {
    throw new DocumentServiceError('Invalid document identifier.', 400);
  }

  const { data, error } = await client
    .from('user_documents')
    .select(DOCUMENT_SELECT_COLUMNS)
    .eq('id', docId)
    .eq('owner_id', userId)
    .maybeSingle();

  const row = data as DocumentDbRow | null;
  if (error || !row || !isStoragePathOwnedByUser(row.storage_path, userId)) {
    throw new DocumentServiceError('Document not found.', 404);
  }

  return row;
}

/**
 * Retrieves an authenticated owner's document bytes directly for server-side AI
 * processing without additional permission gates or prompts.
 */
export async function getOwnedDocumentBytesForAi(
  docId: string,
  deps?: DocumentsDeps,
): Promise<{ document: UserDocumentSummary; bytes: Uint8Array }> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);
  const row = await getOwnedDocumentRow(client, userId, docId);

  const { data: blob, error } = await client.storage
    .from(USER_DOCUMENTS_BUCKET)
    .download(row.storage_path);

  if (error || !blob) {
    throw new DocumentServiceError('Document file is unavailable.', 404);
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { document: toUserDocumentSummary(row), bytes };
}

export async function getUserDocumentSignedUrl(
  docId: string,
  options?: { download?: boolean },
  deps?: DocumentsDeps,
): Promise<{ url: string; expiresInSeconds: number; document: UserDocumentSummary }> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);
  const row = await getOwnedDocumentRow(client, userId, docId);

  const { data: signed, error } = await client.storage
    .from(USER_DOCUMENTS_BUCKET)
    .createSignedUrl(row.storage_path, DOCUMENT_SIGNED_URL_TTL_SECONDS, {
      ...(options?.download ? { download: row.original_filename } : {}),
    });

  if (error || !signed?.signedUrl) {
    throw new DocumentServiceError('Could not create document download link.', 502);
  }

  return {
    url: signed.signedUrl,
    expiresInSeconds: DOCUMENT_SIGNED_URL_TTL_SECONDS,
    document: toUserDocumentSummary(row),
  };
}

export async function deleteUserDocument(
  docId: string,
  deps?: DocumentsDeps,
): Promise<{ id: string; deleted: true }> {
  const { client, userId } = await requireAuthenticatedDocumentContext(deps);
  const row = await getOwnedDocumentRow(client, userId, docId);

  const { error: deleteErr } = await client
    .from('user_documents')
    .delete()
    .eq('id', row.id)
    .eq('owner_id', userId);

  if (deleteErr) {
    throw new DocumentServiceError('Could not delete document.', 502);
  }

  await client.storage.from(USER_DOCUMENTS_BUCKET).remove([row.storage_path]).catch(() => {});
  return { id: row.id, deleted: true };
}

function errorResponse(err: unknown): Response {
  if (err instanceof DocumentServiceError) {
    return Response.json(
      { error: err.message },
      { status: err.status, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
  return Response.json(
    { error: 'Could not process document request.' },
    { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
  );
}

export async function handleListDocuments(deps?: DocumentsDeps): Promise<Response> {
  try {
    const documents = await listUserDocuments(deps);
    return Response.json({ documents }, { status: 200, headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return errorResponse(err);
  }
}

async function readBoundedBody(
  request: Request,
  maxBytes: number,
  tooLargeMessage: string,
): Promise<ArrayBuffer> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new DocumentServiceError(tooLargeMessage, 413);
    }
  }

  if (!request.body) {
    return new ArrayBuffer(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new DocumentServiceError(tooLargeMessage, 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new ArrayBuffer(total);
  const view = new Uint8Array(combined);
  let offset = 0;
  for (const chunk of chunks) {
    view.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

export async function handlePostDocuments(request: Request, deps?: DocumentsDeps): Promise<Response> {
  try {
    // Enforce authentication before parsing request bodies.
    await requireAuthenticatedDocumentContext(deps);

    const rawContentType = request.headers.get('content-type') ?? '';
    const contentType = rawContentType.toLowerCase();

    if (contentType.startsWith('multipart/form-data')) {
      const maxMultipartBytes = MAX_USER_DOCUMENT_BYTES + MULTIPART_OVERHEAD_ALLOWANCE_BYTES;
      const rawBody = await readBoundedBody(
        request,
        maxMultipartBytes,
        'Documents must be 25 MB or smaller.',
      );

      let form: FormData;
      try {
        form = await new Response(rawBody, {
          headers: { 'content-type': rawContentType },
        }).formData();
      } catch {
        throw new DocumentServiceError('Expected a valid document upload.', 400);
      }

      const file = form.get('file');
      if (!(file instanceof File)) {
        throw new DocumentServiceError('Please select a PDF or TXT file.', 400);
      }

      if (file.size > MAX_USER_DOCUMENT_BYTES) {
        throw new DocumentServiceError('Documents must be 25 MB or smaller.', 413);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await uploadUserDocument(
        {
          filename: file.name,
          declaredMime: file.type,
          bytes,
          title: parseOptionalString(form.get('title')),
          clientDocId: parseOptionalString(form.get('clientDocId')),
          pageCount: parseOptionalPageCount(form.get('pageCount')),
          excerpt: parseOptionalString(form.get('excerpt')),
        },
        deps,
      );

      return Response.json(
        { document: result.document, ...(result.deduplicated ? { deduplicated: true } : {}) },
        { status: result.deduplicated ? 200 : 201, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    if (contentType.includes('application/json')) {
      const rawBody = await readBoundedBody(
        request,
        MAX_JSON_BODY_BYTES,
        'Request payload is too large.',
      );

      let body: unknown;
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(rawBody);
        body = JSON.parse(text);
      } catch {
        throw new DocumentServiceError('Invalid JSON request.', 400);
      }

      const parsed = jsonPostSchema.safeParse(body);
      if (!parsed.success) {
        throw new DocumentServiceError('Invalid document upload request.', 400);
      }

      if (parsed.data.action === 'prepare_upload') {
        const upload = await prepareSignedDocumentUpload(parsed.data, deps);
        return Response.json({ upload }, { status: 200, headers: PRIVATE_NO_STORE_HEADERS });
      }

      const result = await confirmSignedDocumentUpload(parsed.data, deps);
      return Response.json(
        { document: result.document, ...(result.deduplicated ? { deduplicated: true } : {}) },
        { status: result.deduplicated ? 200 : 201, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    throw new DocumentServiceError('Unsupported upload content type.', 415);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function handleGetDocument(
  request: Request,
  docId: string,
  deps?: DocumentsDeps,
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const format = url.searchParams.get('format') ?? 'json';
    const asDownload = url.searchParams.get('download') === '1';

    if (format === 'stream') {
      const { document, bytes } = await getOwnedDocumentBytesForAi(docId, deps);
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      return new Response(copy, {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          'Content-Type': document.mimeType,
          'Content-Length': String(bytes.byteLength),
          'Content-Disposition': buildContentDisposition(document.filename, asDownload),
        },
      });
    }

    const signed = await getUserDocumentSignedUrl(docId, { download: asDownload }, deps);

    if (url.searchParams.get('redirect') === '1') {
      return new Response(null, {
        status: 302,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          Location: signed.url,
        },
      });
    }

    return Response.json(signed, { status: 200, headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function handleDeleteDocument(
  docId: string,
  deps?: DocumentsDeps,
): Promise<Response> {
  try {
    const result = await deleteUserDocument(docId, deps);
    return Response.json(result, { status: 200, headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return errorResponse(err);
  }
}
