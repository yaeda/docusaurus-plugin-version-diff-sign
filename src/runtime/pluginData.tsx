import { usePluginData } from '@docusaurus/useGlobalData';
import clsx from 'clsx';
import { createContext, useCallback, useContext, useRef } from 'react';

import type {
  DiffHighlightTarget,
  DocEntryMetadata,
  PluginGlobalData,
  PublicPluginOptions,
  SignTargetOptions,
  SignType,
  VersionDiffDocProviderProps,
  VersionDiffTarget,
  VisibleDiffState,
} from '../types.js';
export {
  formatVersionDiffSummary,
  resolveVersionDiffMessages,
} from './messages.js';

const PLUGIN_DATA_KEY = 'docusaurus-plugin-version-diff-sign';

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }

  const trimmed = pathname.replace(/\/+$/u, '');

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

interface RuntimeRouteContext {
  baseUrl: string;
  locales: string[];
}

interface SidebarItemRef {
  href?: string;
}

const CurrentDocDiffContext = createContext<DocEntryMetadata | null>(null);
const highlightClassName = 'version-diff-sign__highlighted';

function stripBaseUrl(pathname: string, baseUrl: string): string {
  const normalizedPath = normalizePathname(pathname);
  const normalizedBaseUrl = normalizePathname(baseUrl);

  if (
    normalizedBaseUrl !== '/' &&
    normalizedPath.startsWith(normalizedBaseUrl)
  ) {
    const stripped = normalizedPath.slice(normalizedBaseUrl.length);
    return normalizePathname(stripped);
  }

  return normalizedPath;
}

function stripLocalePrefix(pathname: string, locales: string[]): string {
  const segments = normalizePathname(pathname).split('/').filter(Boolean);

  if (segments.length > 0 && locales.includes(segments[0])) {
    return normalizePathname(segments.slice(1).join('/'));
  }

  return normalizePathname(pathname);
}

export function VersionDiffDocProvider({
  doc,
  children,
}: VersionDiffDocProviderProps) {
  return (
    <CurrentDocDiffContext.Provider value={doc}>
      {children}
    </CurrentDocDiffContext.Provider>
  );
}

export function useCurrentDocDiff(): DocEntryMetadata | null {
  return useContext(CurrentDocDiffContext);
}

export function useVersionDiffPluginData(): PluginGlobalData {
  return usePluginData(PLUGIN_DATA_KEY) as PluginGlobalData;
}

export function resolveDocByPermalink(
  pluginData: PluginGlobalData,
  permalink: string,
  { baseUrl, locales }: RuntimeRouteContext,
): DocEntryMetadata | null {
  const withoutBaseUrl = stripBaseUrl(permalink, baseUrl);
  const normalizedPermalink = stripLocalePrefix(withoutBaseUrl, locales);
  const key = pluginData.metadata.docsByPermalink[normalizedPermalink];

  return key ? (pluginData.metadata.docs[key] ?? null) : null;
}

export function resolveSidebarItemDoc(
  pluginData: PluginGlobalData,
  item: SidebarItemRef,
  { baseUrl, locales }: RuntimeRouteContext,
): DocEntryMetadata | null {
  if (typeof item?.href !== 'string') {
    return null;
  }

  return resolveDocByPermalink(pluginData, item.href, { baseUrl, locales });
}

export function toVisibleState(
  state: string | null | undefined,
): VisibleDiffState | null {
  return state === 'new' || state === 'updated' ? state : null;
}

export function getVersionDiffClassName(
  target: VersionDiffTarget,
  state: VisibleDiffState,
  type: SignType,
  extraClassName?: string,
): string {
  return clsx(
    'version-diff-sign',
    target === 'heading'
      ? 'in-heading'
      : target === 'sidebar'
        ? 'in-sidebar'
        : 'in-toc',
    type === 'dot' ? 'is-dot' : 'is-pill',
    state === 'new' ? 'is-new' : 'is-updated',
    extraClassName,
  );
}

export function getSignTargetOptions(
  options: PublicPluginOptions,
  target: VersionDiffTarget,
): SignTargetOptions {
  return options.sign[target];
}

export function isConfiguredHeadingLevel(
  options: PublicPluginOptions,
  level: number,
  doc?: DocEntryMetadata | null,
): boolean {
  return (doc?.headingLevels ?? options.headingLevels).includes(level);
}

function normalizeDomText(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/gu, ' ').trim();
}

function compactText(text: string): string {
  return text.replace(/\s+/gu, '');
}

function toHeadingLevel(tagName: string): number | null {
  return /^H[1-6]$/u.test(tagName)
    ? Number.parseInt(tagName.slice(1), 10)
    : null;
}

function isSectionBoundary(element: Element, currentLevel: number): boolean {
  const level = toHeadingLevel(element.tagName);
  return typeof level === 'number' && level <= currentLevel;
}

function collectSectionCandidates(
  trigger: HTMLElement,
  headingId: string | undefined,
  headingLevel: number | undefined,
): Element[] {
  const heading =
    (headingId ? document.getElementById(headingId) : null) ??
    trigger.closest('h1,h2,h3,h4,h5,h6');
  const level = headingLevel ?? (heading ? toHeadingLevel(heading.tagName) : 1);

  if (!heading || typeof level !== 'number') {
    return [];
  }

  const candidates: Element[] = [];
  let current =
    heading.nextElementSibling ??
    (!headingId && heading.parentElement?.tagName === 'HEADER'
      ? heading.parentElement.nextElementSibling
      : null);

  while (current) {
    if (isSectionBoundary(current, level)) {
      break;
    }

    candidates.push(current);
    current = current.nextElementSibling;
  }

  return candidates;
}

function findHighlightElement(
  candidates: Element[],
  target: DiffHighlightTarget,
): Element | undefined {
  return candidates.find((candidate) => {
    const candidateText = normalizeDomText(candidate.textContent);
    const compactCandidateText = compactText(candidateText);
    const compactTargetText = compactText(target.normalizedText);

    return (
      candidateText === target.normalizedText ||
      candidateText.includes(target.normalizedText) ||
      compactCandidateText === compactTargetText ||
      compactCandidateText.includes(compactTargetText)
    );
  });
}

export function useVersionDiffHighlight({
  enabled,
  headingId,
  headingLevel,
  targets,
}: {
  enabled: boolean;
  headingId?: string;
  headingLevel?: number;
  targets?: DiffHighlightTarget[];
}) {
  const activeElementsRef = useRef<Element[]>([]);

  const deactivate = useCallback(() => {
    activeElementsRef.current.forEach((element) => {
      element.classList.remove(highlightClassName);
    });
    activeElementsRef.current = [];
  }, []);

  const activate = useCallback(
    (trigger: HTMLElement | null) => {
      deactivate();

      if (
        !enabled ||
        !trigger ||
        typeof document === 'undefined' ||
        !targets?.length
      ) {
        return;
      }

      const candidates = collectSectionCandidates(
        trigger,
        headingId,
        headingLevel,
      );
      const elements = targets
        .map((target) => findHighlightElement(candidates, target))
        .filter((element): element is Element => Boolean(element));

      elements.forEach((element) => {
        element.classList.add(highlightClassName);
      });
      activeElementsRef.current = elements;
    },
    [deactivate, enabled, headingId, headingLevel, targets],
  );

  return { activate, deactivate };
}
