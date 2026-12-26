import {
  ROLE_OPTIONS,
  STATES,
  UNION_TERRITORIES,
  describePath,
  resolvePath,
} from '../learning-paths';
import type { LearningPath } from '../learning-paths';
import type {
  EligibleRoomSummary,
  ExcludedRoom,
  InterestIntent,
  MatchReason,
  RankRoomsInput,
  RankedRoom,
  RankedThread,
  RoomFilters,
  RoomRanking,
  RoomThreadSummary,
} from './types';

const GENERIC_TOKENS = new Set([
  'class',
  'state',
  'board',
  'school',
  'college',
  'student',
  'other',
  'not',
  'sure',
  'year',
  'sem',
  'the',
  'and',
  'or',
  'of',
  'in',
  'to',
  'for',
  'a',
  'an',
  'level',
  'programme',
  'program',
  'course',
  'subject',
  'stream',
  'exam',
  'entrance',
  'competitive',
  'working',
  'professional',
  'independent',
  'reader',
  'educator',
  'parent',
  'guardian',
  'book',
  'club',
  'general',
  'core',
  'main',
  'new',
  'old',
  'i',
  'm',
  'my',
  'is',
  'are',
  'with',
  'at',
  'on',
  'by',
  'from',
  'as',
  'it',
  'this',
  'that',
  'your',
  'you',
  'can',
  'be',
  'will',
  'if',
  'then',
  'else',
  'no',
  'yes',
  'skip',
  'unsure',
]);

const SUBJECT_NODES = new Set([
  'school_subject',
  'college_branch',
  'exam_paper',
  'educator_subject',
  'independent_topic',
  'work_role',
  'book_club_genre',
  'research_area',
  'research_field',
  'iti_trade',
  'diploma_field',
  'integrated_programme',
  'college_degree_ug',
  'college_degree_pg',
  'exam_name',
]);

const EXAM_NODES = new Set(['exam_family', 'exam_name', 'exam_paper']);

const LANGUAGE_ALIASES: Record<string, string> = {
  english: 'english',
  'ಇಂಗ್ಲಿಷ್': 'english',
  'अंग्रेज़ी': 'english',
  'अंग्रेजी': 'english',
  kannada: 'kannada',
  'ಕನ್ನಡ': 'kannada',
  'कन्नड़': 'kannada',
  hindi: 'hindi',
  'हिंदी': 'hindi',
  'ಹಿಂದಿ': 'hindi',
  tamil: 'tamil',
  'தமிழ்': 'tamil',
  'तमिल': 'tamil',
  'ತಮಿಳು': 'tamil',
  telugu: 'telugu',
  'తెలుగు': 'telugu',
  'तेलुगु': 'telugu',
  'ತೆಲುಗು': 'telugu',
  malayalam: 'malayalam',
  'മലയാളം': 'malayalam',
  'मलयालम': 'malayalam',
  'ಮಲಯಾಳಂ': 'malayalam',
  marathi: 'marathi',
  'मराठी': 'marathi',
  'ಮರಾಠಿ': 'marathi',
  bengali: 'bengali',
  'বাংলা': 'bengali',
  'बंगाली': 'bengali',
  'ಬೆಂಗಾಲಿ': 'bengali',
  gujarati: 'gujarati',
  'ગુજરાતી': 'gujarati',
  'गुजराती': 'gujarati',
  'ಗುಜರಾತಿ': 'gujarati',
  urdu: 'urdu',
  'اردو': 'urdu',
  'उर्दू': 'urdu',
  'ಉರ್ದು': 'urdu',
  sanskrit: 'sanskrit',
  'संस्कृत': 'sanskrit',
  'ಸಂಸ್ಕೃತ': 'sanskrit',
  odia: 'odia',
  'ଓଡ଼ିଆ': 'odia',
  'ओडिशा': 'odia',
  punjabi: 'punjabi',
  'ਪੰਜਾਬੀ': 'punjabi',
  'पंजाबी': 'punjabi',
  assamese: 'assamese',
  'অসম': 'assamese',
  'असम': 'assamese',
};

const STREAM_TOKENS: Record<string, string[]> = {
  engineering: [
    'engineering',
    'btech',
    'be',
    'mtech',
    'me',
    'cse',
    'ece',
    'mechanical',
    'civil',
    'electrical',
    'electronics',
    'computer',
    'cs',
    'it',
    'information',
    'technology',
    'robotics',
    'aerospace',
    'automobile',
    'chemical',
    'instrumentation',
    'marine',
    'textile',
    'production',
    'mining',
    'petroleum',
  ],
  medical: [
    'medical',
    'medicine',
    'mbbs',
    'neet',
    'nursing',
    'pharmacy',
    'physiotherapy',
    'bpt',
    'bpharm',
    'md',
    'ms',
    'biology',
    'anatomy',
    'physiology',
  ],
  science: [
    'science',
    'physics',
    'chemistry',
    'mathematics',
    'maths',
    'math',
    'biology',
    'bsc',
    'msc',
    'statistics',
    'biotechnology',
    'microbiology',
    'biochemistry',
    'geology',
    'environmental',
    'astronomy',
  ],
  commerce: [
    'commerce',
    'bcom',
    'mcom',
    'accountancy',
    'accounting',
    'business',
    'economics',
    'finance',
    'banking',
    'insurance',
    'taxation',
    'bba',
    'mba',
  ],
  humanities: [
    'humanities',
    'arts',
    'history',
    'political',
    'sociology',
    'psychology',
    'geography',
    'philosophy',
    'english',
    'hindi',
    'kannada',
    'sanskrit',
    'urdu',
    'literature',
    'linguistics',
    'anthropology',
    'archaeology',
    'music',
    'fine',
  ],
  law: ['law', 'llb', 'llm', 'clat', 'ailet', 'legal', 'constitutional', 'corporate', 'criminal'],
  management: [
    'management',
    'mba',
    'bba',
    'cat',
    'xat',
    'gmat',
    'cmat',
    'business',
    'administration',
    'leadership',
    'strategy',
    'marketing',
    'finance',
    'hr',
    'operations',
  ],
  design: [
    'design',
    'bdes',
    'mdes',
    'nid',
    'nift',
    'uceed',
    'architecture',
    'ux',
    'interaction',
    'product',
    'communication',
  ],
  vocational: [
    'vocational',
    'iti',
    'trade',
    'electrician',
    'fitter',
    'welder',
    'plumber',
    'carpenter',
    'copa',
    'apprenticeship',
    'skill',
  ],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/b\.?\s*tech/g, 'btech')
    .replace(/m\.?\s*tech/g, 'mtech')
    .replace(/b\.?\s*sc/g, 'bsc')
    .replace(/m\.?\s*sc/g, 'msc')
    .replace(/b\.?\s*com/g, 'bcom')
    .replace(/m\.?\s*com/g, 'mcom')
    .replace(/b\.?\s*ed/g, 'bed')
    .replace(/m\.?\s*ed/g, 'med')
    .replace(/b\.?\s*des/g, 'bdes')
    .replace(/b\.?\s*a\b/g, 'ba')
    .replace(/m\.?\s*a\b/g, 'ma')
    .replace(/b\.?\s*e\b/g, 'be')
    .replace(/m\.?\s*e\b/g, 'me')
    .replace(/b\.?\s*ca\b/g, 'bca')
    .replace(/m\.?\s*ca\b/g, 'mca')
    .replace(/b\.?\s*ba\b/g, 'bba')
    .replace(/m\.?\s*ba\b/g, 'mba')
    .replace(/ll\.?\s*b/g, 'llb')
    .replace(/ll\.?\s*m/g, 'llm')
    .replace(/\b1st\b|\bfirst\b/g, '1')
    .replace(/\b2nd\b|\bsecond\b/g, '2')
    .replace(/\b3rd\b|\bthird\b/g, '3')
    .replace(/\b4th\b|\bfourth\b/g, '4')
    .replace(/\b5th\b|\bfifth\b/g, '5')
    .replace(/\bsemester\b|\bsemesters\b|\bsem\b/g, 'sem')
    .replace(/\byears?\b|\byrs?\b/g, 'year')
    .replace(/\bclasses?\b|\bstd\b|\bgrade\b/g, 'class')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

function tokensOf(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(' ') : [];
}

function tokenSet(values: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const value of values) {
    for (const token of tokensOf(value)) set.add(token);
  }
  return set;
}

const STATE_TOKENS = new Set<string>();
for (const name of [...STATES, ...UNION_TERRITORIES]) {
  for (const token of tokensOf(name)) STATE_TOKENS.add(token);
}

const BOARD_TOKENS = new Set([
  'cbse',
  'cisce',
  'icse',
  'isc',
  'nios',
  'ib',
  'cambridge',
  'igcse',
  'state',
  'sslc',
  'puc',
  'hsc',
  'ssc',
  'hslc',
  'intermediate',
  'matric',
]);

const EXAM_TOKENS = new Set([
  'gate',
  'jee',
  'neet',
  'upsc',
  'cat',
  'clat',
  'nda',
  'cuet',
  'ctet',
  'net',
  'ibps',
  'sbi',
  'rbi',
  'ca',
  'cs',
  'cma',
  'bitsat',
  'viteee',
  'srmjeee',
  'kcet',
  'wbjee',
  'mht',
]);

function hasConflictingContext(tokens: Set<string>, path: PathSignals): boolean {
  for (const token of tokens) {
    if (BOARD_TOKENS.has(token) || EXAM_TOKENS.has(token) || STATE_TOKENS.has(token)) {
      if (!path.allTokens.has(token)) return true;
    }
    if (/^\d{1,2}$/.test(token)) {
      const value = Number(token);
      if (value >= 1 && value <= 12 && !path.allTokens.has(token)) return true;
    }
  }
  return false;
}

function tokenMatches(tokens: Set<string>, token: string): boolean {
  if (tokens.has(token)) return true;
  if (token.length < 4) return false;
  for (const candidate of tokens) {
    if (candidate.startsWith(token)) return true;
  }
  return false;
}

function normalizeLanguage(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const tokens = tokensOf(value);
  if (tokens.length === 0) return undefined;
  const mapped = tokens.map((token) => LANGUAGE_ALIASES[token] ?? token);
  return mapped.join(' ');
}

function detectStreams(tokens: Set<string>): Set<string> {
  const streams = new Set<string>();
  for (const [stream, words] of Object.entries(STREAM_TOKENS)) {
    if (words.some((word) => tokens.has(word))) streams.add(stream);
  }
  return streams;
}

function extractSemesters(text: string): Set<number> {
  const normalized = normalizeText(text);
  const semesters = new Set<number>();
  for (const match of normalized.matchAll(/\bsem\s*(\d{1,2})\b|\b(\d{1,2})\s*sem\b/g)) {
    const value = Number(match[1] ?? match[2]);
    if (Number.isInteger(value) && value > 0) semesters.add(value);
  }
  return semesters;
}

function extractYears(text: string): Set<number> {
  const years = new Set<number>();
  for (const match of text.matchAll(/\b(20\d{2})\b/g)) {
    const value = Number(match[1]);
    if (Number.isInteger(value)) years.add(value);
  }
  return years;
}

function parseNumber(value: number | string | undefined): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const match = value.match(/\d+/);
  if (!match) return undefined;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : undefined;
}

type PathSignals = {
  index: number;
  label: string;
  role: string;
  roleTokens: Set<string>;
  subjectTokens: Set<string>;
  contextTokens: Set<string>;
  examTokens: Set<string>;
  allTokens: Set<string>;
  streams: Set<string>;
  semester?: number;
  year?: number;
  language?: string;
};

function buildPathSignals(path: LearningPath, index: number): PathSignals {
  const resolved = resolvePath(path);
  const roleOption = ROLE_OPTIONS.find((role) => role.id === path.role);
  const roleLabel = roleOption?.label ?? path.role;
  const roleTokens = tokenSet([roleLabel, ...(roleOption?.aliases ?? [])]);
  const subjectTokens = new Set<string>();
  const contextTokens = new Set<string>();
  const examTokens = new Set<string>();
  const allTokens = new Set<string>(roleTokens);
  let semester: number | undefined;
  let year: number | undefined;
  let language: string | undefined;

  for (const step of resolved.steps) {
    const optionTokens = tokenSet([
      step.option.label,
      step.option.id,
      ...(step.option.aliases ?? []),
    ]);
    for (const token of optionTokens) allTokens.add(token);
    if (SUBJECT_NODES.has(step.nodeId)) {
      for (const token of optionTokens) subjectTokens.add(token);
    }
    if (EXAM_NODES.has(step.nodeId)) {
      for (const token of optionTokens) examTokens.add(token);
    }
    if (!SUBJECT_NODES.has(step.nodeId) && !EXAM_NODES.has(step.nodeId)) {
      for (const token of optionTokens) contextTokens.add(token);
    }
    if (step.nodeId === 'independent_language') {
      language = normalizeLanguage(step.option.label);
    }
    const semesterMatch = step.option.id.match(/^term_semester_(\d+)$/);
    if (semesterMatch) semester = Number(semesterMatch[1]);
    const yearMatch = step.option.id.match(/^term_year_(\d+)$/);
    if (yearMatch) year = Number(yearMatch[1]);
  }

  return {
    index,
    label: describePath(path) || path.role,
    role: path.role,
    roleTokens,
    subjectTokens,
    contextTokens,
    examTokens,
    allTokens,
    streams: detectStreams(allTokens),
    semester,
    year,
    language,
  };
}

type RoomSignals = {
  tokens: Set<string>;
  languages: Set<string>;
  semesters: Set<number>;
  streams: Set<string>;
  examYears: Set<number>;
};

function buildRoomSignals(room: EligibleRoomSummary): RoomSignals {
  const textParts: string[] = [
    room.title,
    room.subject ?? '',
    room.topicSummary ?? '',
    room.eligibilityLabel ?? '',
    room.board ?? '',
    room.state ?? '',
    room.classLevel ?? '',
    room.exam ?? '',
    room.stream ?? '',
    room.language ?? '',
    ...(room.languages ?? []),
    ...(room.aliases ?? []),
  ];
  const tokens = new Set<string>();
  const languages = new Set<string>();
  const semesters = new Set<number>();
  const examYears = new Set<number>();

  const addLanguage = (value: string | undefined) => {
    const normalized = normalizeLanguage(value);
    if (normalized) languages.add(normalized);
  };

  addLanguage(room.language);
  for (const value of room.languages ?? []) addLanguage(value);
  if (typeof room.semester === 'number') semesters.add(room.semester);
  if (typeof room.examYear === 'number') examYears.add(room.examYear);

  for (const part of textParts) {
    for (const token of tokensOf(part)) tokens.add(token);
    for (const semester of extractSemesters(part)) semesters.add(semester);
    for (const year of extractYears(part)) examYears.add(year);
  }

  for (const thread of room.threads ?? []) {
    const threadParts = [
      thread.title,
      thread.subject ?? '',
      thread.chapter ?? '',
      thread.language ?? '',
      thread.stream ?? '',
      ...(thread.aliases ?? []),
    ];
    for (const part of threadParts) {
      for (const token of tokensOf(part)) tokens.add(token);
      for (const semester of extractSemesters(part)) semesters.add(semester);
      for (const year of extractYears(part)) examYears.add(year);
    }
    addLanguage(thread.language);
    if (typeof thread.semester === 'number') semesters.add(thread.semester);
    if (typeof thread.examYear === 'number') examYears.add(thread.examYear);
  }

  for (const token of tokens) {
    const mapped = LANGUAGE_ALIASES[token];
    if (mapped) languages.add(mapped);
  }

  return {
    tokens,
    languages,
    semesters,
    streams: detectStreams(tokens),
    examYears,
  };
}

function isQuietRoom(room: EligibleRoomSummary): boolean {
  if (room.activity === 'quiet') return true;
  if (typeof room.memberCount === 'number' && room.memberCount < 3) return true;
  return false;
}

function scoreThread(
  thread: RoomThreadSummary,
  path: PathSignals,
): { score: number; reasons: MatchReason[] } {
  const text = [
    thread.title,
    thread.subject ?? '',
    thread.chapter ?? '',
    thread.language ?? '',
    thread.stream ?? '',
    ...(thread.aliases ?? []),
  ].join(' ');
  const tokens = tokenSet([text]);
  const languages = new Set<string>();
  const normalizedLanguage = normalizeLanguage(thread.language);
  if (normalizedLanguage) languages.add(normalizedLanguage);
  for (const token of tokens) {
    const mapped = LANGUAGE_ALIASES[token];
    if (mapped) languages.add(mapped);
  }
  const semesters = extractSemesters(text);
  if (typeof thread.semester === 'number') semesters.add(thread.semester);
  const years = extractYears(text);
  if (typeof thread.examYear === 'number') years.add(thread.examYear);
  const streams = detectStreams(tokens);
  if (thread.stream) {
    for (const stream of detectStreams(tokenSet([thread.stream]))) streams.add(stream);
  }

  let score = 0;
  let subjectMatches = 0;
  let contextMatches = 0;
  let examMatches = 0;
  let semesterMatch = 0;
  let yearMatch = 0;
  const reasons: MatchReason[] = [];
  const add = (kind: MatchReason['kind'], label: string, points: number) => {
    score += points;
    reasons.push({ kind, label, score: points, pathIndex: path.index, threadId: thread.threadId });
  };

  for (const token of path.subjectTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(tokens, token)) {
      subjectMatches += 1;
      add('subject', `Thread matches subject: ${token}`, 30);
    }
  }
  for (const token of path.examTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(tokens, token)) {
      examMatches += 1;
      add('path', `Thread matches exam: ${token}`, 25);
    }
  }
  for (const token of path.contextTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(tokens, token)) {
      contextMatches += 1;
      add('path', `Thread matches ${token}`, 15);
    }
  }
  if (path.semester !== undefined && semesters.has(path.semester)) {
    semesterMatch = 1;
    add('path', `Thread matches semester ${path.semester}`, 20);
  }
  if (path.year !== undefined && tokens.has('year') && tokens.has(String(path.year))) {
    yearMatch = 1;
    add('path', `Thread matches year ${path.year}`, 15);
  }
  for (const stream of path.streams) {
    if (streams.has(stream)) add('path', `Thread matches stream: ${stream}`, 10);
  }
  if (path.language && languages.has(path.language)) {
    add('path', `Thread matches language: ${path.language}`, 10);
  }

  const strongMatch =
    subjectMatches >= 2 ||
    (subjectMatches >= 1 && contextMatches + examMatches + semesterMatch + yearMatch >= 1) ||
    (subjectMatches >= 1 && !hasConflictingContext(tokens, path)) ||
    (subjectMatches === 0 && (examMatches >= 1 || contextMatches >= 2));
  if (!strongMatch) return { score: 0, reasons: [] };
  return { score, reasons };
}

function scorePathAgainstRoom(
  path: PathSignals,
  room: EligibleRoomSummary,
  roomSignals: RoomSignals,
): { score: number; reasons: MatchReason[]; threads: RankedThread[] } {
  let score = 0;
  let subjectMatches = 0;
  let contextMatches = 0;
  let examMatches = 0;
  let semesterMatch = 0;
  let yearMatch = 0;
  const reasons: MatchReason[] = [];
  const add = (kind: MatchReason['kind'], label: string, points: number) => {
    score += points;
    reasons.push({ kind, label, score: points, pathIndex: path.index });
  };

  for (const token of path.subjectTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(roomSignals.tokens, token)) {
      subjectMatches += 1;
      add('subject', `Matches subject: ${token}`, 30);
    }
  }
  for (const token of path.examTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(roomSignals.tokens, token)) {
      examMatches += 1;
      add('path', `Matches exam: ${token}`, 25);
    }
  }
  for (const token of path.contextTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(roomSignals.tokens, token)) {
      contextMatches += 1;
      add('path', `Matches ${token}`, 15);
    }
  }
  for (const token of path.roleTokens) {
    if (GENERIC_TOKENS.has(token)) continue;
    if (tokenMatches(roomSignals.tokens, token)) add('role', `Matches role: ${token}`, 8);
  }
  if (path.semester !== undefined && roomSignals.semesters.has(path.semester)) {
    semesterMatch = 1;
    add('path', `Matches semester ${path.semester}`, 20);
  }
  if (
    path.year !== undefined &&
    roomSignals.tokens.has('year') &&
    roomSignals.tokens.has(String(path.year))
  ) {
    yearMatch = 1;
    add('path', `Matches year ${path.year}`, 15);
  }
  for (const stream of path.streams) {
    if (roomSignals.streams.has(stream)) add('path', `Matches stream: ${stream}`, 10);
  }
  if (path.language && roomSignals.languages.has(path.language)) {
    add('path', `Matches language: ${path.language}`, 10);
  }

  const strongMatch =
    subjectMatches >= 2 ||
    (subjectMatches >= 1 && contextMatches + examMatches + semesterMatch + yearMatch >= 1) ||
    (subjectMatches === 0 && (examMatches >= 1 || contextMatches >= 2));
  if (!strongMatch) return { score: 0, reasons: [], threads: [] };

  const threads: RankedThread[] = [];
  for (const thread of room.threads ?? []) {
    const scored = scoreThread(thread, path);
    if (scored.score > 0) {
      threads.push({ thread, score: scored.score, reasons: scored.reasons });
      score += Math.round(scored.score * 0.5);
      reasons.push({
        kind: 'thread',
        label: `Matches thread: ${thread.title}`,
        score: Math.round(scored.score * 0.5),
        pathIndex: path.index,
        threadId: thread.threadId,
      });
    }
  }

  if (score > 0) {
    reasons.unshift({
      kind: 'path',
      label: `Matches saved path: ${path.label}`,
      score: 0,
      pathIndex: path.index,
    });
  }
  return { score, reasons, threads };
}

function checkFilters(
  roomSignals: RoomSignals,
  filters: RoomFilters,
): { ok: true; reasons: MatchReason[] } | { ok: false; reason: 'filter_mismatch' | 'query_mismatch' } {
  const reasons: MatchReason[] = [];
  const language = normalizeLanguage(filters.language);
  if (language) {
    if (!roomSignals.languages.has(language) && !tokenMatches(roomSignals.tokens, language)) {
      return { ok: false, reason: 'filter_mismatch' };
    }
    reasons.push({ kind: 'filter', label: `Language: ${filters.language}`, score: 5 });
  }
  const semester = parseNumber(filters.semester);
  if (semester !== undefined) {
    if (!roomSignals.semesters.has(semester)) return { ok: false, reason: 'filter_mismatch' };
    reasons.push({ kind: 'filter', label: `Semester: ${semester}`, score: 5 });
  }
  const stream = filters.stream ? normalizeText(filters.stream) : undefined;
  if (stream) {
    if (!roomSignals.streams.has(stream) && !tokenMatches(roomSignals.tokens, stream)) {
      return { ok: false, reason: 'filter_mismatch' };
    }
    reasons.push({ kind: 'filter', label: `Stream: ${filters.stream}`, score: 5 });
  }
  const examYear = parseNumber(filters.examYear);
  if (examYear !== undefined) {
    if (!roomSignals.examYears.has(examYear) && !roomSignals.tokens.has(String(examYear))) {
      return { ok: false, reason: 'filter_mismatch' };
    }
    reasons.push({ kind: 'filter', label: `Exam year: ${examYear}`, score: 5 });
  }
  const queryTokens = tokensOf(filters.query ?? '');
  if (queryTokens.length > 0) {
    const matches = queryTokens.every((token) => tokenMatches(roomSignals.tokens, token));
    if (!matches) return { ok: false, reason: 'query_mismatch' };
    reasons.push({ kind: 'query', label: `Search: ${filters.query}`, score: 5 });
  }
  return { ok: true, reasons };
}

function mergeThreads(target: Map<string, RankedThread>, incoming: RankedThread[]): void {
  for (const item of incoming) {
    const existing = target.get(item.thread.threadId);
    if (!existing) {
      target.set(item.thread.threadId, {
        thread: item.thread,
        score: item.score,
        reasons: [...item.reasons],
      });
    } else {
      existing.score += item.score;
      existing.reasons.push(...item.reasons);
    }
  }
}

function compareRankedRooms(a: RankedRoom, b: RankedRoom): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.quiet !== b.quiet) return a.quiet ? 1 : -1;
  const aMembers = a.room.memberCount ?? -1;
  const bMembers = b.room.memberCount ?? -1;
  if (aMembers !== bMembers) return bMembers - aMembers;
  return a.room.roomId.localeCompare(b.room.roomId);
}

function compareAlternatives(a: RankedRoom, b: RankedRoom): number {
  const aMembers = a.room.memberCount ?? -1;
  const bMembers = b.room.memberCount ?? -1;
  if (aMembers !== bMembers) return bMembers - aMembers;
  return a.room.roomId.localeCompare(b.room.roomId);
}

export function rankRooms(input: RankRoomsInput): RoomRanking {
  const rooms = Array.isArray(input.rooms) ? input.rooms : [];
  const paths = Array.isArray(input.paths) ? input.paths : [];
  const filters = input.filters ?? {};
  const pathSignals = paths.map((path, index) => buildPathSignals(path, index));
  const excluded: ExcludedRoom[] = [];
  const matches: RankedRoom[] = [];
  const alternatives: RankedRoom[] = [];
  const matchedPathIndexes = new Set<number>();

  for (const room of rooms) {
    if (room.eligible !== true) {
      excluded.push({ roomId: room.roomId, reason: 'not_eligible' });
      continue;
    }
    if (room.accessState === 'revoked') {
      excluded.push({ roomId: room.roomId, reason: 'revoked' });
      continue;
    }
    if (room.accessState === 'banned') {
      excluded.push({ roomId: room.roomId, reason: 'banned' });
      continue;
    }
    if (room.accessState === 'inaccessible') {
      excluded.push({ roomId: room.roomId, reason: 'inaccessible' });
      continue;
    }

    const roomSignals = buildRoomSignals(room);
    const filterCheck = checkFilters(roomSignals, filters);
    if (!filterCheck.ok) {
      excluded.push({ roomId: room.roomId, reason: filterCheck.reason });
      continue;
    }

    let score = 0;
    const reasons: MatchReason[] = [...filterCheck.reasons];
    const matchedIndexes = new Set<number>();
    const threadMap = new Map<string, RankedThread>();

    for (const path of pathSignals) {
      const scored = scorePathAgainstRoom(path, room, roomSignals);
      if (scored.score > 0) {
        score += scored.score;
        reasons.push(...scored.reasons);
        matchedIndexes.add(path.index);
        mergeThreads(threadMap, scored.threads);
      }
    }

    const quiet = isQuietRoom(room);
    const ranked: RankedRoom = {
      room,
      score,
      reasons,
      matchedPathIndexes: [...matchedIndexes].sort((a, b) => a - b),
      matchedThreads: [...threadMap.values()].sort(
        (a, b) => b.score - a.score || a.thread.threadId.localeCompare(b.thread.threadId),
      ),
      quiet,
      interestRecommended: quiet,
    };

    if (score > 0) {
      matches.push(ranked);
      for (const index of matchedIndexes) matchedPathIndexes.add(index);
    } else {
      alternatives.push(ranked);
    }
  }

  matches.sort(compareRankedRooms);
  alternatives.sort(compareAlternatives);

  const interest: InterestIntent[] = [];
  for (const path of pathSignals) {
    if (matchedPathIndexes.has(path.index)) continue;
    const topicTokens = [...path.subjectTokens].filter((token) => !GENERIC_TOKENS.has(token));
    const topicKey = [path.role, ...topicTokens.slice(0, 2)].join(':');
    interest.push({
      topicKey,
      label: path.label,
      pathIndex: path.index,
      reason: 'No eligible room matches this saved path yet.',
    });
  }

  return { matches, alternatives, excluded, interest };
}
