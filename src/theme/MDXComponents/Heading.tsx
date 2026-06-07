import Heading from '@theme/Heading';
import VersionDiffSign from '@version-diff-sign-renderer-heading';
import type { ComponentProps } from 'react';

import {
  getSignTargetOptions,
  isConfiguredHeadingLevel,
  toVisibleState,
  useCurrentDocDiff,
  useVersionDiffPluginData,
} from '../../runtime/pluginData.js';

type HeadingProps = ComponentProps<typeof Heading>;

function toHeadingLevel(as?: HeadingProps['as']): number | null {
  if (!as || !/^h[1-6]$/u.test(as)) {
    return null;
  }

  return Number.parseInt(as.slice(1), 10);
}

export default function MDXHeading(props: HeadingProps) {
  const currentDoc = useCurrentDocDiff();
  const pluginData = useVersionDiffPluginData();
  const headingLevel = toHeadingLevel(props.as);
  const headingSignOptions = getSignTargetOptions(
    pluginData.options,
    'heading',
  );

  if (
    !currentDoc ||
    !pluginData.options.targets.headings ||
    !headingLevel ||
    !isConfiguredHeadingLevel(pluginData.options, headingLevel, currentDoc)
  ) {
    return <Heading {...props} />;
  }

  const headingMetadata = props.id ? currentDoc.headings[props.id] : undefined;
  const headingState =
    headingLevel === 1
      ? (toVisibleState(headingMetadata?.state) ??
        toVisibleState(currentDoc.titleState))
      : toVisibleState(headingMetadata?.state);
  const summary =
    headingLevel === 1 && !headingMetadata?.summary
      ? currentDoc.titleSummary
      : headingMetadata?.summary;
  const highlightTargets =
    headingLevel === 1 && !headingMetadata?.highlightTargets
      ? currentDoc.titleHighlightTargets
      : headingMetadata?.highlightTargets;

  if (!headingState) {
    return <Heading {...props} />;
  }

  return (
    <Heading {...props}>
      <span className="version-diff-sign__content">
        {props.children}
        <VersionDiffSign
          state={headingState}
          target="heading"
          type={headingSignOptions.type}
          color={headingSignOptions.color}
          docId={currentDoc.unversionedId}
          headingId={props.id}
          headingLevel={headingLevel}
          summary={summary}
          highlightTargets={highlightTargets}
          highlightEnabled={pluginData.options.highlight.enabled}
          popoverEnabled={pluginData.options.popover.enabled}
          className="version-diff-sign__inline"
        />
      </span>
    </Heading>
  );
}
