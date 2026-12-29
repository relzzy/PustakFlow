import type { SmritiErrorCode } from '@/lib/smriti-contract/index';
import type { SmritiLanguage } from './types';

export type SmritiConversationCopy = {
  regionLabel: string;
  eyebrow: string;
  privateNote: string;
  sessionOnlyBadge: string;
  uiLanguageLabel: string;
  explanationLanguageLabel: string;
  levelLabel: string;
  levelSimple: string;
  levelStandard: string;
  levelDeep: string;
  candidateHeading: string;
  candidateNotice: string;
  confirmAddContext: string;
  dismissCandidate: string;
  activeContextLabel: string;
  noContextNotice: string;
  clearContext: string;
  staleContextWarning: string;
  cloudDeclinedNotice: string;
  keepLocal: string;
  priorTurnsLabel: string;
  priorTurnsHint: string;
  includeTurnLabel: string;
  turnUserLabel: string;
  turnAssistantLabel: string;
  turnLimitReached: string;
  insufficientEvidenceTitle: string;
  showSource: string;
  composerLabel: string;
  composerPlaceholder: string;
  followUpDisabledNotice: string;
  submitLabel: string;
  sendingStatus: string;
  cancelLabel: string;
  retryLabel: string;
  resetSessionLabel: string;
  voiceHeading: string;
  voiceDisabledNotice: string;
  voiceStart: string;
  voiceStop: string;
  voiceRequesting: string;
  voiceRecording: string;
  voiceTranscribing: string;
  voiceReviewLabel: string;
  voiceReviewNotice: string;
  voiceUseTranscript: string;
  voiceDiscardTranscript: string;
  voiceDeniedNotice: string;
  voiceErrorFallback: string;
  playbackPlay: string;
  playbackPause: string;
  playbackStop: string;
  playbackLoading: string;
  playbackPlaying: string;
  playbackPaused: string;
  playbackError: string;
  bilingualHeading: string;
  bilingualEmpty: string;
  comparisonHeading: string;
  comparisonDisabledNotice: string;
  comparisonPrivacyNote: string;
  comparisonSlotA: string;
  comparisonSlotB: string;
  comparisonStaleNotice: string;
  comparisonConfirmPreview: string;
  comparisonRun: string;
  comparisonClear: string;
  comparisonInsufficientEvidence: string;
  charCountSuffix: string;
  pageLabel: string;
  revisionLabel: string;
  errors: Record<SmritiErrorCode, string>;
};

const EN_COPY: SmritiConversationCopy = {
  regionLabel: 'Ask Smriti private conversation',
  eyebrow: 'Ask Smriti · Private',
  privateNote: 'Session-only conversation. Nothing here is shared with Ask my room.',
  sessionOnlyBadge: 'Session only',
  uiLanguageLabel: 'Interface',
  explanationLanguageLabel: 'Explanation',
  levelLabel: 'Depth',
  levelSimple: 'Simple',
  levelStandard: 'Standard',
  levelDeep: 'Deep',
  candidateHeading: 'Confirm passage before adding',
  candidateNotice:
    'Selecting text alone never adds or sends it. Confirm this excerpt to include it as context.',
  confirmAddContext: 'Add to context',
  dismissCandidate: 'Dismiss',
  activeContextLabel: 'Active context',
  noContextNotice:
    'No passage confirmed yet. Select text in the reader and confirm it here before asking a follow-up.',
  clearContext: 'Remove',
  staleContextWarning:
    'This passage has changed since earlier turns. Confirm the updated excerpt before sending a follow-up.',
  cloudDeclinedNotice:
    'Cloud AI is paused by your choice. Keep reading locally, copy quotes, or review saved terms without sending text.',
  keepLocal: 'Keep local',
  priorTurnsLabel: 'Prior turns (choose which to include)',
  priorTurnsHint: 'Only checked turns are sent with your next follow-up.',
  includeTurnLabel: 'Include this turn',
  turnUserLabel: 'You',
  turnAssistantLabel: 'Smriti',
  turnLimitReached: 'Turn selection limit reached. Uncheck a turn to include another.',
  insufficientEvidenceTitle: 'Not enough evidence in this passage',
  showSource: 'Show source',
  composerLabel: 'Follow-up question',
  composerPlaceholder: 'Ask about the confirmed passage…',
  followUpDisabledNotice: 'Private follow-ups are currently turned off by the host.',
  submitLabel: 'Ask Smriti',
  sendingStatus: 'Checking the confirmed passage for grounded evidence…',
  cancelLabel: 'Cancel',
  retryLabel: 'Retry',
  resetSessionLabel: 'Clear session',
  voiceHeading: 'Voice input',
  voiceDisabledNotice: 'Voice input is currently unavailable. You can type your question instead.',
  voiceStart: 'Start mic',
  voiceStop: 'Stop mic',
  voiceRequesting: 'Requesting microphone permission…',
  voiceRecording: 'Recording… click Stop mic when finished.',
  voiceTranscribing: 'Transcribing your recording for review…',
  voiceReviewLabel: 'Review transcript',
  voiceReviewNotice: 'Review or edit this transcript first. It is never sent automatically.',
  voiceUseTranscript: 'Use transcript',
  voiceDiscardTranscript: 'Discard',
  voiceDeniedNotice: 'Microphone access was denied. You can continue by typing your question.',
  voiceErrorFallback: 'Voice capture failed. Please try again or type your question.',
  playbackPlay: 'Listen',
  playbackPause: 'Pause',
  playbackStop: 'Stop',
  playbackLoading: 'Preparing audio…',
  playbackPlaying: 'Playing audio.',
  playbackPaused: 'Audio paused.',
  playbackError: 'Audio playback failed.',
  bilingualHeading: 'Bilingual terms',
  bilingualEmpty: 'No verified bilingual terms for this passage yet.',
  comparisonHeading: 'Compare two passages (opt-in)',
  comparisonDisabledNotice: 'Passage comparison is currently turned off by the host.',
  comparisonPrivacyNote: 'Each passage keeps its own independent source link.',
  comparisonSlotA: 'Passage A',
  comparisonSlotB: 'Passage B',
  comparisonStaleNotice:
    'One or both passages changed. Confirm a fresh preview before running comparison again.',
  comparisonConfirmPreview: 'Confirm fresh preview',
  comparisonRun: 'Compare passages',
  comparisonClear: 'Clear comparison',
  comparisonInsufficientEvidence:
    'Not enough evidence across these two passages to compare them confidently.',
  charCountSuffix: 'chars',
  pageLabel: 'Page',
  revisionLabel: 'Rev',
  errors: {
    feature_disabled: 'This Smriti feature is disabled until the host enables it.',
    invalid_request: 'The request could not be validated. Review your selection and question.',
    origin_forbidden: 'This origin is not permitted to call Smriti.',
    quota_exceeded: 'Usage limit reached. Keep reading locally and try again later.',
    upstream_timeout: 'The request timed out before finishing.',
    aborted: 'Request cancelled.',
    malformed_output: 'The response could not be verified. Please retry.',
    ungrounded_output: 'The answer lacked verified quotes from your passage.',
    upstream_error: 'Smriti encountered a temporary error.',
  },
};

const KN_COPY: SmritiConversationCopy = {
  regionLabel: 'ಸ್ಮೃತಿಯನ್ನು ಕೇಳಿ ಖಾಸಗಿ ಸಂಭಾಷಣೆ',
  eyebrow: 'ಸ್ಮೃತಿಯನ್ನು ಕೇಳಿ · ಖಾಸಗಿ',
  privateNote: 'ಈ ಅಧಿವೇಶನಕ್ಕೆ ಮಾತ್ರ ಸೀಮಿತವಾದ ಸಂಭಾಷಣೆ. ಇದನ್ನು Ask my room ಗೆ ಹಂಚಿಕೊಳ್ಳುವುದಿಲ್ಲ.',
  sessionOnlyBadge: 'ಅಧಿವೇಶನ ಮಾತ್ರ',
  uiLanguageLabel: 'ಇಂಟರ್‌ಫೇಸ್',
  explanationLanguageLabel: 'ವಿವರಣೆ',
  levelLabel: 'ಆಳ',
  levelSimple: 'ಸರಳ',
  levelStandard: 'ಸಾಮಾನ್ಯ',
  levelDeep: 'ಆಳವಾದ',
  candidateHeading: 'ಸೇರಿಸುವ ಮೊದಲು ಪಠ್ಯವನ್ನು ದೃಢೀಕರಿಸಿ',
  candidateNotice:
    'ಪಠ್ಯವನ್ನು ಆಯ್ಕೆ ಮಾಡಿದ ತಕ್ಷಣ ಅದನ್ನು ಕಳುಹಿಸುವುದಿಲ್ಲ. ಸಂದರ್ಭಕ್ಕೆ ಸೇರಿಸಲು ದೃಢೀಕರಿಸಿ.',
  confirmAddContext: 'ಸಂದರ್ಭಕ್ಕೆ ಸೇರಿಸಿ',
  dismissCandidate: 'ವಜಾಗೊಳಿಸಿ',
  activeContextLabel: 'ಸಕ್ರಿಯ ಸಂದರ್ಭ',
  noContextNotice:
    'ಇನ್ನೂ ಯಾವುದೇ ಪಠ್ಯವನ್ನು ದೃಢೀಕರಿಸಿಲ್ಲ. ಮುಂದುವರಿಯಲು ಪಠ್ಯವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ ಇಲ್ಲಿ ದೃಢೀಕರಿಸಿ.',
  clearContext: 'ತೆಗೆದುಹಾಕಿ',
  staleContextWarning:
    'ಹಿಂದಿನ ಪ್ರಶ್ನೆಗಳ ನಂತರ ಈ ಪಠ್ಯವು ಬದಲಾಗಿದೆ. ಮುಂದಿನ ಪ್ರಶ್ನೆಗೆ ಮೊದಲು ನವೀಕರಿಸಿದ ಪಠ್ಯವನ್ನು ದೃಢೀಕರಿಸಿ.',
  cloudDeclinedNotice:
    'ನಿಮ್ಮ ಆಯ್ಕೆಯಂತೆ ಕ್ಲೌಡ್ AI ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ. ಸ್ಥಳೀಯವಾಗಿ ಓದುವುದನ್ನು ಮುಂದುವರಿಸಿ.',
  keepLocal: 'ಸ್ಥಳೀಯವಾಗಿ ಇಡಿ',
  priorTurnsLabel: 'ಹಿಂದಿನ ಸಂಭಾಷಣೆಗಳು (ಸೇರಿಸಬೇಕಾದವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ)',
  priorTurnsHint: 'ಗುರುತಿಸಿದ ಸಂಭಾಷಣೆಗಳು ಮಾತ್ರ ಮುಂದಿನ ಪ್ರಶ್ನೆಯೊಂದಿಗೆ ಹೋಗುತ್ತವೆ.',
  includeTurnLabel: 'ಈ ಸಂಭಾಷಣೆಯನ್ನು ಸೇರಿಸಿ',
  turnUserLabel: 'ನೀವು',
  turnAssistantLabel: 'ಸ್ಮೃತಿ',
  turnLimitReached: 'ಆಯ್ಕೆಯ ಮಿತಿ ತಲುಪಿದೆ. ಇನ್ನೊಂದನ್ನು ಸೇರಿಸಲು ಒಂದನ್ನು ತೆಗೆಯಿರಿ.',
  insufficientEvidenceTitle: 'ಈ ಭಾಗದಲ್ಲಿ ಸಾಕಷ್ಟು ಪುರಾವೆ ಇಲ್ಲ',
  showSource: 'ಮೂಲ ತೋರಿಸಿ',
  composerLabel: 'ಮುಂದಿನ ಪ್ರಶ್ನೆ',
  composerPlaceholder: 'ದೃಢೀಕರಿಸಿದ ಪಠ್ಯದ ಬಗ್ಗೆ ಕೇಳಿ…',
  followUpDisabledNotice: 'ಖಾಸಗಿ ಸಂಭಾಷಣೆಯನ್ನು ಪ್ರಸ್ತುತ ಹೋಸ್ಟ್ ಆಫ್ ಮಾಡಿದ್ದಾರೆ.',
  submitLabel: 'ಸ್ಮೃತಿಯನ್ನು ಕೇಳಿ',
  sendingStatus: 'ದೃಢೀಕರಿಸಿದ ಪಠ್ಯದಲ್ಲಿ ಪುರಾವೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
  cancelLabel: 'ರದ್ದುಮಾಡಿ',
  retryLabel: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
  resetSessionLabel: 'ಅಧಿವೇಶನ ತೆರವುಗೊಳಿಸಿ',
  voiceHeading: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್',
  voiceDisabledNotice: 'ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಿಗೆ ಟೈಪ್ ಮಾಡಬಹುದು.',
  voiceStart: 'ಮೈಕ್ ಪ್ರಾರಂಭಿಸಿ',
  voiceStop: 'ಮೈಕ್ ನಿಲ್ಲಿಸಿ',
  voiceRequesting: 'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ಕೇಳಲಾಗುತ್ತಿದೆ…',
  voiceRecording: 'ರೆಕಾರ್ಡ್ ಆಗುತ್ತಿದೆ… ಮುಗಿದ ಮೇಲೆ ಮೈಕ್ ನಿಲ್ಲಿಸಿ ಒತ್ತಿರಿ.',
  voiceTranscribing: 'ಪರಿಶೀಲನೆಗಾಗಿ ಧ್ವನಿಯನ್ನು ಪಠ್ಯಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗುತ್ತಿದೆ…',
  voiceReviewLabel: 'ಪಠ್ಯವನ್ನು ಪರಿಶೀಲಿಸಿ',
  voiceReviewNotice: 'ಮೊದಲು ಈ ಪಠ್ಯವನ್ನು ಪರಿಶೀಲಿಸಿ ಅಥವಾ ತಿದ್ದಿ. ಇದನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಳುಹಿಸುವುದಿಲ್ಲ.',
  voiceUseTranscript: 'ಪಠ್ಯ ಬಳಸಿ',
  voiceDiscardTranscript: 'ತ್ಯಜಿಸಿ',
  voiceDeniedNotice: 'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ನೀವು ಪ್ರಶ್ನೆಯನ್ನು ಟೈಪ್ ಮಾಡಬಹುದು.',
  voiceErrorFallback: 'ಧ್ವನಿ ಗ್ರಹಣ ವಿಫಲವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
  playbackPlay: 'ಕೇಳಿ',
  playbackPause: 'ವಿರಾಮ',
  playbackStop: 'ನಿಲ್ಲಿಸಿ',
  playbackLoading: 'ಧ್ವನಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…',
  playbackPlaying: 'ಧ್ವನಿ ಪ್ಲೇ ಆಗುತ್ತಿದೆ.',
  playbackPaused: 'ಧ್ವನಿ ವಿರಾಮಗೊಂಡಿದೆ.',
  playbackError: 'ಧ್ವನಿ ಪ್ಲೇ ವಿಫಲವಾಗಿದೆ.',
  bilingualHeading: 'ದ್ವಿಭಾಷಾ ಪದಗಳು',
  bilingualEmpty: 'ಈ ಪಠ್ಯಕ್ಕೆ ದೃಢೀಕರಿಸಿದ ದ್ವಿಭಾಷಾ ಪದಗಳು ಇನ್ನೂ ಇಲ್ಲ.',
  comparisonHeading: 'ಎರಡು ಪಠ್ಯಗಳ ಹೋಲಿಕೆ (ಐಚ್ಛಿಕ)',
  comparisonDisabledNotice: 'ಪಠ್ಯ ಹೋಲಿಕೆಯನ್ನು ಪ್ರಸ್ತುತ ಹೋಸ್ಟ್ ಆಫ್ ಮಾಡಿದ್ದಾರೆ.',
  comparisonPrivacyNote: 'ಪ್ರತಿ ಪಠ್ಯವು ತನ್ನ ಸ್ವತಂತ್ರ ಮೂಲ ಕೊಂಡಿಯನ್ನು ಹೊಂದಿರುತ್ತದೆ.',
  comparisonSlotA: 'ಪಠ್ಯ A',
  comparisonSlotB: 'ಪಠ್ಯ B',
  comparisonStaleNotice:
    'ಒಂದು ಅಥವಾ ಎರಡೂ ಪಠ್ಯಗಳು ಬದಲಾಗಿವೆ. ಹೋಲಿಕೆಗೆ ಮೊದಲು ಹೊಸ ಪೂರ್ವವೀಕ್ಷಣೆಯನ್ನು ದೃಢೀಕರಿಸಿ.',
  comparisonConfirmPreview: 'ಹೊಸ ಪೂರ್ವವೀಕ್ಷಣೆ ದೃಢೀಕರಿಸಿ',
  comparisonRun: 'ಪಠ್ಯಗಳನ್ನು ಹೋಲಿಸಿ',
  comparisonClear: 'ಹೋಲಿಕೆ ತೆರವುಗೊಳಿಸಿ',
  comparisonInsufficientEvidence:
    'ಈ ಎರಡು ಪಠ್ಯಗಳನ್ನು ವಿಶ್ವಾಸಾರ್ಹವಾಗಿ ಹೋಲಿಸಲು ಸಾಕಷ್ಟು ಪುರಾವೆ ಇಲ್ಲ.',
  charCountSuffix: 'ಅಕ್ಷರಗಳು',
  pageLabel: 'ಪುಟ',
  revisionLabel: 'ಆವೃತ್ತಿ',
  errors: {
    feature_disabled: 'ಹೋಸ್ಟ್ ಸಕ್ರಿಯಗೊಳಿಸುವವರೆಗೆ ಈ ಸ್ಮೃತಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.',
    invalid_request: 'ವಿನಂತಿಯನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಆಯ್ಕೆ ಮತ್ತು ಪ್ರಶ್ನೆಯನ್ನು ನೋಡಿ.',
    origin_forbidden: 'ಈ ಮೂಲದಿಂದ ಸ್ಮೃತಿಯನ್ನು ಕರೆಯಲು ಅನುಮತಿ ಇಲ್ಲ.',
    quota_exceeded: 'ಬಳಕೆ ಮಿತಿ ತಲುಪಿದೆ. ಸ್ಥಳೀಯವಾಗಿ ಓದುತ್ತಿರಿ ಮತ್ತು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
    upstream_timeout: 'ವಿನಂತಿಯ ಸಮಯ ಮೀರಿದೆ.',
    aborted: 'ವಿನಂತಿಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.',
    malformed_output: 'ಉತ್ತರವನ್ನು ದೃಢೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    ungrounded_output: 'ಉತ್ತರದಲ್ಲಿ ದೃಢೀಕರಿಸಿದ ಉಲ್ಲೇಖಗಳು ಇಲ್ಲ.',
    upstream_error: 'ಸ್ಮೃತಿಯಲ್ಲಿ ತಾತ್ಕಾಲಿಕ ದೋಷ ಉಂಟಾಗಿದೆ.',
  },
};

const HI_COPY: SmritiConversationCopy = {
  regionLabel: 'स्मृति से पूछें निजी बातचीत',
  eyebrow: 'स्मृति से पूछें · निजी',
  privateNote: 'यह बातचीत केवल इस सत्र के लिए है। यहाँ कुछ भी Ask my room में साझा नहीं होता।',
  sessionOnlyBadge: 'केवल सत्र',
  uiLanguageLabel: 'इंटरफ़ेस',
  explanationLanguageLabel: 'व्याख्या',
  levelLabel: 'गहराई',
  levelSimple: 'सरल',
  levelStandard: 'सामान्य',
  levelDeep: 'विस्तृत',
  candidateHeading: 'जोड़ने से पहले अंश की पुष्टि करें',
  candidateNotice:
    'सिर्फ़ पाठ चुनने से वह जुड़ता या भेजा नहीं जाता। संदर्भ में जोड़ने के लिए पुष्टि करें।',
  confirmAddContext: 'संदर्भ में जोड़ें',
  dismissCandidate: 'हटाएँ',
  activeContextLabel: 'सक्रिय संदर्भ',
  noContextNotice:
    'अभी कोई अंश पुष्ट नहीं हुआ है। अगला प्रश्न पूछने से पहले पाठ चुनकर यहाँ पुष्टि करें।',
  clearContext: 'हटाएँ',
  staleContextWarning:
    'पिछले प्रश्नों के बाद यह अंश बदल गया है। आगे पूछने से पहले नए अंश की पुष्टि करें।',
  cloudDeclinedNotice:
    'आपकी पसंद से क्लाउड AI रोका गया है। स्थानीय रूप से पढ़ना जारी रखें।',
  keepLocal: 'स्थानीय रखें',
  priorTurnsLabel: 'पिछली बातचीत (शामिल करने के लिए चुनें)',
  priorTurnsHint: 'केवल चुने गए प्रश्न-उत्तर ही अगले प्रश्न के साथ भेजे जाते हैं।',
  includeTurnLabel: 'इसे शामिल करें',
  turnUserLabel: 'आप',
  turnAssistantLabel: 'स्मृति',
  turnLimitReached: 'चयन सीमा पूरी हो गई। दूसरा जोड़ने के लिए एक हटाएँ।',
  insufficientEvidenceTitle: 'इस अंश में पर्याप्त प्रमाण नहीं है',
  showSource: 'स्रोत दिखाएँ',
  composerLabel: 'अगला प्रश्न',
  composerPlaceholder: 'पुष्ट अंश के बारे में पूछें…',
  followUpDisabledNotice: 'निजी बातचीत अभी होस्ट द्वारा बंद है।',
  submitLabel: 'स्मृति से पूछें',
  sendingStatus: 'पुष्ट अंश में प्रमाण की जाँच हो रही है…',
  cancelLabel: 'रद्द करें',
  retryLabel: 'फिर कोशिश करें',
  resetSessionLabel: 'सत्र साफ़ करें',
  voiceHeading: 'आवाज़ इनपुट',
  voiceDisabledNotice: 'आवाज़ इनपुट अभी उपलब्ध नहीं है। आप टाइप करके पूछ सकते हैं।',
  voiceStart: 'माइक शुरू करें',
  voiceStop: 'माइक बंद करें',
  voiceRequesting: 'माइक्रोफ़ोन अनुमति ली जा रही है…',
  voiceRecording: 'रिकॉर्डिंग हो रही है… समाप्त होने पर माइक बंद करें।',
  voiceTranscribing: 'समीक्षा के लिए ट्रांसक्रिप्ट तैयार हो रहा है…',
  voiceReviewLabel: 'ट्रांसक्रिप्ट की समीक्षा करें',
  voiceReviewNotice: 'पहले इस ट्रांसक्रिप्ट को जाँचें या बदलें। यह अपने आप नहीं भेजा जाता।',
  voiceUseTranscript: 'ट्रांसक्रिप्ट उपयोग करें',
  voiceDiscardTranscript: 'छोड़ें',
  voiceDeniedNotice: 'माइक्रोफ़ोन अनुमति नहीं मिली। आप अपना प्रश्न टाइप कर सकते हैं।',
  voiceErrorFallback: 'आवाज़ रिकॉर्ड नहीं हो सकी। फिर कोशिश करें या टाइप करें।',
  playbackPlay: 'सुनें',
  playbackPause: 'रोकें',
  playbackStop: 'बंद करें',
  playbackLoading: 'ऑडियो तैयार हो रहा है…',
  playbackPlaying: 'ऑडियो चल रहा है।',
  playbackPaused: 'ऑडियो रोका गया है।',
  playbackError: 'ऑडियो चलाने में त्रुटि हुई।',
  bilingualHeading: 'द्विभाषी शब्द',
  bilingualEmpty: 'इस अंश के लिए अभी कोई पुष्ट द्विभाषी शब्द नहीं है।',
  comparisonHeading: 'दो अंशों की तुलना (वैकल्पिक)',
  comparisonDisabledNotice: 'अंश तुलना अभी होस्ट द्वारा बंद है।',
  comparisonPrivacyNote: 'प्रत्येक अंश का अपना स्वतंत्र स्रोत लिंक होता है।',
  comparisonSlotA: 'अंश A',
  comparisonSlotB: 'अंश B',
  comparisonStaleNotice:
    'एक या दोनों अंश बदल गए हैं। दोबारा तुलना करने से पहले नए पूर्वावलोकन की पुष्टि करें।',
  comparisonConfirmPreview: 'नए पूर्वावलोकन की पुष्टि करें',
  comparisonRun: 'अंशों की तुलना करें',
  comparisonClear: 'तुलना हटाएँ',
  comparisonInsufficientEvidence:
    'इन दो अंशों की विश्वसनीय तुलना के लिए पर्याप्त प्रमाण नहीं है।',
  charCountSuffix: 'अक्षर',
  pageLabel: 'पृष्ठ',
  revisionLabel: 'संस्करण',
  errors: {
    feature_disabled: 'होस्ट के सक्षम करने तक यह स्मृति सुविधा बंद है।',
    invalid_request: 'अनुरोध मान्य नहीं हुआ। अपना चयन और प्रश्न जाँचें।',
    origin_forbidden: 'इस स्रोत से स्मृति को कॉल करने की अनुमति नहीं है।',
    quota_exceeded: 'उपयोग सीमा पूरी हो गई। स्थानीय पढ़ना जारी रखें और बाद में प्रयास करें।',
    upstream_timeout: 'अनुरोध पूरा होने से पहले समय समाप्त हो गया।',
    aborted: 'अनुरोध रद्द कर दिया गया।',
    malformed_output: 'उत्तर सत्यापित नहीं हो सका। कृपया फिर कोशिश करें।',
    ungrounded_output: 'उत्तर में आपके अंश से सत्यापित उद्धरण नहीं थे।',
    upstream_error: 'स्मृति में अस्थायी त्रुटि आई।',
  },
};

export const SMRITI_CONVERSATION_COPY: Partial<Record<SmritiLanguage, SmritiConversationCopy>> &
  Record<'en' | 'kn' | 'hi', SmritiConversationCopy> = {
  en: EN_COPY,
  kn: KN_COPY,
  hi: HI_COPY,
};

export function getSmritiConversationCopy(language: SmritiLanguage): SmritiConversationCopy {
  return SMRITI_CONVERSATION_COPY[language] ?? SMRITI_CONVERSATION_COPY.en;
}
