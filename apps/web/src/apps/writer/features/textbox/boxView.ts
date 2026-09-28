import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView, NodeView } from 'prosemirror-view';

import { boxDeclarations, type BoxAttrs } from '../../shared/model/box';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';

/**
 * A text box as the view draws it: the schema's frame and body, placed
 * knowing the column's width, which the schema's rendering can't, so a
 * square-wrapped box nearer the right floats right.
 */
export class TextBoxView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  /** The frame properties this view set, so decorations' styles are left alone. */
  private frameKeys: string[] = [];

  constructor(
    private node: PMNode,
    private view: EditorView,
  ) {
    this.dom = document.createElement('div');
    this.dom.className = 'w-textbox';
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'w-textbox-body';
    this.dom.append(this.contentDOM);
    this.render();
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  private render(): void {
    const attrs = this.node.attrs as BoxAttrs;
    const column = textWidth(docAttrs(this.view.state.doc).page);
    const { frame, body } = boxDeclarations(attrs, column);
    for (const key of this.frameKeys) if (!(key in frame)) this.dom.style.removeProperty(key);
    for (const [key, value] of Object.entries(frame)) this.dom.style.setProperty(key, value);
    this.frameKeys = Object.keys(frame);
    this.dom.dataset.wrap = attrs.wrap;
    for (const [key, value] of Object.entries(body)) this.contentDOM.style.setProperty(key, value);
  }
}
