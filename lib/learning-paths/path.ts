import {
  CATALOG_VERSION,
  NODES,
  ROLE_OPTIONS,
  SHORTCUTS,
  getNodeOptions,
} from './catalog';
import type {
  CatalogNode,
  CatalogOption,
  LearningPath,
  ResolvedPath,
  ResolvedStep,
  ShortcutMatch,
} from './types';

const OTHER_LABEL = "Other / I'm not sure";

function findOption(options: CatalogOption[], id: string): CatalogOption | undefined {
  return options.find((option) => option.id === id);
}

function roleOption(role: string): CatalogOption | undefined {
  return findOption(ROLE_OPTIONS, role);
}

function nextNodeFor(role: string, steps: string[]): string | null {
  if (!roleOption(role)) return null;

  if (role === 'student') {
    const setting = steps[0];
    if (!setting) return 'student_setting';
    if (setting === 'student_other') return null;
    if (setting === 'student_school') {
      const board = steps[1];
      if (!board) return 'school_board';
      if (board === 'board_state') {
        if (!steps[2]) return 'school_state';
        if (!steps[3]) return 'school_class';
        if (!steps[4]) return 'school_subject';
        return null;
      }
      if (board === 'board_specialist') {
        if (!steps[2]) return 'school_specialist';
        if (!steps[3]) return 'school_class';
        if (!steps[4]) return 'school_subject';
        return null;
      }
      if (board === 'board_nios') {
        if (!steps[2]) return 'school_stage_nios';
        if (!steps[3]) return 'school_subject';
        return null;
      }
      if (board === 'board_international') {
        if (!steps[2]) return 'school_programme_international';
        if (!steps[3]) return 'school_subject';
        return null;
      }
      if (!steps[2]) return 'school_class';
      if (!steps[3]) return 'school_subject';
      return null;
    }
    if (setting === 'student_college') {
      const level = steps[1];
      if (!level) return 'college_level';
      if (level === 'college_other') return null;
      if (level === 'college_ug') {
        if (!steps[2]) return 'college_degree_ug';
        if (!steps[3]) return 'college_branch';
        if (!steps[4]) return 'college_term';
        return null;
      }
      if (level === 'college_pg') {
        if (!steps[2]) return 'college_degree_pg';
        if (!steps[3]) return 'college_branch';
        if (!steps[4]) return 'college_term';
        return null;
      }
      if (level === 'college_diploma') {
        if (!steps[2]) return 'diploma_qualification';
        if (!steps[3]) return 'diploma_field';
        if (!steps[4]) return 'college_term';
        return null;
      }
      if (level === 'college_integrated') {
        if (!steps[2]) return 'integrated_programme';
        if (!steps[3]) return 'integrated_term';
        return null;
      }
      if (level === 'college_research') {
        if (!steps[2]) return 'research_field';
        if (!steps[3]) return 'research_area';
        if (!steps[4]) return 'research_stage';
        return null;
      }
      return null;
    }
    if (setting === 'student_diploma') {
      if (!steps[1]) return 'diploma_qualification';
      if (!steps[2]) return 'diploma_field';
      if (!steps[3]) return 'college_term';
      return null;
    }
    if (setting === 'student_iti') {
      if (!steps[1]) return 'iti_trade';
      if (!steps[2]) return 'iti_term';
      return null;
    }
    if (setting === 'student_exam') {
      if (!steps[1]) return 'exam_family';
      if (!steps[2]) return 'exam_name';
      if (!steps[3]) return 'exam_paper';
      if (!steps[4]) return 'exam_year';
      return null;
    }
    return null;
  }

  if (role === 'working_professional') {
    if (!steps[0]) return 'work_domain';
    if (!steps[1]) return 'work_role';
    if (!steps[2]) return 'work_goal';
    if (!steps[3]) return 'work_level';
    return null;
  }

  if (role === 'exam_aspirant') {
    if (!steps[0]) return 'exam_family';
    if (!steps[1]) return 'exam_name';
    if (!steps[2]) return 'exam_paper';
    if (!steps[3]) return 'exam_year';
    return null;
  }

  if (role === 'educator') {
    if (!steps[0]) return 'educator_setting';
    if (!steps[1]) return 'educator_subject';
    if (!steps[2]) return 'educator_interest';
    return null;
  }

  if (role === 'independent_reader') {
    if (!steps[0]) return 'independent_topic';
    if (!steps[1]) return 'independent_goal';
    if (!steps[2]) return 'independent_language';
    return null;
  }

  if (role === 'book_club') {
    if (!steps[0]) return 'book_club_genre';
    if (!steps[1]) return 'book_club_focus';
    if (!steps[2]) return 'book_club_spoiler';
    return null;
  }

  if (role === 'parent_guardian') {
    if (!steps[0]) return 'parent_support';
    if (!steps[1]) return 'parent_stage';
    if (!steps[2]) return 'parent_goal';
    return null;
  }

  return null;
}

export function getNode(nodeId: string, path: LearningPath): CatalogNode | undefined {
  const node = NODES[nodeId];
  if (!node) return undefined;
  return { ...node, options: getNodeOptions(nodeId, path) };
}

export function resolvePath(path: LearningPath): ResolvedPath {
  const steps: ResolvedStep[] = [];
  if (!roleOption(path.role)) {
    return { steps, nextNode: null, valid: false };
  }

  let nodeId = nextNodeFor(path.role, []);
  let valid = true;
  const chosen: string[] = [];

  for (const stepId of path.steps) {
    if (!nodeId) {
      valid = false;
      break;
    }
    const options = getNodeOptions(nodeId, { role: path.role, steps: chosen });
    const option = findOption(options, stepId);
    if (!option) {
      valid = false;
      break;
    }
    steps.push({ nodeId, option });
    chosen.push(stepId);
    nodeId = nextNodeFor(path.role, chosen);
  }

  return { steps, nextNode: valid ? nodeId : null, valid };
}

export function canonicalizePath(path: LearningPath): LearningPath {
  if (!roleOption(path.role)) return { role: '', steps: [] };
  const resolved = resolvePath(path);
  return { role: path.role, steps: resolved.steps.map((step) => step.option.id) };
}

export const LEGACY_ID_MAP: Record<string, string> = {
  school_student: 'student',
  professional: 'working_professional',
  teacher: 'educator',
  reader: 'independent_reader',
  bookclub: 'book_club',
  guardian: 'parent_guardian',
  cbse: 'board_cbse',
  icse: 'board_cisce',
  isc: 'board_cisce',
  cisce: 'board_cisce',
  nios: 'board_nios',
  state_board: 'board_state',
  karnataka: 'state_karnataka',
  btech: 'ug_be_btech',
  be_btech: 'ug_be_btech',
  cse: 'branch_cse',
  sem1: 'term_semester_1',
  sem2: 'term_semester_2',
  sem3: 'term_semester_3',
  sem4: 'term_semester_4',
  sem5: 'term_semester_5',
  sem6: 'term_semester_6',
  sem7: 'term_semester_7',
  sem8: 'term_semester_8',
};

export function migratePath(path: LearningPath): LearningPath {
  const role = LEGACY_ID_MAP[path.role] ?? path.role;
  const steps = path.steps.map((step) => LEGACY_ID_MAP[step] ?? step);
  return canonicalizePath({ role, steps });
}

export function subjectLookup(path: LearningPath): CatalogOption[] {
  const resolved = resolvePath(path);
  const subjectNodes = new Set(['school_subject', 'college_branch', 'exam_paper']);
  if (resolved.nextNode && subjectNodes.has(resolved.nextNode)) {
    return getNodeOptions(resolved.nextNode, path);
  }
  const subjectIndex = resolved.steps.findIndex((step) => subjectNodes.has(step.nodeId));
  if (subjectIndex < 0) return [];
  const subjectStep = resolved.steps[subjectIndex];
  const prefix: LearningPath = {
    role: path.role,
    steps: resolved.steps.slice(0, subjectIndex).map((step) => step.option.id),
  };
  return getNodeOptions(subjectStep.nodeId, prefix);
}

export function pathFlags(path: LearningPath): { gated: boolean; familyGuided: boolean } {
  const role = roleOption(path.role);
  const resolved = resolvePath(path);
  const options = [role, ...resolved.steps.map((step) => step.option)].filter(
    (option): option is CatalogOption => Boolean(option),
  );
  return {
    gated: options.some((option) => option.gated === true),
    familyGuided: options.some((option) => option.familyGuided === true),
  };
}

export function isCompletePath(path: LearningPath): boolean {
  if (!path.role) return false;
  const resolved = resolvePath(path);
  return resolved.valid && resolved.nextNode === null;
}

export function describePath(path: LearningPath): string {
  if (!path.role) return '';
  const role = roleOption(path.role);
  if (!role) return OTHER_LABEL;
  const labels = [role.label];
  const resolved = resolvePath(path);
  for (const step of resolved.steps) labels.push(step.option.label);
  if (!resolved.valid) labels.push(OTHER_LABEL);
  return labels.join(' · ');
}

export function chooseOption(path: LearningPath, optionId: string): LearningPath {
  const base = canonicalizePath(path);
  if (!base.role) {
    return roleOption(optionId) ? { role: optionId, steps: [] } : base;
  }
  const nextNode = resolvePath(base).nextNode;
  if (!nextNode) return base;
  const options = getNodeOptions(nextNode, base);
  if (!findOption(options, optionId)) return base;
  return { role: base.role, steps: [...base.steps, optionId] };
}

export function setRole(path: LearningPath, roleId: string): LearningPath {
  if (!roleOption(roleId)) return canonicalizePath(path);
  return { role: roleId, steps: [] };
}

export function backtrackPath(path: LearningPath): LearningPath {
  if (path.steps.length > 0) {
    return { role: path.role, steps: path.steps.slice(0, -1) };
  }
  return { role: '', steps: [] };
}

export function replaceStep(path: LearningPath, index: number, optionId: string): LearningPath {
  if (index < 0 || index >= path.steps.length) return canonicalizePath(path);
  const candidate: LearningPath = {
    role: path.role,
    steps: [...path.steps.slice(0, index), optionId, ...path.steps.slice(index + 1)],
  };
  return canonicalizePath(candidate);
}

export function truncateToStep(path: LearningPath, count: number): LearningPath {
  return canonicalizePath({ role: path.role, steps: path.steps.slice(0, Math.max(0, count)) });
}

export function pathsEqual(a: LearningPath, b: LearningPath): boolean {
  if (a.role !== b.role || a.steps.length !== b.steps.length) return false;
  return a.steps.every((step, index) => step === b.steps[index]);
}

export function addPath(list: LearningPath[], path: LearningPath): LearningPath[] {
  const next = canonicalizePath(path);
  if (!next.role) return list;
  if (list.some((item) => pathsEqual(item, next))) return list;
  return [...list, next];
}

export function updatePath(list: LearningPath[], index: number, path: LearningPath): LearningPath[] {
  if (index < 0 || index >= list.length) return list;
  const next = canonicalizePath(path);
  if (!next.role) return list;
  if (list.some((item, itemIndex) => itemIndex !== index && pathsEqual(item, next))) return list;
  return list.map((item, itemIndex) => (itemIndex === index ? next : item));
}

export function removePath(list: LearningPath[], index: number): LearningPath[] {
  if (index < 0 || index >= list.length) return list;
  return list.filter((_, itemIndex) => itemIndex !== index);
}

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
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokensOf(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(' ') : [];
}

export function filterOptions(options: CatalogOption[], query: string): CatalogOption[] {
  const queryTokens = tokensOf(query);
  if (queryTokens.length === 0) return options;
  return options.filter((option) => {
    const haystackTokens = tokensOf(
      [option.id, option.label, option.note ?? '', option.group ?? '', ...(option.aliases ?? [])].join(' '),
    );
    return queryTokens.every((token) =>
      haystackTokens.some(
        (candidate) => candidate === token || (token.length >= 2 && candidate.startsWith(token)),
      ),
    );
  });
}

export function searchShortcuts(query: string): ShortcutMatch[] {
  const queryTokens = tokensOf(query);
  if (queryTokens.length === 0) return [];
  const matches: ShortcutMatch[] = [];
  for (const shortcut of SHORTCUTS) {
    const matchesAll = shortcut.tokens.every((token) => queryTokens.includes(token));
    if (!matchesAll) continue;
    const extra = queryTokens.length - shortcut.tokens.length;
    const score = shortcut.tokens.length * 10 - extra;
    matches.push({ path: shortcut.path, label: describePath(shortcut.path), score });
  }
  return matches
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .filter(
      (match, index, all) =>
        all.findIndex((other) => pathsEqual(other.path, match.path)) === index,
    )
    .slice(0, 6);
}

export function catalogVersion(): string {
  return CATALOG_VERSION;
}
