import type { InfoTable } from './infoTypes';

const VALUE =
  'is the value you want tested. Value can refer to a cell, a formula, or a name that refers to a cell, formula, or value.';

/** Information functions: what kind of value, cell or environment something is. */
export const INFORMATION_INFO: InfoTable = {
  CELL: [
    'info_type, [reference]',
    "Returns information about the formatting, location, or contents of the first cell, according to the sheet's reading order, in a reference.",
    'is a text value that specifies what type of cell information you want.',
    'the cell that you want information about.',
  ],
  'ERROR.TYPE': [
    'error_val',
    'Returns a number matching an error value.',
    'is the error value for which you want the identifying number, and can be an actual error value or a reference to a cell containing an error value.',
  ],
  INFO: [
    'type_text',
    'Returns information about the current operating environment.',
    'is text specifying what type of information you want returned.',
  ],
  ISBLANK: [
    'value',
    'Checks whether a reference is to an empty cell, and returns TRUE or FALSE.',
    'is the cell or a name that refers to the cell you want to test.',
  ],
  ISERR: [
    'value',
    'Checks whether a value is an error other than #N/A, and returns TRUE or FALSE.',
    VALUE,
  ],
  ISERROR: ['value', 'Checks whether a value is an error, and returns TRUE or FALSE.', VALUE],
  ISEVEN: ['number', 'Returns TRUE if the number is even.', 'is the value to test.'],
  ISFORMULA: [
    'reference',
    'Checks whether a reference is to a cell containing a formula, and returns TRUE or FALSE.',
    'is a reference to the cell you want to test. Reference can be a cell reference, a formula, or name that refers to a cell.',
  ],
  ISLOGICAL: [
    'value',
    'Checks whether a value is a logical value (TRUE or FALSE), and returns TRUE or FALSE.',
    VALUE,
  ],
  ISNA: ['value', 'Checks whether a value is #N/A, and returns TRUE or FALSE.', VALUE],
  ISNONTEXT: [
    'value',
    'Checks whether a value is not text (blank cells are not text), and returns TRUE or FALSE.',
    'is the value you want tested: a cell; a formula; or a name referring to a cell, formula, or value.',
  ],
  ISNUMBER: ['value', 'Checks whether a value is a number, and returns TRUE or FALSE.', VALUE],
  ISODD: ['number', 'Returns TRUE if the number is odd.', 'is the value to test.'],
  ISOMITTED: [
    'argument',
    'Checks whether the value in a LAMBDA is missing and returns TRUE or FALSE.',
    'the LAMBDA parameter you want to test.',
  ],
  ISREF: ['value', 'Checks whether a value is a reference, and returns TRUE or FALSE.', VALUE],
  ISTEXT: ['value', 'Checks whether a value is text, and returns TRUE or FALSE.', VALUE],
  N: [
    'value',
    'Converts non-number value to a number, dates to serial numbers, TRUE to 1, anything else to 0 (zero).',
    'is the value you want converted.',
  ],
  NA: ['', 'Returns the error value #N/A (value not available).'],
  SHEET: [
    '[value]',
    'Returns the sheet number of the referenced sheet.',
    'is the name of a sheet or a reference that you want the sheet number of. If omitted the number of the sheet containing the function is returned.',
  ],
  SHEETS: [
    '[reference]',
    'Returns the number of sheets in a reference.',
    'is a reference for which you want to know the number of sheets it contains. If omitted the number of sheets in the workbook containing the function is returned.',
  ],
  TYPE: [
    'value',
    'Returns an integer representing the data type of a value: number = 1; text = 2; logical value = 4; error value = 16; array = 64; compound data = 128.',
    'can be any value.',
  ],
};
