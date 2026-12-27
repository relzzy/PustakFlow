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
      'Local-first document shelf for PDFs, TXT files, and notes. Each document menu (...) has whole-document Visual diagram, Explanation, Exam ready, and Quiz actions above Rename and Remove.',
    keywords: ['library', 'books', 'pdf', 'upload', 'import', 'rename', 'remove', 'whole document', 'visual', 'exam ready', 'quiz'],
    controlScope: 'always-on',
    safetyNote: 'Documents stay in this browser (IndexedDB); only passages/excerpts you approve are sent to AI.',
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
    name: 'Live Rooms (Group Chat)',
    route: '/rooms',
    category: 'social',
    whereToFind: 'Main navigation → Rooms (/rooms), and Profile → Explore Rooms.',
    summary:
      'Course-track matched live group chat where verified adult learners can discuss questions with peers on similar tracks and share images (PNG/JPEG/WebP) or PDFs securely via Supabase Realtime and private signed storage.',
    keywords: ['live chat', 'rooms', 'group chat', 'chat', 'community', 'peers', 'similar track', 'course chat', 'talk to people', 'message', 'upload image', 'share pdf'],
    envVar: 'PUSTAKFLOW_ROOMS_ENABLED',
    enableValue: '1',
    controlScope: 'server-flag',
    requiresAuth: true,
    safetyNote:
      'Adult-only cohort pilot. Requires verified account + PUSTAKFLOW_ROOMS_ENABLED=1 on the server. Minor/school tracks are strictly isolated.',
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
      'Kept OFF for student safety until guardian consent, moderation, and legal sign-off are complete.',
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
    name: 'Sarvam AI & OCR Routes',
    category: 'ai',
    whereToFind: 'Powers Explain, Lesson (Visual/Explanation/Exam ready), Quiz, Parse/OCR, Translate, Read Aloud (TTS), and Voice (STT).',
    summary:
      'Server-side multilingual AI backend. Can be paused globally with PUSTAKFLOW_DISABLE_PAID=1 without affecting local reading or saved lessons.',
    keywords: ['sarvam', 'ai', 'ocr', 'lesson', 'quiz', 'explain', 'translate', 'voice', 'tts', 'stt', 'paid'],
    envVar: 'PUSTAKFLOW_DISABLE_PAID',
    enableValue: 'unset (and PUSTAKFLOW_ALLOW_HOSTED=1 with SARVAM_API_KEY in production)',
    controlScope: 'server-flag',
  },
  {
    id: 'progress-sync',
    name: 'Cross-Device Progress Sync',
    route: '/profile',
    category: 'account',
    whereToFind: 'Profile privacy settings (server-gated).',
    summary:
      'Optional allowlisted sync of learning progress events across signed-in devices. Local PDFs and raw notes are never uploaded.',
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
    name: 'Cloud Personalization for Minors',
    category: 'account',
    whereToFind: 'Database-level safety constraint (not user-facing).',
    summary:
      'Permanently disabled at the Postgres schema layer (`cloud_personalization_allowed = false`) to protect minor learners.',
    keywords: ['minor', 'cloud personalization', 'child safety', 'student privacy'],
    controlScope: 'db-locked',
    safetyNote: 'Enforced false at the database level and cannot be toggled from the app.',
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
        statusLabel = flags.rooms
          ? 'Enabled on this server'
          : `Off on server (${spec.envVar}=1 needed, pilot: ${flags.roomsDecision})`;
        break;
      case 'school-cohorts':
        status = flags.schoolPilot ? 'on' : 'off';
        statusLabel = flags.schoolPilot
          ? 'Enabled on this server'
          : `Off on server (${spec.envVar} gated for minor safety)`;
        break;
      case 'smriti':
        if (flags.smritiFollowup && flags.sarvamAi) {
          status = 'on';
          statusLabel = 'AI answers & tools enabled';
        } else if (flags.paidDisabled) {
          status = 'paused';
          statusLabel = 'Local mode only (AI paused via PUSTAKFLOW_DISABLE_PAID=1)';
        } else {
          status = 'off';
          statusLabel = flags.smritiFollowup
            ? 'Local mode only (AI backend unavailable)'
            : 'Local mode only (SMRITI_FOLLOWUP_ENABLED != true)';
        }
        break;
      case 'sarvam-ai':
        if (flags.paidDisabled) {
          status = 'paused';
          statusLabel = 'Paused (PUSTAKFLOW_DISABLE_PAID=1)';
        } else if (flags.sarvamAi) {
          status = 'on';
          statusLabel = 'Available';
        } else {
          status = 'off';
          statusLabel = 'Unavailable / not configured';
        }
        break;
      case 'progress-sync':
        status = flags.progressSync ? 'on' : 'off';
        statusLabel = flags.progressSync
          ? 'Enabled on this server'
          : 'Off on server (PUSTAKFLOW_SYNC_ENABLED=1 needed)';
        break;
      case 'profile':
        status = 'on';
        statusLabel = flags.supabaseAuth
          ? 'Available (accounts & Google sign-in configured)'
          : 'Local guest mode (Supabase Auth not configured)';
        break;
      case 'minor-cloud-personalization':
        status = 'locked';
        statusLabel = 'Locked OFF at database level';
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
