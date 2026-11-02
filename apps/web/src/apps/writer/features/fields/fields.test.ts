import type { Command } from 'prosemirror-state';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  fieldCode,
  fieldResult,
  insertDateTime,
  insertField,
  parseCode,
  unlinkFields,
  updateFields,
  type FieldContext,
} from './fields';
import { buildCode } from './catalog';
import { formatDate, isTimePicture } from './picture';

const now = new Date(2026, 8, 29, 13, 5, 7);
const context: FieldContext = { now, fileName: 'Report.docx' };

/** "Hi " then `fields`, the cursor at `at` (the end when left out). */
function stateWith(fields: { instr: string; result?: string }[] = [], at?: number) {
  const blank = createDocument({ locale: 'en-US', author: 'Ada Lovelace', now });
  const nodes = fields.map(({ instr, result = 'old' }) =>
    schema.nodes.field.create({ type: parseCode(instr).name, instr, result }),
  );
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, [schema.text('Hi '), ...nodes]),
  ]);
  const pos = at ?? doc.content.size - 1;
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

const results = (state: EditorState | null) => {
  const out: string[] = [];
  state?.doc.descendants((node) => {
    if (node.type === schema.nodes.field) out.push(String(node.attrs.result));
  });
  return out;
};

describe('date pictures', () => {
  it('writes dates and times as Word does', () => {
    expect(formatDate(now, 'dddd, MMMM d, yyyy')).toBe('Tuesday, September 29, 2026');
    expect(formatDate(now, 'M/d/yy h:mm AM/PM')).toBe('9/29/26 1:05 PM');
    expect(formatDate(now, "HH:mm:ss 'on' d-MMM")).toBe('13:05:07 on 29-Sep');
  });

  it('tells time pictures from dates', () => {
    expect(isTimePicture('h:mm AM/PM')).toBe(true);
    expect(isTimePicture('MMMM yy')).toBe(false);
  });
});

describe('field codes', () => {
  it('reads the name, picture and formats', () => {
    expect(parseCode('DATE \\@ "MMMM d, yyyy" \\* MERGEFORMAT')).toEqual({
      name: 'DATE',
      argument: null,
      picture: 'MMMM d, yyyy',
      formats: ['MERGEFORMAT'],
    });
    expect(fieldCode('TIME', 'HH:mm', 'Upper')).toBe('TIME \\@ "HH:mm" \\* Upper');
    expect(parseCode('DOCPROPERTY "Company" \\* Upper').argument).toBe('Company');
  });

  it('writes the Field dialog’s choices as a code', () => {
    expect(buildCode({ name: 'PAGE', format: 'ROMAN', preserve: true })).toBe(
      'PAGE \\* ROMAN \\* MERGEFORMAT',
    );
    expect(buildCode({ name: 'DOCPROPERTY', property: 'Company' })).toBe('DOCPROPERTY Company');
    expect(buildCode({ name: 'SAVEDATE', picture: 'yyyy' })).toBe('SAVEDATE \\@ "yyyy"');
  });

  it('works out document properties, counts and formats', () => {
    const state = stateWith();
    const result = (instr: string) =>
      fieldResult(state, schema.nodes.field.create({ instr }), 1, context);
    expect(result('AUTHOR \\* Upper')).toBe('ADA LOVELACE');
    expect(result('FILENAME')).toBe('Report.docx');
    expect(result('NUMWORDS \\* CardText')).toBe('One');
    expect(result('PAGE \\* ROMAN')).toBe('I');
    expect(result('CREATEDATE \\@ "yyyy-MM-dd"')).toBe('2026-09-29');
    expect(result('DOCPROPERTY Company')).toBe('');
    expect(result('DOCPROPERTY Colour')).toBe('Error! Unknown document property name.');
    expect(result('SEQ Figure')).toBeNull();
  });
});

describe('field commands', () => {
  it('puts in a field worked out at the cursor', () => {
    const next = apply(stateWith(), insertField(fieldCode('DATE', 'd MMMM yyyy'), context));
    expect(results(next)).toEqual(['29 September 2026']);
    expect(next?.selection.from).toBe(5);
  });

  it('shows a placeholder for a blank property', () => {
    const next = apply(stateWith(), insertField('TITLE', context, '[Title]'));
    expect(results(next)).toEqual(['[Title]']);
  });

  it('puts in the date as text, or the time as a field', () => {
    const text = apply(stateWith(), insertDateTime('MMMM d, yyyy', false, context));
    expect(results(text)).toEqual([]);
    expect(text?.doc.textContent).toBe('Hi September 29, 2026');
    const field = apply(stateWith(), insertDateTime('HH:mm', true, context));
    expect(field?.doc.firstChild?.lastChild?.attrs).toMatchObject({
      type: 'TIME',
      instr: 'TIME \\@ "HH:mm"',
      result: '13:05',
    });
  });

  it('updates the field beside the cursor, and keeps what it can’t compute', () => {
    const state = stateWith([{ instr: 'SEQ Figure' }, { instr: 'TIME \\@ "HH:mm"' }]);
    expect(results(apply(state, updateFields(context)))).toEqual(['old', '13:05']);
    const all = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, 1, state.doc.content.size - 1)),
    );
    expect(apply(stateWith([{ instr: 'SEQ Figure' }], 1), updateFields(context))).toBeNull();
    expect(results(apply(all, updateFields(context)))).toEqual(['old', '13:05']);
  });

  it('turns fields into their text', () => {
    const next = apply(stateWith([{ instr: 'AUTHOR', result: 'Ada' }]), unlinkFields);
    expect(results(next)).toEqual([]);
    expect(next?.doc.textContent).toBe('Hi Ada');
  });
});
