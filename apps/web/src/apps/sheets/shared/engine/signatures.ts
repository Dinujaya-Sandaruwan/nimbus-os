import { getFunction } from './functions/registry';

/**
 * What the formula tips show of a function: its arguments by name, as
 * Excel writes them (`[optional]`, `...` for more), and a line on what
 * it does. Functions not listed here get their arguments from the
 * registry's counts, as `value1, [value2], ...`.
 */

export interface Signature {
  name: string;
  args: readonly string[];
  description?: string;
}

const MORE = '...';

/** Arguments and description, keyed by function name. */
const KNOWN: Record<string, [string, string]> = {
  SUM: ['number1, [number2], ...', 'Adds all the numbers in a range of cells.'],
  AVERAGE: ['number1, [number2], ...', 'Returns the average (arithmetic mean) of its arguments.'],
  COUNT: ['value1, [value2], ...', 'Counts the number of cells in a range that contain numbers.'],
  COUNTA: ['value1, [value2], ...', 'Counts the number of cells in a range that are not empty.'],
  COUNTBLANK: ['range', 'Counts the number of empty cells in a specified range of cells.'],
  MAX: ['number1, [number2], ...', 'Returns the largest value in a set of values.'],
  MIN: ['number1, [number2], ...', 'Returns the smallest number in a set of values.'],
  PRODUCT: ['number1, [number2], ...', 'Multiplies all the numbers given as arguments.'],
  ROUND: ['number, num_digits', 'Rounds a number to a specified number of digits.'],
  ROUNDUP: ['number, num_digits', 'Rounds a number up, away from zero.'],
  ROUNDDOWN: ['number, num_digits', 'Rounds a number down, toward zero.'],
  INT: ['number', 'Rounds a number down to the nearest integer.'],
  ABS: ['number', 'Returns the absolute value of a number.'],
  MOD: ['number, divisor', 'Returns the remainder after a number is divided by a divisor.'],
  POWER: ['number, power', 'Returns the result of a number raised to a power.'],
  SQRT: ['number', 'Returns the square root of a number.'],
  SUMIF: ['range, criteria, [sum_range]', 'Adds the cells specified by a given condition.'],
  SUMIFS: [
    'sum_range, criteria_range1, criteria1, ...',
    'Adds the cells specified by a given set of conditions.',
  ],
  COUNTIF: ['range, criteria', 'Counts the cells within a range that meet the given condition.'],
  COUNTIFS: [
    'criteria_range1, criteria1, ...',
    'Counts the cells specified by a given set of conditions.',
  ],
  AVERAGEIF: [
    'range, criteria, [average_range]',
    'Finds the average for the cells specified by a given condition.',
  ],
  AVERAGEIFS: [
    'average_range, criteria_range1, criteria1, ...',
    'Finds the average for the cells specified by a given set of conditions.',
  ],
  SUMPRODUCT: [
    'array1, [array2], ...',
    'Returns the sum of the products of corresponding ranges or arrays.',
  ],
  IF: [
    'logical_test, [value_if_true], [value_if_false]',
    'Checks whether a condition is met, and returns one value if TRUE, and another if FALSE.',
  ],
  IFS: [
    'logical_test1, value_if_true1, ...',
    'Checks whether one or more conditions are met and returns the value of the first TRUE one.',
  ],
  IFERROR: [
    'value, value_if_error',
    'Returns value_if_error if the expression is an error, and the value itself otherwise.',
  ],
  AND: ['logical1, [logical2], ...', 'Checks whether all arguments are TRUE.'],
  OR: ['logical1, [logical2], ...', 'Checks whether any of the arguments are TRUE.'],
  NOT: ['logical', 'Changes FALSE to TRUE, or TRUE to FALSE.'],
  VLOOKUP: [
    'lookup_value, table_array, col_index_num, [range_lookup]',
    'Looks for a value in the leftmost column of a table, and returns a value in the same row from a column you specify.',
  ],
  HLOOKUP: [
    'lookup_value, table_array, row_index_num, [range_lookup]',
    'Looks for a value in the top row of a table, and returns the value in the same column from a row you specify.',
  ],
  XLOOKUP: [
    'lookup_value, lookup_array, return_array, [if_not_found], [match_mode], [search_mode]',
    'Searches a range or an array for a match and returns the corresponding item from a second range or array.',
  ],
  INDEX: [
    'array, row_num, [column_num]',
    'Returns a value or reference of the cell at the intersection of a particular row and column.',
  ],
  MATCH: [
    'lookup_value, lookup_array, [match_type]',
    'Returns the relative position of an item in an array that matches a specified value.',
  ],
  CONCAT: ['text1, [text2], ...', 'Concatenates a list or range of text strings.'],
  CONCATENATE: ['text1, [text2], ...', 'Joins several text strings into one text string.'],
  TEXTJOIN: [
    'delimiter, ignore_empty, text1, ...',
    'Concatenates a list or range of text strings using a delimiter.',
  ],
  LEFT: [
    'text, [num_chars]',
    'Returns the specified number of characters from the start of a text string.',
  ],
  RIGHT: [
    'text, [num_chars]',
    'Returns the specified number of characters from the end of a text string.',
  ],
  MID: [
    'text, start_num, num_chars',
    'Returns the characters from the middle of a text string, given a starting position and length.',
  ],
  LEN: ['text', 'Returns the number of characters in a text string.'],
  TRIM: ['text', 'Removes all spaces from a text string except for single spaces between words.'],
  UPPER: ['text', 'Converts a text string to all uppercase letters.'],
  LOWER: ['text', 'Converts all letters in a text string to lowercase.'],
  PROPER: ['text', 'Converts a text string to proper case.'],
  TEXT: ['value, format_text', 'Converts a value to text in a specific number format.'],
  VALUE: ['text', 'Converts a text string that represents a number to a number.'],
  FIND: [
    'find_text, within_text, [start_num]',
    'Returns the starting position of one text string within another. FIND is case-sensitive.',
  ],
  SEARCH: [
    'find_text, within_text, [start_num]',
    'Returns the number of the character at which a specific character or text string is first found.',
  ],
  SUBSTITUTE: [
    'text, old_text, new_text, [instance_num]',
    'Replaces existing text with new text in a text string.',
  ],
  REPLACE: [
    'old_text, start_num, num_chars, new_text',
    'Replaces part of a text string with a different text string.',
  ],
  TODAY: ['', 'Returns the current date formatted as a date.'],
  NOW: ['', 'Returns the current date and time formatted as a date and time.'],
  DATE: ['year, month, day', 'Returns the number that represents the date.'],
  TIME: [
    'hour, minute, second',
    'Converts hours, minutes and seconds given as numbers to a serial number.',
  ],
  YEAR: ['serial_number', 'Returns the year of a date, an integer in the range 1900-9999.'],
  MONTH: ['serial_number', 'Returns the month, a number from 1 (January) to 12 (December).'],
  DAY: ['serial_number', 'Returns the day of the month, a number from 1 to 31.'],
  WEEKDAY: [
    'serial_number, [return_type]',
    'Returns a number from 1 to 7 identifying the day of the week of a date.',
  ],
  EDATE: [
    'start_date, months',
    'Returns the serial number of the date that is the number of months before or after the start date.',
  ],
  EOMONTH: [
    'start_date, months',
    'Returns the serial number of the last day of the month before or after a number of months.',
  ],
  NETWORKDAYS: [
    'start_date, end_date, [holidays]',
    'Returns the number of whole workdays between two dates.',
  ],
  ISBLANK: ['value', 'Checks whether a reference is to an empty cell, and returns TRUE or FALSE.'],
  ISNUMBER: ['value', 'Checks whether a value is a number, and returns TRUE or FALSE.'],
  ISTEXT: ['value', 'Checks whether a value is text, and returns TRUE or FALSE.'],
  ISERROR: ['value', 'Checks whether a value is an error, and returns TRUE or FALSE.'],
  MEDIAN: [
    'number1, [number2], ...',
    'Returns the median, or the number in the middle of the set of given numbers.',
  ],
  STDEV: ['number1, [number2], ...', 'Estimates standard deviation based on a sample.'],
  LARGE: ['array, k', 'Returns the k-th largest value in a data set.'],
  SMALL: ['array, k', 'Returns the k-th smallest value in a data set.'],
  RANK: ['number, ref, [order]', 'Returns the rank of a number in a list of numbers.'],
  RAND: ['', 'Returns a random number greater than or equal to 0 and less than 1.'],
  RANDBETWEEN: ['bottom, top', 'Returns a random number between the numbers you specify.'],
  PMT: [
    'rate, nper, pv, [fv], [type]',
    'Calculates the payment for a loan based on constant payments and a constant interest rate.',
  ],
  UNIQUE: ['array, [by_col], [exactly_once]', 'Returns the unique values from a range or array.'],
  FILTER: ['array, include, [if_empty]', 'Filters a range or array based on criteria you define.'],
  SORT: ['array, [sort_index], [sort_order], [by_col]', 'Sorts a range or array.'],
  SEQUENCE: [
    'rows, [columns], [start], [step]',
    'Generates a list of sequential numbers in an array.',
  ],
};

/** Arguments named from the registry's counts, for functions not in the table. */
function counted(min: number, max: number): string[] {
  const args: string[] = [];
  const shown = Math.min(max, Math.max(min, 1) + 1);
  for (let i = 1; i <= shown; i++)
    args.push(i <= min ? `value${String(i)}` : `[value${String(i)}]`);
  if (max > shown) args.push(MORE);
  return args;
}

/** How the tips show function `name`, or undefined when there's no such function. */
export function signatureOf(name: string): Signature | undefined {
  const upper = name.toUpperCase();
  const known = KNOWN[upper];
  if (known)
    return {
      name: upper,
      args: known[0] === '' ? [] : known[0].split(', '),
      description: known[1],
    };
  const def = getFunction(upper);
  return def && { name: upper, args: counted(def.minArgs, def.maxArgs) };
}

/** Which of the signature's arguments the `index`th one typed is, `...` repeating the last. */
export function argumentShown(signature: Signature, index: number): number {
  const named = signature.args.filter((arg) => arg !== MORE).length;
  return Math.min(index, Math.max(0, named - 1));
}
