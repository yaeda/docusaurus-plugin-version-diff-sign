import { describe, expect, it } from 'vitest';

import { DEFAULT_VERSION_DIFF_MESSAGES } from '../../../src/constants.js';
import { normalizeOptions, toPublicOptions } from '../../../src/options.js';
import {
  formatVersionDiffSummary,
  resolveVersionDiffMessages,
} from '../../../src/runtime/messages.js';

describe('normalizeOptions', () => {
  it('applies documented defaults and resolves paths from the site dir', () => {
    const siteDir = '/repo/site';
    const options = normalizeOptions(siteDir, {});

    expect(options.targets).toEqual({
      sidebar: true,
      toc: true,
      headings: true,
    });
    expect(options.headingLevels).toEqual([1, 2, 3]);
    expect(options.ignoreWhitespace).toBe(true);
    expect(options.i18n).toEqual({
      defaultLocale: 'en',
      messages: DEFAULT_VERSION_DIFF_MESSAGES,
    });
    expect(options.highlight).toEqual({
      enabled: true,
    });
    expect(options.popover).toEqual({
      enabled: true,
    });
    expect(options.sign).toEqual({
      heading: {
        type: 'pill',
        color: undefined,
        componentPath: undefined,
      },
      sidebar: {
        type: 'dot',
        color: undefined,
        componentPath: undefined,
      },
      toc: {
        type: 'dot',
        color: undefined,
        componentPath: undefined,
      },
    });
    expect(options.paths).toEqual({
      routeBasePath: 'docs',
      versionedDocsDir: '/repo/site/versioned_docs',
      versionsFile: '/repo/site/versions.json',
      versionDirPrefix: 'version-',
      cacheFile:
        '/repo/site/.docusaurus/docusaurus-plugin-version-diff-sign.cache.json',
    });
  });

  it('filters invalid heading levels and returns unique sorted values', () => {
    const options = normalizeOptions('/repo/site', {
      headingLevels: [3, 2, 9, 3, 0, 1],
    });

    expect(options.headingLevels).toEqual([1, 2, 3]);
  });

  it('normalizes i18n message overrides, highlight options, and popover options', () => {
    const options = normalizeOptions('/repo/site', {
      i18n: {
        defaultLocale: 'ja',
        messages: {
          ja: {
            added: '追加: {text}',
          },
          'en-US': {
            updatedFallback: 'Updated.',
          },
        },
      },
      highlight: {
        enabled: false,
      },
      popover: {
        enabled: false,
      },
    });

    expect(options.i18n.defaultLocale).toBe('ja');
    expect(options.i18n.messages.ja).toEqual({
      ...DEFAULT_VERSION_DIFF_MESSAGES.ja,
      added: '追加: {text}',
    });
    expect(options.i18n.messages['en-US']).toEqual({
      updatedFallback: 'Updated.',
    });
    expect(options.highlight.enabled).toBe(false);
    expect(options.popover.enabled).toBe(false);
  });
});

describe('toPublicOptions', () => {
  it('omits build-only path configuration', () => {
    const options = normalizeOptions('/repo/site', {
      sign: {
        heading: {
          type: 'dot',
          color: '#ff6600',
          componentPath: './src/custom-heading-renderer.tsx',
        },
      },
    });

    expect(toPublicOptions(options)).toEqual({
      targets: options.targets,
      headingLevels: options.headingLevels,
      i18n: options.i18n,
      highlight: options.highlight,
      popover: options.popover,
      sign: options.sign,
    });
  });
});

describe('resolveVersionDiffMessages', () => {
  it('uses English by default and resolves Japanese locales', () => {
    const options = toPublicOptions(normalizeOptions('/repo/site', {}));

    expect(resolveVersionDiffMessages(options, undefined).newItem).toBe(
      'New item added.',
    );
    expect(resolveVersionDiffMessages(options, 'ja').newItem).toBe(
      '新しく項目が追加されました',
    );
    expect(resolveVersionDiffMessages(options, 'ja-JP').added).toBe(
      '「{text}」が追加されました',
    );
  });

  it('falls back through configured default locale before English', () => {
    const options = toPublicOptions(
      normalizeOptions('/repo/site', {
        i18n: {
          defaultLocale: 'ja',
          messages: {
            fr: {
              removed: 'Supprimé {text}',
            },
          },
        },
      }),
    );

    expect(resolveVersionDiffMessages(options, 'fr').newItem).toBe(
      '新しく項目が追加されました',
    );
    expect(resolveVersionDiffMessages(options, 'fr').removed).toBe(
      'Supprimé {text}',
    );
    expect(resolveVersionDiffMessages(options, 'de').updatedFallback).toBe(
      'この項目が変更されました',
    );
  });
});

describe('formatVersionDiffSummary', () => {
  it('formats fixed messages from summary events', () => {
    const messages = DEFAULT_VERSION_DIFF_MESSAGES.en;

    expect(
      formatVersionDiffSummary(
        'updated',
        {
          state: 'updated',
          events: [
            {
              type: 'added',
              text: 'New text',
            },
            {
              type: 'removed',
              text: 'Old text',
            },
            {
              type: 'changed',
              from: 'Before',
              to: 'After',
            },
          ],
        },
        messages,
      ),
    ).toEqual([
      'Added "New text".',
      'Removed "Old text".',
      'Changed "Before" to "After".',
    ]);
  });
});
