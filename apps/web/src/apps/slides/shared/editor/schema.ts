/**
 * The ProseMirror document for a shape's text: paragraphs with their
 * settings as attributes, and one mark per run property.
 */
import { Fragment, type Mark, type MarkSpec, type Node as PMNode, Schema } from 'prosemirror-model';

import { colorHex, fontName } from '../model/resolve';
import type { Master, Para, Run, RunProps } from '../model/types';
import { fontStack } from '../render/fonts';

const RUN_PROPS = [
  'font',
  'size',
  'bold',
  'italic',
  'underline',
  'strike',
  'color',
  'highlight',
  'baseline',
  'link',
] as const satisfies readonly (keyof RunProps)[];

const PARA_PROPS = [
  'align',
  'marL',
  'indent',
  'lineSpacing',
  'spaceBefore',
  'spaceAfter',
  'bullet',
] as const;

export function createSchema(master: Master): Schema {
  const value = { attrs: { value: {} } };
  const span = (css: (value: never) => string): MarkSpec => ({
    ...value,
    inclusive: true,
    toDOM: (mark) => ['span', { style: css(mark.attrs.value as never) }, 0],
  });
  return new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: {
        content: 'inline*',
        attrs: {
          level: { default: 0 },
          end: { default: null },
          ...Object.fromEntries(PARA_PROPS.map((name) => [name, { default: null }])),
        },
        parseDOM: [
          { tag: 'p' },
          { tag: 'div' },
          { tag: 'li' },
          { tag: 'h1' },
          { tag: 'h2' },
          { tag: 'h3' },
        ],
        toDOM: () => ['p', 0],
      },
      text: { group: 'inline' },
      br: {
        inline: true,
        group: 'inline',
        selectable: false,
        parseDOM: [{ tag: 'br' }],
        toDOM: () => ['br'],
      },
      field: {
        inline: true,
        group: 'inline',
        atom: true,
        attrs: { field: {}, text: { default: '' } },
        toDOM: (node) => [
          'span',
          { 'data-field': node.attrs.field as string },
          node.attrs.text as string,
        ],
      },
    },
    marks: {
      font: span(
        (font: string) => `font-family:${fontStack(fontName(font, master)).replace(/"/g, "'")}`,
      ),
      size: span((size: number) => `font-size:${size}px`),
      bold: {
        ...span((on: boolean) => `font-weight:${on ? 700 : 400}`),
        parseDOM: [
          { tag: 'b', attrs: { value: true } },
          { tag: 'strong', attrs: { value: true } },
        ],
      },
      italic: {
        ...span((on: boolean) => `font-style:${on ? 'italic' : 'normal'}`),
        parseDOM: [
          { tag: 'i', attrs: { value: true } },
          { tag: 'em', attrs: { value: true } },
        ],
      },
      underline: {
        ...span((on: boolean) => (on ? 'text-decoration:underline' : '')),
        parseDOM: [{ tag: 'u', attrs: { value: true } }],
      },
      strike: span((on: boolean) => (on ? 'text-decoration:line-through' : '')),
      color: span((color: string) => `color:${colorHex(color, master)}`),
      highlight: span((color: string) => `background-color:${colorHex(color, master)}`),
      baseline: span(
        (by: number) => `vertical-align:${by > 0 ? 'super' : 'sub'};font-size:0.66em;line-height:0`,
      ),
      link: span(() => 'text-decoration:underline'),
    },
  });
}

function marksOf(schema: Schema, props: RunProps): Mark[] {
  return RUN_PROPS.flatMap((name) => {
    const value = props[name];
    const type = schema.marks[name];
    return value === undefined || value === false || !type ? [] : [type.create({ value })];
  });
}

export function parasToDoc(schema: Schema, paras: readonly Para[]): PMNode {
  const blocks = paras.map((para) => {
    const inline: PMNode[] = [];
    for (const run of para.runs) {
      const marks = marksOf(schema, run);
      if (run.field) {
        const type = schema.nodes.field;
        if (type) inline.push(type.create({ field: run.field, text: run.text }, null, marks));
        continue;
      }
      run.text.split('\n').forEach((part, index) => {
        if (index > 0) {
          const type = schema.nodes.br;
          if (type) inline.push(type.create(null, null, marks));
        }
        if (part) inline.push(schema.text(part, marks));
      });
    }
    const { runs: _runs, level, end, ...props } = para;
    const paragraph = schema.nodes.paragraph;
    if (!paragraph) throw new Error('The schema needs paragraphs.');
    return paragraph.create(
      { level: level ?? 0, end: end ?? null, ...props },
      Fragment.fromArray(inline),
    );
  });
  const doc = schema.nodes.doc;
  if (!doc) throw new Error('The schema needs a document.');
  return doc.create(null, Fragment.fromArray(blocks));
}

function propsOf(marks: readonly Mark[]): RunProps {
  const out: Record<string, unknown> = {};
  for (const mark of marks) out[mark.type.name] = mark.attrs.value;
  return out;
}

export function docToParas(doc: PMNode): Para[] {
  const paras: Para[] = [];
  doc.forEach((node) => {
    const runs: Run[] = [];
    const push = (text: string, marks: readonly Mark[], field?: string) => {
      const props = propsOf(marks);
      const last = runs[runs.length - 1];
      if (last && !field && !last.field && sameProps(last, props)) last.text += text;
      else runs.push({ ...props, text, ...(field ? { field } : {}) });
    };
    node.forEach((child) => {
      if (child.isText) push(child.text ?? '', child.marks);
      else if (child.type.name === 'br') push('\n', child.marks);
      else if (child.type.name === 'field')
        push(child.attrs.text as string, child.marks, child.attrs.field as string);
    });
    const attrs = node.attrs as Record<string, unknown>;
    const para: Para = { runs };
    if (attrs.level) para.level = attrs.level as number;
    if (attrs.end) para.end = attrs.end;
    for (const name of PARA_PROPS)
      if (attrs[name] !== null && attrs[name] !== undefined)
        (para as unknown as Record<string, unknown>)[name] = attrs[name];
    paras.push(para);
  });
  return paras;
}

function sameProps(run: Run, props: RunProps): boolean {
  return RUN_PROPS.every((name) => run[name] === props[name]);
}

export { RUN_PROPS, PARA_PROPS, marksOf, propsOf };
