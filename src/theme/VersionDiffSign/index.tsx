import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import type { CSSProperties } from 'react';
import { useId, useRef } from 'react';

import {
  formatVersionDiffSummary,
  getVersionDiffClassName,
  resolveVersionDiffMessages,
  useVersionDiffHighlight,
  useVersionDiffPluginData,
} from '../../runtime/pluginData.js';
import type { VersionDiffRendererProps } from '../../types.js';

function getLabel(state: VersionDiffRendererProps['state']): string {
  if (state === 'new') {
    return 'NEW';
  }

  if (state === 'updated') {
    return 'UPDATED';
  }

  return '';
}

export default function VersionDiffSign({
  state,
  target,
  type,
  color,
  headingId,
  headingLevel,
  summary,
  highlightTargets,
  highlightEnabled,
  popoverEnabled,
  className,
}: VersionDiffRendererProps) {
  const pluginData = useVersionDiffPluginData();
  const { i18n } = useDocusaurusContext();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();
  const resolvedPopoverEnabled =
    target === 'heading' &&
    (popoverEnabled ?? pluginData.options.popover.enabled);
  const resolvedHighlightEnabled =
    target === 'heading' &&
    (highlightEnabled ?? pluginData.options.highlight.enabled);
  const messages = resolveVersionDiffMessages(
    pluginData.options,
    i18n.currentLocale,
  );
  const summaryLines = resolvedPopoverEnabled
    ? formatVersionDiffSummary(state, summary, messages)
    : [];
  const { activate, deactivate } = useVersionDiffHighlight({
    enabled: resolvedHighlightEnabled,
    headingId,
    headingLevel,
    targets: highlightTargets,
  });
  const signClassName = getVersionDiffClassName(target, state, type, className);
  const style = color
    ? ({ '--version-diff-sign-color': color } as CSSProperties)
    : undefined;
  const ariaLabel = summaryLines[0] ?? getLabel(state);
  const isInteractive = resolvedPopoverEnabled || resolvedHighlightEnabled;

  const handleActivate = () => {
    activate(triggerRef.current);
  };

  const content =
    type === 'dot' ? null : (
      <span className="version-diff-sign__label">{getLabel(state)}</span>
    );

  if (target !== 'heading' || !isInteractive) {
    return (
      <span className={signClassName} style={style} aria-label={ariaLabel}>
        {content}
      </span>
    );
  }

  return (
    <span
      className="version-diff-sign__popover-root"
      onMouseEnter={handleActivate}
      onMouseLeave={deactivate}
    >
      <span
        ref={triggerRef}
        className={signClassName}
        style={style}
        tabIndex={0}
        aria-label={ariaLabel}
        aria-describedby={resolvedPopoverEnabled ? popoverId : undefined}
        onFocus={handleActivate}
        onBlur={deactivate}
      >
        {content}
      </span>
      {resolvedPopoverEnabled ? (
        <span
          id={popoverId}
          role="tooltip"
          className="version-diff-sign__popover"
        >
          {summaryLines.map((line, index) => (
            <span
              key={`${index}:${line}`}
              className="version-diff-sign__popover-line"
            >
              {line}
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}
