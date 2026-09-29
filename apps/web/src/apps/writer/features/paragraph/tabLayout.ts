import type { Node as PMNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import type { EditorView, NodeView, ViewMutationRecord } from 'prosemirror-view';

import { paragraphPara } from '../../shared/editor/paragraph';
import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { TabLeader } from '../../shared/model/types';

import { nextStop, tabWidth } from './tabStops';

/** CSS pixels per point. */
const PX_PER_PT = 4 / 3;

/** Taken off each tab's width, well under what the eye can see. */
const SLACK_PX = 0.1;

const LEADERS: Record<TabLeader, string> = {
  none: '',
  dot: '.',
  hyphen: '-',
  underscore: '_',
  middleDot: '·',
};

/**
 * A tab's span. Its width is set straight on the DOM after each render, so
 * ProseMirror is told to leave attribute changes on it alone.
 */
class TabView implements NodeView {
  dom: HTMLElement;

  constructor() {
    this.dom = document.createElement('span');
    this.dom.className = 'w-tab';
    this.dom.textContent = '\t';
  }

  ignoreMutation(mutation: ViewMutationRecord) {
    return mutation.type === 'attributes';
  }
}

/** Where on screen the text after a tab reaches on the tab's line, and its decimal point. */
function measureAfter(tab: HTMLElement, next: HTMLElement | undefined, para: HTMLElement) {
  const range = document.createRange();
  range.setStartAfter(tab);
  if (next) range.setEndBefore(next);
  else range.setEnd(para, para.childNodes.length);
  const line = tab.getBoundingClientRect();
  const onLine = (rect: DOMRect) => rect.bottom > line.top + 1 && rect.top < line.bottom - 1;
  const right = Math.max(
    line.left,
    ...Array.from(range.getClientRects())
      .filter(onLine)
      .map((rect) => rect.right),
  );
  let point = right;
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const at = text.data.indexOf('.');
    if (at < 0 || !range.intersectsNode(text)) continue;
    const upTo = document.createRange();
    upTo.setStart(range.startContainer, range.startOffset);
    upTo.setEnd(text, at);
    point = upTo.getBoundingClientRect().right;
    break;
  }
  return { width: right - line.left, before: point - line.left };
}

/** Sets each tab in a paragraph to reach its stop, left to right. */
function layoutParagraph(view: EditorView, node: PMNode, pos: number) {
  const el = view.nodeDOM(pos);
  if (!(el instanceof HTMLElement) || !el.offsetWidth) return;
  const tabs = Array.from(el.querySelectorAll<HTMLElement>('.w-tab'));
  if (!tabs.length) return;
  const { styles, settings } = docAttrs(view.state.doc);
  const para = paragraphPara(styles, node);
  for (const tab of tabs) {
    tab.dataset.laid = '';
    tab.style.width = '0px';
  }
  const box = el.getBoundingClientRect();
  const scale = box.width / el.offsetWidth;
  // Stops are measured from the margin, not from the paragraph's indent.
  const origin = box.left - parseFloat(getComputedStyle(el).marginLeft) * scale;
  const unit = PX_PER_PT * scale;
  tabs.forEach((tab, index) => {
    const x = (tab.getBoundingClientRect().left - origin) / unit;
    const stop = nextStop(x, para, settings.defaultTab);
    const after = measureAfter(tab, tabs[index + 1], el);
    const width = tabWidth(x, stop, { width: after.width / unit, before: after.before / unit });
    // A hair short, so text a right stop sets flush against the margin
    // isn't wrapped by the browser rounding its width up.
    const px = Math.max(0, width * PX_PER_PT - SLACK_PX);
    tab.style.width = `${px}px`;
    const leader = LEADERS[stop.leader];
    if (leader && px > 0) tab.dataset.leader = leader.repeat(Math.ceil(px / 3));
    else delete tab.dataset.leader;
  });
}

function layoutTabs(view: EditorView) {
  if (!view.dom.isConnected) return;
  view.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.content.content.some((child) => child.type === schema.nodes.tab))
      layoutParagraph(view, node, pos);
    return false;
  });
}

/**
 * Lays tabs out at their stops, as Word does: each tab's width is measured
 * after every render, from where it starts to the stop it reaches, with
 * right, centred and decimal stops making room for the text after them.
 */
export function tabLayout(): Plugin {
  return new Plugin({
    props: { nodeViews: { tab: () => new TabView() } },
    view(view) {
      const run = () => layoutTabs(view);
      document.fonts.addEventListener('loadingdone', run);
      run();
      return {
        update: run,
        destroy: () => document.fonts.removeEventListener('loadingdone', run),
      };
    },
  });
}
