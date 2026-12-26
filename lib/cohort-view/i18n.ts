export type CohortLanguage = 'en' | 'kn' | 'hi';

export type CohortEnrollmentState =
  | 'pending'
  | 'denied'
  | 'expired'
  | 'consent_withdrawn'
  | 'authorized'
  | 'suspended';

export type CohortAliasErrorCode =
  | 'empty'
  | 'whitespace'
  | 'control-chars'
  | 'too-short'
  | 'too-long'
  | 'email'
  | 'phone'
  | 'url'
  | 'handle';

export type CohortReportReason =
  | 'harassment'
  | 'personal_info_exposed'
  | 'unsafe_content'
  | 'contact_attempt'
  | 'impersonation'
  | 'guardian_concern'
  | 'other';

export type CohortCopy = {
  eyebrow: string;
  title: string;
  subtitle: string;
  languageSelectorLabel: string;
  roleDenied: {
    title: string;
    body: string;
    hint: string;
  };
  pilotDisabled: {
    title: string;
    body: string;
  };
  noSelfClaimNotice: {
    title: string;
    body: string;
  };
  states: Record<
    CohortEnrollmentState,
    {
      badge: string;
      title: string;
      description: string;
      nextStep: string;
    }
  >;
  enrollmentMeta: {
    cohortLabel: string;
    roleLabel: string;
    expiresLabel: string;
    serverStatusLabel: string;
    serverVerified: string;
    serverUnverified: string;
    roleNames: {
      minor_learner: string;
      guardian: string;
      school_moderator: string;
      unknown: string;
    };
  };
  actions: {
    enterCohort: string;
    enteringCohort: string;
    requestEnrollment: string;
    requestingEnrollment: string;
    cancelEnrollment: string;
    withdrawConsent: string;
    withdrawing: string;
    retry: string;
    cancel: string;
    close: string;
    safeExitTitle: string;
    safeExitBody: string;
    safeExitButton: string;
    safeExitBusy: string;
  };
  alias: {
    sectionTitle: string;
    sectionBody: string;
    label: string;
    placeholder: string;
    hint: string;
    save: string;
    saving: string;
    currentLabel: string;
    errors: Record<CohortAliasErrorCode, string>;
  };
  rules: {
    sectionTitle: string;
    sectionBody: string;
    items: readonly { title: string; body: string }[];
    boundariesLabel: string;
    boundaries: readonly string[];
  };
  confirmations: {
    cancelEnrollmentTitle: string;
    cancelEnrollmentBody: string;
    cancelEnrollmentConfirm: string;
    withdrawConsentTitle: string;
    withdrawConsentBody: string;
    withdrawConsentConfirm: string;
    pendingWarning: string;
  };
  safety: {
    sectionTitle: string;
    sectionBody: string;
    openReportButton: string;
    openEscalateButton: string;
    reportTitle: string;
    escalateTitle: string;
    privacyNote: string;
    reporterRefLabel: string;
    reasonLabel: string;
    reasons: Record<CohortReportReason, string>;
    noteLabel: string;
    noteOptional: string;
    notePlaceholder: string;
    noteTooLong: string;
    noteControlChars: string;
    submitReport: string;
    submittingReport: string;
    submitEscalate: string;
    submittingEscalate: string;
  };
  status: {
    waitingForHost: string;
    actionFailedPrefix: string;
    revokedBanner: string;
    suspendedBanner: string;
  };
};

export const COHORT_LANGUAGE_OPTIONS: readonly {
  code: CohortLanguage;
  label: string;
  nativeLabel: string;
}[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
] as const;

export const COHORT_COPY: Record<CohortLanguage, CohortCopy> = {
  en: {
    eyebrow: 'Managed school access',
    title: 'School cohort controls',
    subtitle:
      'Review verified enrollment status, manage your private alias, and return to local reading anytime.',
    languageSelectorLabel: 'Language',
    roleDenied: {
      title: 'Managed school cohort access is not available for this account role',
      body: 'Only server-verified minor learners, linked guardians, or assigned school moderators can view managed school cohort controls.',
      hint: 'You can still return safely to local reading on this device. No enrollment privileges were granted.',
    },
    pilotDisabled: {
      title: 'School pilot access is currently turned off',
      body: 'Cohort entry is disabled while managed school pilot safeguards and approvals are pending. You can review rules, send a safety report, or return to local reading.',
    },
    noSelfClaimNotice: {
      title: 'Self-declared details grant no privileges',
      body: 'Entering a class name, email address, or chosen role never unlocks cohort access. Only verified server records control access.',
    },
    states: {
      pending: {
        badge: 'Pending verification',
        title: 'Awaiting school or guardian verification',
        description:
          'Your enrollment request is waiting for verified confirmation. Cohort entry remains closed until verification completes.',
        nextStep: 'You can update your private alias, cancel this request, or return to local reading.',
      },
      denied: {
        badge: 'Access denied',
        title: 'Not authorized for this cohort',
        description:
          'This account does not have verified authorization to enter this school cohort.',
        nextStep: 'If you believe this is a mistake, contact your school coordinator or return to local reading.',
      },
      expired: {
        badge: 'Expired',
        title: 'Enrollment or consent window expired',
        description:
          'The verified enrollment window or guardian consent has expired. Cohort entry is paused.',
        nextStep: 'Ask your school coordinator or guardian to renew verification, or continue with local reading.',
      },
      consent_withdrawn: {
        badge: 'Consent withdrawn',
        title: 'Cohort access stopped immediately',
        description:
          'Guardian or learner consent has been withdrawn. Access to this cohort is stopped and no new cohort activity is allowed.',
        nextStep: 'Your local books on this device remain safe and unaffected. You can still submit a safety concern if needed.',
      },
      authorized: {
        badge: 'Authorized',
        title: 'Verified cohort access',
        description:
          'Server records show verified enrollment and active consent for this managed cohort.',
        nextStep: 'Enter only when the school pilot gate is active, keep your alias private, and never share contact details.',
      },
      suspended: {
        badge: 'Suspended',
        title: 'Cohort access is suspended',
        description:
          'Entry to this cohort is temporarily paused by moderation or school review.',
        nextStep: 'Safety reporting, moderator escalation, and safe exit to local reading remain available.',
      },
    },
    enrollmentMeta: {
      cohortLabel: 'Cohort',
      roleLabel: 'Verified role',
      expiresLabel: 'Window ends',
      serverStatusLabel: 'Attestation',
      serverVerified: 'Server-attested',
      serverUnverified: 'Not attested',
      roleNames: {
        minor_learner: 'Minor learner',
        guardian: 'Guardian',
        school_moderator: 'School moderator',
        unknown: 'Unverified role',
      },
    },
    actions: {
      enterCohort: 'Enter cohort',
      enteringCohort: 'Opening cohort…',
      requestEnrollment: 'Request enrollment',
      requestingEnrollment: 'Submitting request…',
      cancelEnrollment: 'Cancel enrollment',
      withdrawConsent: 'Withdraw consent',
      withdrawing: 'Sending request…',
      retry: 'Retry',
      cancel: 'Cancel',
      close: 'Close',
      safeExitTitle: 'Safe exit to local reading',
      safeExitBody:
        'Leave school cohort controls anytime. Your books and notes stay private on this device.',
      safeExitButton: 'Return to local reading',
      safeExitBusy: 'Returning…',
    },
    alias: {
      sectionTitle: 'Private study alias',
      sectionBody:
        'Choose a nickname only for this cohort. Never use your real full name, email, phone number, or social handle.',
      label: 'Cohort alias',
      placeholder: 'e.g. BanyanReader',
      hint: '2–32 characters. No emails, phone numbers, links, or @handles.',
      save: 'Save alias',
      saving: 'Saving…',
      currentLabel: 'Current alias',
      errors: {
        empty: 'Enter a private alias.',
        whitespace: 'Alias cannot be only spaces.',
        'control-chars': 'Remove unsupported control characters from your alias.',
        'too-short': 'Use at least 2 characters for your alias.',
        'too-long': 'Keep your alias within 32 characters.',
        email: 'Do not use an email address as your alias.',
        phone: 'Do not include a phone number in your alias.',
        url: 'Do not include a website link in your alias.',
        handle: 'Do not use an @handle as your alias.',
      },
    },
    rules: {
      sectionTitle: 'Cohort safety rules & privacy boundaries',
      sectionBody:
        'Designed for calm, focused study. These rules explain what managed school access allows and what it blocks.',
      items: [
        {
          title: 'Private alias only',
          body: 'Use a nickname. Never share phone numbers, emails, addresses, school ID numbers, or social accounts.',
        },
        {
          title: 'Be kind and stay on topic',
          body: 'Discuss reading passages and study questions respectfully. Report anything that feels uncomfortable.',
        },
        {
          title: 'Ask a trusted adult anytime',
          body: 'You can pause, report a problem, or withdraw consent and return to private reading whenever you wish.',
        },
      ],
      boundariesLabel: 'Built-in boundaries',
      boundaries: [
        'No public class rosters',
        'No direct messages or private chat',
        'No access to adult rooms',
        'No behavioral personalization for minors',
      ],
    },
    confirmations: {
      cancelEnrollmentTitle: 'Cancel pending enrollment?',
      cancelEnrollmentBody:
        'This sends a request to cancel your pending enrollment. Nothing changes until the server confirms.',
      cancelEnrollmentConfirm: 'Confirm cancel request',
      withdrawConsentTitle: 'Withdraw cohort consent?',
      withdrawConsentBody:
        'This sends a request to withdraw consent and stop managed cohort access. Local reading on this device is never deleted. Nothing changes until the server confirms.',
      withdrawConsentConfirm: 'Confirm withdraw request',
      pendingWarning: 'Awaiting server confirmation before any change takes effect.',
    },
    safety: {
      sectionTitle: 'Report, help, and moderator escalation',
      sectionBody:
        'Flag unsafe behavior, personal info exposure, or guardian concerns. Forms never display legal names or emails.',
      openReportButton: 'Report / Get help',
      openEscalateButton: 'Escalate to moderator',
      reportTitle: 'Submit a safety report',
      escalateTitle: 'Escalate to school moderator',
      privacyNote: 'Submitted with an opaque privacy reference only — no legal name or email shown.',
      reporterRefLabel: 'Privacy reference',
      reasonLabel: 'Reason',
      reasons: {
        harassment: 'Unkind behavior or harassment',
        personal_info_exposed: 'Personal info was shared',
        unsafe_content: 'Unsafe or unsuitable content',
        contact_attempt: 'Someone asked to talk privately or off-app',
        impersonation: 'Someone is pretending to be someone else',
        guardian_concern: 'Guardian or consent concern',
        other: 'Other help request',
      },
      noteLabel: 'Short note',
      noteOptional: '(optional — avoid names, phones, or emails)',
      notePlaceholder: 'Briefly describe what happened without sharing personal details.',
      noteTooLong: 'Keep your note within 500 characters.',
      noteControlChars: 'Remove unsupported control characters from your note.',
      submitReport: 'Send report',
      submittingReport: 'Sending report…',
      submitEscalate: 'Send escalation',
      submittingEscalate: 'Sending escalation…',
    },
    status: {
      waitingForHost: 'Request sent — waiting for server confirmation.',
      actionFailedPrefix: 'Could not complete request',
      revokedBanner: 'Consent was withdrawn. Cohort access is stopped.',
      suspendedBanner: 'Cohort access is suspended. Safety reporting and local reading remain open.',
    },
  },
  kn: {
    eyebrow: 'ನಿರ್ವಹಿತ ಶಾಲಾ ಪ್ರವೇಶ',
    title: 'ಶಾಲಾ ಗುಂಪಿನ ನಿಯಂತ್ರಣಗಳು',
    subtitle:
      'ಪರಿಶೀಲಿಸಿದ ನೋಂದಣಿ ಸ್ಥಿತಿಯನ್ನು ನೋಡಿ, ಖಾಸಗಿ ಅಡ್ಡಹೆಸರನ್ನು ನಿರ್ವಹಿಸಿ, ಮತ್ತು ಯಾವಾಗ ಬೇಕಾದರೂ ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಿ.',
    languageSelectorLabel: 'ಭಾಷೆ',
    roleDenied: {
      title: 'ಈ ಖಾತೆ ಪಾತ್ರಕ್ಕೆ ಶಾಲಾ ಗುಂಪಿನ ಪ್ರವೇಶ ಲಭ್ಯವಿಲ್ಲ',
      body: 'ಸರ್ವರ್ ಪರಿಶೀಲಿಸಿದ ಅಪ್ರಾಪ್ತ ವಿದ್ಯಾರ್ಥಿಗಳು, ಜೋಡಿಸಲಾದ ಪೋಷಕರು, ಅಥವಾ ನಿಯೋಜಿತ ಶಾಲಾ ಮೇಲ್ವಿಚಾರಕರು ಮಾತ್ರ ಈ ನಿಯಂತ್ರಣಗಳನ್ನು ನೋಡಬಹುದು.',
      hint: 'ನೀವು ಈ ಸಾಧನದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಬಹುದು. ಯಾವುದೇ ಪ್ರವೇಶ ಅಧಿಕಾರ ನೀಡಲಾಗಿಲ್ಲ.',
    },
    pilotDisabled: {
      title: 'ಶಾಲಾ ಪೈಲಟ್ ಪ್ರವೇಶ ಪ್ರಸ್ತುತ ಸ್ಥಗಿತವಾಗಿದೆ',
      body: 'ಶಾಲಾ ಪೈಲಟ್ ಸುರಕ್ಷತಾ ಅನುಮೋದನೆಗಳು ಬಾಕಿ ಇರುವುದರಿಂದ ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ. ನೀವು ನಿಯಮಗಳನ್ನು ಓದಬಹುದು, ವರದಿ ಸಲ್ಲಿಸಬಹುದು, ಅಥವಾ ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಬಹುದು.',
    },
    noSelfClaimNotice: {
      title: 'ಸ್ವಯಂ ಘೋಷಿತ ಮಾಹಿತಿಯು ಯಾವುದೇ ಅಧಿಕಾರ ನೀಡುವುದಿಲ್ಲ',
      body: 'ತರಗತಿ ಹೆಸರು, ಇಮೇಲ್ ಅಥವಾ ಪಾತ್ರವನ್ನು ನಮೂದಿಸುವುದರಿಂದ ಗುಂಪಿನ ಪ್ರವೇಶ ದೊರೆಯುವುದಿಲ್ಲ. ಸರ್ವರ್ ದಾಖಲೆಗಳು ಮಾತ್ರ ಪ್ರವೇಶವನ್ನು ನಿರ್ಧರಿಸುತ್ತವೆ.',
    },
    states: {
      pending: {
        badge: 'ಪರಿಶೀಲನೆ ಬಾಕಿ',
        title: 'ಶಾಲೆ ಅಥವಾ ಪೋಷಕರ ಪರಿಶೀಲನೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ',
        description:
          'ನಿಮ್ಮ ನೋಂದಣಿ ವಿನಂತಿಯು ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ. ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಳ್ಳುವವರೆಗೆ ಪ್ರವೇಶ ಮುಚ್ಚಿರುತ್ತದೆ.',
        nextStep: 'ನೀವು ಖಾಸಗಿ ಅಡ್ಡಹೆಸರನ್ನು ಬದಲಿಸಬಹುದು, ವಿನಂತಿಯನ್ನು ರದ್ದುಗೊಳಿಸಬಹುದು, ಅಥವಾ ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಬಹುದು.',
      },
      denied: {
        badge: 'ಪ್ರವೇಶ ನಿರಾಕರಿಸಲಾಗಿದೆ',
        title: 'ಈ ಗುಂಪಿಗೆ ಅನುಮತಿ ಇಲ್ಲ',
        description: 'ಈ ಶಾಲಾ ಗುಂಪನ್ನು ಪ್ರವೇಶಿಸಲು ಈ ಖಾತೆಗೆ ಪರಿಶೀಲಿತ ಅನುಮತಿ ಇಲ್ಲ.',
        nextStep: 'ಇದು ತಪ್ಪು ಎಂದು ಅನಿಸಿದರೆ ಶಾಲಾ ಸಂಯೋಜಕರನ್ನು ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಿ.',
      },
      expired: {
        badge: 'ಅವಧಿ ಮುಗಿದಿದೆ',
        title: 'ನೋಂದಣಿ ಅಥವಾ ಒಪ್ಪಿಗೆಯ ಅವಧಿ ಮುಗಿದಿದೆ',
        description: 'ಪರಿಶೀಲಿಸಿದ ನೋಂದಣಿ ಅವಧಿ ಅಥವಾ ಪೋಷಕರ ಒಪ್ಪಿಗೆ ಮುಗಿದಿದೆ. ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
        nextStep: 'ಪರಿಶೀಲನೆಯನ್ನು ನವೀಕರಿಸಲು ಶಾಲೆ ಅಥವಾ ಪೋಷಕರನ್ನು ಕೇಳಿ, ಅಥವಾ ಸ್ಥಳೀಯ ಓದನ್ನು ಮುಂದುವರಿಸಿ.',
      },
      consent_withdrawn: {
        badge: 'ಒಪ್ಪಿಗೆ ಹಿಂಪಡೆಯಲಾಗಿದೆ',
        title: 'ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ತಕ್ಷಣ ನಿಲ್ಲಿಸಲಾಗಿದೆ',
        description:
          'ಪೋಷಕರು ಅಥವಾ ವಿದ್ಯಾರ್ಥಿ ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆದಿದ್ದಾರೆ. ಈ ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
        nextStep: 'ಈ ಸಾಧನದಲ್ಲಿರುವ ನಿಮ್ಮ ಪುಸ್ತಕಗಳು ಸುರಕ್ಷಿತವಾಗಿವೆ. ಅಗತ್ಯವಿದ್ದರೆ ಸುರಕ್ಷತಾ ವರದಿ ಸಲ್ಲಿಸಬಹುದು.',
      },
      authorized: {
        badge: 'ಅನುಮೋದಿತ',
        title: 'ಪರಿಶೀಲಿಸಿದ ಗುಂಪಿನ ಪ್ರವೇಶ',
        description: 'ಈ ನಿರ್ವಹಿತ ಗುಂಪಿಗೆ ಸರ್ವರ್ ಪರಿಶೀಲಿತ ನೋಂದಣಿ ಮತ್ತು ಸಕ್ರಿಯ ಒಪ್ಪಿಗೆ ಇದೆ.',
        nextStep: 'ಶಾಲಾ ಪೈಲಟ್ ಸಕ್ರಿಯವಾಗಿರುವಾಗ ಮಾತ್ರ ಪ್ರವೇಶಿಸಿ, ಅಡ್ಡಹೆಸರನ್ನು ಖಾಸಗಿಯಾಗಿ ಇರಿಸಿ ಮತ್ತು ಸಂಪರ್ಕ ಮಾಹಿತಿಯನ್ನು ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.',
      },
      suspended: {
        badge: 'ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ',
        title: 'ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ',
        description: 'ಮೇಲ್ವಿಚಾರಣೆ ಅಥವಾ ಶಾಲಾ ಪರಿಶೀಲನೆಯ ಕಾರಣದಿಂದ ಪ್ರವೇಶವನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
        nextStep: 'ಸುರಕ್ಷತಾ ವರದಿ, ಮೇಲ್ವಿಚಾರಕರ ಸಹಾಯ ಮತ್ತು ಸ್ಥಳೀಯ ಓದಿಗೆ ಸುರಕ್ಷಿತ ನಿರ್ಗಮನ ಲಭ್ಯವಿದೆ.',
      },
    },
    enrollmentMeta: {
      cohortLabel: 'ಗುಂಪು',
      roleLabel: 'ಪರಿಶೀಲಿತ ಪಾತ್ರ',
      expiresLabel: 'ಅವಧಿ ಅಂತ್ಯ',
      serverStatusLabel: 'ದೃಢೀಕರಣ',
      serverVerified: 'ಸರ್ವರ್ ದೃಢೀಕರಿಸಿದ',
      serverUnverified: 'ದೃಢೀಕರಿಸಲಾಗಿಲ್ಲ',
      roleNames: {
        minor_learner: 'ಅಪ್ರಾಪ್ತ ವಿದ್ಯಾರ್ಥಿ',
        guardian: 'ಪೋಷಕರು',
        school_moderator: 'ಶಾಲಾ ಮೇಲ್ವಿಚಾರಕರು',
        unknown: 'ಅಪರಿಚಿತ ಪಾತ್ರ',
      },
    },
    actions: {
      enterCohort: 'ಗುಂಪು ಪ್ರವೇಶಿಸಿ',
      enteringCohort: 'ತೆರೆಯುತ್ತಿದೆ…',
      requestEnrollment: 'ನೋಂದಣಿಗೆ ವಿನಂತಿಸಿ',
      requestingEnrollment: 'ವಿನಂತಿ ಕಳುಹಿಸುತ್ತಿದೆ…',
      cancelEnrollment: 'ನೋಂದಣಿ ರದ್ದುಗೊಳಿಸಿ',
      withdrawConsent: 'ಒಪ್ಪಿಗೆ ಹಿಂಪಡೆಯಿರಿ',
      withdrawing: 'ವಿನಂತಿ ಕಳುಹಿಸುತ್ತಿದೆ…',
      retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
      cancel: 'ರದ್ದು',
      close: 'ಮುಚ್ಚಿ',
      safeExitTitle: 'ಸ್ಥಳೀಯ ಓದಿಗೆ ಸುರಕ್ಷಿತ ನಿರ್ಗಮನ',
      safeExitBody:
        'ಯಾವಾಗ ಬೇಕಾದರೂ ಶಾಲಾ ಗುಂಪಿನ ನಿಯಂತ್ರಣಗಳಿಂದ ಹೊರಬನ್ನಿ. ನಿಮ್ಮ ಪುಸ್ತಕಗಳು ಮತ್ತು ಟಿಪ್ಪಣಿಗಳು ಈ ಸಾಧನದಲ್ಲಿಯೇ ಖಾಸಗಿಯಾಗಿರುತ್ತವೆ.',
      safeExitButton: 'ಸ್ಥಳೀಯ ಓದಿಗೆ ಹಿಂತಿರುಗಿ',
      safeExitBusy: 'ಹಿಂತಿರುಗುತ್ತಿದೆ…',
    },
    alias: {
      sectionTitle: 'ಖಾಸಗಿ ಅಧ್ಯಯನ ಅಡ್ಡಹೆಸರು',
      sectionBody:
        'ಈ ಗುಂಪಿಗೆ ಮಾತ್ರ ಅಡ್ಡಹೆಸರನ್ನು ಆರಿಸಿ. ನಿಜವಾದ ಪೂರ್ಣ ಹೆಸರು, ಇಮೇಲ್, ಫೋನ್ ಸಂಖ್ಯೆ ಅಥವಾ ಸಾಮಾಜಿಕ ಖಾತೆ ಬಳಸಬೇಡಿ.',
      label: 'ಗುಂಪಿನ ಅಡ್ಡಹೆಸರು',
      placeholder: 'ಉದಾ: ಓದುಗಮಿತ್ರ',
      hint: '2–32 ಅಕ್ಷರಗಳು. ಇಮೇಲ್, ಫೋನ್ ಸಂಖ್ಯೆ, ಲಿಂಕ್ ಅಥವಾ @ಹ್ಯಾಂಡಲ್ ಬೇಡ.',
      save: 'ಅಡ್ಡಹೆಸರು ಉಳಿಸಿ',
      saving: 'ಉಳಿಸುತ್ತಿದೆ…',
      currentLabel: 'ಪ್ರಸ್ತುತ ಅಡ್ಡಹೆಸರು',
      errors: {
        empty: 'ಖಾಸಗಿ ಅಡ್ಡಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
        whitespace: 'ಅಡ್ಡಹೆಸರು ಕೇವಲ ಖಾಲಿ ಜಾಗವಾಗಿರಬಾರದು.',
        'control-chars': 'ಅಡ್ಡಹೆಸರಿನಿಂದ ಬೆಂಬಲಿತವಲ್ಲದ ನಿಯಂತ್ರಣ ಅಕ್ಷರಗಳನ್ನು ತೆಗೆದುಹಾಕಿ.',
        'too-short': 'ಕನಿಷ್ಠ 2 ಅಕ್ಷರಗಳನ್ನು ಬಳಸಿ.',
        'too-long': 'ಅಡ್ಡಹೆಸರನ್ನು 32 ಅಕ್ಷರಗಳ ಒಳಗೆ ಇರಿಸಿ.',
        email: 'ಅಡ್ಡಹೆಸರಾಗಿ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ಬಳಸಬೇಡಿ.',
        phone: 'ಅಡ್ಡಹೆಸರಿನಲ್ಲಿ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಸೇರಿಸಬೇಡಿ.',
        url: 'ಅಡ್ಡಹೆಸರಿನಲ್ಲಿ ವೆಬ್ ಲಿಂಕ್ ಸೇರಿಸಬೇಡಿ.',
        handle: 'ಅಡ್ಡಹೆಸರಾಗಿ @ಹ್ಯಾಂಡಲ್ ಬಳಸಬೇಡಿ.',
      },
    },
    rules: {
      sectionTitle: 'ಗುಂಪಿನ ಸುರಕ್ಷತಾ ನಿಯಮಗಳು ಮತ್ತು ಗೌಪ್ಯತಾ ಗಡಿಗಳು',
      sectionBody: 'ಶಾಂತ ಮತ್ತು ಕೇಂದ್ರೀಕೃತ ಅಧ್ಯಯನಕ್ಕಾಗಿ ವಿನ್ಯಾಸಗೊಳಿಸಲಾಗಿದೆ.',
      items: [
        {
          title: 'ಖಾಸಗಿ ಅಡ್ಡಹೆಸರು ಮಾತ್ರ',
          body: 'ಫೋನ್ ಸಂಖ್ಯೆ, ಇಮೇಲ್, ವಿಳಾಸ, ಶಾಲಾ ಗುರುತಿನ ಸಂಖ್ಯೆ ಅಥವಾ ಸಾಮಾಜಿಕ ಖಾತೆಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.',
        },
        {
          title: 'ಗೌರವಯುತವಾಗಿ ವರ್ತಿಸಿ',
          body: 'ಓದಿನ ಭಾಗಗಳು ಮತ್ತು ಪ್ರಶ್ನೆಗಳ ಬಗ್ಗೆ ಮಾತ್ರ ಚರ್ಚಿಸಿ. ಅಸಹಜ ಅನಿಸಿದರೆ ತಕ್ಷಣ ವರದಿ ಮಾಡಿ.',
        },
        {
          title: 'ನಂಬಿಗಸ್ತ ಹಿರಿಯರ ಸಹಾಯ ಪಡೆಯಿರಿ',
          body: 'ಯಾವಾಗ ಬೇಕಾದರೂ ವಿರಾಮ ತೆಗೆದುಕೊಳ್ಳಬಹುದು, ವರದಿ ಮಾಡಬಹುದು ಅಥವಾ ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆಯಬಹುದು.',
        },
      ],
      boundariesLabel: 'ಸುರಕ್ಷತಾ ಗಡಿಗಳು',
      boundaries: [
        'ಸಾರ್ವಜನಿಕ ವಿದ್ಯಾರ್ಥಿ ಪಟ್ಟಿಗಳಿಲ್ಲ',
        'ನೇರ ಸಂದೇಶಗಳು ಅಥವಾ ಖಾಸಗಿ ಚಾಟ್ ಇಲ್ಲ',
        'ವಯಸ್ಕರ ಕೊಠಡಿಗಳಿಗೆ ಪ್ರವೇಶವಿಲ್ಲ',
        'ಅಪ್ರಾಪ್ತರಿಗೆ ವರ್ತನೆಯ ವೈಯಕ್ತೀಕರಣವಿಲ್ಲ',
      ],
    },
    confirmations: {
      cancelEnrollmentTitle: 'ಬಾಕಿ ನೋಂದಣಿಯನ್ನು ರದ್ದುಗೊಳಿಸಬೇಕೆ?',
      cancelEnrollmentBody:
        'ಇದು ಬಾಕಿ ಇರುವ ನೋಂದಣಿಯನ್ನು ರದ್ದುಗೊಳಿಸಲು ವಿನಂತಿ ಕಳುಹಿಸುತ್ತದೆ. ಸರ್ವರ್ ದೃಢೀಕರಿಸುವವರೆಗೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.',
      cancelEnrollmentConfirm: 'ರದ್ದು ವಿನಂತಿಯನ್ನು ದೃಢೀಕರಿಸಿ',
      withdrawConsentTitle: 'ಗುಂಪಿನ ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆಯಬೇಕೆ?',
      withdrawConsentBody:
        'ಇದು ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆದು ಪ್ರವೇಶವನ್ನು ನಿಲ್ಲಿಸಲು ವಿನಂತಿ ಕಳುಹಿಸುತ್ತದೆ. ಈ ಸಾಧನದಲ್ಲಿರುವ ಸ್ಥಳೀಯ ಓದು ಅಳಿಸಲಾಗುವುದಿಲ್ಲ. ಸರ್ವರ್ ದೃಢೀಕರಿಸುವವರೆಗೆ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.',
      withdrawConsentConfirm: 'ಹಿಂಪಡೆಯುವ ವಿನಂತಿಯನ್ನು ದೃಢೀಕರಿಸಿ',
      pendingWarning: 'ಬದಲಾವಣೆ ಜಾರಿಗೆ ಬರುವ ಮೊದಲು ಸರ್ವರ್ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.',
    },
    safety: {
      sectionTitle: 'ವರದಿ, ಸಹಾಯ ಮತ್ತು ಮೇಲ್ವಿಚಾರಕರ ಗಮನಕ್ಕೆ',
      sectionBody:
        'ಅಸುರಕ್ಷಿತ ವರ್ತನೆ ಅಥವಾ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಹಂಚಿಕೆಯನ್ನು ವರದಿ ಮಾಡಿ. ಫಾರ್ಮ್‌ನಲ್ಲಿ ನಿಜವಾದ ಹೆಸರು ಅಥವಾ ಇಮೇಲ್ ತೋರಿಸುವುದಿಲ್ಲ.',
      openReportButton: 'ವರದಿ / ಸಹಾಯ ಪಡೆಯಿರಿ',
      openEscalateButton: 'ಮೇಲ್ವಿಚಾರಕರಿಗೆ ಕಳುಹಿಸಿ',
      reportTitle: 'ಸುರಕ್ಷತಾ ವರದಿ ಸಲ್ಲಿಸಿ',
      escalateTitle: 'ಶಾಲಾ ಮೇಲ್ವಿಚಾರಕರಿಗೆ ತಿಳಿಸಿ',
      privacyNote: 'ಗೌಪ್ಯ ಉಲ್ಲೇಖ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಮಾತ್ರ ಕಳುಹಿಸಲಾಗುತ್ತದೆ — ನಿಜವಾದ ಹೆಸರು ಅಥವಾ ಇಮೇಲ್ ಇಲ್ಲ.',
      reporterRefLabel: 'ಗೌಪ್ಯ ಉಲ್ಲೇಖ',
      reasonLabel: 'ಕಾರಣ',
      reasons: {
        harassment: 'ಕಿರುಕುಳ ಅಥವಾ ಅಗೌರವ ವರ್ತನೆ',
        personal_info_exposed: 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಹಂಚಲಾಗಿದೆ',
        unsafe_content: 'ಅಸುರಕ್ಷಿತ ಅಥವಾ ಅನುಚಿತ ವಿಷಯ',
        contact_attempt: 'ಖಾಸಗಿಯಾಗಿ ಅಥವಾ ಆ್ಯಪ್ ಹೊರಗೆ ಮಾತನಾಡಲು ಕೇಳಿದ್ದಾರೆ',
        impersonation: 'ಬೇರೆಯವರಂತೆ ನಟಿಸುತ್ತಿದ್ದಾರೆ',
        guardian_concern: 'ಪೋಷಕರು ಅಥವಾ ಒಪ್ಪಿಗೆಯ ಕಾಳಜಿ',
        other: 'ಇತರೆ ಸಹಾಯ ವಿನಂತಿ',
      },
      noteLabel: 'ಸಂಕ್ಷಿಪ್ತ ಟಿಪ್ಪಣಿ',
      noteOptional: '(ಐಚ್ಛಿಕ — ಹೆಸರು, ಫೋನ್ ಅಥವಾ ಇಮೇಲ್ ಬೇಡ)',
      notePlaceholder: 'ವೈಯಕ್ತಿಕ ವಿವರಗಳನ್ನು ನೀಡದೆ ಏನಾಯಿತು ಎಂಬುದನ್ನು ಸಂಕ್ಷಿಪ್ತವಾಗಿ ಬರೆಯಿರಿ.',
      noteTooLong: 'ಟಿಪ್ಪಣಿಯನ್ನು 500 ಅಕ್ಷರಗಳ ಒಳಗೆ ಇರಿಸಿ.',
      noteControlChars: 'ಟಿಪ್ಪಣಿಯಿಂದ ಬೆಂಬಲಿತವಲ್ಲದ ನಿಯಂತ್ರಣ ಅಕ್ಷರಗಳನ್ನು ತೆಗೆದುಹಾಕಿ.',
      submitReport: 'ವರದಿ ಕಳುಹಿಸಿ',
      submittingReport: 'ಕಳುಹಿಸುತ್ತಿದೆ…',
      submitEscalate: 'ಮೇಲ್ವಿಚಾರಕರಿಗೆ ಕಳುಹಿಸಿ',
      submittingEscalate: 'ಕಳುಹಿಸುತ್ತಿದೆ…',
    },
    status: {
      waitingForHost: 'ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ — ಸರ್ವರ್ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ.',
      actionFailedPrefix: 'ವಿನಂತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲಾಗಲಿಲ್ಲ',
      revokedBanner: 'ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆಯಲಾಗಿದೆ. ಗುಂಪಿನ ಪ್ರವೇಶ ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
      suspendedBanner: 'ಗುಂಪಿನ ಪ್ರವೇಶವನ್ನು ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ. ಸುರಕ್ಷತಾ ವರದಿ ಮತ್ತು ಸ್ಥಳೀಯ ಓದು ಲಭ್ಯವಿದೆ.',
    },
  },
  hi: {
    eyebrow: 'प्रबंधित स्कूल पहुँच',
    title: 'स्कूल समूह नियंत्रण',
    subtitle:
      'सत्यापित नामांकन स्थिति देखें, अपना निजी उपनाम बदलें, और कभी भी स्थानीय पढ़ाई पर लौटें।',
    languageSelectorLabel: 'भाषा',
    roleDenied: {
      title: 'इस खाता भूमिका के लिए स्कूल समूह नियंत्रण उपलब्ध नहीं हैं',
      body: 'केवल सर्वर से सत्यापित नाबालिग विद्यार्थी, जुड़े हुए अभिभावक, या नियुक्त स्कूल मॉडरेटर ही इन्हें देख सकते हैं।',
      hint: 'आप इस डिवाइस पर सुरक्षित रूप से स्थानीय पढ़ाई पर लौट सकते हैं। कोई प्रवेश अधिकार नहीं दिया गया है।',
    },
    pilotDisabled: {
      title: 'स्कूल पायलट पहुँच अभी बंद है',
      body: 'स्कूल पायलट सुरक्षा मंज़ूरियाँ लंबित होने के कारण समूह प्रवेश बंद है। आप नियम देख सकते हैं, सुरक्षा रिपोर्ट भेज सकते हैं, या स्थानीय पढ़ाई पर लौट सकते हैं।',
    },
    noSelfClaimNotice: {
      title: 'स्वयं बताई गई जानकारी से कोई अधिकार नहीं मिलता',
      body: 'कक्षा का नाम, ईमेल या चुनी हुई भूमिका लिखने से समूह प्रवेश नहीं खुलता। केवल सर्वर रिकॉर्ड ही पहुँच तय करते हैं।',
    },
    states: {
      pending: {
        badge: 'सत्यापन लंबित',
        title: 'स्कूल या अभिभावक सत्यापन की प्रतीक्षा',
        description:
          'आपका नामांकन अनुरोध सत्यापन की प्रतीक्षा में है। पुष्टि होने तक समूह प्रवेश बंद रहेगा।',
        nextStep: 'आप अपना निजी उपनाम बदल सकते हैं, अनुरोध रद्द कर सकते हैं, या स्थानीय पढ़ाई पर लौट सकते हैं।',
      },
      denied: {
        badge: 'प्रवेश अस्वीकृत',
        title: 'इस समूह के लिए अनुमति नहीं है',
        description: 'इस स्कूल समूह में प्रवेश के लिए इस खाते को सत्यापित अनुमति नहीं है।',
        nextStep: 'यदि यह त्रुटि है, तो अपने स्कूल समन्वयक से संपर्क करें या स्थानीय पढ़ाई पर लौटें।',
      },
      expired: {
        badge: 'समय-सीमा समाप्त',
        title: 'नामांकन या सहमति की अवधि समाप्त हो गई है',
        description: 'सत्यापित नामांकन अवधि या अभिभावक सहमति समाप्त हो गई है। प्रवेश रोक दिया गया है।',
        nextStep: 'नवीनीकरण के लिए स्कूल या अभिभावक से संपर्क करें, या स्थानीय पढ़ाई जारी रखें।',
      },
      consent_withdrawn: {
        badge: 'सहमति वापस ली गई',
        title: 'समूह पहुँच तुरंत रोक दी गई है',
        description:
          'अभिभावक या विद्यार्थी ने सहमति वापस ले ली है। इस समूह तक पहुँच बंद हो गई है।',
        nextStep: 'इस डिवाइस पर आपकी स्थानीय किताबें सुरक्षित हैं। ज़रूरत पड़ने पर आप सुरक्षा रिपोर्ट भेज सकते हैं।',
      },
      authorized: {
        badge: 'अधिकृत',
        title: 'सत्यापित समूह पहुँच',
        description: 'इस प्रबंधित समूह के लिए सर्वर सत्यापित नामांकन और सक्रिय सहमति दर्ज है।',
        nextStep: 'स्कूल पायलट सक्रिय होने पर ही प्रवेश करें, उपनाम निजी रखें और संपर्क जानकारी साझा न करें।',
      },
      suspended: {
        badge: 'निलंबित',
        title: 'समूह पहुँच निलंबित है',
        description: 'समीक्षा या मॉडरेशन के कारण इस समूह में प्रवेश अस्थायी रूप से रोका गया है।',
        nextStep: 'सुरक्षा रिपोर्ट, मॉडरेटर सहायता और स्थानीय पढ़ाई पर सुरक्षित वापसी उपलब्ध है।',
      },
    },
    enrollmentMeta: {
      cohortLabel: 'समूह',
      roleLabel: 'सत्यापित भूमिका',
      expiresLabel: 'अवधि समाप्त',
      serverStatusLabel: 'प्रमाणन',
      serverVerified: 'सर्वर-सत्यापित',
      serverUnverified: 'असत्यापित',
      roleNames: {
        minor_learner: 'नाबालिग विद्यार्थी',
        guardian: 'अभिभावक',
        school_moderator: 'स्कूल मॉडरेटर',
        unknown: 'असत्यापित भूमिका',
      },
    },
    actions: {
      enterCohort: 'समूह में प्रवेश करें',
      enteringCohort: 'खोल रहे हैं…',
      requestEnrollment: 'नामांकन का अनुरोध करें',
      requestingEnrollment: 'अनुरोध भेजा जा रहा है…',
      cancelEnrollment: 'नामांकन रद्द करें',
      withdrawConsent: 'सहमति वापस लें',
      withdrawing: 'अनुरोध भेजा जा रहा है…',
      retry: 'फिर से प्रयास करें',
      cancel: 'रद्द करें',
      close: 'बंद करें',
      safeExitTitle: 'स्थानीय पढ़ाई पर सुरक्षित वापसी',
      safeExitBody:
        'कभी भी स्कूल समूह नियंत्रण से बाहर निकलें। आपकी किताबें और नोट्स इस डिवाइस पर निजी रहते हैं।',
      safeExitButton: 'स्थानीय पढ़ाई पर लौटें',
      safeExitBusy: 'लौट रहे हैं…',
    },
    alias: {
      sectionTitle: 'निजी अध्ययन उपनाम',
      sectionBody:
        'केवल इस समूह के लिए एक उपनाम चुनें। अपना असली पूरा नाम, ईमेल, फ़ोन नंबर या सोशल हैंडल कभी न लिखें।',
      label: 'समूह उपनाम',
      placeholder: 'जैसे: पुस्तकसाथी',
      hint: '2–32 अक्षर। ईमेल, फ़ोन नंबर, लिंक या @हैंडल नहीं।',
      save: 'उपनाम सहेजें',
      saving: 'सहेजा जा रहा है…',
      currentLabel: 'वर्तमान उपनाम',
      errors: {
        empty: 'एक निजी उपनाम दर्ज करें।',
        whitespace: 'उपनाम केवल खाली स्थान नहीं हो सकता।',
        'control-chars': 'उपनाम से असमर्थित नियंत्रण अक्षर हटाएँ।',
        'too-short': 'उपनाम के लिए कम से कम 2 अक्षर लिखें।',
        'too-long': 'उपनाम को 32 अक्षरों के भीतर रखें।',
        email: 'उपनाम में ईमेल पते का उपयोग न करें।',
        phone: 'उपनाम में फ़ोन नंबर शामिल न करें।',
        url: 'उपनाम में वेबसाइट लिंक शामिल न करें।',
        handle: 'उपनाम में @हैंडल का उपयोग न करें।',
      },
    },
    rules: {
      sectionTitle: 'समूह सुरक्षा नियम और गोपनीयता सीमाएँ',
      sectionBody: 'शांत और केंद्रित पढ़ाई के लिए बनाया गया है।',
      items: [
        {
          title: 'केवल निजी उपनाम',
          body: 'फ़ोन नंबर, ईमेल, पता, स्कूल आईडी या सोशल अकाउंट साझा न करें।',
        },
        {
          title: 'सम्मानपूर्वक बातचीत करें',
          body: 'केवल पढ़ाई के अंश और प्रश्नों पर चर्चा करें। कुछ भी असहज लगे तो रिपोर्ट करें।',
        },
        {
          title: 'विश्वसनीय वयस्क से मदद लें',
          body: 'आप कभी भी रुक सकते हैं, समस्या रिपोर्ट कर सकते हैं या सहमति वापस ले सकते हैं।',
        },
      ],
      boundariesLabel: 'अंतर्निहित सुरक्षा सीमाएँ',
      boundaries: [
        'कोई सार्वजनिक कक्षा सूची नहीं',
        'कोई सीधा संदेश या निजी चैट नहीं',
        'वयस्क कमरों तक कोई पहुँच नहीं',
        'नाबालिगों के लिए कोई व्यवहारिक निजीकरण नहीं',
      ],
    },
    confirmations: {
      cancelEnrollmentTitle: 'लंबित नामांकन रद्द करें?',
      cancelEnrollmentBody:
        'यह आपके लंबित नामांकन को रद्द करने का अनुरोध भेजता है। सर्वर की पुष्टि तक कुछ नहीं बदलता।',
      cancelEnrollmentConfirm: 'रद्द अनुरोध की पुष्टि करें',
      withdrawConsentTitle: 'समूह सहमति वापस लें?',
      withdrawConsentBody:
        'यह सहमति वापस लेने और समूह पहुँच रोकने का अनुरोध भेजता है। इस डिवाइस पर स्थानीय पढ़ाई कभी नहीं मिटती। सर्वर की पुष्टि तक कुछ नहीं बदलता।',
      withdrawConsentConfirm: 'वापसी अनुरोध की पुष्टि करें',
      pendingWarning: 'कोई भी बदलाव लागू होने से पहले सर्वर की पुष्टि की प्रतीक्षा है।',
    },
    safety: {
      sectionTitle: 'रिपोर्ट, सहायता और मॉडरेटर एस्केलेशन',
      sectionBody:
        'असुरक्षित व्यवहार या निजी जानकारी के उजागर होने की सूचना दें। फ़ॉर्म में असली नाम या ईमेल नहीं दिखाए जाते।',
      openReportButton: 'रिपोर्ट / सहायता लें',
      openEscalateButton: 'मॉडरेटर को भेजें',
      reportTitle: 'सुरक्षा रिपोर्ट दर्ज करें',
      escalateTitle: 'स्कूल मॉडरेटर को एस्केलेट करें',
      privacyNote: 'केवल गोपनीय संदर्भ कोड के साथ भेजा जाता है — कोई असली नाम या ईमेल नहीं।',
      reporterRefLabel: 'गोपनीय संदर्भ',
      reasonLabel: 'कारण',
      reasons: {
        harassment: 'अनुचित व्यवहार या उत्पीड़न',
        personal_info_exposed: 'निजी जानकारी साझा हुई',
        unsafe_content: 'असुरक्षित या अनुपयुक्त सामग्री',
        contact_attempt: 'निजी या ऐप से बाहर बात करने को कहा गया',
        impersonation: 'कोई किसी और की नकल कर रहा है',
        guardian_concern: 'अभिभावक या सहमति संबंधी चिंता',
        other: 'अन्य सहायता अनुरोध',
      },
      noteLabel: 'संक्षिप्त टिप्पणी',
      noteOptional: '(वैकल्पिक — नाम, फ़ोन या ईमेल न लिखें)',
      notePlaceholder: 'निजी विवरण दिए बिना संक्षेप में बताएँ कि क्या हुआ।',
      noteTooLong: 'टिप्पणी को 500 अक्षरों के भीतर रखें।',
      noteControlChars: 'टिप्पणी से असमर्थित नियंत्रण अक्षर हटाएँ।',
      submitReport: 'रिपोर्ट भेजें',
      submittingReport: 'भेजा जा रहा है…',
      submitEscalate: 'एस्केलेशन भेजें',
      submittingEscalate: 'भेजा जा रहा है…',
    },
    status: {
      waitingForHost: 'अनुरोध भेजा गया — सर्वर पुष्टि की प्रतीक्षा है।',
      actionFailedPrefix: 'अनुरोध पूरा नहीं हो सका',
      revokedBanner: 'सहमति वापस ले ली गई है। समूह पहुँच रोक दी गई है।',
      suspendedBanner: 'समूह पहुँच निलंबित है। सुरक्षा रिपोर्ट और स्थानीय पढ़ाई खुले हैं।',
    },
  },
};

export function isCohortLanguage(value: unknown): value is CohortLanguage {
  return value === 'en' || value === 'kn' || value === 'hi';
}

export function getCohortCopy(language?: CohortLanguage): CohortCopy {
  return COHORT_COPY[isCohortLanguage(language) ? language : 'en'];
}
