import type { InfoTable } from './infoTypes';

const SAMPLE =
  'are 1 to 255 numbers corresponding to a sample of a population and can be numbers or references that contain numbers.';
const POPULATION =
  'are 1 to 255 numbers corresponding to a population and can be numbers or references that contain numbers.';
const VALUES_A =
  'are 1 to 255 values, including text and logical values; text and FALSE count as 0, TRUE as 1.';
const CRITERIA_RANGE = 'is the range of cells you want evaluated for the particular condition.';
const CRITERIA =
  'is the condition in the form of a number, expression, or text that defines which cells will be used.';
const KNOWN_Y = 'is the dependent array or range of numeric data.';
const RANK_ORDER =
  'is a number: rank in the list sorted descending = 0 or omitted; rank in the list sorted ascending = any nonzero value.';

/** Statistical functions that describe, count and fit data. */
export const STATISTICAL_INFO: InfoTable = {
  AVEDEV: [
    'number1, [number2], ...',
    'Returns the average of the absolute deviations of data points from their mean. Arguments can be numbers or names, arrays, or references that contain numbers.',
    'are 1 to 255 arguments for which you want the average of the absolute deviations.',
  ],
  AVERAGE: [
    'number1, [number2], ...',
    'Returns the average (arithmetic mean) of its arguments, which can be numbers or names, arrays, or references that contain numbers.',
    'are 1 to 255 numeric arguments for which you want the average.',
  ],
  AVERAGEA: [
    'value1, [value2], ...',
    'Returns the average (arithmetic mean) of its arguments, evaluating text and FALSE in arguments as 0; TRUE evaluates as 1.',
    'are 1 to 255 arguments for which you want the average.',
  ],
  AVERAGEIF: [
    'range, criteria, [average_range]',
    'Finds the average (arithmetic mean) for the cells specified by a given condition or criteria.',
    'is the range of cells you want evaluated.',
    'is the condition or criteria in the form of a number, expression, or text that defines which cells will be used to find the average.',
    'are the actual cells to be used to find the average. If omitted, the cells in range are used.',
  ],
  AVERAGEIFS: [
    'average_range, criteria_range1, criteria1, [criteria_range2], [criteria2], ...',
    'Finds the average (arithmetic mean) for the cells specified by a given set of conditions or criteria.',
    'are the actual cells to be used to find the average.',
    CRITERIA_RANGE,
    CRITERIA,
    CRITERIA_RANGE,
    CRITERIA,
  ],
  CORREL: [
    'array1, array2',
    'Returns the correlation coefficient between two data sets.',
    'is a cell range of values. The values should be numbers, names, arrays, or references that contain numbers.',
    'is a second cell range of values. The values should be numbers, names, arrays, or references that contain numbers.',
  ],
  COUNT: [
    'value1, [value2], ...',
    'Counts the number of cells in a range that contain numbers.',
    'are 1 to 255 arguments that can contain or refer to a variety of different types of data, but only numbers are counted.',
  ],
  COUNTA: [
    'value1, [value2], ...',
    'Counts the number of cells in a range that are not empty.',
    'are 1 to 255 arguments representing the values and cells you want to count. Values can be any type of information.',
  ],
  COUNTBLANK: [
    'range',
    'Counts the number of empty cells in a specified range of cells.',
    'is the range from which you want to count the empty cells.',
  ],
  COUNTIF: [
    'range, criteria',
    'Counts the number of cells within a range that meet the given condition.',
    'is the range of cells from which you want to count nonblank cells.',
    'is the condition in the form of a number, expression, or text that defines which cells will be counted.',
  ],
  COUNTIFS: [
    'criteria_range1, criteria1, [criteria_range2], [criteria2], ...',
    'Counts the number of cells specified by a given set of conditions or criteria.',
    CRITERIA_RANGE,
    'is the condition in the form of a number, expression, or text that defines which cells will be counted.',
  ],
  'COVARIANCE.P': [
    'array1, array2',
    'Returns population covariance, the average of the products of deviations for each data point pair in two data sets.',
    'is the first cell range of integers and must be numbers, arrays, or references that contain numbers.',
    'is the second cell range of integers and must be numbers, arrays, or references that contain numbers.',
  ],
  'COVARIANCE.S': [
    'array1, array2',
    'Returns sample covariance, the average of the products of deviations for each data point pair in two data sets.',
    'is the first cell range of integers and must be numbers, arrays, or references that contain numbers.',
    'is the second cell range of integers and must be numbers, arrays, or references that contain numbers.',
  ],
  DEVSQ: [
    'number1, [number2], ...',
    'Returns the sum of squares of deviations of data points from their sample mean.',
    'are 1 to 255 arguments, or an array or array reference, on which you want DEVSQ to calculate.',
  ],
  FISHER: [
    'x',
    'Returns the Fisher transformation.',
    'is the value for which you want the transformation, a number between -1 and 1, excluding -1 and 1.',
  ],
  FISHERINV: [
    'y',
    'Returns the inverse of the Fisher transformation: if y = FISHER(x), then FISHERINV(y) = x.',
    'is the value for which you want to perform the inverse of the transformation.',
  ],
  FORECAST: [
    'x, known_ys, known_xs',
    'Calculates, or predicts, a future value along a linear trend by using existing values.',
    'is the data point for which you want to predict a value and must be a numeric value.',
    KNOWN_Y,
    "is the independent array or range of numeric data. The variance of Known_x's must not be zero.",
  ],
  'FORECAST.LINEAR': [
    'x, known_ys, known_xs',
    'Calculates, or predicts, a future value along a linear trend by using existing values.',
    'is the data point for which you want to predict a value and must be a numeric value.',
    KNOWN_Y,
    "is the independent array or range of numeric data. The variance of Known_x's must not be zero.",
  ],
  FREQUENCY: [
    'data_array, bins_array',
    'Calculates how often values occur within a range of values and then returns a vertical array of numbers having one more element than Bins_array.',
    'is an array of or reference to a set of values for which you want to count frequencies (blanks and text are ignored).',
    'is an array of or reference to intervals into which you want to group the values in data_array.',
  ],
  GEOMEAN: [
    'number1, [number2], ...',
    'Returns the geometric mean of an array or range of positive numeric data.',
    'are 1 to 255 numbers or names, arrays, or references that contain numbers for which you want the mean.',
  ],
  GROWTH: [
    'known_ys, [known_xs], [new_xs], [const]',
    'Returns numbers in an exponential growth trend matching known data points.',
    'is the set of y-values you already know in the relationship y = b*m^x, an array or range of positive numbers.',
    "is an optional set of x-values that you may already know in the relationship y = b*m^x, an array or range the same size as Known_y's.",
    'are new x-values for which you want GROWTH to return corresponding y-values.',
    'is a logical value: the constant b is calculated normally if Const = TRUE; b is set equal to 1 if Const = FALSE or omitted.',
  ],
  HARMEAN: [
    'number1, [number2], ...',
    'Returns the harmonic mean of a data set of positive numbers: the reciprocal of the arithmetic mean of reciprocals.',
    'are 1 to 255 numbers or names, arrays, or references that contain numbers for which you want the harmonic mean.',
  ],
  INTERCEPT: [
    'known_ys, known_xs',
    'Calculates the point at which a line will intersect the y-axis by using a best-fit regression line plotted through the known x-values and y-values.',
    'is the dependent set of observations or data and can be numbers or names, arrays, or references that contain numbers.',
    'is the independent set of observations or data and can be numbers or names, arrays, or references that contain numbers.',
  ],
  KURT: [
    'number1, [number2], ...',
    'Returns the kurtosis of a data set.',
    'are 1 to 255 numbers or names, arrays, or references that contain numbers for which you want the kurtosis.',
  ],
  LARGE: [
    'array, k',
    'Returns the k-th largest value in a data set. For example, the fifth largest number.',
    'is the array or range of data for which you want to determine the k-th largest value.',
    'is the position (from the largest) in the array or cell range of the value to return.',
  ],
  LINEST: [
    'known_ys, [known_xs], [const], [stats]',
    'Returns statistics that describe a linear trend matching known data points, by fitting a straight line using the least squares method.',
    'is the set of y-values you already know in the relationship y = mx + b.',
    'is an optional set of x-values that you may already know in the relationship y = mx + b.',
    'is a logical value: the constant b is calculated normally if Const = TRUE or omitted; b is set equal to 0 if Const = FALSE.',
    'is a logical value: return additional regression statistics = TRUE; return m-coefficients and the constant b = FALSE or omitted.',
  ],
  LOGEST: [
    'known_ys, [known_xs], [const], [stats]',
    'Returns statistics that describe an exponential curve matching known data points.',
    'is the set of y-values you already know in the relationship y = b*m^x.',
    'is an optional set of x-values that you may already know in the relationship y = b*m^x.',
    'is a logical value: the constant b is calculated normally if Const = TRUE or omitted; b is set equal to 1 if Const = FALSE.',
    'is a logical value: return additional regression statistics = TRUE; return m-coefficients and the constant b = FALSE or omitted.',
  ],
  MAX: [
    'number1, [number2], ...',
    'Returns the largest value in a set of values. Ignores logical values and text.',
    'are 1 to 255 numbers, empty cells, logical values, or text numbers for which you want the maximum.',
  ],
  MAXA: [
    'value1, [value2], ...',
    'Returns the largest value in a set of values. Does not ignore logical values and text.',
    'are 1 to 255 numbers, empty cells, logical values, or text numbers for which you want the maximum.',
  ],
  MAXIFS: [
    'max_range, criteria_range1, criteria1, [criteria_range2], [criteria2], ...',
    'Returns the maximum value among cells specified by a given set of conditions or criteria.',
    'the cells in which to determine the maximum value.',
    CRITERIA_RANGE,
    'is the condition or criteria in the form of a number, expression, or text that defines which cells will be included when determining the maximum value.',
  ],
  MEDIAN: [
    'number1, [number2], ...',
    'Returns the median, or the number in the middle of the set of given numbers.',
    'are 1 to 255 numbers or names, arrays, or references that contain numbers for which you want the median.',
  ],
  MIN: [
    'number1, [number2], ...',
    'Returns the smallest number in a set of values. Ignores logical values and text.',
    'are 1 to 255 numbers, empty cells, logical values, or text numbers for which you want the minimum.',
  ],
  MINA: [
    'value1, [value2], ...',
    'Returns the smallest value in a set of values. Does not ignore logical values and text.',
    'are 1 to 255 numbers, empty cells, logical values, or text numbers for which you want the minimum.',
  ],
  MINIFS: [
    'min_range, criteria_range1, criteria1, [criteria_range2], [criteria2], ...',
    'Returns the minimum value among cells specified by a given set of conditions or criteria.',
    'the cells in which to determine the minimum value.',
    CRITERIA_RANGE,
    'is the condition or criteria in the form of a number, expression, or text that defines which cells will be included when determining the minimum value.',
  ],
  'MODE.MULT': [
    'number1, [number2], ...',
    'Returns a vertical array of the most frequently occurring, or repetitive, values in an array or range of data.',
    'are 1 to 255 numbers, or names, arrays, or references that contain numbers for which you want the mode.',
  ],
  'MODE.SNGL': [
    'number1, [number2], ...',
    'Returns the most frequently occurring, or repetitive, value in an array or range of data.',
    'are 1 to 255 numbers, or names, arrays, or references that contain numbers for which you want the mode.',
  ],
  PEARSON: [
    'array1, array2',
    'Returns the Pearson product moment correlation coefficient, r.',
    'is a set of independent values.',
    'is a set of dependent values.',
  ],
  'PERCENTILE.EXC': [
    'array, k',
    'Returns the k-th percentile of values in a range, where k is in the range 0..1, exclusive.',
    'is the array or range of data that defines relative standing.',
    'is the percentile value that is between 0 through 1, exclusive.',
  ],
  'PERCENTILE.INC': [
    'array, k',
    'Returns the k-th percentile of values in a range, where k is in the range 0..1, inclusive.',
    'is the array or range of data that defines relative standing.',
    'is the percentile value that is between 0 through 1, inclusive.',
  ],
  'PERCENTRANK.EXC': [
    'array, x, [significance]',
    'Returns the rank of a value in a data set as a percentage (0..1, exclusive) of the data set.',
    'is the array or range of data with numeric values that defines relative standing.',
    'is the value for which you want to know the rank.',
    'is an optional value that identifies the number of significant digits for the returned percentage, three digits if omitted (0.xxx%).',
  ],
  'PERCENTRANK.INC': [
    'array, x, [significance]',
    'Returns the rank of a value in a data set as a percentage (0..1, inclusive) of the data set.',
    'is the array or range of data with numeric values that defines relative standing.',
    'is the value for which you want to know the rank.',
    'is an optional value that identifies the number of significant digits for the returned percentage, three digits if omitted (0.xxx%).',
  ],
  PERMUT: [
    'number, number_chosen',
    'Returns the number of permutations for a given number of objects that can be selected from the total objects.',
    'is the total number of objects.',
    'is the number of objects in each permutation.',
  ],
  PERMUTATIONA: [
    'number, number_chosen',
    'Returns the number of permutations for a given number of objects (with repetitions) that can be selected from the total objects.',
    'is the total number of objects.',
    'is the number of objects in each permutation.',
  ],
  'QUARTILE.EXC': [
    'array, quart',
    'Returns the quartile of a data set, based on percentile values from 0..1, exclusive.',
    'is the array or cell range of numeric values for which you want the quartile value.',
    'is a number: minimum value = 0; 1st quartile = 1; median value = 2; 3rd quartile = 3; maximum value = 4.',
  ],
  'QUARTILE.INC': [
    'array, quart',
    'Returns the quartile of a data set, based on percentile values from 0..1, inclusive.',
    'is the array or cell range of numeric values for which you want the quartile value.',
    'is a number: minimum value = 0; 1st quartile = 1; median value = 2; 3rd quartile = 3; maximum value = 4.',
  ],
  'RANK.AVG': [
    'number, ref, [order]',
    'Returns the rank of a number in a list of numbers: its size relative to other values in the list; if more than one value has the same rank, the average rank is returned.',
    'is the number for which you want to find the rank.',
    'is an array of, or a reference to, a list of numbers. Nonnumeric values are ignored.',
    RANK_ORDER,
  ],
  'RANK.EQ': [
    'number, ref, [order]',
    'Returns the rank of a number in a list of numbers: its size relative to other values in the list; if more than one value has the same rank, the top rank of that set of values is returned.',
    'is the number for which you want to find the rank.',
    'is an array of, or a reference to, a list of numbers. Nonnumeric values are ignored.',
    RANK_ORDER,
  ],
  RSQ: [
    'known_ys, known_xs',
    'Returns the square of the Pearson product moment correlation coefficient through the given data points.',
    'is an array or range of data points and can be numbers or names, arrays, or references that contain numbers.',
    'is an array or range of data points and can be numbers or names, arrays, or references that contain numbers.',
  ],
  SKEW: [
    'number1, [number2], ...',
    'Returns the skewness of a distribution: a characterization of the degree of asymmetry of a distribution around its mean.',
    'are 1 to 255 numbers or names, arrays, or references that contain numbers for which you want the skewness.',
  ],
  'SKEW.P': [
    'number1, [number2], ...',
    'Returns the skewness of a distribution based on a population: a characterization of the degree of asymmetry of a distribution around its mean.',
    'are 1 to 254 numbers or names, arrays, or references that contain numbers for which you want the population skewness.',
  ],
  SLOPE: [
    'known_ys, known_xs',
    'Returns the slope of the linear regression line through the given data points.',
    'is an array or cell range of numeric dependent data points and can be numbers or names, arrays, or references that contain numbers.',
    'is the set of independent data points and can be numbers or names, arrays, or references that contain numbers.',
  ],
  SMALL: [
    'array, k',
    'Returns the k-th smallest value in a data set. For example, the fifth smallest number.',
    'is an array or range of numerical data for which you want to determine the k-th smallest value.',
    'is the position (from the smallest) in the array or range of the value to return.',
  ],
  STANDARDIZE: [
    'x, mean, standard_dev',
    'Returns a normalized value from a distribution characterized by a mean and standard deviation.',
    'is the value you want to normalize.',
    'is the arithmetic mean of the distribution.',
    'is the standard deviation of the distribution, a positive number.',
  ],
  'STDEV.P': [
    'number1, [number2], ...',
    'Calculates standard deviation based on the entire population given as arguments (ignores logical values and text).',
    POPULATION,
  ],
  'STDEV.S': [
    'number1, [number2], ...',
    'Estimates standard deviation based on a sample (ignores logical values and text in the sample).',
    SAMPLE,
  ],
  STDEVA: [
    'value1, [value2], ...',
    'Estimates standard deviation based on a sample, including logical values and text. Text and the logical value FALSE have the value 0; the logical value TRUE has the value 1.',
    VALUES_A,
  ],
  STDEVPA: [
    'value1, [value2], ...',
    'Calculates standard deviation based on an entire population, including logical values and text. Text and the logical value FALSE have the value 0; the logical value TRUE has the value 1.',
    VALUES_A,
  ],
  STEYX: [
    'known_ys, known_xs',
    'Returns the standard error of the predicted y-value for each x in a regression.',
    'is an array or range of dependent data points and can be numbers or names, arrays, or references that contain numbers.',
    'is an array or range of independent data points and can be numbers or names, arrays, or references that contain numbers.',
  ],
  TREND: [
    'known_ys, [known_xs], [new_xs], [const]',
    'Returns numbers in a linear trend matching known data points, using the least squares method.',
    'is a range or array of y-values you already know in the relationship y = mx + b.',
    "is an optional range or array of x-values that you know in the relationship y = mx + b, an array the same size as Known_y's.",
    'is a range or array of new x-values for which you want TREND to return corresponding y-values.',
    'is a logical value: the constant b is calculated normally if Const = TRUE or omitted; b is set equal to 0 if Const = FALSE.',
  ],
  TRIMMEAN: [
    'array, percent',
    'Returns the mean of the interior portion of a set of data values.',
    'is the range or array of values to trim and average.',
    'is the fractional number of data points to exclude from the top and bottom of the data set.',
  ],
  'VAR.P': [
    'number1, [number2], ...',
    'Calculates variance based on the entire population (ignores logical values and text in the population).',
    POPULATION,
  ],
  'VAR.S': [
    'number1, [number2], ...',
    'Estimates variance based on a sample (ignores logical values and text in the sample).',
    SAMPLE,
  ],
  VARA: [
    'value1, [value2], ...',
    'Estimates variance based on a sample, including logical values and text. Text and the logical value FALSE have the value 0; the logical value TRUE has the value 1.',
    VALUES_A,
  ],
  VARPA: [
    'value1, [value2], ...',
    'Calculates variance based on the entire population, including logical values and text. Text and the logical value FALSE have the value 0; the logical value TRUE has the value 1.',
    VALUES_A,
  ],
};
