import type { Node as PMNode } from 'prosemirror-model';
import { TableView } from 'prosemirror-tables';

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
    const { style, align, indent } = node.attrs as { style: string; align: string; indent: number };
    this.table.className = 'w-table';
    this.table.dataset.style = style;
    this.table.dataset.align = align;
    if (indent) this.table.dataset.indent = String(indent);
    else delete this.table.dataset.indent;
  }
}
