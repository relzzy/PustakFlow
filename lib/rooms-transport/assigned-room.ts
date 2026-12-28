import {
  canonicalizePath,
  describePath,
  getNodeOptions,
  type LearningPath,
} from '@/lib/learning-paths';
import { classifyTrackAudience, type TrackAudience } from './track-match';

export type FixedRoomSpec = {
  trackKey: string;
  title: string;
  subject: string;
  semester: number | null;
  topicSummary: string;
  audience: TrackAudience;
  eligibleForAdultRooms: boolean;
  label: string;
};

function clamp(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : clean.slice(0, max).trim();
}

function parseSemesterNumber(step?: string): number | null {
  if (!step) return null;
  const semMatch = step.match(/^term_semester_(\d+)$/);
  if (semMatch) {
    const n = Number(semMatch[1]);
    return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
  }
  const yearMatch = step.match(/^term_year_(\d+)$/);
  if (yearMatch) {
    const n = Number(yearMatch[1]);
    return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
  }
  return null;
}

function optionLabel(
  nodeId: string,
  optionId: string,
  context: LearningPath,
  fallback: string,
): string {
  const opts = getNodeOptions(nodeId, context);
  return opts.find((o) => o.id === optionId)?.label ?? fallback;
}

function isTermStep(step?: string): boolean {
  return Boolean(step && /^term_(?:semester|year)_\d+$/.test(step));
}

function cleanDegreeLabel(label: string): string {
  return label === "Other / I'm not sure" ? 'General College' : label;
}

/**
 * Deterministic 1-category-to-1-room resolver.
 * - College UG/PG: 1 room per Degree + Semester/Year (e.g. "BCA · Semester 1", "BCA · Semester 2").
 * - Diploma / ITI / Integrated: 1 room per Qualification/Programme + Term.
 * - Competitive Exams: 1 room per Exam family (e.g. "Engineering entrance").
 * - Working professionals: 1 room per Domain (e.g. "Technology Professionals").
 * - Educators: 1 room per Setting (e.g. "Higher education Educators").
 * - Independent readers: 1 room per Topic.
 * - Book clubs: 1 room per Genre.
 * - School / minor tracks: strictly isolated as `school_cohort` (never placed in adult rooms).
 */
export function resolveAssignedRoomSpec(path: LearningPath): FixedRoomSpec {
  const canonical = canonicalizePath(path);
  const audience = classifyTrackAudience(canonical);
  const fullLabel = describePath(canonical) || canonical.role || 'General Study';

  if (audience === 'school_cohort') {
    return {
      trackKey: `school:${[canonical.role, ...canonical.steps].filter(Boolean).join(':')}`.slice(0, 160),
      title: clamp(fullLabel, 80),
      subject: clamp(fullLabel, 80),
      semester: null,
      topicSummary: 'School cohort track (kept separate from adult Live Rooms).',
      audience: 'school_cohort',
      eligibleForAdultRooms: false,
      label: fullLabel,
    };
  }

  const { role, steps } = canonical;

  // College UG / PG / Diploma / Integrated / Research
  if (role === 'student' && steps[0] === 'student_college') {
    const level = steps[1];
    if (level === 'college_ug' || level === 'college_pg') {
      const degreeNode = level === 'college_ug' ? 'college_degree_ug' : 'college_degree_pg';
      const degreeId = steps[2] || (level === 'college_ug' ? 'ug_other' : 'pg_other');
      const degreeLabel = cleanDegreeLabel(
        optionLabel(degreeNode, degreeId, { role, steps: ['student_college', level] }, degreeId),
      );
      const termStep = steps.find(isTermStep);
      const termLabel = termStep
        ? optionLabel(
            'college_term',
            termStep,
            { role, steps: ['student_college', level, degreeId] },
            termStep,
          )
        : undefined;
      const semester = parseSemesterNumber(termStep);
      const roomKey =
        termStep && degreeId !== 'ug_other' && degreeId !== 'pg_other'
          ? `college:${degreeId}:${termStep}`
          : degreeId !== 'ug_other' && degreeId !== 'pg_other'
            ? `college:${degreeId}`
            : `college:${level}_general`;
      const title =
        degreeId === 'ug_other' || degreeId === 'pg_other'
          ? level === 'college_ug'
            ? 'Undergraduate General'
            : 'Postgraduate General'
          : termLabel
            ? `${degreeLabel} · ${termLabel}`
            : degreeLabel;
      return {
        trackKey: roomKey,
        title: clamp(title, 80),
        subject: clamp(degreeLabel, 80),
        semester,
        topicSummary: clamp(
          `Shared course room for ${title} learners. Discuss syllabus topics, share diagrams, and upload study PDFs.`,
          240,
        ),
        audience: 'adult_room',
        eligibleForAdultRooms: true,
        label: fullLabel,
      };
    }

    if (level === 'college_integrated') {
      const progId = steps[2] || 'integrated_other';
      const progLabel = cleanDegreeLabel(
        optionLabel(
          'integrated_programme',
          progId,
          { role, steps: ['student_college', level] },
          'Integrated Programme',
        ),
      );
      const termStep = steps.find(isTermStep);
      const termLabel = termStep
        ? optionLabel(
            'integrated_term',
            termStep,
            { role, steps: ['student_college', level, progId] },
            termStep,
          )
        : undefined;
      const title = termLabel ? `${progLabel} · ${termLabel}` : progLabel;
      return {
        trackKey: termStep ? `integrated:${progId}:${termStep}` : `integrated:${progId}`,
        title: clamp(title, 80),
        subject: clamp(progLabel, 80),
        semester: parseSemesterNumber(termStep),
        topicSummary: clamp(
          `Shared room for ${title} students. Discuss coursework and share notes or PDFs.`,
          240,
        ),
        audience: 'adult_room',
        eligibleForAdultRooms: true,
        label: fullLabel,
      };
    }

    if (level === 'college_research') {
      return {
        trackKey: 'college:research',
        title: 'Research Scholars',
        subject: 'Research',
        semester: null,
        topicSummary:
          'Shared room for PhD and research scholars discussing papers, methodology, and notes.',
        audience: 'adult_room',
        eligibleForAdultRooms: true,
        label: fullLabel,
      };
    }

    if (level === 'college_diploma') {
      const qualId = steps[2] || 'diploma_other';
      const qualLabel = cleanDegreeLabel(
        optionLabel(
          'diploma_qualification',
          qualId,
          { role, steps: ['student_college', level] },
          'Diploma',
        ),
      );
      const termStep = steps.find(isTermStep);
      const termLabel = termStep
        ? optionLabel(
            'college_term',
            termStep,
            { role, steps: ['student_college', level, qualId] },
            termStep,
          )
        : undefined;
      const title = termLabel ? `${qualLabel} · ${termLabel}` : qualLabel;
      return {
        trackKey: termStep ? `diploma:${qualId}:${termStep}` : `diploma:${qualId}`,
        title: clamp(title, 80),
        subject: clamp(qualLabel, 80),
        semester: parseSemesterNumber(termStep),
        topicSummary: clamp(
          `Shared room for ${title} learners. Discuss coursework and share notes or PDFs.`,
          240,
        ),
        audience: 'adult_room',
        eligibleForAdultRooms: true,
        label: fullLabel,
      };
    }
  }

  // Standalone Diploma student
  if (role === 'student' && steps[0] === 'student_diploma') {
    const qualId = steps[1] || 'diploma_other';
    const qualLabel = cleanDegreeLabel(
      optionLabel('diploma_qualification', qualId, { role, steps: ['student_diploma'] }, 'Diploma'),
    );
    const termStep = steps.find(isTermStep);
    const termLabel = termStep
      ? optionLabel('college_term', termStep, { role, steps: ['student_diploma', qualId] }, termStep)
      : undefined;
    const title = termLabel ? `${qualLabel} · ${termLabel}` : qualLabel;
    return {
      trackKey: termStep ? `diploma:${qualId}:${termStep}` : `diploma:${qualId}`,
      title: clamp(title, 80),
      subject: clamp(qualLabel, 80),
      semester: parseSemesterNumber(termStep),
      topicSummary: clamp(
        `Shared room for ${title} learners. Discuss coursework and share notes or PDFs.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // ITI student
  if (role === 'student' && steps[0] === 'student_iti') {
    const termStep = steps.find(isTermStep);
    const termLabel = termStep
      ? optionLabel('iti_term', termStep, { role, steps: ['student_iti'] }, termStep)
      : undefined;
    const title = termLabel ? `ITI · ${termLabel}` : 'ITI Study Room';
    return {
      trackKey: termStep ? `iti:${termStep}` : 'iti:general',
      title: clamp(title, 80),
      subject: 'ITI',
      semester: parseSemesterNumber(termStep),
      topicSummary: clamp(
        `Shared room for ${title} learners. Discuss trade concepts and share study PDFs.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // Competitive exams (either role=exam_aspirant or role=student with student_exam)
  if (role === 'exam_aspirant' || (role === 'student' && steps[0] === 'student_exam')) {
    const familyId = (role === 'exam_aspirant' ? steps[0] : steps[1]) || 'exam_family_other';
    const rawLabel = optionLabel('exam_family', familyId, { role: 'exam_aspirant', steps: [] }, 'General Exams');
    const familyLabel = rawLabel === "Other / I'm not sure" ? 'General Exam Prep' : rawLabel;
    const title = familyId === 'exam_family_other' ? 'General Exam Prep' : `${familyLabel} Room`;
    return {
      trackKey: `exam:${familyId}`,
      title: clamp(title, 80),
      subject: clamp(familyLabel, 80),
      semester: null,
      topicSummary: clamp(
        `Shared study room for ${familyLabel} aspirants. Share practice questions, strategies, and PDFs.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // Working professional
  if (role === 'working_professional') {
    const domainId = steps[0] || 'work_other';
    const rawLabel = optionLabel('work_domain', domainId, { role, steps: [] }, 'Professionals');
    const domainLabel = rawLabel === "Other / I'm not sure" ? 'General' : rawLabel;
    const title = domainId === 'work_other' ? 'Working Professionals' : `${domainLabel} Professionals`;
    return {
      trackKey: `work:${domainId}`,
      title: clamp(title, 80),
      subject: clamp(domainLabel, 80),
      semester: null,
      topicSummary: clamp(
        `Shared room for ${domainLabel.toLowerCase()} professionals learning and sharing resources.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // Educator
  if (role === 'educator') {
    const settingId = steps[0] || 'educator_other';
    const rawLabel = optionLabel('educator_setting', settingId, { role, steps: [] }, 'Educators');
    const settingLabel = rawLabel === "Other / I'm not sure" ? 'General' : rawLabel;
    const title = settingId === 'educator_other' ? 'Educators Room' : `${settingLabel} Educators`;
    return {
      trackKey: `educator:${settingId}`,
      title: clamp(title, 80),
      subject: clamp(settingLabel, 80),
      semester: null,
      topicSummary: clamp(
        `Shared room for ${settingLabel.toLowerCase()} educators exchanging lesson plans and study guides.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // Independent reader
  if (role === 'independent_reader') {
    const topicId = steps[0] || 'topic_other';
    const rawLabel = optionLabel('independent_topic', topicId, { role, steps: [] }, 'General');
    const topicLabel = rawLabel === "Other / I'm not sure" ? 'General' : rawLabel;
    const title = topicId === 'topic_other' ? 'Independent Readers' : `${topicLabel} Readers`;
    return {
      trackKey: `reader:${topicId}`,
      title: clamp(title, 80),
      subject: clamp(topicLabel, 80),
      semester: null,
      topicSummary: clamp(
        `Shared reading room for ${topicLabel.toLowerCase()} books, passages, and notes.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  // Book club
  if (role === 'book_club') {
    const genreId = steps[0] || 'club_genre_other';
    const rawLabel = optionLabel('book_club_genre', genreId, { role, steps: [] }, 'General');
    const genreLabel = rawLabel === "Other / I'm not sure" ? 'General' : rawLabel;
    const title = genreId === 'club_genre_other' ? 'General Book Club' : `${genreLabel} Book Club`;
    return {
      trackKey: `club:${genreId}`,
      title: clamp(title, 80),
      subject: clamp(genreLabel, 80),
      semester: null,
      topicSummary: clamp(
        `Shared book club for ${genreLabel.toLowerCase()} readers. Mark spoilers clearly.`,
        240,
      ),
      audience: 'adult_room',
      eligibleForAdultRooms: true,
      label: fullLabel,
    };
  }

  return {
    trackKey: 'general:study_lounge',
    title: 'General Study Lounge',
    subject: 'General',
    semester: null,
    topicSummary: 'General study room for verified adult PustakFlow learners.',
    audience: 'adult_room',
    eligibleForAdultRooms: true,
    label: fullLabel,
  };
}

/**
 * Generates a neutral, pseudonymous alias from the user ID without exposing real name or email.
 */
export function derivePseudonymousAlias(userId: string): string {
  let hash = 2166136261;
  for (let i = 0; i < userId.length; i++) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(5, '0').slice(0, 5);
  return `Reader-${code}`;
}

/**
 * Generates the complete fixed catalog of adult rooms directly from the learning-paths taxonomy.
 * Ensures every adult track category maps to exactly one pre-defined room.
 */
export function buildFixedAdultRoomCatalog(): FixedRoomSpec[] {
  const byKey = new Map<string, FixedRoomSpec>();
  const add = (path: LearningPath) => {
    const spec = resolveAssignedRoomSpec(path);
    if (spec.audience === 'adult_room' && !byKey.has(spec.trackKey)) {
      byKey.set(spec.trackKey, spec);
    }
  };

  // UG degrees + all valid terms (including general degree fallback)
  for (const deg of getNodeOptions('college_degree_ug', {
    role: 'student',
    steps: ['student_college', 'college_ug'],
  })) {
    add({ role: 'student', steps: ['student_college', 'college_ug', deg.id] });
    if (deg.id === 'ug_other') continue;
    const branches = getNodeOptions('college_branch', {
      role: 'student',
      steps: ['student_college', 'college_ug', deg.id],
    });
    const branchId = branches[0]?.id ?? 'branch_general';
    const terms = getNodeOptions('college_term', {
      role: 'student',
      steps: ['student_college', 'college_ug', deg.id, branchId],
    });
    for (const term of terms) {
      if (term.id.startsWith('term_semester_') || term.id.startsWith('term_year_')) {
        add({ role: 'student', steps: ['student_college', 'college_ug', deg.id, branchId, term.id] });
      }
    }
  }

  // PG degrees + all valid terms
  for (const deg of getNodeOptions('college_degree_pg', {
    role: 'student',
    steps: ['student_college', 'college_pg'],
  })) {
    add({ role: 'student', steps: ['student_college', 'college_pg', deg.id] });
    if (deg.id === 'pg_other') continue;
    const branches = getNodeOptions('college_branch', {
      role: 'student',
      steps: ['student_college', 'college_pg', deg.id],
    });
    const branchId = branches[0]?.id ?? 'branch_general';
    const terms = getNodeOptions('college_term', {
      role: 'student',
      steps: ['student_college', 'college_pg', deg.id, branchId],
    });
    for (const term of terms) {
      if (term.id.startsWith('term_semester_') || term.id.startsWith('term_year_')) {
        add({ role: 'student', steps: ['student_college', 'college_pg', deg.id, branchId, term.id] });
      }
    }
  }

  // Diploma + ITI + Research + Integrated
  add({ role: 'student', steps: ['student_college', 'college_research'] });
  for (const qual of getNodeOptions('diploma_qualification', {
    role: 'student',
    steps: ['student_diploma'],
  })) {
    add({ role: 'student', steps: ['student_diploma', qual.id] });
    if (qual.id === 'diploma_other') continue;
    const fields = getNodeOptions('diploma_field', {
      role: 'student',
      steps: ['student_diploma', qual.id],
    });
    const fieldId = fields[0]?.id ?? 'field_other';
    for (const term of getNodeOptions('college_term', {
      role: 'student',
      steps: ['student_diploma', qual.id, fieldId],
    })) {
      if (term.id.startsWith('term_semester_') || term.id.startsWith('term_year_')) {
        add({ role: 'student', steps: ['student_diploma', qual.id, fieldId, term.id] });
      }
    }
  }
  for (const term of getNodeOptions('iti_term', {
    role: 'student',
    steps: ['student_iti'],
  })) {
    add({ role: 'student', steps: ['student_iti', 'iti_other', term.id] });
  }
  for (const prog of getNodeOptions('integrated_programme', {
    role: 'student',
    steps: ['student_college', 'college_integrated'],
  })) {
    add({ role: 'student', steps: ['student_college', 'college_integrated', prog.id] });
  }

  // Exam families
  for (const fam of getNodeOptions('exam_family', { role: 'exam_aspirant', steps: [] })) {
    add({ role: 'exam_aspirant', steps: [fam.id] });
  }

  // Working professionals
  for (const dom of getNodeOptions('work_domain', { role: 'working_professional', steps: [] })) {
    add({ role: 'working_professional', steps: [dom.id] });
  }

  // Educators
  for (const setting of getNodeOptions('educator_setting', { role: 'educator', steps: [] })) {
    add({ role: 'educator', steps: [setting.id] });
  }

  // Independent readers
  for (const topic of getNodeOptions('independent_topic', { role: 'independent_reader', steps: [] })) {
    add({ role: 'independent_reader', steps: [topic.id] });
  }

  // Book clubs
  for (const genre of getNodeOptions('book_club_genre', { role: 'book_club', steps: [] })) {
    add({ role: 'book_club', steps: [genre.id] });
  }

  // General fallback
  add({ role: 'student', steps: ['student_other'] });

  return [...byKey.values()].sort((a, b) => a.title.localeCompare(b.title));
}
