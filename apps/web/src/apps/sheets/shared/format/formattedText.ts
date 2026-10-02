/** How a cell lines its value up when its alignment is General. */
export type ValueAlign = 'left' | 'right' | 'center';

/** A value as a format shows it, with what a cell renderer needs to draw it. */
export interface FormattedValue {
  /** The text, as TEXT() returns it: `_x` spaces as one space, `*x` fills as one x. */
  text: string;
  /** General alignment: numbers right, text left, logicals and errors centred. */
  align: ValueAlign;
  /** CSS colour from `[Red]` or `[Color10]`; the cell's font colour otherwise. */
  color?: string;
  /**
   * `*x`: the character at `text[at]` repeats to fill the cell's width, as
   * Accounting formats push the $ to the left edge. Draw text before `at`,
   * then `char` as many times as fit, then the text after `at`.
   */
  fill?: { at: number; char: string };
  /**
   * `_x`: the space at `text[at]` should be as wide as `char` (so `_)` lines
   * positives up with parenthesised negatives). Drawing a plain space is
   * close enough when the width doesn't matter.
   */
  pads?: { at: number; char: string }[];
  /**
   * The value can't be shown in this format (a negative date or time, or a
   * number no conditional section takes): Excel fills the cell with #.
   */
  overflow?: true;
}

/** Collects a section's output as it is written left to right. */
export class TextBuilder {
  text = '';
  fill?: { at: number; char: string };
  pads: { at: number; char: string }[] = [];

  add(text: string): void {
    this.text += text;
  }

  pad(char: string): void {
    this.pads.push({ at: this.text.length, char });
    this.text += ' ';
  }

  // Excel honours only one fill per section.
  repeat(char: string): void {
    if (this.fill) return;
    this.fill = { at: this.text.length, char };
    this.text += char;
  }

  result(align: ValueAlign, color: string | undefined): FormattedValue {
    return {
      text: this.text,
      align,
      ...(color && { color }),
      ...(this.fill && { fill: this.fill }),
      ...(this.pads.length > 0 && { pads: this.pads }),
    };
  }
}
