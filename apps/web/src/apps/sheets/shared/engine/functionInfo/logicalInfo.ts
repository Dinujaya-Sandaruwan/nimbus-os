import type { InfoTable } from './infoTypes';

const LOGICAL =
  'are 1 to 255 conditions you want to test that can be either TRUE or FALSE and can be logical values, arrays, or references.';

/** Logical functions, with LAMBDA and its helpers, which Excel files here too. */
export const LOGICAL_INFO: InfoTable = {
  AND: [
    'logical1, [logical2], ...',
    'Checks whether all arguments are TRUE, and returns TRUE if all arguments are TRUE.',
    LOGICAL,
  ],
  BYCOL: [
    'array, lambda',
    'Applies a LAMBDA to each column and returns an array of the results.',
    'an array to be separated by column.',
    'a LAMBDA that takes a column as a single parameter and calculates one result.',
  ],
  BYROW: [
    'array, lambda',
    'Applies a LAMBDA to each row and returns an array of the results.',
    'an array to be separated by row.',
    'a LAMBDA that takes a row as a single parameter and calculates one result.',
  ],
  FALSE: ['', 'Returns the logical value FALSE.'],
  IF: [
    'logical_test, value_if_true, [value_if_false]',
    'Checks whether a condition is met, and returns one value if TRUE, and another value if FALSE.',
    'is any value or expression that can be evaluated to TRUE or FALSE.',
    'is the value that is returned if Logical_test is TRUE. If omitted, TRUE is returned. You can nest up to seven IF functions.',
    'is the value that is returned if Logical_test is FALSE. If omitted, FALSE is returned.',
  ],
  IFERROR: [
    'value, value_if_error',
    'Returns value_if_error if expression is an error and the value of the expression itself otherwise.',
    'is any value or expression or reference.',
    'is any value or expression or reference.',
  ],
  IFNA: [
    'value, value_if_na',
    'Returns the value you specify if the expression resolves to #N/A, otherwise returns the result of the expression.',
    'is any value or expression or reference.',
    'is any value or expression or reference.',
  ],
  IFS: [
    'logical_test1, value_if_true1, [logical_test2], [value_if_true2], ...',
    'Checks whether one or more conditions are met and returns a value corresponding to the first TRUE condition.',
    'is any value or expression that can be evaluated to TRUE or FALSE.',
    'is the value returned if Logical_test is TRUE.',
  ],
  LAMBDA: [
    '[parameter1], [parameter2], ..., calculation',
    'Creates a function value, which can be called within formulas.',
    'a value to pass to the function, such as a cell reference, string or number.',
    'a value to pass to the function, such as a cell reference, string or number.',
    'the formula you want to run and return as the result of the function. It must be the last argument.',
  ],
  LET: [
    'name1, name_value1, calculation_or_name2, [name_value2], [calculation_or_name3], ...',
    'Assigns names to calculation results to allow storing intermediate calculations, values, or defining names inside a formula.',
    'the first name to assign. Must start with a letter.',
    'the value assigned to name1.',
    'either the calculation using all the names defined in the LET function, or a second name to assign.',
    'the value assigned to the name in calculation_or_name2.',
    'either the calculation using all the names defined in the LET function, or another name to assign.',
  ],
  MAKEARRAY: [
    'rows, columns, lambda',
    'Returns a calculated array of a specified row and column size, by applying a LAMBDA.',
    'the number of rows in the array.',
    'the number of columns in the array.',
    'a LAMBDA that is called to create the array; it takes two parameters, row and column.',
  ],
  MAP: [
    'array1, [array2], ..., lambda',
    'Returns an array formed by mapping each value in the array(s) to a new value by applying a LAMBDA to create a new value.',
    'an array to be mapped.',
    'an array to be mapped.',
    'a LAMBDA which must be the last argument and must have a parameter for each array passed.',
  ],
  NOT: [
    'logical',
    'Changes FALSE to TRUE, or TRUE to FALSE.',
    'is a value or expression that can be evaluated to TRUE or FALSE.',
  ],
  OR: [
    'logical1, [logical2], ...',
    'Checks whether any of the arguments are TRUE, and returns TRUE or FALSE. Returns FALSE only if all arguments are FALSE.',
    LOGICAL,
  ],
  REDUCE: [
    'initial_value, array, lambda',
    'Reduces an array to an accumulated value by applying a LAMBDA to each value and returning the total value in the accumulator.',
    'sets the starting value for the accumulator.',
    'an array to be reduced.',
    'a LAMBDA that is called to reduce the array; it takes two parameters, the accumulator and the value.',
  ],
  SCAN: [
    'initial_value, array, lambda',
    'Scans an array by applying a LAMBDA to each value and returns an array that has each intermediate value.',
    'sets the starting value for the accumulator.',
    'an array to be scanned.',
    'a LAMBDA that is called to scan the array; it takes two parameters, the accumulator and the value.',
  ],
  SWITCH: [
    'expression, value1, result1, [default_or_value2], [result2], ...',
    'Evaluates an expression against a list of values and returns the result corresponding to the first matching value. If there is no match, an optional default value is returned.',
    'is an expression to be evaluated.',
    'is a value to be compared with expression.',
    'is a result to be returned if the corresponding value matches expression.',
    'is a value to be compared with expression, or the value returned if no other value matches.',
    'is a result to be returned if the corresponding value matches expression.',
  ],
  TRUE: ['', 'Returns the logical value TRUE.'],
  XOR: [
    'logical1, [logical2], ...',
    "Returns a logical 'Exclusive Or' of all arguments.",
    'are 1 to 254 conditions you want to test that can be either TRUE or FALSE and can be logical values, arrays, or references.',
  ],
};
