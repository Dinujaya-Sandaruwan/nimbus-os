import { fieldCode } from './fields';

export type FieldCategory = 'Date and Time' | 'Document Information' | 'Numbering';

/** What a field's properties ask for: a date picture, a number or text format, or a property. */
export type FieldKind = 'date' | 'number' | 'text' | 'property';

export interface FieldInfo {
  name: string;
  /** As Word's Field dialog lists it. */
  label: string;
  category: FieldCategory;
  kind: FieldKind;
  description: string;
}

export const FIELD_CATEGORIES: readonly FieldCategory[] = [
  'Date and Time',
  'Document Information',
  'Numbering',
];

/** The fields Writer works out, as Word's Field dialog lists them. */
export const FIELDS: readonly FieldInfo[] = [
  {
    name: 'AUTHOR',
    label: 'Author',
    category: 'Document Information',
    kind: 'text',
    description: 'The name of the document’s author from Document Properties',
  },
  {
    name: 'COMMENTS',
    label: 'Comments',
    category: 'Document Information',
    kind: 'text',
    description: 'The comments from Document Properties',
  },
  {
    name: 'CREATEDATE',
    label: 'CreateDate',
    category: 'Date and Time',
    kind: 'date',
    description: 'The date the document was created',
  },
  {
    name: 'DATE',
    label: 'Date',
    category: 'Date and Time',
    kind: 'date',
    description: 'Today’s date',
  },
  {
    name: 'DOCPROPERTY',
    label: 'DocProperty',
    category: 'Document Information',
    kind: 'property',
    description: 'The value of the property chosen in Options',
  },
  {
    name: 'FILENAME',
    label: 'FileName',
    category: 'Document Information',
    kind: 'text',
    description: 'The document’s file name',
  },
  {
    name: 'KEYWORDS',
    label: 'Keywords',
    category: 'Document Information',
    kind: 'text',
    description: 'The keywords from Document Properties',
  },
  {
    name: 'LASTSAVEDBY',
    label: 'LastSavedBy',
    category: 'Document Information',
    kind: 'text',
    description: 'The name of the person who last saved the document',
  },
  {
    name: 'NUMCHARS',
    label: 'NumChars',
    category: 'Document Information',
    kind: 'number',
    description: 'The number of characters in the document',
  },
  {
    name: 'NUMPAGES',
    label: 'NumPages',
    category: 'Document Information',
    kind: 'number',
    description: 'The number of pages in the document',
  },
  {
    name: 'NUMWORDS',
    label: 'NumWords',
    category: 'Document Information',
    kind: 'number',
    description: 'The number of words in the document',
  },
  {
    name: 'PAGE',
    label: 'Page',
    category: 'Numbering',
    kind: 'number',
    description: 'The number of the current page',
  },
  {
    name: 'SAVEDATE',
    label: 'SaveDate',
    category: 'Date and Time',
    kind: 'date',
    description: 'The date the document was last saved',
  },
  {
    name: 'SUBJECT',
    label: 'Subject',
    category: 'Document Information',
    kind: 'text',
    description: 'The document’s subject from Document Properties',
  },
  {
    name: 'TIME',
    label: 'Time',
    category: 'Date and Time',
    kind: 'date',
    description: 'The current time',
  },
  {
    name: 'TITLE',
    label: 'Title',
    category: 'Document Information',
    kind: 'text',
    description: 'The document’s title from Document Properties',
  },
];

/** The `\*` formats for text, as the Field dialog names them; '' is none. */
export const TEXT_FORMATS: readonly (readonly [string, string])[] = [
  ['', '(none)'],
  ['Upper', 'Uppercase'],
  ['Lower', 'Lowercase'],
  ['FirstCap', 'First capital'],
  ['Caps', 'Title case'],
];

/** The `\*` formats for numbers. */
export const NUMBER_FORMATS: readonly (readonly [string, string])[] = [
  ['', '(none)'],
  ['Arabic', '1, 2, 3, …'],
  ['alphabetic', 'a, b, c, …'],
  ['ALPHABETIC', 'A, B, C, …'],
  ['roman', 'i, ii, iii, …'],
  ['ROMAN', 'I, II, III, …'],
  ['Ordinal', '1st, 2nd, 3rd, …'],
  ['CardText', 'One, Two, Three, …'],
  ['OrdText', 'First, Second, Third, …'],
];

/** The properties DOCPROPERTY reads, as Word lists them. */
export const DOC_PROPERTIES: readonly string[] = [
  'Author',
  'Category',
  'Comments',
  'Company',
  'Keywords',
  'LastSavedBy',
  'Subject',
  'Title',
];

export interface FieldChoice {
  name: string;
  picture?: string;
  format?: string;
  property?: string;
  /** Preserve formatting during updates, Word's `\* MERGEFORMAT`. */
  preserve?: boolean;
}

/** The code the Field dialog's choices make. */
export function buildCode({ name, picture, format, property, preserve }: FieldChoice): string {
  const head = property ? `${name} ${/\s/.test(property) ? `"${property}"` : property}` : name;
  return [fieldCode(head, picture, format), preserve ? '\\* MERGEFORMAT' : '']
    .filter(Boolean)
    .join(' ');
}

/**
 * Insert ▸ Quick Parts ▸ Document Property: each property's field, with
 * the placeholder it shows while the property is blank.
 */
export const PROPERTY_FIELDS: readonly { label: string; code: string }[] = [
  { label: 'Author', code: 'AUTHOR' },
  { label: 'Category', code: 'DOCPROPERTY Category' },
  { label: 'Comments', code: 'COMMENTS' },
  { label: 'Company', code: 'DOCPROPERTY Company' },
  { label: 'Keywords', code: 'KEYWORDS' },
  { label: 'Subject', code: 'SUBJECT' },
  { label: 'Title', code: 'TITLE' },
];
