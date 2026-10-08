import { describe, expect, it } from 'vitest';

import { DEFAULT_PERMISSIONS } from '../../../shared/model/protection';
import { parseSqref } from '../../../shared/model/rangeList';
import { createWorkbook } from '../../../shared/model/workbook';
import { readHooks, roundTrip } from '../../../shared/ooxml/extensionHarness';
import { NS } from '../../../shared/ooxml/xml';

import { protectionXlsx } from './protectionXml';

const HASH = {
  algorithm: 'SHA-512',
  hash: 'beRsOEW5hgnfGpC0r+gdvIpkWH0Z1MMQdzvbTFscKwUs/P8cgikVLIjRJliVxPNFIY8IKWPw9fTenrNFQcPUYQ==',
  salt: 'AAECAwQFBgcICQoLDA0ODw==',
  spinCount: 100000,
};

describe('protection in .xlsx', () => {
  it('round-trips sheet protection, its permissions and password', () => {
    const book = createWorkbook();
    const sheet = book.sheets[0]!;
    sheet.protection = {
      password: HASH,
      allow: { ...DEFAULT_PERMISSIONS, formatColumns: true, sort: true, selectLockedCells: false },
    };
    const { workbook, file } = roundTrip(book, [protectionXlsx]);
    expect(file.sheets[0]).toContain('sheet="1"');
    expect(file.sheets[0]).toContain('objects="1"');
    expect(file.sheets[0]).toContain('formatColumns="0"');
    expect(file.sheets[0]).toContain('selectLockedCells="1"');
    expect(workbook.sheets[0]!.protection).toEqual(sheet.protection);
  });

  it('writes nothing for an unprotected workbook', () => {
    const { workbook, file } = roundTrip(createWorkbook(), [protectionXlsx]);
    expect(file.sheets[0]).not.toContain('sheetProtection');
    expect(file.workbook).not.toContain('workbookProtection');
    expect(workbook.sheets[0]!.protection).toBeUndefined();
    expect(workbook.protection).toBeUndefined();
  });

  it('round-trips Allow Edit Ranges', () => {
    const book = createWorkbook();
    book.sheets[0]!.protectedRanges = [
      { name: 'Inputs', ranges: parseSqref('A1:B5 D1') },
      { name: 'Totals', ranges: parseSqref('F1'), password: { legacy: '83AF' } },
    ];
    const { workbook } = roundTrip(book, [protectionXlsx]);
    expect(workbook.sheets[0]!.protectedRanges).toEqual(book.sheets[0]!.protectedRanges);
  });

  it('round-trips workbook protection', () => {
    const book = createWorkbook();
    book.protection = { structure: true, windows: false, password: HASH };
    const { workbook, file } = roundTrip(book, [protectionXlsx]);
    expect(file.workbook).toContain('workbookAlgorithmName="SHA-512"');
    expect(file.workbook).toContain('lockStructure="1"');
    expect(workbook.protection).toEqual(book.protection);
  });

  it('reads the old 16-bit passwords and Excel defaults', () => {
    const file = {
      parts: new Map(),
      rels: new Map(),
      dxfs: [],
      sheets: [
        `<worksheet xmlns="${NS.main}"><sheetProtection password="83AF" sheet="1" objects="1" scenarios="1"/></worksheet>`,
      ],
      workbook: `<workbook xmlns="${NS.main}"><workbookProtection workbookPassword="CC1A" lockStructure="1"/></workbook>`,
    };
    const book = createWorkbook();
    readHooks(file, book, [protectionXlsx]);
    expect(book.sheets[0]!.protection).toEqual({
      password: { legacy: '83AF' },
      allow: DEFAULT_PERMISSIONS,
    });
    expect(book.protection).toEqual({
      structure: true,
      windows: false,
      password: { legacy: 'CC1A' },
    });
  });
});
