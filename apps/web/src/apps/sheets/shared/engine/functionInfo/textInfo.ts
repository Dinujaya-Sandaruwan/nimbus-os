import type { InfoTable } from './infoTypes';

const TEXT = 'is the text string containing the characters you want to extract.';
const FORMAT =
  'the format of the returned data: Concise (default) = 0, or Strict, with escaped characters and row delimiters = 1.';
const MATCH_MODE = 'determines whether the match is case-sensitive. The default is case-sensitive.';
const MATCH_END =
  'treats the end of the text as a delimiter. By default, the text is an exact match.';
const IF_NOT_FOUND = 'value returned if no match is found. By default, #N/A is returned.';

/** Text functions: joining, splitting, searching and converting text. */
export const TEXT_INFO: InfoTable = {
  ARRAYTOTEXT: [
    'array, [format]',
    'Returns a text representation of an array.',
    'the array to represent as text.',
    FORMAT,
  ],
  ASC: [
    'text',
    'Changes full-width (double-byte) characters to half-width (single-byte) characters. Use with double-byte character sets (DBCS).',
    'is a text, or a reference to a cell containing a text.',
  ],
  BAHTTEXT: [
    'number',
    'Converts a number to text (baht).',
    'is a number that you want to convert.',
  ],
  CHAR: [
    'number',
    'Returns the character specified by the code number from the character set for your computer.',
    'is a number between 1 and 255 specifying which character you want.',
  ],
  CLEAN: [
    'text',
    'Removes all nonprintable characters from text.',
    'is any worksheet information from which you want to remove nonprintable characters.',
  ],
  CODE: [
    'text',
    'Returns a numeric code for the first character in a text string, in the character set used by your computer.',
    'is the text for which you want the code of the first character.',
  ],
  CONCAT: [
    'text1, [text2], ...',
    'Concatenates a list or range of text strings.',
    'are 1 to 254 text strings or ranges to be joined to a single text string.',
  ],
  DBCS: [
    'text',
    'Changes half-width (single-byte) characters within a character string to full-width (double-byte) characters. Use with double-byte character sets (DBCS).',
    'is a text, or a reference to a cell containing a text.',
  ],
  DOLLAR: [
    'number, [decimals]',
    'Converts a number to text, using currency format.',
    'is a number, a reference to a cell containing a number, or a formula that evaluates to a number.',
    'is the number of digits to the right of the decimal point. The number is rounded as necessary; if omitted, Decimals = 2.',
  ],
  EXACT: [
    'text1, text2',
    'Checks whether two text strings are exactly the same, and returns TRUE or FALSE. EXACT is case-sensitive.',
    'is the first text string.',
    'is the second text string.',
  ],
  FIND: [
    'find_text, within_text, [start_num]',
    'Returns the starting position of one text string within another text string. FIND is case-sensitive.',
    'is the text you want to find. Use double quotes (empty text) to match the first character in Within_text; wildcard characters not allowed.',
    'is the text containing the text you want to find.',
    'specifies the character at which to start the search. The first character in Within_text is character number 1. If omitted, Start_num = 1.',
  ],
  FINDB: [
    'find_text, within_text, [start_num]',
    'Finds the starting position of one text string within another text string. FINDB is case-sensitive. Use with double-byte character sets (DBCS).',
    'is the text you want to find.',
    'is the text containing the text you want to find.',
    'specifies the character at which to start the search.',
  ],
  FIXED: [
    'number, [decimals], [no_commas]',
    'Rounds a number to the specified number of decimals and returns the result as text with or without commas.',
    'is the number you want to round and convert to text.',
    'is the number of digits to the right of the decimal point. If omitted, Decimals = 2.',
    'is a logical value: do not display commas in the returned text = TRUE; do display commas in the returned text = FALSE or omitted.',
  ],
  LEFT: [
    'text, [num_chars]',
    'Returns the specified number of characters from the start of a text string.',
    TEXT,
    'specifies how many characters you want LEFT to extract; 1 if omitted.',
  ],
  LEFTB: [
    'text, [num_bytes]',
    'Returns the specified number of characters from the start of a text string. Use with double-byte character sets (DBCS).',
    TEXT,
    'specifies how many characters you want LEFTB to return.',
  ],
  LEN: [
    'text',
    'Returns the number of characters in a text string.',
    'is the text whose length you want to find. Spaces count as characters.',
  ],
  LENB: [
    'text',
    'Returns the number of characters in a text string. Use with double-byte character sets (DBCS).',
    'is the text whose length you want to find.',
  ],
  LOWER: [
    'text',
    'Converts all letters in a text string to lowercase.',
    'is the text you want to convert to lowercase. Characters in Text that are not letters are not changed.',
  ],
  MID: [
    'text, start_num, num_chars',
    'Returns the characters from the middle of a text string, given a starting position and length.',
    'is the text string from which you want to extract the characters.',
    'is the position of the first character you want to extract. The first character in Text is 1.',
    'specifies how many characters to return from Text.',
  ],
  MIDB: [
    'text, start_num, num_bytes',
    'Returns characters from the middle of a text string, given a starting position and length. Use with double-byte character sets (DBCS).',
    'is the text string containing the characters you want to extract.',
    'is the position of the first character you want to extract in text.',
    'specifies how many characters to return from text.',
  ],
  NUMBERVALUE: [
    'text, [decimal_separator], [group_separator]',
    'Converts text to number in a locale-independent manner.',
    'is the string representing the number you want to convert.',
    'is the character used as the decimal separator in the string.',
    'is the character used as the group separator in the string.',
  ],
  PROPER: [
    'text',
    'Converts a text string to proper case; the first letter in each word to uppercase, and all other letters to lowercase.',
    'is text enclosed in quotation marks, a formula that returns text, or a reference to a cell containing text to partially capitalize.',
  ],
  REPLACE: [
    'old_text, start_num, num_chars, new_text',
    'Replaces part of a text string with a different text string.',
    'is text in which you want to replace some characters.',
    'is the position of the character in Old_text that you want to replace with New_text.',
    'is the number of characters in Old_text that you want to replace.',
    'is the text that will replace characters in Old_text.',
  ],
  REPLACEB: [
    'old_text, start_num, num_bytes, new_text',
    'Replaces part of a text string with a different text string. Use with double-byte character sets (DBCS).',
    'is text in which you want to replace some characters.',
    'is the position of the character in Old_text that you want to replace with New_text.',
    'is the number of characters in Old_text that you want to replace.',
    'is the text that will replace characters in Old_text.',
  ],
  REPT: [
    'text, number_times',
    'Repeats text a given number of times. Use REPT to fill a cell with a number of instances of a text string.',
    'is the text you want to repeat.',
    'is a positive number specifying the number of times to repeat text.',
  ],
  RIGHT: [
    'text, [num_chars]',
    'Returns the specified number of characters from the end of a text string.',
    TEXT,
    'specifies how many characters you want to extract, 1 if omitted.',
  ],
  RIGHTB: [
    'text, [num_bytes]',
    'Returns the specified number of characters from the end of a text string. Use with double-byte character sets (DBCS).',
    TEXT,
    'specifies how many characters you want to extract.',
  ],
  SEARCH: [
    'find_text, within_text, [start_num]',
    'Returns the number of the character at which a specific character or text string is first found, reading left to right (not case-sensitive).',
    'is the text you want to find. You can use the ? and * wildcard characters; use ~? and ~* to find the ? and * characters.',
    'is the text in which you want to search for Find_text.',
    'is the character number in Within_text, counting from the left, at which you want to start searching. If omitted, 1 is used.',
  ],
  SEARCHB: [
    'find_text, within_text, [start_num]',
    'Returns the number of the character at which a specific character or text string is first found, reading left to right (not case-sensitive). Use with double-byte character sets (DBCS).',
    'is the text you want to find.',
    'is the text in which you want to search for Find_text.',
    'is the character number in Within_text, counting from the left, at which you want to start searching.',
  ],
  SUBSTITUTE: [
    'text, old_text, new_text, [instance_num]',
    'Replaces existing text with new text in a text string.',
    'is the text or the reference to a cell containing text in which you want to substitute characters.',
    'is the existing text you want to replace. If the case of Old_text does not match the case of text, SUBSTITUTE will not replace the text.',
    'is the text you want to replace Old_text with.',
    'specifies which occurrence of Old_text you want to replace. If omitted, every instance of Old_text is replaced.',
  ],
  T: [
    'value',
    'Checks whether a value is text, and returns the text if it is, or returns double quotes (empty text) if it is not.',
    'is the value to test.',
  ],
  TEXT: [
    'value, format_text',
    'Converts a value to text in a specific number format.',
    'is a number, a formula that evaluates to a numeric value, or a reference to a cell containing a numeric value.',
    'is a number format in text form from the Category box on the Number tab in the Format Cells dialog box.',
  ],
  TEXTAFTER: [
    'text, delimiter, [instance_num], [match_mode], [match_end], [if_not_found]',
    'Returns text that occurs after a given character or string.',
    'the text you want to search within.',
    'the character or string to search for.',
    'the instance of the delimiter to use. The default is 1. A negative number searches from the end.',
    MATCH_MODE,
    MATCH_END,
    IF_NOT_FOUND,
  ],
  TEXTBEFORE: [
    'text, delimiter, [instance_num], [match_mode], [match_end], [if_not_found]',
    'Returns text that occurs before a given character or string.',
    'the text you want to search within.',
    'the character or string to search for.',
    'the instance of the delimiter to use. The default is 1. A negative number searches from the end.',
    MATCH_MODE,
    MATCH_END,
    IF_NOT_FOUND,
  ],
  TEXTJOIN: [
    'delimiter, ignore_empty, text1, [text2], ...',
    'Concatenates a list or range of text strings using a delimiter.',
    'character or string to insert between each text item.',
    'if TRUE (default), ignores empty cells.',
    'are 1 to 252 text strings or ranges to be joined.',
  ],
  TEXTSPLIT: [
    'text, col_delimiter, [row_delimiter], [ignore_empty], [match_mode], [pad_with]',
    'Splits text into rows or columns using delimiters.',
    'the text to split.',
    'character or string to split columns by.',
    'character or string to split rows by.',
    'whether to ignore empty cells. Defaults to FALSE.',
    'searches the text for a delimiter match. By default, a case-sensitive match is done.',
    'the value with which to pad. By default, #N/A is used.',
  ],
  TRIM: [
    'text',
    'Removes all spaces from a text string except for single spaces between words.',
    'is the text from which you want spaces removed.',
  ],
  UNICHAR: [
    'number',
    'Returns the Unicode character referenced by the given numeric value.',
    'is the Unicode number representing a character.',
  ],
  UNICODE: [
    'text',
    'Returns the number (code point) corresponding to the first character of the text.',
    'is the character that you want the Unicode value of.',
  ],
  UPPER: [
    'text',
    'Converts a text string to all uppercase letters.',
    'is the text you want converted to uppercase, a reference or a text string.',
  ],
  VALUE: [
    'text',
    'Converts a text string that represents a number to a number.',
    'is the text enclosed in quotation marks or a reference to a cell containing the text you want to convert.',
  ],
  VALUETOTEXT: [
    'value, [format]',
    'Returns a text representation of a value.',
    'the value to represent as text.',
    FORMAT,
  ],
};
