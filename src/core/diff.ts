import { METADATA_SCHEMA_VERSION } from '../constants.js';
import type {
  DiffHighlightTarget,
  DiffOverrideState,
  DiffState,
  DiffSummary,
  DiffSummaryEvent,
  DocContentBlock,
  DocHeadingMetadata,
  DocSnapshot,
  GeneratedMetadata,
  PluginPathOptions,
  VersionInfo,
  VisibleDiffState,
} from '../types.js';
import { joinUrlSegments } from './url.js';

type DiffBuildOptions = {
  headingLevels: number[];
  ignoreWhitespace: boolean;
  paths: Pick<PluginPathOptions, 'routeBasePath'>;
};

const MAX_SUMMARY_EVENTS = 3;
const MAX_SUMMARY_TEXT_LENGTH = 100;

function isHeadingLevel(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 6
  );
}

function normalizeHeadingLevels(levels: number[]): number[] {
  return [...new Set(levels)].sort((left, right) => left - right);
}

function getDocHeadingLevels(
  current: DocSnapshot,
  defaultHeadingLevels: number[],
): number[] {
  const configuredHeadingLevels =
    current.frontMatter.versionDiff?.headingLevels;

  if (!Array.isArray(configuredHeadingLevels)) {
    return defaultHeadingLevels;
  }

  const frontMatterHeadingLevels =
    configuredHeadingLevels.filter(isHeadingLevel);
  return normalizeHeadingLevels(frontMatterHeadingLevels);
}

function toVisibleState(
  value: DiffState | DiffOverrideState | undefined,
): VisibleDiffState | null {
  return value === 'new' || value === 'updated' ? value : null;
}

function applyOverride(
  autoState: DiffState,
  override: DiffOverrideState | undefined,
): DiffState {
  if (!override || override === 'auto') {
    return autoState;
  }

  return override;
}

function normalizeComparableContent(
  content: string | undefined,
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
): string {
  const value = typeof content === 'string' ? content : '';

  if (options.ignoreWhitespace) {
    return value.replace(/\s+/gu, '');
  }

  return value.trim();
}

function normalizeComparableBlockText(
  block: Pick<DocContentBlock, 'normalizedText'>,
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
): string {
  return options.ignoreWhitespace
    ? block.normalizedText.replace(/\s+/gu, '')
    : block.normalizedText.trim();
}

function truncateSummaryText(text: string): string {
  const trimmed = text.replace(/\s+/gu, ' ').trim();

  if (trimmed.length <= MAX_SUMMARY_TEXT_LENGTH) {
    return trimmed;
  }

  return `${trimmed.slice(0, MAX_SUMMARY_TEXT_LENGTH - 1)}…`;
}

function isSameContent(
  currentContent: string | undefined,
  previousContent: string | undefined,
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
): boolean {
  return (
    normalizeComparableContent(currentContent, options) ===
    normalizeComparableContent(previousContent, options)
  );
}

function derivePageState(
  titleState: DiffState,
  headingStates: DocHeadingMetadata[],
  previous: DocSnapshot | undefined,
  deletedHeadingCount: number,
): DiffState {
  if (!previous) {
    return 'new';
  }

  if (toVisibleState(titleState)) {
    return 'updated';
  }

  const hasVisibleHeadingState = headingStates.some((heading) =>
    toVisibleState(heading.state),
  );

  return hasVisibleHeadingState || deletedHeadingCount > 0 ? 'updated' : 'none';
}

function createSummary(
  state: VisibleDiffState,
  events: DiffSummaryEvent[],
): DiffSummary {
  return {
    state,
    events: events.slice(0, MAX_SUMMARY_EVENTS),
  };
}

function createNewSummary(): DiffSummary {
  return createSummary('new', []);
}

function toHighlightTarget(
  block: DocContentBlock,
  sectionId?: string,
): DiffHighlightTarget {
  return {
    sectionId,
    blockIndex: block.index,
    normalizedText: block.normalizedText,
    position: block.position,
  };
}

function collectLcsPairs(
  currentBlocks: DocContentBlock[],
  previousBlocks: DocContentBlock[],
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
): Array<[number, number]> {
  const table: number[][] = Array.from(
    { length: previousBlocks.length + 1 },
    () => Array.from({ length: currentBlocks.length + 1 }, () => 0),
  );

  for (
    let previousIndex = previousBlocks.length - 1;
    previousIndex >= 0;
    previousIndex -= 1
  ) {
    for (
      let currentIndex = currentBlocks.length - 1;
      currentIndex >= 0;
      currentIndex -= 1
    ) {
      if (
        normalizeComparableBlockText(previousBlocks[previousIndex], options) ===
        normalizeComparableBlockText(currentBlocks[currentIndex], options)
      ) {
        table[previousIndex][currentIndex] =
          table[previousIndex + 1][currentIndex + 1] + 1;
      } else {
        table[previousIndex][currentIndex] = Math.max(
          table[previousIndex + 1][currentIndex],
          table[previousIndex][currentIndex + 1],
        );
      }
    }
  }

  const pairs: Array<[number, number]> = [];
  let previousIndex = 0;
  let currentIndex = 0;

  while (
    previousIndex < previousBlocks.length &&
    currentIndex < currentBlocks.length
  ) {
    if (
      normalizeComparableBlockText(previousBlocks[previousIndex], options) ===
      normalizeComparableBlockText(currentBlocks[currentIndex], options)
    ) {
      pairs.push([previousIndex, currentIndex]);
      previousIndex += 1;
      currentIndex += 1;
    } else if (
      table[previousIndex + 1][currentIndex] >=
      table[previousIndex][currentIndex + 1]
    ) {
      previousIndex += 1;
    } else {
      currentIndex += 1;
    }
  }

  return pairs;
}

function addSummaryEvent(
  events: DiffSummaryEvent[],
  event: DiffSummaryEvent,
): void {
  if (events.length < MAX_SUMMARY_EVENTS) {
    events.push(event);
  }
}

function buildBlockDiffSummary(
  currentBlocks: DocContentBlock[] | undefined,
  previousBlocks: DocContentBlock[] | undefined,
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
  sectionId?: string,
): {
  summary: DiffSummary | undefined;
  highlightTargets: DiffHighlightTarget[];
} {
  const current = currentBlocks ?? [];
  const previous = previousBlocks ?? [];

  if (current.length === 0 && previous.length === 0) {
    return { summary: undefined, highlightTargets: [] };
  }

  const pairs = collectLcsPairs(current, previous, options);
  const boundaries = [
    ...pairs,
    [previous.length, current.length] as [number, number],
  ];
  const events: DiffSummaryEvent[] = [];
  const highlightTargets: DiffHighlightTarget[] = [];
  let hasChanges = false;
  let previousCursor = 0;
  let currentCursor = 0;

  for (const [previousMatchIndex, currentMatchIndex] of boundaries) {
    const removed = previous.slice(previousCursor, previousMatchIndex);
    const added = current.slice(currentCursor, currentMatchIndex);
    const changedCount = Math.min(removed.length, added.length);

    for (let index = 0; index < changedCount; index += 1) {
      const previousBlock = removed[index];
      const currentBlock = added[index];

      hasChanges = true;
      addSummaryEvent(events, {
        type: 'changed',
        from: truncateSummaryText(previousBlock.text),
        to: truncateSummaryText(currentBlock.text),
      });
      highlightTargets.push(toHighlightTarget(currentBlock, sectionId));
    }

    removed.slice(changedCount).forEach((block) => {
      hasChanges = true;
      addSummaryEvent(events, {
        type: 'removed',
        text: truncateSummaryText(block.text),
      });
    });

    added.slice(changedCount).forEach((block) => {
      hasChanges = true;
      addSummaryEvent(events, {
        type: 'added',
        text: truncateSummaryText(block.text),
      });
      highlightTargets.push(toHighlightTarget(block, sectionId));
    });

    previousCursor = previousMatchIndex + 1;
    currentCursor = currentMatchIndex + 1;
  }

  return {
    summary: hasChanges ? createSummary('updated', events) : undefined,
    highlightTargets,
  };
}

function createHeadingEventSummary(
  type: 'headingAdded' | 'headingRemoved',
  title: string,
): DiffSummary {
  return createSummary('updated', [
    {
      type,
      title,
    },
  ]);
}

function mergeUpdatedSummaries(
  summaries: Array<DiffSummary | undefined>,
): DiffSummary | undefined {
  const events: DiffSummaryEvent[] = [];

  summaries.forEach((summary) => {
    if (!summary || summary.state !== 'updated') {
      return;
    }

    summary.events.forEach((event) => addSummaryEvent(events, event));
  });

  return events.length > 0 ? createSummary('updated', events) : undefined;
}

function deriveTitleState(
  current: DocSnapshot,
  previous: DocSnapshot | undefined,
  options: Pick<DiffBuildOptions, 'ignoreWhitespace'>,
): DiffState {
  const currentTitleSection = current.sections.find(
    (section) => section.level === 1,
  );

  if (currentTitleSection) {
    const previousTitleSection = previous?.sections.find(
      (section) => section.level === 1 && section.id === currentTitleSection.id,
    );

    if (!previousTitleSection) {
      return 'new';
    }

    return isSameContent(
      currentTitleSection.content,
      previousTitleSection.content,
      options,
    )
      ? 'none'
      : 'updated';
  }

  if (!previous) {
    return 'new';
  }

  return isSameContent(current.titleContent, previous.titleContent, options)
    ? 'none'
    : 'updated';
}

function buildPermalink(
  docPath: string,
  version: VersionInfo,
  routeBasePath: string,
): string {
  const versionPath = version.permalinkVersionSegment
    ? joinUrlSegments(routeBasePath, version.permalinkVersionSegment)
    : joinUrlSegments(routeBasePath);

  return joinUrlSegments(versionPath, docPath);
}

function compareDoc(
  current: DocSnapshot,
  previous: DocSnapshot | undefined,
  currentVersion: VersionInfo,
  previousVersionName: string | undefined,
  routeBasePath: string,
  options: DiffBuildOptions,
) {
  const previousHeadings = new Map(
    (previous?.sections ?? []).map((section) => [section.id, section]),
  );
  const headingLevels = getDocHeadingLevels(current, options.headingLevels);

  const trackedHeadings = current.sections.filter((section) =>
    headingLevels.includes(section.level),
  );
  const currentTitleSection = current.sections.find(
    (section) => section.level === 1,
  );

  const headings: Record<string, DocHeadingMetadata> = Object.fromEntries(
    trackedHeadings.map((section) => {
      const previousSection = previousHeadings.get(section.id);
      const autoState = previousSection
        ? isSameContent(section.content, previousSection.content, options)
          ? 'none'
          : 'updated'
        : 'new';
      const overridden = applyOverride(
        autoState,
        current.frontMatter.versionDiff?.headings?.[section.id],
      );
      const { summary, highlightTargets } =
        previousSection && autoState === 'updated'
          ? buildBlockDiffSummary(
              section.blocks,
              previousSection.blocks,
              options,
              section.id,
            )
          : {
              summary: autoState === 'new' ? createNewSummary() : undefined,
              highlightTargets: [],
            };
      const metadata: DocHeadingMetadata = {
        id: section.id,
        title: section.title,
        level: section.level,
        state: overridden,
      };

      if (overridden === 'new') {
        metadata.summary = createNewSummary();
      } else if (overridden === 'updated' && summary) {
        metadata.summary = summary;
      }

      if (overridden === 'updated' && autoState === 'updated') {
        metadata.highlightTargets = highlightTargets;
      }

      return [section.id, metadata];
    }),
  );

  const titleAutoState = deriveTitleState(current, previous, options);
  const titleDiff =
    previous && titleAutoState === 'updated'
      ? buildBlockDiffSummary(
          currentTitleSection?.blocks ?? current.titleBlocks,
          previous.sections.find(
            (section) =>
              section.level === 1 && section.id === currentTitleSection?.id,
          )?.blocks ?? previous.titleBlocks,
          options,
        )
      : {
          summary: titleAutoState === 'new' ? createNewSummary() : undefined,
          highlightTargets: [],
        };
  const deletedTrackedHeadings = (previous?.sections ?? []).filter(
    (section) =>
      headingLevels.includes(section.level) &&
      !current.sections.some(
        (currentSection) => currentSection.id === section.id,
      ),
  );
  const deletedHeadingSummaries = deletedTrackedHeadings.map((section) =>
    createHeadingEventSummary('headingRemoved', section.title),
  );
  const addedHeadingSummaries = Object.values(headings)
    .filter((heading) => heading.state === 'new')
    .map((heading) => createHeadingEventSummary('headingAdded', heading.title));
  const pageAutoState = derivePageState(
    titleAutoState,
    Object.values(headings),
    previous,
    deletedTrackedHeadings.length,
  );
  const pageState = applyOverride(
    pageAutoState,
    current.frontMatter.versionDiff?.page,
  );
  const titleState = applyOverride(
    titleAutoState,
    current.frontMatter.versionDiff?.page,
  );
  const pageSummary =
    toVisibleState(pageState) && pageState === 'updated'
      ? mergeUpdatedSummaries([
          titleDiff.summary,
          ...Object.values(headings)
            .filter((heading) => heading.id !== currentTitleSection?.id)
            .map((heading) => heading.summary),
          ...addedHeadingSummaries,
          ...deletedHeadingSummaries,
        ])
      : pageState === 'new'
        ? createNewSummary()
        : undefined;

  return {
    key: `${current.versionName}:${current.unversionedId}`,
    versionName: current.versionName,
    previousVersionName,
    unversionedId: current.unversionedId,
    sourcePath: current.sourcePath,
    permalink: buildPermalink(current.docPath, currentVersion, routeBasePath),
    headingLevels,
    pageState,
    titleState,
    pageSummary,
    titleSummary: toVisibleState(titleState)
      ? titleState === 'new'
        ? createNewSummary()
        : titleDiff.summary
      : undefined,
    titleHighlightTargets:
      titleState === 'updated' ? titleDiff.highlightTargets : undefined,
    title: current.title,
    headings,
  };
}

export function buildDiffMetadata({
  currentVersion,
  previousVersion,
  currentDocs,
  previousDocs,
  options,
  generatedAt = new Date().toISOString(),
}: {
  currentVersion: VersionInfo;
  previousVersion?: VersionInfo;
  currentDocs: DocSnapshot[];
  previousDocs: DocSnapshot[];
  options: DiffBuildOptions;
  generatedAt?: string;
}): GeneratedMetadata {
  const docs: GeneratedMetadata['docs'] = {};
  const docsByPermalink: GeneratedMetadata['docsByPermalink'] = {};
  const previousById = new Map(
    previousDocs.map((doc) => [doc.unversionedId, doc]),
  );

  currentDocs.forEach((doc) => {
    const entry = compareDoc(
      doc,
      previousById.get(doc.unversionedId),
      currentVersion,
      previousVersion?.name,
      options.paths.routeBasePath,
      options,
    );
    docs[entry.key] = entry;
    docsByPermalink[entry.permalink] = entry.key;
  });

  return {
    schemaVersion: METADATA_SCHEMA_VERSION,
    generatedAt,
    currentVersionName: currentVersion.name,
    previousVersionName: previousVersion?.name,
    docs,
    docsByPermalink,
  };
}
