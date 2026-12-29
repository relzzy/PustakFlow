import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MAX_DOCUMENT_FILENAME_CHARS,
  MAX_USER_DOCUMENT_BYTES,
  USER_DOCUMENTS_BUCKET,
  buildUserDocumentStoragePath,
  deleteCloudDocument,
  fetchCloudDocumentUrl,
  formatDocumentByteSize,
  isStoragePathOwnedByUser,
  listCloudDocuments,
  sanitizeClientDocId,
  sanitizeDocumentFilename,
  sanitizeDocumentTitle,
  uploadDocumentToCloud,
  validateDocumentUpload,
} from '../lib/document-sync';
import {
  DocumentServiceError,
  getOwnedDocumentBytesForAi,
  handleDeleteDocument,
  handleGetDocument,
  handleListDocuments,
  handlePostDocuments,
  type DocumentDbRow,
  type DocumentsDeps,
} from '../lib/server/documents';
import { GET as routeListGet, POST as routeListPost } from '../app/api/documents/route';
import { GET as routeDocGet, DELETE as routeDocDelete } from '../app/api/documents/[docId]/route';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const DOC_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DOC_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF\n');
const TXT_INDIC_BYTES = new TextEncoder().encode('Physics notes — ಕನ್ನಡ ಮತ್ತು हिन्दी UTF-8 content.\n');
const HTML_BYTES = new TextEncoder().encode('<html><script>alert(1)</script></html>');
const SVG_BYTES = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const EXE_BYTES = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
const INVALID_UTF8 = new Uint8Array([0xff, 0xfe, 0x80, 0x81, 0x41]);

type FakeBackend = {
  rows: DocumentDbRow[];
  objects: Map<string, { bytes: Uint8Array; contentType: string }>;
  failInsertOnce: boolean;
  depsFor: (userId: string | null, opts?: { configured?: boolean }) => DocumentsDeps;
};

function createFakeBackend(): FakeBackend {
  const rows: DocumentDbRow[] = [];
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  let failInsertOnce = false;
  let idCounter = 0;

  const backend: FakeBackend = {
    rows,
    objects,
    get failInsertOnce() {
      return failInsertOnce;
    },
    set failInsertOnce(v: boolean) {
      failInsertOnce = v;
    },
    depsFor(userId, opts) {
      const configured = opts?.configured ?? true;
      const makeClient = async () => {
        if (!configured) return null;

        const fakeClient = {
          from(table: string) {
            assert.equal(table, 'user_documents');
            let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
            let payload: Record<string, unknown> = {};
            const filters: Array<(r: DocumentDbRow) => boolean> = [];
            let sortDesc = false;

            const apply = () => {
              // Enforce RLS owner_id = userId inside the fake DB just like Postgres!
              return rows.filter((r) => userId !== null && r.owner_id === userId && filters.every((f) => f(r)));
            };

            const builder = {
              select() {
                if (op === 'select') return builder;
                return builder;
              },
              insert(data: Record<string, unknown>) {
                op = 'insert';
                payload = data;
                return builder;
              },
              update(data: Record<string, unknown>) {
                op = 'update';
                payload = data;
                return builder;
              },
              delete() {
                op = 'delete';
                return builder;
              },
              eq(col: string, val: unknown) {
                filters.push((r) => (r as Record<string, unknown>)[col] === val);
                return builder;
              },
              order(_col: string, orderOpts?: { ascending?: boolean }) {
                sortDesc = orderOpts?.ascending === false;
                return builder;
              },
              async maybeSingle() {
                const matched = apply();
                return { data: matched[0] ? { ...matched[0] } : null, error: null };
              },
              async single() {
                if (op === 'insert') {
                  if (failInsertOnce) {
                    failInsertOnce = false;
                    return { data: null, error: { message: 'simulated db failure' } };
                  }
                  if (userId === null || payload.owner_id !== userId) {
                    return { data: null, error: { message: 'rls violation' } };
                  }
                  const now = new Date().toISOString();
                  const row: DocumentDbRow = {
                    id: String(payload.id),
                    owner_id: String(payload.owner_id),
                    client_doc_id: (payload.client_doc_id as string | null) ?? null,
                    title: String(payload.title),
                    original_filename: String(payload.original_filename),
                    kind: payload.kind as 'PDF' | 'TXT',
                    mime_type: payload.mime_type as 'application/pdf' | 'text/plain',
                    storage_path: String(payload.storage_path),
                    byte_size: Number(payload.byte_size),
                    sha256: String(payload.sha256),
                    page_count: (payload.page_count as number | null) ?? null,
                    excerpt: (payload.excerpt as string | null) ?? null,
                    created_at: now,
                    updated_at: now,
                  };
                  rows.push(row);
                  return { data: { ...row }, error: null };
                }
                if (op === 'update') {
                  const matched = apply();
                  if (!matched[0]) return { data: null, error: { message: 'not found' } };
                  Object.assign(matched[0], payload, { updated_at: new Date().toISOString() });
                  return { data: { ...matched[0] }, error: null };
                }
                const matched = apply();
                return { data: matched[0] ? { ...matched[0] } : null, error: matched[0] ? null : { message: 'not found' } };
              },
              then(
                resolve: (value: { data: unknown; error: null }) => unknown,
                reject?: (reason: unknown) => unknown,
              ) {
                try {
                  if (op === 'delete') {
                    const matched = apply();
                    for (const row of matched) {
                      const idx = rows.indexOf(row);
                      if (idx >= 0) rows.splice(idx, 1);
                    }
                    return Promise.resolve(resolve({ data: null, error: null }));
                  }
                  const matched = apply().map((r) => ({ ...r }));
                  if (sortDesc) matched.reverse();
                  return Promise.resolve(resolve({ data: matched, error: null }));
                } catch (err) {
                  if (reject) return Promise.resolve(reject(err));
                  return Promise.reject(err);
                }
              },
            };
            return builder;
          },
          storage: {
            from(bucket: string) {
              assert.equal(bucket, USER_DOCUMENTS_BUCKET);
              return {
                async upload(objectPath: string, data: Uint8Array, uploadOpts?: { contentType?: string }) {
                  if (!userId || !isStoragePathOwnedByUser(objectPath, userId)) {
                    return { data: null, error: { message: 'rls storage violation' } };
                  }
                  objects.set(objectPath, {
                    bytes: new Uint8Array(data),
                    contentType: uploadOpts?.contentType ?? 'application/octet-stream',
                  });
                  return { data: { path: objectPath }, error: null };
                },
                async download(objectPath: string) {
                  if (!userId || !isStoragePathOwnedByUser(objectPath, userId)) {
                    return { data: null, error: { message: 'forbidden' } };
                  }
                  const hit = objects.get(objectPath);
                  if (!hit) return { data: null, error: { message: 'not found' } };
                  return { data: new Blob([hit.bytes.slice().buffer], { type: hit.contentType }), error: null };
                },
                async remove(paths: string[]) {
                  for (const p of paths) {
                    if (userId && isStoragePathOwnedByUser(p, userId)) {
                      objects.delete(p);
                    }
                  }
                  return { data: paths, error: null };
                },
                async createSignedUrl(objectPath: string, _ttl: number, signedOpts?: { download?: string }) {
                  if (!userId || !isStoragePathOwnedByUser(objectPath, userId)) {
                    return { data: null, error: { message: 'forbidden' } };
                  }
                  const suffix = signedOpts?.download
                    ? `&download=${encodeURIComponent(signedOpts.download)}`
                    : '';
                  return {
                    data: { signedUrl: `https://storage.example.test/sign/${objectPath}?token=ok${suffix}` },
                    error: null,
                  };
                },
                async createSignedUploadUrl(objectPath: string) {
                  if (!userId || !isStoragePathOwnedByUser(objectPath, userId)) {
                    return { data: null, error: { message: 'forbidden' } };
                  }
                  return {
                    data: {
                      signedUrl: `https://storage.example.test/upload/${objectPath}?token=upload-tok`,
                      token: 'upload-tok',
                      path: objectPath,
                    },
                    error: null,
                  };
                },
              };
            },
          },
        };

        return fakeClient as unknown as SupabaseClient;
      };

      return {
        getVerifiedUser: async () => ({
          configured,
          user: userId ? ({ id: userId } as never) : null,
          error: null,
        }),
        createClient: makeClient,
        generateId: () => {
          idCounter += 1;
          return idCounter === 1 ? DOC_1 : idCounter === 2 ? DOC_2 : `cccccccc-cccc-4ccc-8ccc-${String(idCounter).padStart(12, '0')}`;
        },
      };
    },
  };

  return backend;
}

test('validateDocumentUpload accepts valid PDF and UTF-8 Indic TXT, rejects spoofing and oversized files', () => {
  const okPdf = validateDocumentUpload({
    filename: 'chapter-1.pdf',
    declaredMime: 'application/pdf',
    bytes: PDF_BYTES,
  });
  assert.equal(okPdf.ok, true);
  if (okPdf.ok) {
    assert.equal(okPdf.value.kind, 'PDF');
    assert.equal(okPdf.value.mimeType, 'application/pdf');
    assert.equal(okPdf.value.title, 'chapter-1');
  }

  const okTxt = validateDocumentUpload({
    filename: 'notes-kn-hi.txt',
    declaredMime: 'text/plain',
    bytes: TXT_INDIC_BYTES,
  });
  assert.equal(okTxt.ok, true);
  if (okTxt.ok) {
    assert.equal(okTxt.value.kind, 'TXT');
    assert.equal(okTxt.value.mimeType, 'text/plain');
  }

  // Empty
  const empty = validateDocumentUpload({ filename: 'empty.pdf', declaredMime: 'application/pdf', bytes: new Uint8Array(0) });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.status, 400);

  // Oversized > 25 MB
  const big = new Uint8Array(MAX_USER_DOCUMENT_BYTES + 1);
  big.set(PDF_BYTES);
  const tooBig = validateDocumentUpload({ filename: 'huge.pdf', declaredMime: 'application/pdf', bytes: big });
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.status, 413);

  // SVG / HTML / executable blocked
  for (const [name, mime, bytes] of [
    ['evil.svg', 'image/svg+xml', SVG_BYTES],
    ['evil.html', 'text/html', HTML_BYTES],
    ['fake.pdf', 'application/pdf', HTML_BYTES],
    ['trick.txt', 'text/plain', PDF_BYTES],
    ['pic.pdf', 'application/pdf', PNG_BYTES],
    ['bad.txt', 'text/plain', EXE_BYTES],
    ['corrupt.txt', 'text/plain', INVALID_UTF8],
    ['script.js', 'application/javascript', TXT_INDIC_BYTES],
  ] as const) {
    const res = validateDocumentUpload({ filename: name, declaredMime: mime, bytes });
    assert.equal(res.ok, false, `Expected rejection for ${name} (${mime})`);
    if (!res.ok) assert.equal(res.status, 415);
  }
});

test('filename sanitization and storage path builder block traversal and bidi marks', () => {
  assert.equal(
    sanitizeDocumentFilename('../../etc/passwd\u202e\n.pdf', 'pdf'),
    'passwd.pdf',
  );
  assert.equal(sanitizeDocumentFilename('..\\..\\..\\secret\\notes.txt', 'txt'), 'notes.txt');
  assert.equal(sanitizeDocumentFilename('..', 'pdf'), 'document.pdf');
  assert.equal(sanitizeDocumentFilename('noext', 'pdf'), 'noext.pdf');

  const longName = `${'a'.repeat(300)}.pdf`;
  const trimmed = sanitizeDocumentFilename(longName, 'pdf');
  assert.ok(trimmed.length <= MAX_DOCUMENT_FILENAME_CHARS);
  assert.ok(trimmed.endsWith('.pdf'));

  assert.equal(sanitizeDocumentTitle('\u202ePhysics \n Notes', 'fallback.pdf'), 'Physics Notes');
  assert.equal(sanitizeClientDocId('doc_123:abc'), 'doc_123:abc');
  assert.equal(sanitizeClientDocId('../evil/path'), null);

  const validPath = buildUserDocumentStoragePath({
    ownerId: USER_A,
    documentId: DOC_1,
    extension: 'pdf',
  });
  assert.equal(validPath, `${USER_A}/${DOC_1}.pdf`);
  assert.equal(isStoragePathOwnedByUser(validPath, USER_A), true);
  assert.equal(isStoragePathOwnedByUser(validPath, USER_B), false);
  assert.equal(isStoragePathOwnedByUser(`${USER_A}/../${USER_B}/${DOC_1}.pdf`, USER_A), false);
  assert.equal(isStoragePathOwnedByUser(`${USER_A}/nested/${DOC_1}.pdf`, USER_A), false);

  assert.throws(() =>
    buildUserDocumentStoragePath({ ownerId: '../evil', documentId: DOC_1, extension: 'pdf' }),
  );
  assert.equal(formatDocumentByteSize(1536), '1.5 KB');
});

test('real API route exports fail closed with 401 when unauthenticated', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    const r1 = await routeListGet();
    assert.equal(r1.status, 401);

    const form = new FormData();
    form.append('file', new File([PDF_BYTES], 'test.pdf', { type: 'application/pdf' }));
    const r2 = await routeListPost(new Request('http://localhost/api/documents', { method: 'POST', body: form }));
    assert.equal(r2.status, 401);

    const ctx = { params: Promise.resolve({ docId: DOC_1 }) };
    const r3 = await routeDocGet(new Request(`http://localhost/api/documents/${DOC_1}`), ctx);
    assert.equal(r3.status, 401);

    const r4 = await routeDocDelete(new Request(`http://localhost/api/documents/${DOC_1}`, { method: 'DELETE' }), ctx);
    assert.equal(r4.status, 401);
  } finally {
    if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
    if (prevAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('server handlers enforce strict owner isolation, idempotency, rollback, streaming, and delete', async () => {
  const fake = createFakeBackend();
  const depsA = fake.depsFor(USER_A);
  const depsB = fake.depsFor(USER_B);

  // Unauthenticated request blocked with 401
  const unauthRes = await handleListDocuments(fake.depsFor(null));
  assert.equal(unauthRes.status, 401);

  // User A uploads PDF via FormData
  const form = new FormData();
  form.append('file', new File([PDF_BYTES], '../../unit-1.pdf', { type: 'application/pdf' }));
  form.append('title', 'Unit 1 Physics');
  form.append('clientDocId', 'local-doc-1');
  form.append('pageCount', '12');

  const uploadRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', { method: 'POST', body: form }),
    depsA,
  );
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as { document: { id: string; filename: string; title: string; pageCount?: number } };
  assert.equal(uploaded.document.filename, 'unit-1.pdf');
  assert.equal(uploaded.document.title, 'Unit 1 Physics');
  assert.equal(uploaded.document.pageCount, 12);
  assert.equal(fake.rows.length, 1);
  assert.equal(fake.objects.size, 1);

  // Idempotent retry with same clientDocId + same bytes returns 200 without duplicating
  const dupForm = new FormData();
  dupForm.append('file', new File([PDF_BYTES], 'unit-1.pdf', { type: 'application/pdf' }));
  dupForm.append('clientDocId', 'local-doc-1');
  const dupRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', { method: 'POST', body: dupForm }),
    depsA,
  );
  assert.equal(dupRes.status, 200);
  const dupBody = (await dupRes.json()) as { deduplicated?: boolean };
  assert.equal(dupBody.deduplicated, true);
  assert.equal(fake.rows.length, 1);
  assert.equal(fake.objects.size, 1);

  // User B cannot list, sign URL, stream, read for AI, or delete User A's document
  const listB = await handleListDocuments(depsB);
  assert.equal(listB.status, 200);
  const listBJson = (await listB.json()) as { documents: unknown[] };
  assert.equal(listBJson.documents.length, 0);

  const getB = await handleGetDocument(
    new Request(`http://localhost/api/documents/${uploaded.document.id}`),
    uploaded.document.id,
    depsB,
  );
  assert.equal(getB.status, 404);

  const streamB = await handleGetDocument(
    new Request(`http://localhost/api/documents/${uploaded.document.id}?format=stream`),
    uploaded.document.id,
    depsB,
  );
  assert.equal(streamB.status, 404);

  await assert.rejects(
    () => getOwnedDocumentBytesForAi(uploaded.document.id, depsB),
    (err: unknown) => err instanceof DocumentServiceError && err.status === 404,
  );

  const delB = await handleDeleteDocument(uploaded.document.id, depsB);
  assert.equal(delB.status, 404);
  assert.equal(fake.rows.length, 1);
  assert.equal(fake.objects.size, 1);

  // User A can get signed URL, stream bytes, and read for AI
  const getA = await handleGetDocument(
    new Request(`http://localhost/api/documents/${uploaded.document.id}?format=json&download=1`),
    uploaded.document.id,
    depsA,
  );
  assert.equal(getA.status, 200);
  const signedA = (await getA.json()) as { url: string; expiresInSeconds: number };
  assert.match(signedA.url, new RegExp(USER_A));
  assert.ok(signedA.expiresInSeconds > 0);

  const streamA = await handleGetDocument(
    new Request(`http://localhost/api/documents/${uploaded.document.id}?format=stream`),
    uploaded.document.id,
    depsA,
  );
  assert.equal(streamA.status, 200);
  assert.equal(streamA.headers.get('content-type'), 'application/pdf');
  assert.deepEqual(new Uint8Array(await streamA.arrayBuffer()), PDF_BYTES);

  const aiRead = await getOwnedDocumentBytesForAi(uploaded.document.id, depsA);
  assert.deepEqual(aiRead.bytes, PDF_BYTES);

  // Oversized Content-Length rejected fast with 413
  const bigHeaderRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: {
        'content-type': 'multipart/form-data; boundary=abc',
        'content-length': String(MAX_USER_DOCUMENT_BYTES + 1024 * 1024),
      },
      body: 'x',
    }),
    depsA,
  );
  assert.equal(bigHeaderRes.status, 413);

  // Invalid docId rejected with 400
  const badIdRes = await handleDeleteDocument('not-a-uuid', depsA);
  assert.equal(badIdRes.status, 400);

  // Metadata insert failure rolls back uploaded storage object
  fake.failInsertOnce = true;
  const rollbackForm = new FormData();
  rollbackForm.append('file', new File([TXT_INDIC_BYTES], 'rollback.txt', { type: 'text/plain' }));
  const rollbackRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', { method: 'POST', body: rollbackForm }),
    depsA,
  );
  assert.equal(rollbackRes.status, 502);
  assert.equal(fake.objects.size, 1);

  // User A deletes own document -> metadata and storage object both removed
  const delA = await handleDeleteDocument(uploaded.document.id, depsA);
  assert.equal(delA.status, 200);
  assert.equal(fake.rows.length, 0);
  assert.equal(fake.objects.size, 0);
});

test('signed-upload flow prepares, verifies bytes, and deletes spoofed uploads', async () => {
  const fake = createFakeBackend();
  const depsA = fake.depsFor(USER_A);

  // 1. Valid signed-upload flow for UTF-8 Indic TXT
  const prepRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'prepare_upload',
        filename: 'indic-notes.txt',
        mimeType: 'text/plain',
        byteSize: TXT_INDIC_BYTES.byteLength,
        title: 'Indic Notes',
      }),
    }),
    depsA,
  );
  assert.equal(prepRes.status, 200);
  const { upload } = (await prepRes.json()) as {
    upload: { documentId: string; storagePath: string; extension: 'txt'; safeFilename: string; title: string };
  };
  assert.ok(isStoragePathOwnedByUser(upload.storagePath, USER_A));

  // Simulate direct browser PUT to storage
  fake.objects.set(upload.storagePath, { bytes: TXT_INDIC_BYTES, contentType: 'text/plain' });

  const confirmRes = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm_upload',
        documentId: upload.documentId,
        extension: upload.extension,
        filename: upload.safeFilename,
        title: upload.title,
      }),
    }),
    depsA,
  );
  assert.equal(confirmRes.status, 201);
  assert.equal(fake.rows.length, 1);

  // 2. Spoofed PDF bytes uploaded directly are rejected and deleted during confirm
  const prepSpoof = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'prepare_upload',
        filename: 'spoof.pdf',
        mimeType: 'application/pdf',
        byteSize: HTML_BYTES.byteLength,
      }),
    }),
    depsA,
  );
  const spoofData = (await prepSpoof.json()) as {
    upload: { documentId: string; storagePath: string; extension: 'pdf'; safeFilename: string };
  };
  fake.objects.set(spoofData.upload.storagePath, { bytes: HTML_BYTES, contentType: 'application/pdf' });

  const confirmSpoof = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm_upload',
        documentId: spoofData.upload.documentId,
        extension: spoofData.upload.extension,
        filename: spoofData.upload.safeFilename,
      }),
    }),
    depsA,
  );
  assert.equal(confirmSpoof.status, 415);
  assert.equal(fake.objects.has(spoofData.upload.storagePath), false);

  // 3. Oversized signed upload is rejected with 413 before arrayBuffer() and deleted
  const prepOversized = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'prepare_upload',
        filename: 'huge.pdf',
        mimeType: 'application/pdf',
        byteSize: PDF_BYTES.byteLength,
      }),
    }),
    depsA,
  );
  const oversizedData = (await prepOversized.json()) as {
    upload: { documentId: string; storagePath: string; extension: 'pdf'; safeFilename: string };
  };
  const oversizedBytes = new Uint8Array(MAX_USER_DOCUMENT_BYTES + 1);
  oversizedBytes.set(PDF_BYTES);
  fake.objects.set(oversizedData.upload.storagePath, {
    bytes: oversizedBytes,
    contentType: 'application/pdf',
  });

  const confirmOversized = await handlePostDocuments(
    new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'confirm_upload',
        documentId: oversizedData.upload.documentId,
        extension: oversizedData.upload.extension,
        filename: oversizedData.upload.safeFilename,
      }),
    }),
    depsA,
  );
  assert.equal(confirmOversized.status, 413);
  assert.equal(fake.objects.has(oversizedData.upload.storagePath), false);
});

test('handlePostDocuments enforces streaming byte caps on chunked multipart and JSON without Content-Length', async () => {
  const fake = createFakeBackend();
  const depsA = fake.depsFor(USER_A);

  // 1. Chunked multipart stream exceeding 25 MB + overhead without Content-Length header
  const chunkSize = 1024 * 1024;
  let sent = 0;
  let cancelled = false;
  const maxChunks = Math.ceil((MAX_USER_DOCUMENT_BYTES + 512 * 1024) / chunkSize) + 2;
  const oversizedMultipartStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= maxChunks) {
        controller.close();
        return;
      }
      sent += 1;
      controller.enqueue(new Uint8Array(chunkSize));
    },
    cancel() {
      cancelled = true;
    },
  });

  const chunkedMultipartReq = new Request('http://localhost/api/documents', {
    method: 'POST',
    headers: { 'content-type': 'multipart/form-data; boundary=----pf-test' },
    body: oversizedMultipartStream,
    duplex: 'half',
  } as RequestInit);

  const multipartRes = await handlePostDocuments(chunkedMultipartReq, depsA);
  assert.equal(multipartRes.status, 413);
  assert.equal(cancelled, true);

  // 2. Oversized JSON stream (> 64 KB) without Content-Length header
  const hugeJsonBytes = new TextEncoder().encode(
    JSON.stringify({
      action: 'prepare_upload',
      filename: 'notes.pdf',
      mimeType: 'application/pdf',
      byteSize: 100,
      excerpt: 'x'.repeat(70 * 1024),
    }),
  );
  const oversizedJsonStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(hugeJsonBytes);
      controller.close();
    },
  });

  const chunkedJsonReq = new Request('http://localhost/api/documents', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: oversizedJsonStream,
    duplex: 'half',
  } as RequestInit);

  const jsonRes = await handlePostDocuments(chunkedJsonReq, depsA);
  assert.equal(jsonRes.status, 413);
});

test('client document-sync helpers fall back gracefully on guest, unconfigured, offline, and network errors', async () => {
  // Signed out (401)
  const guestList = await listCloudDocuments({
    fetchImpl: async () => new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401 }),
  });
  assert.equal(guestList.ok, false);
  if (!guestList.ok) assert.equal(guestList.reason, 'unauthenticated');

  // Unconfigured (503)
  const unconfUpload = await uploadDocumentToCloud(
    { file: new File([PDF_BYTES], 'doc.pdf', { type: 'application/pdf' }) },
    { fetchImpl: async () => new Response(JSON.stringify({ error: 'Unavailable' }), { status: 503 }) },
  );
  assert.equal(unconfUpload.ok, false);
  if (!unconfUpload.ok) assert.equal(unconfUpload.reason, 'unconfigured');

  // Network throw never leaks stack traces
  const netDel = await deleteCloudDocument(DOC_1, {
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch at internal-stack:123');
    },
  });
  assert.equal(netDel.ok, false);
  if (!netDel.ok) {
    assert.equal(netDel.reason, 'network');
    assert.doesNotMatch(netDel.message, /internal-stack/);
  }

  // Signed-URL helper validates UUID client-side
  const badUrl = await fetchCloudDocumentUrl('../etc/passwd');
  assert.equal(badUrl.ok, false);
  if (!badUrl.ok) assert.equal(badUrl.reason, 'invalid');

  // Valid upload via signed-upload client path when over directUploadMaxBytes
  const calls: string[] = [];
  const signedUploadResult = await uploadDocumentToCloud(
    { file: new File([PDF_BYTES], 'large.pdf', { type: 'application/pdf' }), title: 'Large PDF' },
    {
      directUploadMaxBytes: 1,
      fetchImpl: async (url, init) => {
        const key = `${init?.method ?? 'GET'} ${String(url)}`;
        calls.push(key);
        if (key === 'POST /api/documents' && typeof init?.body === 'string' && init.body.includes('prepare_upload')) {
          return new Response(
            JSON.stringify({
              upload: {
                documentId: DOC_1,
                storagePath: `${USER_A}/${DOC_1}.pdf`,
                extension: 'pdf',
                mimeType: 'application/pdf',
                safeFilename: 'large.pdf',
                title: 'Large PDF',
                uploadUrl: 'https://storage.example.test/put',
                token: 't',
                expiresInSeconds: 300,
              },
            }),
            { status: 200 },
          );
        }
        if (key === 'PUT https://storage.example.test/put') {
          return new Response(null, { status: 200 });
        }
        return new Response(
          JSON.stringify({
            document: {
              id: DOC_1,
              title: 'Large PDF',
              filename: 'large.pdf',
              kind: 'PDF',
              mimeType: 'application/pdf',
              byteSize: PDF_BYTES.byteLength,
              sha256: 'a'.repeat(64),
              downloadUrl: `/api/documents/${DOC_1}`,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 201 },
        );
      },
    },
  );
  assert.equal(signedUploadResult.ok, true);
  assert.deepEqual(calls, [
    'POST /api/documents',
    'PUT https://storage.example.test/put',
    'POST /api/documents',
  ]);
});

test('SQL migration defines private user-documents bucket and strict owner_id RLS policies', () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/20261229_user_documents.sql'),
    'utf8',
  );
  assert.match(sql, /create table if not exists public\.user_documents/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.user_documents from public, anon/i);
  assert.match(sql, /'user-documents',\s*\n?\s*false/i);
  assert.match(sql, /26214400/);
  assert.match(sql, /user_documents_select_own/);
  assert.match(sql, /user_documents_insert_own/);
  assert.match(sql, /user_documents_update_own/);
  assert.match(sql, /user_documents_delete_own/);
  assert.match(sql, /user_documents_bucket_select/);
  assert.match(sql, /user_documents_bucket_insert/);
  assert.match(sql, /user_documents_bucket_update/);
  assert.match(sql, /user_documents_bucket_delete/);
  assert.match(sql, /\(select auth\.uid\(\)\) = owner_id/);
  assert.match(sql, /user_documents_touch_updated_at/);
});
