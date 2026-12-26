export type LearningPath = {
  role: string;
  steps: string[];
};

export type OptionGroup =
  | 'general'
  | 'science'
  | 'commerce'
  | 'humanities'
  | 'vocational'
  | 'languages';

export type CatalogOption = {
  id: string;
  label: string;
  aliases?: string[];
  note?: string;
  group?: OptionGroup;
  /** Younger or guardian-related paths stay gated until a separate approval flow exists. */
  gated?: boolean;
  /** Family-guided paths are self-descriptions only and never grant access. */
  familyGuided?: boolean;
};

export type CatalogNode = {
  id: string;
  label: string;
  help?: string;
  options: CatalogOption[];
};

export type CatalogSource = {
  label: string;
  url: string;
  lastReviewed: string;
};

export type Shortcut = {
  tokens: string[];
  path: LearningPath;
};

export type ShortcutMatch = {
  path: LearningPath;
  label: string;
  score: number;
};

export type ResolvedStep = {
  nodeId: string;
  option: CatalogOption;
};

export type ResolvedPath = {
  steps: ResolvedStep[];
  nextNode: string | null;
  valid: boolean;
};
