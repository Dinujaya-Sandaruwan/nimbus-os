import { safeHref, type Inline, type NoteRef } from '../../shared/markdown/inline';

import type { EditorEnv } from './env';
import { mathElement } from './mathWidget';

function refLabel(ref: NoteRef): string {
  if (ref.alias) return ref.alias;
  const place = ref.heading ?? (ref.block ? `^${ref.block}` : null);
  if (!ref.target) return place ?? '';
  return place ? `${ref.target} › ${place}` : ref.target;
}

const span = (className: string, parts: (Node | string)[]) => {
  const element = document.createElement('span');
  element.className = className;
  element.append(...parts);
  return element;
};

function noteLink(env: EditorEnv | null, ref: NoteRef, parts: (Node | string)[]) {
  const missing = env?.listed && !env.resolve(ref.target);
  const link = span(missing ? 'cm-vWiki cm-vUnresolved' : 'cm-vWiki', parts);
  link.dataset.noteTarget = ref.target;
  if (ref.heading) link.dataset.noteHeading = ref.heading;
  if (ref.block) link.dataset.noteBlock = ref.block;
  return link;
}

/** Table cells and other widgets are plain DOM, so they draw inline text here. */
export function inlinesToDom(nodes: readonly Inline[], env: EditorEnv | null): (Node | string)[] {
  return nodes.map((node): Node | string => {
    switch (node.type) {
      case 'text':
        return node.text;
      case 'strong':
        return span('cm-vStrong', inlinesToDom(node.children, env));
      case 'em':
        return span('cm-vEm', inlinesToDom(node.children, env));
      case 'strike':
        return span('cm-vStrike', inlinesToDom(node.children, env));
      case 'mark':
        return span('cm-vMark', inlinesToDom(node.children, env));
      case 'code':
        return span('cm-vInlineCode', [node.text]);
      case 'math':
        return mathElement(node.text);
      case 'link': {
        const link = span('cm-vLink', inlinesToDom(node.children, env));
        const href = safeHref(node.href);
        if (href) link.dataset.href = href;
        return link;
      }
      case 'notelink':
        return noteLink(env, node.ref, inlinesToDom(node.children, env));
      case 'wikilink':
        return noteLink(env, node.ref, [refLabel(node.ref)]);
      case 'tag': {
        const tag = span('cm-vTag', [`#${node.tag}`]);
        tag.dataset.tag = node.tag;
        return tag;
      }
      case 'embed':
        return noteLink(env, node.ref, [refLabel(node.ref)]);
      case 'image':
        return node.alt;
      case 'footnote':
        return span('cm-vFootnote', [node.id]);
      case 'inlineFootnote':
        return span('cm-vFootnote', inlinesToDom(node.children, env));
      case 'htmlInline':
        return span('', inlinesToDom(node.children, env));
      case 'break':
        return document.createElement('br');
    }
  });
}
