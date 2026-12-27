import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_IMAGE_BYTES,
  MAX_PDF_BYTES,
  buildAttachmentStoragePath,
  detectAttachmentType,
  formatByteSize,
  roomMessageInputSchema,
  sanitizeAttachmentFilename,
  validateAttachmentUpload,
} from '../lib/rooms-transport';

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP_HEADER = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const PDF_HEADER = new TextEncoder().encode('%PDF-1.7\n%mock');
const HTML_BYTES = new TextEncoder().encode('<html><script>alert(1)</script></html>');
const SVG_BYTES = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

test('detectAttachmentType sniffs PNG, JPEG, WebP, and PDF magic bytes strictly', () => {
  assert.deepEqual(detectAttachmentType(PNG_HEADER), {
    kind: 'image',
    mimeType: 'image/png',
    extension: 'png',
  });
  assert.deepEqual(detectAttachmentType(JPEG_HEADER), {
    kind: 'image',
    mimeType: 'image/jpeg',
    extension: 'jpg',
  });
  assert.deepEqual(detectAttachmentType(WEBP_HEADER), {
    kind: 'image',
    mimeType: 'image/webp',
    extension: 'webp',
  });
  assert.deepEqual(detectAttachmentType(PDF_HEADER), {
    kind: 'pdf',
    mimeType: 'application/pdf',
    extension: 'pdf',
  });
  assert.equal(detectAttachmentType(HTML_BYTES), null);
  assert.equal(detectAttachmentType(SVG_BYTES), null);
  assert.equal(detectAttachmentType(new Uint8Array([1, 2, 3])), null);
});

test('validateAttachmentUpload rejects spoofing, SVG, empty files, and oversized uploads', () => {
  // Valid PNG & PDF
  const okPng = validateAttachmentUpload({
    filename: 'diagram.png',
    declaredMime: 'image/png',
    bytes: PNG_HEADER,
  });
  assert.equal(okPng.ok, true);

  const okPdf = validateAttachmentUpload({
    filename: 'notes.pdf',
    declaredMime: 'application/pdf',
    bytes: PDF_HEADER,
  });
  assert.equal(okPdf.ok, true);

  // Empty file
  const empty = validateAttachmentUpload({
    filename: 'empty.pdf',
    declaredMime: 'application/pdf',
    bytes: new Uint8Array(0),
  });
  assert.equal(empty.ok, false);

  // SVG blocked even if renamed or declared
  const svg = validateAttachmentUpload({
    filename: 'icon.svg',
    declaredMime: 'image/svg+xml',
    bytes: SVG_BYTES,
  });
  assert.equal(svg.ok, false);
  if (!svg.ok) assert.equal(svg.status, 415);

  // Spoofed HTML renamed as .pdf
  const spoofedPdf = validateAttachmentUpload({
    filename: 'fake.pdf',
    declaredMime: 'application/pdf',
    bytes: HTML_BYTES,
  });
  assert.equal(spoofedPdf.ok, false);

  // Declared MIME mismatch (JPEG bytes claiming application/pdf)
  const mismatch = validateAttachmentUpload({
    filename: 'trick.pdf',
    declaredMime: 'application/pdf',
    bytes: JPEG_HEADER,
  });
  assert.equal(mismatch.ok, false);

  // Size caps: 5 MB image, 15 MB PDF
  const bigImage = new Uint8Array(MAX_IMAGE_BYTES + 1);
  bigImage.set(PNG_HEADER);
  const imgCap = validateAttachmentUpload({
    filename: 'huge.png',
    declaredMime: 'image/png',
    bytes: bigImage,
  });
  assert.equal(imgCap.ok, false);
  if (!imgCap.ok) assert.equal(imgCap.status, 413);

  const bigPdf = new Uint8Array(MAX_PDF_BYTES + 1);
  bigPdf.set(PDF_HEADER);
  const pdfCap = validateAttachmentUpload({
    filename: 'huge.pdf',
    declaredMime: 'application/pdf',
    bytes: bigPdf,
  });
  assert.equal(pdfCap.ok, false);
  if (!pdfCap.ok) assert.equal(pdfCap.status, 413);
});

test('sanitizeAttachmentFilename and buildAttachmentStoragePath strip traversal and bidi marks', () => {
  assert.equal(
    sanitizeAttachmentFilename('../../secret/evil\u202e\nfile.pdf', 'pdf'),
    'evilfile.pdf',
  );
  assert.equal(sanitizeAttachmentFilename('..', 'png'), 'attachment.png');

  const path = buildAttachmentStoragePath({
    roomId: 'room-1',
    uploaderId: 'user-9',
    attachmentId: 'att-5',
    extension: 'pdf',
  });
  assert.equal(path, 'room-1/user-9/att-5.pdf');
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(2048), '2 KB');
  assert.equal(formatByteSize(5 * 1024 * 1024), '5 MB');
});

test('roomMessageInputSchema allows attachment-only messages up to max count while keeping text rules', () => {
  const validId = '00000000-0000-4000-8000-000000000001';

  // Attachment-only message allowed
  assert.equal(
    roomMessageInputSchema.safeParse({
      body: '',
      clientSendId: 'send-attach-1',
      attachmentIds: [validId],
    }).success,
    true,
  );

  // Empty text without attachments still rejected
  assert.equal(
    roomMessageInputSchema.safeParse({
      body: '',
      clientSendId: 'send-empty-1',
    }).success,
    false,
  );

  // Too many attachments rejected
  assert.equal(
    roomMessageInputSchema.safeParse({
      body: 'Files',
      clientSendId: 'send-many-1',
      attachmentIds: Array.from({ length: MAX_ATTACHMENTS_PER_MESSAGE + 1 }, () => validId),
    }).success,
    false,
  );
});
