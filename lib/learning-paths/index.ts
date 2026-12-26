import {
  CATALOG_REVIEWED,
  CATALOG_SOURCES,
  CATALOG_VERSION,
  NODES,
  ROLE_OPTIONS,
  SHORTCUTS,
} from './catalog';
import { BOARD_RECORDS, catalogCoverage } from './coverage';

export {
  CATALOG_REVIEWED,
  CATALOG_SOURCES,
  CATALOG_VERSION,
  NODES,
  ROLE_OPTIONS,
  SHORTCUTS,
  getNodeOptions,
} from './catalog';
export {
  LEGACY_ID_MAP,
  addPath,
  backtrackPath,
  canonicalizePath,
  catalogVersion,
  chooseOption,
  describePath,
  filterOptions,
  getNode,
  isCompletePath,
  migratePath,
  pathFlags,
  pathsEqual,
  removePath,
  replaceStep,
  resolvePath,
  searchShortcuts,
  setRole,
  subjectLookup,
  truncateToStep,
  updatePath,
} from './path';
export {
  BOARD_RECORDS,
  COVERAGE_SOURCES,
  STATES,
  UNION_TERRITORIES,
  catalogCoverage,
} from './coverage';
export type { BoardRecord, BoardRecordStatus, CoverageReport } from './coverage';
export type {
  CatalogNode,
  CatalogOption,
  CatalogSource,
  LearningPath,
  OptionGroup,
  ResolvedPath,
  ResolvedStep,
  Shortcut,
  ShortcutMatch,
} from './types';

export const CATALOG = {
  version: CATALOG_VERSION,
  reviewedAt: CATALOG_REVIEWED,
  roles: ROLE_OPTIONS,
  nodes: NODES,
  shortcuts: SHORTCUTS,
  sources: CATALOG_SOURCES,
  boardRecords: BOARD_RECORDS,
  coverage: catalogCoverage(),
};
