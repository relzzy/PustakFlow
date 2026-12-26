import { SUPPORTED_SAFETY_LOCALES, type SafetyLocale } from './types';

export type ContactSignalKind =
  | 'phone_number'
  | 'email_address'
  | 'messaging_link'
  | 'external_url'
  | 'handle'
  | 'obfuscated_contact';

export interface ContactSignal {
  readonly kind: ContactSignalKind;
  readonly start: number;
  readonly end: number;
  readonly redactedMatch: string;
}

export interface ContactDetectionResult {
  readonly blocked: boolean;
  readonly signals: readonly ContactSignal[];
  readonly normalizedText: string;
}

export type AbuseReportCategory =
  | 'harassment'
  | 'grooming-risk'
  | 'contact-sharing'
  | 'privacy'
  | 'unsafe-content'
  | 'impersonation'
  | 'off-topic'
  | 'spam'
  | 'other';

export const ABUSE_REPORT_CATEGORIES: readonly AbuseReportCategory[] = Object.freeze([
  'harassment',
  'grooming-risk',
  'contact-sharing',
  'privacy',
  'unsafe-content',
  'impersonation',
  'off-topic',
  'spam',
  'other',
]);

export const MIN_ABUSE_REPORT_REASON_LENGTH = 2;
export const MAX_ABUSE_REPORT_REASON_LENGTH = 160;
export const MAX_ABUSE_REPORT_NOTE_LENGTH = 400;

export const ABUSE_REPORT_LABELS: Readonly<
  Record<SafetyLocale, Readonly<Record<AbuseReportCategory, string>>>
> = Object.freeze({
  en: Object.freeze({
    harassment: 'Harassment or disrespect',
    'grooming-risk': 'Unwanted personal boundary or grooming concern',
    'contact-sharing': 'Contact details or off-platform link shared',
    privacy: 'Personal information exposed',
    'unsafe-content': 'Unsafe or harmful content',
    impersonation: 'Impersonation or false identity',
    'off-topic': 'Off-topic for this cohort',
    spam: 'Spam or repeated disruption',
    other: 'Other safety concern',
  }),
  kn: Object.freeze({
    harassment: 'ಕಿರುಕುಳ ಅಥವಾ ಅಗೌರವ',
    'grooming-risk': 'ಅನಪೇಕ್ಷಿತ ವೈಯಕ್ತಿಕ ಗಡಿ ಮೀರುವಿಕೆ ಅಥವಾ ಸುರಕ್ಷತಾ ಆತಂಕ',
    'contact-sharing': 'ಸಂಪರ್ಕ ವಿವರಗಳು ಅಥವಾ ಬಾಹ್ಯ ಲಿಂಕ್ ಹಂಚಿಕೆ',
    privacy: 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಬಹಿರಂಗ',
    'unsafe-content': 'ಅಸುರಕ್ಷಿತ ಅಥವಾ ಹಾನಿಕಾರಕ ವಿಷಯ',
    impersonation: 'ನಕಲಿ ಗುರುತು ಅಥವಾ ವೇಷಧಾರಣೆ',
    'off-topic': 'ಈ ಗುಂಪಿಗೆ ಸಂಬಂಧವಿಲ್ಲದ ವಿಷಯ',
    spam: 'ಸ್ಪ್ಯಾಮ್ ಅಥವಾ ಪುನರಾವರ್ತಿತ ಅಡಚಣೆ',
    other: 'ಇತರ ಸುರಕ್ಷತಾ ಆತಂಕ',
  }),
  hi: Object.freeze({
    harassment: 'उत्पीड़न या अपमान',
    'grooming-risk': 'अनुचित व्यक्तिगत सीमा या सुरक्षा चिंता',
    'contact-sharing': 'संपर्क विवरण या बाहरी लिंक साझा करना',
    privacy: 'व्यक्तिगत जानकारी उजागर होना',
    'unsafe-content': 'असुरक्षित या हानिकारक सामग्री',
    impersonation: 'नकल या झूठी पहचान',
    'off-topic': 'इस समूह के विषय से बाहर',
    spam: 'स्पैम या बार-बार बाधा',
    other: 'अन्य सुरक्षा चिंता',
  }),
});

const KANNADA_DIGIT_START = 0x0ce6;
const DEVANAGARI_DIGIT_START = 0x0966;
const FULLWIDTH_DIGIT_START = 0xff10;

// Invisible zero-width and bidi control characters commonly used to evade filters.
const INVISIBLE_FORMAT_PATTERN = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const BIDI_OVERRIDE_PATTERN = /[\u202a-\u202e\u2066-\u2069]/;

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const OBFUSCATED_EMAIL_PATTERN =
  /[a-z0-9._%+-]+\s*(?:\[\s*at\s*\]|\(\s*at\s*\)|\{\s*at\s*\}|\bat\b)\s*[a-z0-9-]+(?:\s*(?:\[\s*dot\s*\]|\(\s*dot\s*\)|\{\s*dot\s*\}|\bdot\b|\.)\s*[a-z]{2,})+/gi;

const MESSAGING_LINK_PATTERN =
  /\b(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|telegram\.org|instagram\.com|instagr\.am|snapchat\.com|discord\.gg|discord\.com\/invite|signal\.me|signal\.group|facebook\.com|fb\.me|x\.com|twitter\.com|linkedin\.com|bit\.ly|tinyurl\.com)(?:\/[^\s<>"']*)?/gi;
const EXTERNAL_URL_PATTERN = /\b(?:https?:\/\/|www\.|mailto:|tel:)[^\s<>"']+/gi;

// Handles preceded by start/whitespace/opening punctuation (not email local@domain).
const HANDLE_PATTERN = /(?:^|[\s([{"'“‘,:;])(@[a-z0-9_][a-z0-9._-]{2,31})/gi;

// Candidate digit sequences with optional spaces, dashes, dots, parens, slashes, commas, underscores.
const PHONE_CANDIDATE_PATTERN = /(?:\+|00)?\d[\d\s()._/-]{5,24}\d/g;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Multilingual contact-cue words that lower the digit threshold to 7 (catches local 555-0100 cues).
const PHONE_CUE_PATTERN =
  /(?:\b(?:call|phone|ph|mob|mobile|num|number|whatsapp|wa|tel|contact|text|ring|msg|dm)\b|ಫೋನ್|ಕರೆ|ಸಂಪರ್ಕ|ಸಂಖ್ಯೆ|ವಾಟ್ಸಾಪ್|ನಂಬರ್|फोन|फ़ोन|कॉल|संपर्क|नंबर|व्हाट्सएप|संख्या)/i;

// Multilingual cue + identifier patterns for off-platform migration attempts.
const MESSAGING_CUE_PATTERN =
  /(?:\b(?:insta|instagram|snap|snapchat|telegram|tg|whatsapp|wa|discord|signal)\b|ವಾಟ್ಸಾಪ್|ಟೆಲಿಗ್ರಾಮ್|ಇನ್‌ಸ್ಟಾ|ಇನ್ಸ್ಟಾ|स्नैप|व्हाट्सएप|टेलीग्राम|इंस्टा)\s*(?:id|handle|name|on|@|:|-|is|ಐಡಿ|ಹೆಸರು|आईडी|नाम)?\s*[:=-]?\s*(?:@[a-z0-9._-]{2,}|[a-z0-9][a-z0-9._-]{3,})/gi;

const OPAQUE_REF_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9:_-]{2,63}$/;

/**
 * Normalizes Kannada (೦-೯), Devanagari (०-९), and full-width digits to ASCII 0-9
 * and strips invisible zero-width/bidi characters used to obfuscate contact info.
 */
export function normalizeSafetyText(raw: string): string {
  const withoutInvisible = raw.replace(INVISIBLE_FORMAT_PATTERN, '');
  let out = '';
  for (const ch of withoutInvisible) {
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    if (code >= KANNADA_DIGIT_START && code <= KANNADA_DIGIT_START + 9) {
      out += String(code - KANNADA_DIGIT_START);
    } else if (code >= DEVANAGARI_DIGIT_START && code <= DEVANAGARI_DIGIT_START + 9) {
      out += String(code - DEVANAGARI_DIGIT_START);
    } else if (code >= FULLWIDTH_DIGIT_START && code <= FULLWIDTH_DIGIT_START + 9) {
      out += String(code - FULLWIDTH_DIGIT_START);
    } else {
      out += ch;
    }
  }
  return out;
}

function redactSummary(kind: ContactSignalKind, length: number): string {
  return `[redacted:${kind}:${length}]`;
}

function isLikelyPhoneMatch(rawMatch: string, normalizedText: string, index: number): boolean {
  const trimmed = rawMatch.trim();
  if (ISO_DATE_PATTERN.test(trimmed)) {
    return false;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return false;
  }
  // Indian +91 / 0091 international format or any explicit '+' international number
  if (trimmed.startsWith('+') && digits.length >= 10) {
    return true;
  }
  if (digits.startsWith('91') && digits.length === 12) {
    return true;
  }
  if (digits.startsWith('0091') && digits.length === 14) {
    return true;
  }
  // Standard 10-15 digit phone numbers (including spaced/dashed/obfuscated forms)
  if (digits.length >= 10 && digits.length <= 15) {
    return true;
  }
  // Shorter 7-9 digit numbers (e.g. synthetic 555-0100) only trigger when a phone cue appears nearby
  const windowStart = Math.max(0, index - 32);
  const windowEnd = Math.min(normalizedText.length, index + rawMatch.length + 16);
  const context = normalizedText.slice(windowStart, windowEnd);
  return PHONE_CUE_PATTERN.test(context);
}

function overlapsRange(
  ranges: readonly { readonly start: number; readonly end: number }[],
  start: number,
  end: number,
): boolean {
  return ranges.some((r) => start < r.end && end > r.start);
}

/**
 * Pure contact-sharing detector operating identically across English, Kannada,
 * and Hindi text (including numeral normalization and invisible-char stripping).
 */
export function detectContactSharing(rawText: string): ContactDetectionResult {
  if (typeof rawText !== 'string' || rawText.length === 0) {
    return {
      blocked: false,
      signals: Object.freeze([]),
      normalizedText: '',
    };
  }

  const normalizedText = normalizeSafetyText(rawText);
  const signals: ContactSignal[] = [];

  const collect = (
    pattern: RegExp,
    kind: ContactSignalKind,
    options?: { readonly groupIndex?: number; readonly accept?: (matchText: string, start: number) => boolean },
  ) => {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(normalizedText)) !== null) {
      const groupIndex = options?.groupIndex ?? 0;
      const value = match[groupIndex] ?? match[0];
      const offsetInFull = groupIndex === 0 ? 0 : match[0].indexOf(value);
      const start = match.index + Math.max(0, offsetInFull);
      const end = start + value.length;
      if (options?.accept && !options.accept(value, start)) {
        continue;
      }
      if (overlapsRange(signals, start, end)) {
        continue;
      }
      signals.push({
        kind,
        start,
        end,
        redactedMatch: redactSummary(kind, value.length),
      });
    }
  };

  collect(EMAIL_PATTERN, 'email_address');
  collect(MESSAGING_LINK_PATTERN, 'messaging_link');
  collect(EXTERNAL_URL_PATTERN, 'external_url');
  collect(OBFUSCATED_EMAIL_PATTERN, 'obfuscated_contact', {
    accept: (value) => /\[\s*(?:at|dot)\s*\]|\(\s*(?:at|dot)\s*\)|\{\s*(?:at|dot)\s*\}|(?:gmail|yahoo|outlook|hotmail|proton|icloud|example)/i.test(value),
  });
  collect(HANDLE_PATTERN, 'handle', { groupIndex: 1 });
  collect(MESSAGING_CUE_PATTERN, 'obfuscated_contact');
  collect(PHONE_CANDIDATE_PATTERN, 'phone_number', {
    accept: (value, start) => isLikelyPhoneMatch(value, normalizedText, start),
  });

  signals.sort((a, b) => a.start - b.start || a.end - b.end);

  return {
    blocked: signals.length > 0,
    signals: Object.freeze(signals),
    normalizedText,
  };
}

export function containsContactInfo(rawText: string): boolean {
  return detectContactSharing(rawText).blocked;
}

export interface AbuseReportInput {
  readonly locale: SafetyLocale;
  readonly category: AbuseReportCategory;
  readonly reason: string;
  readonly note?: string;
  readonly reporterRef: string;
  readonly targetCohortId?: string;
  readonly roomId?: string;
}

export interface ValidatedAbuseReport {
  readonly locale: SafetyLocale;
  readonly category: AbuseReportCategory;
  readonly reason: string;
  readonly note?: string;
  readonly reporterRef: string;
  readonly targetCohortId?: string;
  readonly roomId?: string;
  readonly noteContainsContactSignal: boolean;
}

export type AbuseReportValidationResult =
  | { readonly ok: true; readonly report: ValidatedAbuseReport }
  | { readonly ok: false; readonly code: string; readonly reason: string };

const LOCALE_SET: ReadonlySet<string> = new Set(SUPPORTED_SAFETY_LOCALES);
const CATEGORY_SET: ReadonlySet<string> = new Set(ABUSE_REPORT_CATEGORIES);

function codePointLength(value: string): number {
  return Array.from(value).length;
}

/**
 * Validates a multilingual abuse report (`en | kn | hi`) while preserving
 * reporter privacy (opaque `reporterRef`, never email/phone). Reports describing
 * contact sharing are allowed and flagged for safe moderator handling.
 */
export function validateAbuseReport(input: AbuseReportInput): AbuseReportValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, code: 'INVALID_INPUT', reason: 'Abuse report payload is required.' };
  }
  if (typeof input.locale !== 'string' || !LOCALE_SET.has(input.locale)) {
    return {
      ok: false,
      code: 'INVALID_LOCALE',
      reason: 'Abuse report locale must be one of en, kn, or hi.',
    };
  }
  if (typeof input.category !== 'string' || !CATEGORY_SET.has(input.category)) {
    return {
      ok: false,
      code: 'INVALID_CATEGORY',
      reason: 'Select a supported abuse report category.',
    };
  }

  if (typeof input.reason !== 'string') {
    return { ok: false, code: 'MISSING_REASON', reason: 'A short reason is required.' };
  }
  if (CONTROL_CHAR_PATTERN.test(input.reason) || BIDI_OVERRIDE_PATTERN.test(input.reason)) {
    return {
      ok: false,
      code: 'UNSAFE_REASON_CHARS',
      reason: 'Report reason cannot contain control or formatting characters.',
    };
  }
  const reason = input.reason.trim();
  const reasonLen = codePointLength(reason);
  if (reasonLen < MIN_ABUSE_REPORT_REASON_LENGTH) {
    return {
      ok: false,
      code: 'REASON_TOO_SHORT',
      reason: `Provide at least ${MIN_ABUSE_REPORT_REASON_LENGTH} characters describing the concern.`,
    };
  }
  if (reasonLen > MAX_ABUSE_REPORT_REASON_LENGTH) {
    return {
      ok: false,
      code: 'REASON_TOO_LONG',
      reason: `Keep the report reason under ${MAX_ABUSE_REPORT_REASON_LENGTH} characters.`,
    };
  }

  let note: string | undefined;
  let noteContainsContactSignal = false;
  if (input.note !== undefined) {
    if (typeof input.note !== 'string') {
      return { ok: false, code: 'INVALID_NOTE', reason: 'Report note must be text.' };
    }
    if (CONTROL_CHAR_PATTERN.test(input.note) || BIDI_OVERRIDE_PATTERN.test(input.note)) {
      return {
        ok: false,
        code: 'UNSAFE_NOTE_CHARS',
        reason: 'Report note cannot contain control or formatting characters.',
      };
    }
    const trimmedNote = input.note.replace(/\r\n/g, '\n').trim();
    if (codePointLength(trimmedNote) > MAX_ABUSE_REPORT_NOTE_LENGTH) {
      return {
        ok: false,
        code: 'NOTE_TOO_LONG',
        reason: `Keep the report note under ${MAX_ABUSE_REPORT_NOTE_LENGTH} characters.`,
      };
    }
    if (trimmedNote.length > 0) {
      note = trimmedNote;
      noteContainsContactSignal = containsContactInfo(trimmedNote);
    }
  }

  if (typeof input.reporterRef !== 'string') {
    return {
      ok: false,
      code: 'INVALID_REPORTER_REF',
      reason: 'A privacy-preserving opaque reporter reference is required.',
    };
  }
  const reporterRef = input.reporterRef.trim();
  if (!OPAQUE_REF_PATTERN.test(reporterRef) || containsContactInfo(reporterRef)) {
    return {
      ok: false,
      code: 'REPORTER_REF_NOT_PSEUDONYMOUS',
      reason: 'Reporter reference must be an opaque token, never an email, phone number, or handle.',
    };
  }

  const targetCohortId = input.targetCohortId?.trim() || undefined;
  const roomId = input.roomId?.trim() || undefined;
  if (input.targetCohortId !== undefined && (!targetCohortId || !OPAQUE_REF_PATTERN.test(targetCohortId))) {
    return {
      ok: false,
      code: 'INVALID_COHORT_ID',
      reason: 'Target cohort ID must be an opaque identifier.',
    };
  }
  if (input.roomId !== undefined && (!roomId || !OPAQUE_REF_PATTERN.test(roomId))) {
    return {
      ok: false,
      code: 'INVALID_ROOM_ID',
      reason: 'Room ID must be an opaque identifier.',
    };
  }

  const report: ValidatedAbuseReport = {
    locale: input.locale,
    category: input.category,
    reason,
    ...(note !== undefined ? { note } : {}),
    reporterRef,
    ...(targetCohortId !== undefined ? { targetCohortId } : {}),
    ...(roomId !== undefined ? { roomId } : {}),
    noteContainsContactSignal,
  };

  return { ok: true, report };
}
