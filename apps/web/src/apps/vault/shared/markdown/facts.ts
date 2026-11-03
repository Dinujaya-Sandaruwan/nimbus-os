/**
 * What a note says about itself and the rest of the vault: its aliases, tags,
 * headings and links. Kept small, as it's held in memory for every note.
 */
import { parseNote, type Block } from './blocks';
import { propertyList } from './frontmatter';
import { parseInline, plainText, type Inline, type NoteRef } from './inline';

export interface NoteLink extends NoteRef {
  embed: boolean;
  /** The source line it's on, or as near as can be told. */
  line: number;
}

export interface NoteHeading {
  level: number;
  text: string;
  line: number;
}

export interface NoteFacts {
  aliases: string[];
  tags: string[];
  links: NoteLink[];
  headings: NoteHeading[];
}

export const NO_FACTS: NoteFacts = { aliases: [], tags: [], links: [], headings: [] };

function walkInline(nodes: Inline[], visit: (node: Inline) => void): void {
  for (const node of nodes) {
    visit(node);
    if ('children' in node) walkInline(node.children, visit);
  }
}

function walkBlocks(
  blocks: Block[],
  visitInline: (nodes: Inline[], line: number) => void,
  visitBlock?: (block: Block) => void,
): void {
  for (const block of blocks) {
    visitBlock?.(block);
    switch (block.type) {
      case 'heading':
      case 'paragraph':
        visitInline(block.children, block.line);
        break;
      case 'list':
        for (const item of block.items) walkBlocks(item.blocks, visitInline, visitBlock);
        break;
      case 'quote':
        walkBlocks(block.blocks, visitInline, visitBlock);
        break;
      case 'callout':
        if (block.title) visitInline(block.title, block.line);
        walkBlocks(block.blocks, visitInline, visitBlock);
        break;
      case 'table':
        for (const cell of block.head) visitInline(cell, block.line);
        block.rows.forEach((row, index) => {
          for (const cell of row) visitInline(cell, block.line + index + 2);
        });
        break;
      default:
        break;
    }
  }
}

/** Finds the line in a multi-line block that actually holds a link. */
function lineOfRaw(lines: string[], from: number, raw: string): number {
  for (let at = from; at < Math.min(lines.length, from + 200); at++) {
    if (lines[at]?.includes(raw)) return at;
  }
  return from;
}

export function extractFacts(source: string): NoteFacts {
  const note = parseNote(source);
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const tags = new Set<string>();
  const aliases: string[] = [];
  const links: NoteLink[] = [];
  const headings: NoteHeading[] = [];

  for (const { key, value } of note.frontmatter?.properties ?? []) {
    const name = key.toLowerCase();
    if (name === 'alias' || name === 'aliases') {
      aliases.push(...propertyList(value));
    } else if (name === 'tag' || name === 'tags') {
      for (const item of propertyList(value)) {
        // "tags: a, b" and "tags: a b" both turn up in the wild.
        for (const tag of item.split(/[\s,]+/)) {
          const clean = tag.replace(/^#/, '');
          if (clean) tags.add(clean);
        }
      }
    } else {
      // A link in a property counts as a link, as it does in Properties.
      for (const item of propertyList(value)) {
        if (!item.includes('[[')) continue;
        for (const node of parseInline(item)) {
          if (node.type === 'wikilink' || node.type === 'embed') {
            links.push({ ...node.ref, embed: false, line: 0 });
          }
        }
      }
    }
  }

  const visit = (nodes: Inline[], line: number) => {
    walkInline(nodes, (node) => {
      if (node.type === 'tag') tags.add(node.tag);
      if (node.type === 'wikilink' || node.type === 'embed') {
        links.push({
          ...node.ref,
          embed: node.type === 'embed',
          line: lineOfRaw(lines, line, node.raw),
        });
      }
      if (node.type === 'notelink') {
        links.push({ ...node.ref, embed: false, line });
      }
    });
  };
  const visitBlock = (block: Block) => {
    if (block.type === 'heading') {
      headings.push({ level: block.level, text: plainText(block.children), line: block.line });
    }
  };
  walkBlocks(note.blocks, visit, visitBlock);
  for (const footnote of note.footnotes) walkBlocks(footnote.blocks, visit);

  return { aliases, tags: [...tags], links, headings };
}
