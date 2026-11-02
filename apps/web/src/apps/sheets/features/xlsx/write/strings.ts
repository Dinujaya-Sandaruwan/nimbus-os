import { el, encodeXString, NS, part, text } from '../../../shared/ooxml/xml';

/** The shared string table: each distinct text once, cells pointing at it by index. */
export class SharedStrings {
  private readonly indexes = new Map<string, number>();
  private readonly list: string[] = [];
  private uses = 0;

  get size(): number {
    return this.list.length;
  }

  indexOf(value: string): number {
    this.uses++;
    let index = this.indexes.get(value);
    if (index === undefined) {
      index = this.list.length;
      this.list.push(value);
      this.indexes.set(value, index);
    }
    return index;
  }

  part(): string {
    return part(
      el(
        'sst',
        { xmlns: NS.main, count: this.uses, uniqueCount: this.list.length },
        this.list.map((value) => el('si', {}, textElement(value))),
      ),
    );
  }
}

/** A `<t>`, keeping spaces at its ends and line breaks. */
export function textElement(value: string): string {
  const preserve = /^\s|\s$|[\n\r\t]/.test(value);
  return el('t', { 'xml:space': preserve ? 'preserve' : undefined }, text(encodeXString(value)));
}
