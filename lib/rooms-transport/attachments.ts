export const ROOM_ATTACHMENTS_BUCKET = 'room-attachments' as const;
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_FILENAME_CHARS = 120;

export type AttachmentKind = 'image' | 'pdf';

export type AllowedAttachmentMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export const ALLOWED_IMAGE_MIMES: readonly AllowedAttachmentMime[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const ALLOWED_ATTACHMENT_MIMES: readonly AllowedAttachmentMime[] = [
  ...ALLOWED_IMAGE_MIMES,
  'application/pdf',
];

export type RoomAttachmentSummary = {
  id: string;
  roomId: string;
  messageId?: string;
  kind: AttachmentKind;
  mimeType: AllowedAttachmentMime;
  filename: string;
  byteSize: number;
  downloadUrl: string;
  createdAt: string;
};

export type DetectedAttachmentType = {
  kind: AttachmentKind;
  mimeType: AllowedAttachmentMime;
  extension: 'jpg' | 'png' | 'webp' | 'pdf';
};

/**
 * Detects real file format strictly from leading magic bytes.
 * Never trusts client Content-Type or filename extension alone.
 * Rejects SVG, HTML, scripts, executables, and truncated headers.
 */
export function detectAttachmentType(bytes: Uint8Array): DetectedAttachmentType | null {
  if (bytes.byteLength < 8) return null;

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { kind: 'pdf', mimeType: 'application/pdf', extension: 'pdf' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { kind: 'image', mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'image', mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // WebP: "RIFF" <4 bytes> "WEBP"
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { kind: 'image', mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Sanitizes an untrusted filename for display only (never used as a storage key).
 * Strips path segments, control characters, and Unicode bidi override marks.
 */
export function sanitizeAttachmentFilename(raw: string, fallbackExt: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `attachment.${fallbackExt}`;
  }
  if (cleaned.length <= MAX_FILENAME_CHARS) return cleaned;
  const dot = cleaned.lastIndexOf('.');
  if (dot > 0 && cleaned.length - dot <= 8) {
    const ext = cleaned.slice(dot);
    return `${cleaned.slice(0, MAX_FILENAME_CHARS - ext.length).trimEnd()}${ext}`;
  }
  return cleaned.slice(0, MAX_FILENAME_CHARS);
}

export type ValidatedAttachment = {
  kind: AttachmentKind;
  mimeType: AllowedAttachmentMime;
  extension: 'jpg' | 'png' | 'webp' | 'pdf';
  safeFilename: string;
  byteSize: number;
};

export function validateAttachmentUpload(input: {
  filename: string;
  declaredMime?: string | null;
  bytes: Uint8Array;
}): { ok: true; value: ValidatedAttachment } | { ok: false; status: 400 | 413 | 415; reason: string } {
  const { filename, declaredMime, bytes } = input;
  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, status: 400, reason: 'File is empty.' };
  }

  const normalizedDeclared = declaredMime?.trim().toLowerCase() ?? '';
  if (normalizedDeclared === 'image/svg+xml' || /\.svgz?$/i.test(filename)) {
    return { ok: false, status: 415, reason: 'SVG files are not allowed. Upload PNG, JPEG, WebP, or PDF.' };
  }

  const detected = detectAttachmentType(bytes);
  if (!detected) {
    return {
      ok: false,
      status: 415,
      reason: 'Unsupported file format. Only PNG, JPEG, WebP images and PDF documents are allowed.',
    };
  }

  // Reject clear MIME spoofing (e.g., claiming application/pdf for a JPEG or image/png for text).
  if (
    normalizedDeclared &&
    normalizedDeclared !== 'application/octet-stream' &&
    normalizedDeclared !== detected.mimeType &&
    !(normalizedDeclared === 'image/jpg' && detected.mimeType === 'image/jpeg')
  ) {
    return {
      ok: false,
      status: 415,
      reason: 'File content does not match its declared type.',
    };
  }

  const limit = detected.kind === 'image' ? MAX_IMAGE_BYTES : MAX_PDF_BYTES;
  if (bytes.byteLength > limit) {
    const mb = Math.round(limit / (1024 * 1024));
    return {
      ok: false,
      status: 413,
      reason: `${detected.kind === 'image' ? 'Images' : 'PDFs'} must be ${mb} MB or smaller.`,
    };
  }

  return {
    ok: true,
    value: {
      kind: detected.kind,
      mimeType: detected.mimeType,
      extension: detected.extension,
      safeFilename: sanitizeAttachmentFilename(filename, detected.extension),
      byteSize: bytes.byteLength,
    },
  };
}

export function buildAttachmentStoragePath(args: {
  roomId: string;
  uploaderId: string;
  attachmentId: string;
  extension: 'jpg' | 'png' | 'webp' | 'pdf';
}): string {
  return `${args.roomId}/${args.uploaderId}/${args.attachmentId}.${args.extension}`;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

export function toAttachmentSummary(row: {
  id: string;
  room_id: string;
  message_id?: string | null;
  kind: AttachmentKind;
  mime_type: AllowedAttachmentMime;
  original_filename: string;
  byte_size: number;
  created_at: string;
}): RoomAttachmentSummary {
  return {
    id: row.id,
    roomId: row.room_id,
    messageId: row.message_id ?? undefined,
    kind: row.kind,
    mimeType: row.mime_type,
    filename: row.original_filename,
    byteSize: row.byte_size,
    downloadUrl: `/api/rooms/${encodeURIComponent(row.room_id)}/attachments/${encodeURIComponent(row.id)}`,
    createdAt: row.created_at,
  };
}
