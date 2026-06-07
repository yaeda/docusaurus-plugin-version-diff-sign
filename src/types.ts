import type { ReactNode } from 'react';

export type VisibleDiffState = 'new' | 'updated';
export type DiffState = 'none' | VisibleDiffState;
export type DiffOverrideState = DiffState | 'auto';
export type VersionDiffTarget = 'sidebar' | 'toc' | 'heading';
export type SignType = 'dot' | 'pill';

export interface VersionDiffMessages {
  newItem: string;
  added: string;
  removed: string;
  changed: string;
  headingAdded: string;
  headingRemoved: string;
  updatedFallback: string;
}

export interface I18nOptions {
  defaultLocale: string;
  messages: Record<string, Partial<VersionDiffMessages>>;
}

export interface HighlightOptions {
  enabled: boolean;
}

export interface PopoverOptions {
  enabled: boolean;
}

export interface SignTargetOptions {
  type: SignType;
  color?: string;
  componentPath?: string;
}

export interface SignOptions {
  heading: SignTargetOptions;
  sidebar: SignTargetOptions;
  toc: SignTargetOptions;
}

export interface PluginPathOptions {
  routeBasePath: string;
  cacheFile: string;
}

export interface InternalPathsOptions extends PluginPathOptions {
  versionedDocsDir: string;
  localizedVersionedDocsDir?: string;
  versionsFile: string;
  versionDirPrefix: string;
}

export interface NormalizedPluginOptions {
  targets: {
    sidebar: boolean;
    toc: boolean;
    headings: boolean;
  };
  headingLevels: number[];
  ignoreWhitespace: boolean;
  i18n: I18nOptions;
  highlight: HighlightOptions;
  popover: PopoverOptions;
  sign: SignOptions;
  paths: InternalPathsOptions;
}

export interface PublicPluginOptions {
  targets: NormalizedPluginOptions['targets'];
  headingLevels: number[];
  i18n: I18nOptions;
  highlight: HighlightOptions;
  popover: PopoverOptions;
  sign: SignOptions;
}

export interface PluginUserOptions {
  targets?: Partial<NormalizedPluginOptions['targets']>;
  headingLevels?: number[];
  ignoreWhitespace?: boolean;
  i18n?: {
    defaultLocale?: 'en' | 'ja' | string;
    messages?: Record<string, Partial<VersionDiffMessages> | undefined>;
  };
  highlight?: Partial<HighlightOptions>;
  popover?: Partial<PopoverOptions>;
  sign?: {
    heading?: Partial<Omit<SignTargetOptions, 'type'>> & { type?: SignType };
    sidebar?: Partial<Omit<SignTargetOptions, 'type'>> & { type?: SignType };
    toc?: Partial<Omit<SignTargetOptions, 'type'>> & { type?: SignType };
  };
  paths?: Partial<PluginPathOptions>;
}

export interface VersionDiffFrontMatter {
  versionDiff?: {
    page?: DiffOverrideState;
    headingLevels?: number[];
    headings?: Record<string, DiffOverrideState>;
  };
  id?: string;
  slug?: string;
  title?: string;
  hide_title?: boolean;
  [key: string]: unknown;
}

export interface VersionInfo {
  name: string;
  docsDir: string;
  localizedDocsDir?: string;
  permalinkVersionSegment: string;
}

export interface DocSectionSnapshot {
  id: string;
  title: string;
  level: number;
  content: string;
  blocks?: DocContentBlock[];
}

export interface SourcePosition {
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
}

export interface DocContentBlock {
  index: number;
  text: string;
  normalizedText: string;
  position?: SourcePosition;
}

export interface DocSnapshot {
  sourcePath: string;
  versionName: string;
  relativePath: string;
  unversionedId: string;
  title: string;
  frontMatter: VersionDiffFrontMatter;
  pageContent: string;
  titleContent: string;
  titleBlocks?: DocContentBlock[];
  docPath: string;
  sections: DocSectionSnapshot[];
}

export interface DocHeadingMetadata {
  id: string;
  title: string;
  level: number;
  state: DiffState;
  summary?: DiffSummary;
  highlightTargets?: DiffHighlightTarget[];
}

export type DiffSummaryEvent =
  | {
      type: 'added';
      text: string;
    }
  | {
      type: 'removed';
      text: string;
    }
  | {
      type: 'changed';
      from: string;
      to: string;
    }
  | {
      type: 'headingAdded';
      title: string;
    }
  | {
      type: 'headingRemoved';
      title: string;
    };

export interface DiffSummary {
  state: VisibleDiffState;
  events: DiffSummaryEvent[];
}

export interface DiffHighlightTarget {
  sectionId?: string;
  blockIndex: number;
  normalizedText: string;
  position?: SourcePosition;
}

export interface DocEntryMetadata {
  key: string;
  versionName: string;
  previousVersionName?: string;
  unversionedId: string;
  sourcePath: string;
  permalink: string;
  headingLevels: number[];
  pageState: DiffState;
  titleState: DiffState;
  pageSummary?: DiffSummary;
  titleSummary?: DiffSummary;
  titleHighlightTargets?: DiffHighlightTarget[];
  title: string;
  headings: Record<string, DocHeadingMetadata>;
}

export interface GeneratedMetadata {
  schemaVersion: number;
  generatedAt: string;
  currentVersionName: string;
  previousVersionName?: string;
  docs: Record<string, DocEntryMetadata>;
  docsByPermalink: Record<string, string>;
}

export interface PluginGlobalData {
  metadata: GeneratedMetadata;
  options: PublicPluginOptions;
}

export interface VersionDiffRendererProps {
  state: VisibleDiffState;
  target: VersionDiffTarget;
  type: SignType;
  color?: string;
  docId?: string;
  headingId?: string;
  headingLevel?: number;
  summary?: DiffSummary;
  highlightTargets?: DiffHighlightTarget[];
  highlightEnabled?: boolean;
  popoverEnabled?: boolean;
  className?: string;
}

export interface VersionDiffDocProviderProps {
  doc: DocEntryMetadata | null;
  children: ReactNode;
}

export interface ParsedCacheEntry {
  sourceHash: string;
  snapshot: DocSnapshot;
}

export interface ParsedCacheFile {
  schemaVersion: number;
  logicVersion: number;
  files?: Record<string, ParsedCacheEntry>;
}
