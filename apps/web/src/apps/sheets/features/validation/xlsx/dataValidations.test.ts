import { describe, expect, it } from 'vitest';

import { parseSqref } from '../../../shared/model/rangeList';
import { createValidation, type DataValidation } from '../../../shared/model/validation';
import { createWorkbook } from '../../../shared/model/workbook';
import type { SheetReadContext, SheetWriteContext } from '../../../shared/ooxml/extension';
import { join, kids, NS, parseXml } from '../../../shared/ooxml/xml';

import {
  readDataValidations,
  readX14DataValidations,
  writeDataValidations,
} from './dataValidations';

function roundTrip(rules: DataValidation[]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.validations = rules;
  const xml = join([
    writeDataValidations({ workbook, sheet, index: 0 } as unknown as SheetWriteContext),
  ]);
  const root = parseXml(`<worksheet xmlns="${NS.main}">${xml}</worksheet>`)!.documentElement;
  const target = createWorkbook().sheets[0]!;
  readDataValidations(kids(root, 'dataValidations'), {
    sheet: target,
  } as unknown as SheetReadContext);
  return { xml, rules: target.validations };
}

describe('data validation in .xlsx', () => {
  it('round-trips every kind of rule', () => {
    const rules: DataValidation[] = [
      {
        ...createValidation(parseSqref('A1:A5 C1')),
        type: 'list',
        formula1: '"Yes,No"',
        inCellDropdown: false,
      },
      {
        ...createValidation(parseSqref('B1:B9')),
        type: 'whole',
        operator: 'notBetween',
        formula1: '1',
        formula2: '$D$1',
        allowBlank: false,
        errorStyle: 'warning',
        errorTitle: 'Careful',
        error: 'Out of range',
        promptTitle: 'Count',
        prompt: 'A whole number <10 & >0',
      },
      {
        ...createValidation(parseSqref('E1')),
        type: 'custom',
        formula1: 'ISNUMBER(E1)',
        showInputMessage: false,
      },
      {
        ...createValidation(parseSqref('F1')),
        type: 'textLength',
        operator: 'lessThan',
        formula1: '5',
      },
      { ...createValidation(parseSqref('G1')), showErrorMessage: false },
    ];
    const { xml, rules: read } = roundTrip(rules);
    expect(read).toEqual(rules);
    expect(xml).toContain('<dataValidations count="5">');
    expect(xml).toContain('showDropDown="1"');
    expect(xml).toContain('<formula1>&quot;Yes,No&quot;</formula1>');
    expect(xml).toContain('prompt="A whole number &lt;10 &amp; &gt;0"');
  });

  it('writes nothing for a sheet without rules', () => {
    expect(roundTrip([]).xml).toBe('');
  });

  it('reads attributes left out as the schema defaults them', () => {
    const root = parseXml(
      `<worksheet xmlns="${NS.main}"><dataValidations><dataValidation type="date" operator="bogus" sqref="A1"><formula1>45292</formula1><formula2>9</formula2></dataValidation></dataValidations></worksheet>`,
    )!.documentElement;
    const sheet = createWorkbook().sheets[0]!;
    readDataValidations(kids(root, 'dataValidations'), { sheet } as unknown as SheetReadContext);
    expect(sheet.validations).toEqual([
      {
        ranges: parseSqref('A1'),
        type: 'date',
        operator: 'between',
        formula1: '45292',
        formula2: '9',
        allowBlank: false,
        inCellDropdown: true,
        showInputMessage: false,
        showErrorMessage: false,
        errorStyle: 'stop',
      },
    ]);
  });

  it('reads Excel 2010’s extLst rules that point at other sheets', () => {
    const root = parseXml(
      `<worksheet xmlns="${NS.main}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}"><x14:dataValidations count="1"><x14:dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1"><x14:formula1><xm:f>Lists!$A$1:$A$3</xm:f></x14:formula1><xm:sqref>B1:B5</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>`,
    )!.documentElement;
    const sheet = createWorkbook().sheets[0]!;
    const ext = root.getElementsByTagNameNS(NS.main, 'ext');
    readX14DataValidations(Array.from(ext), { sheet } as unknown as SheetReadContext);
    expect(sheet.validations?.[0]).toMatchObject({
      type: 'list',
      formula1: 'Lists!$A$1:$A$3',
      ranges: parseSqref('B1:B5'),
      allowBlank: true,
    });
  });
});
