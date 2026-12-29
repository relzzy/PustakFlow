export type PlatformFeatureId =
  | 'library'
  | 'reader'
  | 'today'
  | 'study-plan'
  | 'live-rooms'
  | 'school-cohorts'
  | 'profile'
  | 'smriti'
  | 'sarvam-ai'
  | 'progress-sync'
  | 'appearance'
  | 'minor-cloud-personalization';

export type PlatformCategory = 'core' | 'ai' | 'social' | 'account' | 'appearance';

export type PlatformRoute =
  | '/'
  | '/today'
  | '/study-plan'
  | '/rooms'
  | '/profile'
  | '/auth';

export type PlatformFeatureFlags = {
  smritiFollowup: boolean;
  sarvamAi: boolean;
  paidDisabled: boolean;
  hostedMode: boolean;
  rooms: boolean;
  schoolPilot: boolean;
  progressSync: boolean;
  supabaseAuth: boolean;
  minorCloudPersonalization: false;
  roomsDecision: 'HOLD' | 'GO';
};

export type PlatformFeatureSpec = {
  id: PlatformFeatureId;
  name: string;
  route?: PlatformRoute;
  category: PlatformCategory;
  whereToFind: string;
  summary: string;
  keywords: readonly string[];
  envVar?: string;
  enableValue?: string;
  controlScope: 'always-on' | 'client' | 'server-flag' | 'db-locked';
  requiresAuth?: boolean;
  safetyNote?: string;
};

export const PLATFORM_FEATURES: readonly PlatformFeatureSpec[] = Object.freeze([
  {
    id: 'library',
    name: 'Library',
    route: '/',
    category: 'core',
    whereToFind: 'Main navigation → Library (/).',
    summary:
      'Your document shelf for PDFs, TXT files, and notes. Each document menu (...) has whole-document Visual diagram, Explanation, Exam ready, and Quiz actions above Rename and Remove.',
    keywords: ['library', 'books', 'pdf', 'upload', 'import', 'rename', 'remove', 'whole document', 'visual', 'exam ready', 'quiz'],
    controlScope: 'always-on',
    safetyNote: 'Documents are ready to read offline and seamlessly work with study tools.',
  },
  {
    id: 'reader',
    name: 'PDF & Document Reader',
    category: 'core',
    whereToFind: 'Open any document from Library (/read/[id]).',
    summary:
      'Original PDF and clean Reading views with text selection tools (Diagram, Explain, Quiz), whole-document study action pills under the toolbar, OCR/extraction when needed, bookmarks, and Read Aloud.',
    keywords: ['reader', 'read', 'original', 'reading view', 'ocr', 'extract', 'selection', 'diagram', 'explain', 'tts', 'read aloud'],
    controlScope: 'always-on',
  },
  {
    id: 'today',
    name: 'Today',
    route: '/today',
    category: 'core',
    whereToFind: 'Main navigation → Today (/today).',
    summary:
      'Daily study focus combining your scheduled study blocks and spaced-repetition review cards due today.',
    keywords: ['today', 'daily', 'review', 'flashcards', 'spaced repetition', 'due', 'continue reading'],
    controlScope: 'always-on',
  },
  {
    id: 'study-plan',
    name: 'Study plan',
    route: '/study-plan',
    category: 'core',
    whereToFind: 'Main navigation → Study plan (/study-plan).',
    summary:
      'Adaptive study schedule with exam date countdown, daily hours (0.5–12h), optional emergency 1-day sprint, weak-topic prioritization, and persistent completion tracking.',
    keywords: ['study plan', 'schedule', 'exam date', 'hours', 'sprint', 'exam tomorrow', 'weak topics', 'planner'],
    controlScope: 'client',
  },
  {
    id: 'live-rooms',
    name: 'Study Rooms',
    route: '/rooms',
    category: 'social',
    whereToFind: 'Main navigation → Rooms (/rooms).',
    summary:
      'Course-track group chat where adult learners can discuss questions with peers on similar tracks and share images or PDFs.',
    keywords: ['live chat', 'rooms', 'group chat', 'chat', 'community', 'peers', 'similar track', 'course chat', 'talk to people', 'message', 'upload image', 'share pdf'],
    envVar: 'PUSTAKFLOW_ROOMS_ENABLED',
    enableValue: '1',
    controlScope: 'server-flag',
    requiresAuth: true,
    safetyNote:
      'Available to signed-in adult learners. School tracks are kept separate for student safety.',
  },
  {
    id: 'school-cohorts',
    name: 'School Cohorts (K–12)',
    route: '/rooms',
    category: 'social',
    whereToFind: 'Managed separately behind the school-cohort gate (/rooms).',
    summary:
      'Dedicated, isolated group cohorts for school tracks (e.g. CBSE Class 10, ICSE, State Boards). Never pooled into adult Live Rooms.',
    keywords: ['school', 'cbse', 'icse', 'class 10', 'class 12', 'minor', 'student_school', 'cohort', 'guardian', 'kids'],
    envVar: 'PUSTAKFLOW_SCHOOL_PILOT_ENABLED',
    enableValue: '1 (only after safety & guardian-consent approval)',
    controlScope: 'server-flag',
    requiresAuth: true,
    safetyNote:
      'Kept separate and unavailable until student safety and guardian consent workflows are complete.',
  },
  {
    id: 'profile',
    name: 'Profile & Learning Paths',
    route: '/profile',
    category: 'account',
    whereToFind: 'Main navigation → Profile (/profile).',
    summary:
      'Manage display name, interface/answer language (English, Kannada, Hindi), course learning paths (used for tailoring & track matching), account sign-in/out, and privacy controls.',
    keywords: ['profile', 'account', 'sign in', 'login', 'google', 'learning path', 'track', 'course', 'language', 'display name', 'privacy'],
    controlScope: 'client',
  },
  {
    id: 'smriti',
    name: 'Smriti Companion',
    category: 'ai',
    whereToFind: 'Floating "Ask Smriti" button in the bottom-right corner (hidden only in reader focus mode).',
    summary:
      'Your study and platform companion. Searches local documents, answers cited passage questions, shows your study agenda, answers platform/feature status questions, and uses safe tools to navigate or update your client preferences.',
    keywords: ['smriti', 'assistant', 'companion', 'ai', 'bubble', 'help', 'tools', 'status', 'platform'],
    envVar: 'SMRITI_FOLLOWUP_ENABLED',
    enableValue: 'true',
    controlScope: 'server-flag',
  },
  {
    id: 'sarvam-ai',
    name: 'Study Assistant & OCR',
    category: 'ai',
    whereToFind: 'Powers Explain, Lesson (Visual/Explanation/Exam ready), Quiz, Extract text, Translate, Read Aloud, and Voice check.',
    summary:
      'Multilingual study tools that work across English, Kannada, and Hindi. When paused, reading and saved lessons remain available.',
    keywords: ['sarvam', 'ai', 'ocr', 'lesson', 'quiz', 'explain', 'translate', 'voice', 'tts', 'stt', 'paid'],
    envVar: 'PUSTAKFLOW_DISABLE_PAID',
    enableValue: 'available',
    controlScope: 'server-flag',
  },
  {
    id: 'progress-sync',
    name: 'Cross-Device Sync',
    route: '/profile',
    category: 'account',
    whereToFind: 'Profile privacy settings.',
    summary:
      'Syncs your preferences and study progress across signed-in devices.',
    keywords: ['sync', 'cross-device', 'cloud sync', 'backup', 'progress sync'],
    envVar: 'PUSTAKFLOW_SYNC_ENABLED',
    enableValue: '1',
    controlScope: 'server-flag',
    requiresAuth: true,
  },
  {
    id: 'appearance',
    name: 'Appearance & Typography',
    category: 'appearance',
    whereToFind: 'Top-right header icons (Paper/Night toggle and Settings/Appearance menu).',
    summary:
      'Switch between Paper (light) and Night (dark) themes, Serif or Sans font, text size (-2 to +6), line spacing (Tight, Regular, Loose), and reading width (Narrow, Medium, Wide).',
    keywords: ['theme', 'dark mode', 'light mode', 'night', 'paper', 'font', 'serif', 'sans', 'text size', 'font size', 'spacing', 'width', 'appearance'],
    controlScope: 'client',
  },
  {
    id: 'minor-cloud-personalization',
    name: 'Minor Personalization Protection',
    category: 'account',
    whereToFind: 'Built-in safety protection.',
    summary:
      'Cloud personalization is permanently turned off for school and minor learners.',
    keywords: ['minor', 'cloud personalization', 'child safety', 'student privacy'],
    controlScope: 'db-locked',
    safetyNote: 'Always off to protect minor learners and cannot be toggled.',
  },
]);

export type FeatureStatusSummary = {
  id: PlatformFeatureId;
  name: string;
  route?: PlatformRoute;
  status: 'on' | 'off' | 'paused' | 'locked';
  statusLabel: string;
  whereToFind: string;
  controlScope: PlatformFeatureSpec['controlScope'];
  envVar?: string;
  enableValue?: string;
  summary: string;
  safetyNote?: string;
};

export function resolveFeatureStatuses(flags: PlatformFeatureFlags): FeatureStatusSummary[] {
  return PLATFORM_FEATURES.map((spec) => {
    let status: FeatureStatusSummary['status'] = 'on';
    let statusLabel = 'Available';

    switch (spec.id) {
      case 'live-rooms':
        status = flags.rooms ? 'on' : 'off';
        statusLabel = flags.rooms ? 'Available' : 'Not open right now';
        break;
      case 'school-cohorts':
        status = flags.schoolPilot ? 'on' : 'off';
        statusLabel = flags.schoolPilot ? 'Available' : 'Not open yet';
        break;
      case 'smriti':
        if (flags.smritiFollowup && flags.sarvamAi) {
          status = 'on';
          statusLabel = 'Available';
        } else if (flags.paidDisabled) {
          status = 'paused';
          statusLabel = 'Library search available (AI temporarily paused)';
        } else {
          status = 'off';
          statusLabel = 'Library search available';
        }
        break;
      case 'sarvam-ai':
        if (flags.paidDisabled) {
          status = 'paused';
          statusLabel = 'Temporarily paused';
        } else if (flags.sarvamAi) {
          status = 'on';
          statusLabel = 'Available';
        } else {
          status = 'off';
          statusLabel = 'Temporarily unavailable';
        }
        break;
      case 'progress-sync':
        status = flags.progressSync ? 'on' : 'off';
        statusLabel = flags.progressSync ? 'Available' : 'Not turned on right now';
        break;
      case 'profile':
        status = 'on';
        statusLabel = flags.supabaseAuth ? 'Available' : 'Guest mode available';
        break;
      case 'minor-cloud-personalization':
        status = 'locked';
        statusLabel = 'Always off for minor safety';
        break;
      default:
        status = 'on';
        statusLabel = 'Available';
    }

    return {
      id: spec.id,
      name: spec.name,
      route: spec.route,
      status,
      statusLabel,
      whereToFind: spec.whereToFind,
      controlScope: spec.controlScope,
      envVar: spec.envVar,
      enableValue: spec.enableValue,
      summary: spec.summary,
      safetyNote: spec.safetyNote,
    };
  });
}

export function findMatchingFeatures(query: string): PlatformFeatureSpec[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...PLATFORM_FEATURES];
  const scored = PLATFORM_FEATURES.map((spec) => {
    let score = 0;
    if (q.includes(spec.name.toLowerCase())) score += 8;
    if (spec.route && spec.route !== '/' && q.includes(spec.route.slice(1))) score += 6;
    for (const kw of spec.keywords) {
      if (q.includes(kw)) score += kw.includes(' ') ? 5 : 2;
    }
    return { spec, score };
  }).filter((item) => item.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.spec);
}

export const DEFAULT_PLATFORM_FLAGS: PlatformFeatureFlags = {
  smritiFollowup: false,
  sarvamAi: false,
  paidDisabled: false,
  hostedMode: false,
  rooms: false,
  schoolPilot: false,
  progressSync: false,
  supabaseAuth: false,
  minorCloudPersonalization: false,
  roomsDecision: 'HOLD',
};
