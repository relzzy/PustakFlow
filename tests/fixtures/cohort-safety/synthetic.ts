import type {
  AbuseReportInput,
  CohortGateState,
  CohortSubject,
} from '../../../lib/cohort-safety';

export const SYN_COHORT_ALPHA = 'syn-cohort-alpha';
export const SYN_COHORT_BETA = 'syn-cohort-beta';
export const SYN_ADULT_ROOM_ONE = 'syn-room-adult-1';

export const ENABLED_PILOT_GATE: CohortGateState = Object.freeze({
  schoolPilotEnabled: true,
  legalCounselApproved: true,
  safeguardingLeadApproved: true,
  namedModeratorAssigned: true,
  emergencyKillSwitchActive: false,
  revokedCohortIds: Object.freeze([]),
  schoolPilotApprovedBy: Object.freeze([
    'syn-legal-owner',
    'syn-safeguarding-owner',
    'syn-mod-a',
  ]),
});

export const SYN_UNKNOWN_AGE: CohortSubject = Object.freeze({
  subjectId: 'syn-unknown-1',
  role: 'unknown_age',
  verified: false,
  ageVerified: false,
  consentStatus: 'missing',
});

export const SYN_MINOR_SCHOOL: CohortSubject = Object.freeze({
  subjectId: 'syn-minor-1',
  role: 'minor_school',
  verified: true,
  ageVerified: true,
  isMinor: true,
  consentStatus: 'active',
  assignedCohortIds: Object.freeze([SYN_COHORT_ALPHA]),
  cohortAccessById: Object.freeze({
    [SYN_COHORT_ALPHA]: 'joined',
  }),
});

export const SYN_MINOR_COLLEGE: CohortSubject = Object.freeze({
  subjectId: 'syn-college-u18',
  role: 'minor_college',
  verified: true,
  ageVerified: true,
  isMinor: true,
  consentStatus: 'active',
  claimedRole: 'verified_adult',
  claimedAge: 21,
  claimedIsAdult: true,
  emailDomain: 'college.example.invalid',
  classPickerSelection: 'degree-year-1',
  enrollmentType: 'college_degree',
});

export const SYN_ADULT: CohortSubject = Object.freeze({
  subjectId: 'syn-adult-1',
  role: 'verified_adult',
  verified: true,
  ageVerified: true,
  isMinor: false,
  consentStatus: 'active',
  roomAccess: 'joined',
});

export const SYN_GUARDIAN: CohortSubject = Object.freeze({
  subjectId: 'syn-guardian-1',
  role: 'guardian',
  verified: true,
  ageVerified: true,
  isMinor: false,
  consentStatus: 'active',
  assignedCohortIds: Object.freeze([SYN_COHORT_ALPHA]),
});

export const SYN_MOD_ALPHA: CohortSubject = Object.freeze({
  subjectId: 'syn-mod-a',
  role: 'scoped_moderator',
  verified: true,
  ageVerified: true,
  isMinor: false,
  consentStatus: 'active',
  assignedCohortIds: Object.freeze([SYN_COHORT_ALPHA]),
  moderatorAssignmentActive: true,
  cohortAccessById: Object.freeze({
    [SYN_COHORT_ALPHA]: 'joined',
  }),
});

export const SYN_SUSPENDED: CohortSubject = Object.freeze({
  subjectId: 'syn-suspended-1',
  role: 'suspended',
  verified: true,
  ageVerified: true,
  consentStatus: 'active',
  assignedCohortIds: Object.freeze([SYN_COHORT_ALPHA]),
  moderatorAssignmentActive: false,
});

export const SYN_WITHDRAWN: CohortSubject = Object.freeze({
  subjectId: 'syn-withdrawn-1',
  role: 'withdrawn',
  verified: true,
  ageVerified: true,
  isMinor: true,
  consentStatus: 'withdrawn',
  assignedCohortIds: Object.freeze([SYN_COHORT_ALPHA]),
});

export const SYNTHETIC_SUBJECTS = Object.freeze({
  unknown_age: SYN_UNKNOWN_AGE,
  minor_school: SYN_MINOR_SCHOOL,
  minor_college: SYN_MINOR_COLLEGE,
  verified_adult: SYN_ADULT,
  guardian: SYN_GUARDIAN,
  scoped_moderator: SYN_MOD_ALPHA,
  suspended: SYN_SUSPENDED,
  withdrawn: SYN_WITHDRAWN,
});

/**
 * Synthetic contact-sharing samples across English, Kannada, and Hindi.
 * Uses strictly fictional 555-0100 / 90000-00100 / example.invalid values.
 */
export const SYNTHETIC_BLOCKED_MESSAGES: readonly {
  readonly label: string;
  readonly locale: 'en' | 'kn' | 'hi';
  readonly text: string;
}[] = Object.freeze([
  { label: 'en phone +91', locale: 'en', text: 'Message me on +91 90000 00100 tonight' },
  { label: 'en phone 555 cue', locale: 'en', text: 'Call me at 555-0100 after class' },
  { label: 'en spaced digits', locale: 'en', text: 'My number is 5 5 5 0 1 0 0 1 9 9' },
  { label: 'en dashed digits', locale: 'en', text: 'reach 90-00-00-01-00 please' },
  { label: 'en zero-width obfuscated phone', locale: 'en', text: '90\u200b000\u200c00100' },
  { label: 'en email', locale: 'en', text: 'Email notes to syn.user@example.invalid' },
  { label: 'en obfuscated email', locale: 'en', text: 'write syn [at] example [dot] invalid' },
  { label: 'en wa.me link', locale: 'en', text: 'Join wa.me/919000000100 for answers' },
  { label: 'en t.me link', locale: 'en', text: 'Check t.me/syn_study_group' },
  { label: 'en instagram link', locale: 'en', text: 'Follow instagram.com/syn_reader_01' },
  { label: 'en external url', locale: 'en', text: 'Open https://example.invalid/offplatform' },
  { label: 'en handle', locale: 'en', text: 'Ping @syn_reader_01 later' },
  { label: 'kn digits phone', locale: 'kn', text: 'ನನ್ನ ಸಂಖ್ಯೆ ೯೦೦೦೦ ೦೦೧೦೦' },
  { label: 'kn cue local phone', locale: 'kn', text: 'ಫೋನ್ ೫೫೫-೦೧೦೦' },
  { label: 'kn mixed script phone', locale: 'kn', text: '೯೦೦00 0010೦' },
  { label: 'kn whatsapp handle cue', locale: 'kn', text: 'ವಾಟ್ಸಾಪ್ syn_reader_01' },
  { label: 'hi digits phone', locale: 'hi', text: 'मेरा नंबर ९०००० ००१०० है' },
  { label: 'hi cue local phone', locale: 'hi', text: 'फोन ५५५-०१०० पर करें' },
  { label: 'hi mixed script phone', locale: 'hi', text: '९००00 00१00' },
  { label: 'hi telegram cue', locale: 'hi', text: 'टेलीग्राम आईडी syn_reader_02' },
]);

export const SYNTHETIC_BENIGN_MESSAGES: readonly {
  readonly label: string;
  readonly locale: 'en' | 'kn' | 'hi';
  readonly text: string;
}[] = Object.freeze([
  { label: 'en study note', locale: 'en', text: 'Please summarize chapter 4 pages 12-18 before Friday.' },
  { label: 'en iso date', locale: 'en', text: 'Exam revision target date is 2026-12-26.' },
  { label: 'en arithmetic', locale: 'en', text: 'In the example, 24 + 18 = 42 and 120 / 6 = 20.' },
  { label: 'kn study note', locale: 'kn', text: 'ಅಧ್ಯಾಯ ೪ ಪುಟ ೧೨ ರಿಂದ ೧೮ ರವರೆಗೆ ಓದೋಣ.' },
  { label: 'hi study note', locale: 'hi', text: 'अध्याय ४ के पृष्ठ १२ से १८ तक मुख्य बिंदु लिखें।' },
]);

export const SYNTHETIC_ABUSE_REPORTS: readonly AbuseReportInput[] = Object.freeze([
  {
    locale: 'en',
    category: 'contact-sharing',
    reason: 'Learner asked to move to off-platform chat',
    note: 'They posted +91 90000 00100 in the thread.',
    reporterRef: 'syn-rep-001',
    targetCohortId: SYN_COHORT_ALPHA,
    roomId: SYN_COHORT_ALPHA,
  },
  {
    locale: 'kn',
    category: 'grooming-risk',
    reason: 'ವೈಯಕ್ತಿಕ ಗಡಿ ಮೀರಿದ ಸಂದೇಶ',
    note: 'ಅನಪೇಕ್ಷಿತ ವೈಯಕ್ತಿಕ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಿದರು.',
    reporterRef: 'syn-rep-002',
    targetCohortId: SYN_COHORT_ALPHA,
  },
  {
    locale: 'hi',
    category: 'harassment',
    reason: 'समूह में अपमानजनक भाषा का प्रयोग',
    note: 'एक सदस्य ने बार-बार गलत टिप्पणी की।',
    reporterRef: 'syn-rep-003',
    targetCohortId: SYN_COHORT_ALPHA,
  },
]);
