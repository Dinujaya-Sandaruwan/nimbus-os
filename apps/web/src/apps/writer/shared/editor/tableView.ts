import type { Node as PMNode } from 'prosemirror-model';
import { TableView } from 'prosemirror-tables';

import { tableBorderAttrs } from '../model/css';
import type { TableBorders } from '../model/types';

const SIDES = ['top', 'bottom', 'left', 'right', 'insideh', 'insidev'];

/**
 * The table the column resizer draws, carrying the node's style and
 * layout as the schema's own rendering does, so the style sheet's table
 * rules reach it.
 */
export class WriterTableView extends TableView {
  constructor(node: PMNode, cellMinWidth: number) {
    super(node, cellMinWidth);
    this.mark(node);
  }

  override update(node: PMNode): boolean {
    if (!super.update(node)) return false;
    this.mark(node);
    return true;
  }

  private mark(node: PMNode): void {
    const { style, align, indent, layout, look, borders } = node.attrs as {
      style: string;
      align: string;
      indent: number;
      layout: string;
      look: object;
      borders: TableBorders | null;
    };
    this.table.className = 'w-table';
    this.table.dataset.style = style;
    this.table.dataset.align = align;
    this.table.dataset.look = JSON.stringify(look);
    this.markBorders(borders);
    if (indent) this.table.dataset.indent = String(indent);
    else delete this.table.dataset.indent;
    if (layout === 'fixed') delete this.table.dataset.layout;
    else {
      this.table.dataset.layout = layout;
      // The resizer's minimum width per column would widen columns fitted to their contents.
      this.table.style.minWidth = '';
    }
  }

  /** Borders set on the whole table, as the schema's own rendering gives them. */
  private markBorders(borders: TableBorders | null): void {
    const flags = tableBorderAttrs(borders ?? {});
    for (const name of [...this.table.getAttributeNames()]) {
      if (name.startsWith('data-tb-') && !(name in flags)) this.table.removeAttribute(name);
    }
    for (const side of SIDES) this.table.style.removeProperty(`--w-tb-${side}`);
    for (const [name, value] of Object.entries(flags)) {
      if (name !== 'style') this.table.setAttribute(name, value);
    }
    for (const line of (flags.style ?? '').split(';').filter(Boolean)) {
      const at = line.indexOf(':');
      this.table.style.setProperty(line.slice(0, at), line.slice(at + 1).trim());
    }
  }
}
