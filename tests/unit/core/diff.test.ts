import { describe, expect, it } from 'vitest';

import { buildDiffMetadata } from '../../../src/core/diff.js';
import type {
  DocContentBlock,
  DocSectionSnapshot,
  DocSnapshot,
  VersionDiffFrontMatter,
} from '../../../src/types.js';

interface CreateDocInput {
  versionName?: string;
  unversionedId: string;
  title?: string;
  titleContent?: string;
  frontMatter?: VersionDiffFrontMatter;
  sections?: DocSectionSnapshot[];
  docPath?: string;
}

interface BuildMetadataInput {
  currentDocs: DocSnapshot[];
  previousDocs: DocSnapshot[];
  headingLevels?: number[];
  ignoreWhitespace?: boolean;
  routeBasePath?: string;
}

function createDoc({
  versionName = '2.0.0',
  unversionedId,
  title = 'Doc title',
  titleContent = '',
  frontMatter = {},
  sections = [],
  docPath,
}: CreateDocInput): DocSnapshot {
  return {
    sourcePath: `/virtual/${versionName}/${unversionedId}.mdx`,
    versionName,
    relativePath: `${unversionedId}.mdx`,
    unversionedId,
    title,
    frontMatter,
    pageContent: '',
    titleContent,
    docPath: docPath ?? `/${unversionedId}`,
    sections,
  };
}

function buildMetadata({
  currentDocs,
  previousDocs,
  headingLevels = [1, 2, 3],
  ignoreWhitespace = true,
  routeBasePath = 'docs',
}: BuildMetadataInput) {
  return buildDiffMetadata({
    currentVersion: {
      name: '2.0.0',
      docsDir: '/virtual/version-2.0.0',
      permalinkVersionSegment: '',
    },
    previousVersion: {
      name: '1.0.0',
      docsDir: '/virtual/version-1.0.0',
      permalinkVersionSegment: '1.0.0',
    },
    currentDocs,
    previousDocs,
    options: {
      headingLevels,
      ignoreWhitespace,
      paths: {
        routeBasePath,
      },
    },
    generatedAt: '2026-04-20T00:00:00.000Z',
  });
}

function createBlock(index: number, text: string): DocContentBlock {
  return {
    index,
    text,
    normalizedText: text.replace(/\s+/gu, ' ').trim(),
    position: {
      startLine: index + 1,
      endLine: index + 1,
      startOffset: index * 10,
      endOffset: index * 10 + text.length,
    },
  };
}

describe('buildDiffMetadata', () => {
  it('marks only changed child headings and keeps parent headings unchanged', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/start',
        titleContent: 'Intro text',
        sections: [
          {
            id: 'page-title',
            title: 'Page Title',
            level: 1,
            content: 'Intro text',
          },
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Old text' },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/start',
        titleContent: 'Intro text',
        sections: [
          {
            id: 'page-title',
            title: 'Page Title',
            level: 1,
            content: 'Intro text',
          },
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Changed text' },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const entry = metadata.docs['2.0.0:guide/start'];

    expect(entry.titleState).toBe('none');
    expect(entry.pageState).toBe('updated');
    expect(entry.headings.a.state).toBe('none');
    expect(entry.headings['a-1'].state).toBe('updated');
    expect(metadata.docsByPermalink['/docs/guide/start']).toBe(
      '2.0.0:guide/start',
    );
  });

  it('stores summary events and highlight targets for changed heading blocks', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/start',
        sections: [
          {
            id: 'a-1',
            title: 'A-1',
            level: 3,
            content: 'Old text\nRemoved text',
            blocks: [
              createBlock(0, 'Old text'),
              createBlock(1, 'Removed text'),
            ],
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/start',
        sections: [
          {
            id: 'a-1',
            title: 'A-1',
            level: 3,
            content: 'Changed text\nAdded text',
            blocks: [
              createBlock(0, 'Changed text'),
              createBlock(1, 'Added text'),
            ],
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const heading = metadata.docs['2.0.0:guide/start'].headings['a-1'];

    expect(heading.summary).toMatchObject({
      state: 'updated',
      events: [
        {
          type: 'changed',
          from: 'Old text',
          to: 'Changed text',
        },
        {
          type: 'changed',
          from: 'Removed text',
          to: 'Added text',
        },
      ],
    });
    expect(heading.highlightTargets).toEqual([
      expect.objectContaining({
        sectionId: 'a-1',
        blockIndex: 0,
        normalizedText: 'Changed text',
      }),
      expect.objectContaining({
        sectionId: 'a-1',
        blockIndex: 1,
        normalizedText: 'Added text',
      }),
    ]);
  });

  it('limits summary examples', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/many',
        sections: [
          {
            id: 'many',
            title: 'Many',
            level: 2,
            content: ['One', 'Two', 'Three', 'Four'].join('\n'),
            blocks: [
              createBlock(0, 'One'),
              createBlock(1, 'Two'),
              createBlock(2, 'Three'),
              createBlock(3, 'Four'),
            ],
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/many',
        sections: [
          {
            id: 'many',
            title: 'Many',
            level: 2,
            content: [
              'One changed',
              'Two changed',
              'Three changed',
              'Four changed',
            ].join('\n'),
            blocks: [
              createBlock(0, 'One changed'),
              createBlock(1, 'Two changed'),
              createBlock(2, 'Three changed'),
              createBlock(3, 'Four changed'),
            ],
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const summary = metadata.docs['2.0.0:guide/many'].headings.many.summary;

    expect(summary?.events).toHaveLength(3);
  });

  it('stores added and removed events while highlighting only current blocks', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/add-remove',
        sections: [
          {
            id: 'details',
            title: 'Details',
            level: 2,
            content: 'Stable text\nRemoved text',
            blocks: [
              createBlock(0, 'Stable text'),
              createBlock(1, 'Removed text'),
            ],
          },
          {
            id: 'add-only',
            title: 'Add Only',
            level: 2,
            content: 'Stable text',
            blocks: [createBlock(0, 'Stable text')],
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/add-remove',
        sections: [
          {
            id: 'details',
            title: 'Details',
            level: 2,
            content: 'Stable text\nAdded text',
            blocks: [createBlock(0, 'Stable text')],
          },
          {
            id: 'add-only',
            title: 'Add Only',
            level: 2,
            content: 'Stable text\nAdded text',
            blocks: [
              createBlock(0, 'Stable text'),
              createBlock(1, 'Added text'),
            ],
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const entry = metadata.docs['2.0.0:guide/add-remove'];

    expect(entry.headings.details.summary?.events).toEqual([
      {
        type: 'removed',
        text: 'Removed text',
      },
    ]);
    expect(entry.headings.details.highlightTargets).toEqual([]);
    expect(entry.headings['add-only'].summary?.events).toEqual([
      {
        type: 'added',
        text: 'Added text',
      },
    ]);
    expect(entry.headings['add-only'].highlightTargets).toEqual([
      expect.objectContaining({
        blockIndex: 1,
        normalizedText: 'Added text',
      }),
    ]);
  });

  it('marks a page as new only when the page itself is missing previously', () => {
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/new-page',
        sections: [
          {
            id: 'page-title',
            title: 'Page Title',
            level: 1,
            content: 'Intro text',
          },
        ],
      }),
    ];

    const metadata = buildMetadata({
      currentDocs,
      previousDocs: [],
    });
    const entry = metadata.docs['2.0.0:guide/new-page'];

    expect(entry.pageState).toBe('new');
    expect(entry.titleState).toBe('new');
    expect(entry.headingLevels).toEqual([1, 2, 3]);
  });

  it('marks pages updated when a tracked heading was removed', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/removed-heading',
        sections: [
          {
            id: 'kept',
            title: 'Kept',
            level: 2,
            content: 'Stable text',
          },
          {
            id: 'removed',
            title: 'Removed',
            level: 2,
            content: 'Removed text',
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/removed-heading',
        sections: [
          {
            id: 'kept',
            title: 'Kept',
            level: 2,
            content: 'Stable text',
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const entry = metadata.docs['2.0.0:guide/removed-heading'];

    expect(entry.pageState).toBe('updated');
    expect(entry.pageSummary).toMatchObject({
      events: [
        {
          type: 'headingRemoved',
          title: 'Removed',
        },
      ],
    });
  });

  it('uses title content for pages without an h1 and ignores whitespace-only changes by default', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/override',
        title: 'Override Example',
        titleContent: 'Request intro',
        sections: [
          {
            id: 'request-connection-interval-change',
            title: 'Request Connection Interval Change',
            level: 2,
            content: 'Same text',
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/override',
        title: 'Override Example',
        titleContent: 'Request\n\nintro',
        sections: [
          {
            id: 'request-connection-interval-change',
            title: 'Request Connection Interval Change',
            level: 2,
            content: 'Same text',
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const entry = metadata.docs['2.0.0:guide/override'];

    expect(entry.titleState).toBe('none');
    expect(entry.pageState).toBe('none');
  });

  it('applies page and heading overrides from frontmatter', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/override',
        title: 'Override Example',
        titleContent: 'Request intro',
        sections: [
          {
            id: 'request-connection-interval-change',
            title: 'Request Connection Interval Change',
            level: 2,
            content: 'Same text',
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/override',
        title: 'Override Example',
        titleContent: 'Request intro changed',
        frontMatter: {
          versionDiff: {
            page: 'none',
            headings: {
              'request-connection-interval-change': 'updated',
            },
          },
        },
        sections: [
          {
            id: 'request-connection-interval-change',
            title: 'Request Connection Interval Change',
            level: 2,
            content: 'Same text',
          },
        ],
      }),
    ];

    const metadata = buildMetadata({ currentDocs, previousDocs });
    const entry = metadata.docs['2.0.0:guide/override'];

    expect(entry.titleState).toBe('none');
    expect(entry.pageState).toBe('none');
    expect(entry.headings['request-connection-interval-change'].state).toBe(
      'updated',
    );
  });

  it('uses page frontmatter heading levels when tracking heading states', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/frontmatter-levels',
        sections: [
          {
            id: 'page-title',
            title: 'Page Title',
            level: 1,
            content: 'Intro text',
          },
          {
            id: 'stable-section',
            title: 'Stable Section',
            level: 2,
            content: 'Stable text',
          },
          {
            id: 'changed-detail',
            title: 'Changed Detail',
            level: 3,
            content: 'Old text',
          },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/frontmatter-levels',
        frontMatter: {
          versionDiff: {
            headingLevels: [2, 9, 2],
          },
        },
        sections: [
          {
            id: 'page-title',
            title: 'Page Title',
            level: 1,
            content: 'Intro text',
          },
          {
            id: 'stable-section',
            title: 'Stable Section',
            level: 2,
            content: 'Stable text',
          },
          {
            id: 'changed-detail',
            title: 'Changed Detail',
            level: 3,
            content: 'Changed text',
          },
        ],
      }),
    ];

    const metadata = buildMetadata({
      currentDocs,
      previousDocs,
    });
    const entry = metadata.docs['2.0.0:guide/frontmatter-levels'];

    expect(entry.headingLevels).toEqual([2]);
    expect(entry.headings).toEqual({
      'stable-section': {
        id: 'stable-section',
        title: 'Stable Section',
        level: 2,
        state: 'none',
      },
    });
    expect(entry.pageState).toBe('none');
  });

  it('disables heading tracking when page frontmatter heading levels is empty', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/no-heading-levels',
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Old text' },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/no-heading-levels',
        frontMatter: {
          versionDiff: {
            headingLevels: [],
          },
        },
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Changed text' },
        ],
      }),
    ];

    const metadata = buildMetadata({
      currentDocs,
      previousDocs,
    });
    const entry = metadata.docs['2.0.0:guide/no-heading-levels'];

    expect(entry.headingLevels).toEqual([]);
    expect(entry.headings).toEqual({});
    expect(entry.pageState).toBe('none');
  });

  it('disables heading tracking when page frontmatter heading levels has no valid values', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/invalid-heading-levels',
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Old text' },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/invalid-heading-levels',
        frontMatter: {
          versionDiff: {
            headingLevels: [9],
          },
        },
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Changed text' },
        ],
      }),
    ];

    const metadata = buildMetadata({
      currentDocs,
      previousDocs,
    });
    const entry = metadata.docs['2.0.0:guide/invalid-heading-levels'];

    expect(entry.headingLevels).toEqual([]);
    expect(entry.headings).toEqual({});
    expect(entry.pageState).toBe('none');
  });

  it('filters heading states by configured heading levels', () => {
    const previousDocs = [
      createDoc({
        versionName: '1.0.0',
        unversionedId: 'guide/start',
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Old text' },
        ],
      }),
    ];
    const currentDocs = [
      createDoc({
        unversionedId: 'guide/start',
        sections: [
          { id: 'a', title: 'A', level: 2, content: 'Stable text' },
          { id: 'a-1', title: 'A-1', level: 3, content: 'Changed text' },
        ],
      }),
    ];

    const metadata = buildMetadata({
      currentDocs,
      previousDocs,
      headingLevels: [2],
    });
    const entry = metadata.docs['2.0.0:guide/start'];

    expect(entry.headings).toEqual({
      a: {
        id: 'a',
        title: 'A',
        level: 2,
        state: 'none',
      },
    });
    expect(entry.pageState).toBe('none');
  });
});
