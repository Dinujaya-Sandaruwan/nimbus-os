/** Telling footnote links from other links, and reading a footnote's words. */
import { attrLocal, collapseSpace } from '../../shared/epub/markup';

const NOTE_MARKER = /^[[(]?(\d{1,4}|[*†‡§]+|[a-z]|[ivxlc]{1,5})[\])]?[.:]?$/i;
const NOTE_TYPES = /\b(footnote|endnote|rearnote|note)\b/;
const NOTE_ROLES = /\bdoc-(footnote|endnote|noteref)\b/;

function typeOf(element: Element): string {
  return attrLocal(element, 'type') ?? element.getAttribute('epub:type') ?? '';
}

export function isNoteLink(link: Element): boolean {
  if (typeOf(link).includes('noteref')) return true;
  if (NOTE_ROLES.test(link.getAttribute('role') ?? '')) return true;
  if (!link.getAttribute('data-nb-frag')) return false;
  const text = collapseSpace(link.textContent);
  if (!NOTE_MARKER.test(text)) return false;
  return text.length <= 8;
}

export function isNoteTarget(target: Element): boolean {
  for (let at: Element | null = target; at && at.localName !== 'body'; at = at.parentElement) {
    if (NOTE_TYPES.test(typeOf(at)) || NOTE_ROLES.test(at.getAttribute('role') ?? '')) return true;
  }
  return false;
}

/** The paragraphs of a footnote as plain text, which is all that leaves the frame. */
export function noteParagraphs(target: Element): string[] {
  const empty = !collapseSpace(target.textContent);
  const typed = target.closest('aside, li, [role~="doc-footnote"], [role~="doc-endnote"]');
  const block = typed ?? (empty ? target.parentElement : target.closest('p, div, td, dd')) ?? target;
  const paragraphs = [...block.querySelectorAll('p')].map((p) => collapseSpace(p.textContent));
  const useful = paragraphs.filter(Boolean);
  if (useful.length > 0) return useful;
  const text = collapseSpace(block.textContent);
  return text ? [text] : [];
}
