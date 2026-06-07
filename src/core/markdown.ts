import { readFile } from 'node:fs/promises';
import path from 'node:path';

import GithubSlugger from 'github-slugger';
import matter from 'gray-matter';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

import type {
  DocContentBlock,
  DocSectionSnapshot,
  DocSnapshot,
  SourcePosition,
  VersionDiffFrontMatter,
} from '../types.js';
import { normalizePathname } from './url.js';

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  position?: MdastPosition;
}

interface MdastPoint {
  line?: number;
  column?: number;
  offset?: number;
}

interface MdastPosition {
  start?: MdastPoint;
  end?: MdastPoint;
}

interface RootNode {
  children: MdastNode[];
}

interface HeadingNode extends MdastNode {
  type: 'heading';
  depth: number;
}

function stripMarkdownFormatting(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function renderNodeText(node: MdastNode): string {
  if (!('type' in node)) {
    return '';
  }

  if ('value' in node && typeof node.value === 'string') {
    return node.value;
  }

  if ('children' in node && Array.isArray(node.children)) {
    return node.children.map((child) => renderNodeText(child)).join('');
  }

  return '';
}

function serializeNodes(nodes: MdastNode[]): string {
  return nodes.map((node) => renderNodeText(node)).join('\n');
}

function normalizeBlockText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function toSourcePosition(
  position: MdastPosition | undefined,
): SourcePosition | undefined {
  if (
    typeof position?.start?.line !== 'number' ||
    typeof position.end?.line !== 'number' ||
    typeof position.start.offset !== 'number' ||
    typeof position.end.offset !== 'number'
  ) {
    return undefined;
  }

  return {
    startLine: position.start.line,
    endLine: position.end.line,
    startOffset: position.start.offset,
    endOffset: position.end.offset,
  };
}

function collectContentBlocks(nodes: MdastNode[]): DocContentBlock[] {
  return nodes
    .map((node, index) => {
      const text = stripMarkdownFormatting(renderNodeText(node));

      return {
        index,
        text,
        normalizedText: normalizeBlockText(text),
        position: toSourcePosition(node.position),
      };
    })
    .filter((block) => block.normalizedText.length > 0);
}

function toPosixPath(filePath: string): string {
  return filePath.replace(/\\/gu, '/');
}

function getBaseId(
  relativePath: string,
  frontMatter: VersionDiffFrontMatter,
): string {
  if (typeof frontMatter.id === 'string' && frontMatter.id.length > 0) {
    return frontMatter.id;
  }

  return path.posix.basename(relativePath, path.posix.extname(relativePath));
}

function buildUnversionedId(
  relativePath: string,
  frontMatter: VersionDiffFrontMatter,
): string {
  const normalizedRelativePath = toPosixPath(relativePath);
  const sourceDirName = path.posix.dirname(normalizedRelativePath);
  const baseId = getBaseId(normalizedRelativePath, frontMatter);

  return sourceDirName === '.' ? baseId : `${sourceDirName}/${baseId}`;
}

function buildDefaultSlug(
  relativePath: string,
  frontMatter: VersionDiffFrontMatter,
): string {
  const normalizedRelativePath = toPosixPath(relativePath);
  const sourceDirName = path.posix.dirname(normalizedRelativePath);
  const baseId = getBaseId(normalizedRelativePath, frontMatter);

  const lastSegment =
    path.posix.basename(
      normalizedRelativePath,
      path.posix.extname(normalizedRelativePath),
    ) === 'index' && typeof frontMatter.id !== 'string'
      ? ''
      : baseId;

  return normalizePathname(
    [sourceDirName === '.' ? '' : sourceDirName, lastSegment]
      .filter(Boolean)
      .join('/'),
  );
}

function buildDocPath(
  relativePath: string,
  frontMatter: VersionDiffFrontMatter,
): string {
  const configuredSlug =
    typeof frontMatter.slug === 'string' && frontMatter.slug.length > 0
      ? frontMatter.slug
      : undefined;

  return configuredSlug?.startsWith('/')
    ? configuredSlug
    : configuredSlug
      ? normalizePathname(
          [
            path.posix.dirname(toPosixPath(relativePath)) === '.'
              ? ''
              : path.posix.dirname(toPosixPath(relativePath)),
            configuredSlug,
          ]
            .filter(Boolean)
            .join('/'),
        )
      : buildDefaultSlug(relativePath, frontMatter);
}

function collectSections(root: RootNode): DocSectionSnapshot[] {
  const slugger = new GithubSlugger();
  const sections: DocSectionSnapshot[] = [];
  const children = root.children;

  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];

    if (node.type !== 'heading') {
      continue;
    }

    const heading = node as HeadingNode;
    const title = stripMarkdownFormatting(renderNodeText(heading));
    const id = slugger.slug(title);
    const sectionNodes = [];

    for (
      let nextIndex = index + 1;
      nextIndex < children.length;
      nextIndex += 1
    ) {
      const nextNode = children[nextIndex];

      if (nextNode.type === 'heading') {
        break;
      }

      sectionNodes.push(nextNode);
    }

    sections.push({
      id,
      title,
      level: heading.depth,
      content: serializeNodes(sectionNodes).trim(),
      blocks: collectContentBlocks(sectionNodes),
    });
  }

  return sections;
}

function collectLeadingNodes(root: RootNode): MdastNode[] {
  const leadingNodes: MdastNode[] = [];

  for (const node of root.children) {
    if (node.type === 'heading') {
      break;
    }

    leadingNodes.push(node);
  }

  return leadingNodes;
}

export async function parseDocSnapshot(
  filePath: string,
  version: { name: string; docsDir: string },
): Promise<DocSnapshot> {
  const rawContent = await readFile(filePath, 'utf8');
  const parsed = matter(rawContent);
  const frontMatter = (parsed.data ?? {}) as VersionDiffFrontMatter;
  const relativePath = path.relative(version.docsDir, filePath);
  const tree = unified()
    .use(remarkParse)
    .use(remarkMdx)
    .parse(parsed.content) as RootNode;
  const sections = collectSections(tree);
  const leadingNodes = collectLeadingNodes(tree);
  const unversionedId = buildUnversionedId(relativePath, frontMatter);
  const fallbackTitle = sections.find((section) => section.level === 1)?.title;

  return {
    sourcePath: filePath,
    versionName: version.name,
    relativePath: toPosixPath(relativePath),
    unversionedId,
    title:
      typeof frontMatter.title === 'string' && frontMatter.title.length > 0
        ? frontMatter.title
        : (fallbackTitle ?? unversionedId),
    frontMatter,
    pageContent: parsed.content.trim(),
    titleContent: serializeNodes(leadingNodes).trim(),
    titleBlocks: collectContentBlocks(leadingNodes),
    docPath: buildDocPath(relativePath, frontMatter),
    sections,
  };
}
