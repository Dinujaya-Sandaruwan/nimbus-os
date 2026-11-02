import type { InfoTable } from './infoTypes';

const ARGS = 'database, field, criteria';
const DATABASE =
  'is the range of cells that makes up the list or database. A database is a list of related data.';
const FIELD =
  "is either the label of the column in double quotation marks or a number that represents the column's position in the list.";
const CRITERIA =
  'is the range of cells that contains the conditions you specify. The range includes a column label and one cell below the label for a condition.';

/** Database functions: aggregates over the records of a list that match criteria. */
export const DATABASE_INFO: InfoTable = {
  DAVERAGE: [
    ARGS,
    'Averages the values in a column in a list or database that match conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DCOUNT: [
    ARGS,
    'Counts the cells containing numbers in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DCOUNTA: [
    ARGS,
    'Counts nonblank cells in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DGET: [
    ARGS,
    'Extracts from a database a single record that matches the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DMAX: [
    ARGS,
    'Returns the largest number in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DMIN: [
    ARGS,
    'Returns the smallest number in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DPRODUCT: [
    ARGS,
    'Multiplies the values in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DSTDEV: [
    ARGS,
    'Estimates the standard deviation based on a sample from selected database entries.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DSTDEVP: [
    ARGS,
    'Calculates the standard deviation based on the entire population of selected database entries.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DSUM: [
    ARGS,
    'Adds the numbers in the field (column) of records in the database that match the conditions you specify.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DVAR: [
    ARGS,
    'Estimates variance based on a sample from selected database entries.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
  DVARP: [
    ARGS,
    'Calculates variance based on the entire population of selected database entries.',
    DATABASE,
    FIELD,
    CRITERIA,
  ],
};
