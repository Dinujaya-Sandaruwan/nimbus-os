import { syntaxTree } from '@codemirror/language';
import { StateEffect, type EditorState, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';

import { openUrl } from '@/system/open';

import { parseInline, parseRef, safeHref, type NoteRef } from '../../shared/markdown/inline';

import { editorEnv, type EditorEnv } from './env';
import { isSpanRevealed } from './reveal';

export type LinkHit = (
  { kind: 'note'; ref: NoteRef } | { kind: 'url'; href: string } | { kind: 'tag'; tag: string }
) & { from: number; to: number };

/** The link at a position in the text, as the reader would follow it. */
export function linkAt(state: EditorState, pos: number): LinkHit | null {
  const { doc } = state;
  let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1);
  for (; node; node = node.parent) {
    const { from, to } = node;
    switch (node.name) {
      case 'WikiLink':
        return { kind: 'note', ref: parseRef(doc.sliceString(from + 2, to - 2)), from, to };
      case 'Link': {
        const parsed = parseInline(doc.sliceString(from, to))[0];
        if (parsed?.type === 'notelink') return { kind: 'note', ref: parsed.ref, from, to };
        if (parsed?.type !== 'link') return null;
        const href = safeHref(parsed.href);
        return href ? { kind: 'url', href, from, to } : null;
      }
      case 'URL': {
        const href = safeHref(doc.sliceString(from, to));
        return href ? { kind: 'url', href, from, to } : null;
      }
      case 'Tag':
        return { kind: 'tag', tag: doc.sliceString(from + 1, to).replace(/\/+$/, ''), from, to };
      default:
    }
  }
  return null;
}

const setPendingLink = StateEffect.define<{ from: number; to: number } | null>();
const PENDING = Decoration.mark({ class: 'cm-vPending', attributes: { 'aria-busy': 'true' } });

/**
 * The link being followed, marked by a decoration because CM rewrites any class
 * it finds changed in its own content. Kept on the view, not the state, so a
 * tab's saved state can't come back with a link stuck pulsing.
 */
const pendingLink = ViewPlugin.fromClass(
  class {
    marks: DecorationSet = Decoration.none;
    update(update: ViewUpdate) {
      this.marks = this.marks.map(update.changes);
      for (const transaction of update.transactions) {
        for (const effect of transaction.effects) {
          if (effect.is(setPendingLink)) {
            this.marks = effect.value
              ? Decoration.set(PENDING.range(effect.value.from, effect.value.to))
              : Decoration.none;
          }
        }
      }
    }
  },
  { decorations: (plugin) => plugin.marks },
);

const LINK_SELECTOR =
  '.cm-vLink, .cm-vWiki, .cm-vTag, [data-note-target], [data-href], [data-tag], [data-open-rel]';

export function linkElement(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(LINK_SELECTOR) : null;
}

/** Links drawn inside a widget say where they go; there's no text under them to read. */
export const isWidgetLink = (element: HTMLElement) =>
  ['noteTarget', 'href', 'tag', 'openRel'].some((key) => key in element.dataset);

function openHref(href: string, newTab: boolean) {
  if (!newTab && /^https?:/i.test(href)) openUrl(href);
  else window.open(href, '_blank', 'noreferrer');
}

type Result = Promise<void> | undefined;

function followElement(env: EditorEnv, element: HTMLElement, newTab: boolean): Result {
  const { noteTarget, noteHeading, noteBlock, href, tag, openRel } = element.dataset;
  if (noteTarget !== undefined) {
    return env.nav.follow(noteTarget, env.rel, {
      newTab,
      heading: noteHeading,
      block: noteBlock,
    });
  }
  if (openRel !== undefined) return env.nav.open(openRel, { newTab });
  if (tag !== undefined) env.nav.search(`tag:${tag}`);
  else if (href !== undefined) openHref(href, newTab);
  return undefined;
}

function followHit(env: EditorEnv, hit: LinkHit, newTab: boolean): Result {
  if (hit.kind === 'note') {
    return env.nav.follow(hit.ref.target, env.rel, {
      newTab,
      heading: hit.ref.heading ?? undefined,
      block: hit.ref.block ?? undefined,
    });
  }
  if (hit.kind === 'url') openHref(hit.href, newTab);
  else env.nav.search(`tag:${hit.tag}`);
  return undefined;
}

type Armed = { element: HTMLElement; hit: null } | { element: HTMLElement | null; hit: LinkHit };

/**
 * Follows links as Obsidian does: a plain click when the line isn't being
 * edited, Cmd or Ctrl-click whenever, Source mode included. Claimed on mousedown
 * so the caret doesn't land in the link and unpack it first; followed on click,
 * and only once however often it's clicked.
 */
export function linkClicks(): Extension {
  let armed: Armed | null = null;
  let following = false;

  const arm = (event: MouseEvent, view: EditorView): Armed | null => {
    const element = linkElement(event.target);
    if (element && isWidgetLink(element)) return { element, hit: null };
    const modified = event.metaKey || event.ctrlKey;
    if (!element && !modified) return null;
    const pos = element
      ? view.posAtDOM(element)
      : view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos === null || (!modified && isSpanRevealed(view.state, pos, pos))) return null;
    const hit = linkAt(view.state, pos);
    return hit && { element, hit };
  };

  const sameLink = (event: MouseEvent, view: EditorView, was: Armed) => {
    if (!was.hit || was.element) return linkElement(event.target) === was.element;
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    return pos !== null && pos >= was.hit.from && pos <= was.hit.to;
  };

  const handlers = EditorView.domEventHandlers({
    mousedown(event, view) {
      armed = event.button === 0 ? arm(event, view) : null;
      if (!armed) return false;
      event.preventDefault();
      return true;
    },
    click(event, view) {
      const was = armed;
      armed = null;
      if (!was || !sameLink(event, view, was)) return false;
      event.preventDefault();
      const env = view.state.facet(editorEnv).current;
      if (!env || following) return true;
      const newTab = event.metaKey || event.ctrlKey;

      const { hit } = was;
      const work = hit ? followHit(env, hit, newTab) : followElement(env, was.element, newTab);
      if (!work) return true;
      following = true;
      if (hit) view.dispatch({ effects: setPendingLink.of({ from: hit.from, to: hit.to }) });
      // Widget DOM is ours alone, so the class can go straight on it.
      else was.element.classList.add('cm-vPending');
      void work
        .catch(() => undefined)
        .finally(() => {
          following = false;
          if (hit) view.dispatch({ effects: setPendingLink.of(null) });
          else was.element.classList.remove('cm-vPending');
        });
      return true;
    },
  });
  return [pendingLink, handlers];
}
