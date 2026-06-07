import type { VersionDiffMessages } from './types.js';

export const PLUGIN_NAME = 'docusaurus-plugin-version-diff-sign';
export const METADATA_SCHEMA_VERSION = 2;
export const PARSE_CACHE_SCHEMA_VERSION = 3;
export const PARSE_CACHE_LOGIC_VERSION = 3;

// Docusaurus currently stores versioned docs under "versioned_docs".
// Keep this in sync with @docusaurus/plugin-content-docs/src/constants.ts.
export const DOCUSAURUS_VERSIONED_DOCS_DIR = 'versioned_docs';

// Docusaurus currently reads version names from "versions.json".
// Keep this in sync with @docusaurus/plugin-content-docs/src/constants.ts.
export const DOCUSAURUS_VERSIONS_FILE = 'versions.json';

// Docusaurus currently prefixes versioned docs directories with "version-".
// Keep this in sync with @docusaurus/plugin-content-docs/src/versions/files.ts.
export const DOCUSAURUS_VERSION_DIR_PREFIX = 'version-';

export const DEFAULT_HEADING_LEVELS = [1, 2, 3] as const;

export const DEFAULT_VERSION_DIFF_MESSAGES: Record<
  'en' | 'ja',
  VersionDiffMessages
> = {
  en: {
    newItem: 'New item added.',
    added: 'Added "{text}".',
    removed: 'Removed "{text}".',
    changed: 'Changed "{from}" to "{to}".',
    headingAdded: 'Added "{title}".',
    headingRemoved: 'Removed "{title}".',
    updatedFallback: 'This item was updated.',
  },
  ja: {
    newItem: '新しく項目が追加されました',
    added: '「{text}」が追加されました',
    removed: '「{text}」が削除されました',
    changed: '「{from}」が「{to}」に変更されました',
    headingAdded: '「{title}」が追加されました',
    headingRemoved: '「{title}」が削除されました',
    updatedFallback: 'この項目が変更されました',
  },
};
