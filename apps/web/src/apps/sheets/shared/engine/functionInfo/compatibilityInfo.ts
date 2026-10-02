import { DISTRIBUTION_TEXT as D } from './distributionInfo';
import type { InfoTable } from './infoTypes';

const SAMPLE =
  'are 1 to 255 numbers corresponding to a sample of a population and can be numbers or references that contain numbers.';
const POPULATION =
  'are 1 to 255 numbers corresponding to a population and can be numbers or references that contain numbers.';
const COMPAT = ' This function is available for compatibility with Excel 2007 and earlier.';

/**
 * Compatibility functions: the older names Excel keeps working beside
 * the newer, more accurate functions that replaced them.
 */
export const COMPATIBILITY_INFO: InfoTable = {
  BETADIST: [
    'x, alpha, beta, [A], [B]',
    'Returns the cumulative beta probability density function.' + COMPAT,
    'is the value between A and B at which to evaluate the function.',
    D.ALPHA,
    D.BETA,
    'is an optional lower bound to the interval of x. If omitted, A = 0.',
    'is an optional upper bound to the interval of x. If omitted, B = 1.',
  ],
  BETAINV: [
    'probability, alpha, beta, [A], [B]',
    'Returns the inverse of the cumulative beta probability density function (BETADIST).' + COMPAT,
    'is a probability associated with the beta distribution.',
    D.ALPHA,
    D.BETA,
    'is an optional lower bound to the interval of x. If omitted, A = 0.',
    'is an optional upper bound to the interval of x. If omitted, B = 1.',
  ],
  BINOMDIST: [
    'number_s, trials, probability_s, cumulative',
    'Returns the individual term binomial distribution probability.' + COMPAT,
    'is the number of successes in trials.',
    'is the number of independent trials.',
    'is the probability of success on each trial.',
    D.CUMULATIVE_MASS,
  ],
  CEILING: [
    'number, significance',
    'Rounds a number up, to the nearest multiple of significance.',
    'is the value you want to round.',
    'is the multiple to which you want to round.',
  ],
  CHIDIST: [
    'x, deg_freedom',
    'Returns the right-tailed probability of the chi-squared distribution.' + COMPAT,
    'is the value at which you want to evaluate the distribution, a nonnegative number.',
    D.DEG_FREEDOM,
  ],
  CHIINV: [
    'probability, deg_freedom',
    'Returns the inverse of the right-tailed probability of the chi-squared distribution.' + COMPAT,
    'is a probability associated with the chi-squared distribution, a value between 0 and 1 inclusive.',
    D.DEG_FREEDOM,
  ],
  CHITEST: [
    'actual_range, expected_range',
    'Returns the test for independence: the value from the chi-squared distribution for the statistic and the appropriate degrees of freedom.' +
      COMPAT,
    D.ACTUAL,
    D.EXPECTED,
  ],
  CONCATENATE: [
    'text1, [text2], ...',
    'Joins several text strings into one text string.',
    'are 1 to 255 text strings to be joined into a single text string and can be text strings, numbers, or single-cell references.',
  ],
  CONFIDENCE: [
    'alpha, standard_dev, size',
    'Returns the confidence interval for a population mean, using a normal distribution.' + COMPAT,
    'is the significance level used to compute the confidence level, a number greater than 0 and less than 1.',
    'is the population standard deviation for the data range and is assumed to be known. Standard_dev must be greater than 0.',
    'is the sample size.',
  ],
  COVAR: [
    'array1, array2',
    'Returns covariance, the average of the products of deviations for each data point pair in two data sets.' +
      COMPAT,
    'is the first cell range of integers and must be numbers, arrays, or references that contain numbers.',
    'is the second cell range of integers and must be numbers, arrays, or references that contain numbers.',
  ],
  CRITBINOM: [
    'trials, probability_s, alpha',
    'Returns the smallest value for which the cumulative binomial distribution is greater than or equal to a criterion value.' +
      COMPAT,
    'is the number of Bernoulli trials.',
    'is the probability of success on each trial, a number between 0 and 1 inclusive.',
    'is the criterion value, a number between 0 and 1 inclusive.',
  ],
  EXPONDIST: [
    'x, lambda, cumulative',
    'Returns the exponential distribution.' + COMPAT,
    'is the value of the function, a nonnegative number.',
    'is the parameter value, a positive number.',
    'is a logical value for the function to return: the cumulative distribution function = TRUE; the probability density function = FALSE.',
  ],
  FDIST: [
    'x, deg_freedom1, deg_freedom2',
    'Returns the (right-tailed) F probability distribution (degree of diversity) for two data sets.' +
      COMPAT,
    'is the value at which to evaluate the function, a nonnegative number.',
    D.DEG_FREEDOM1,
    D.DEG_FREEDOM2,
  ],
  FINV: [
    'probability, deg_freedom1, deg_freedom2',
    'Returns the inverse of the (right-tailed) F probability distribution: if p = FDIST(x,...), then FINV(p,...) = x.' +
      COMPAT,
    'is a probability associated with the F cumulative distribution, a number between 0 and 1 inclusive.',
    D.DEG_FREEDOM1,
    D.DEG_FREEDOM2,
  ],
  FLOOR: [
    'number, significance',
    'Rounds a number down to the nearest multiple of significance.',
    'is the numeric value you want to round.',
    'is the multiple to which you want to round. Number and Significance must either both be positive or both be negative.',
  ],
  FTEST: [
    'array1, array2',
    'Returns the result of an F-test, the two-tailed probability that the variances in Array1 and Array2 are not significantly different.' +
      COMPAT,
    'is the first array or range of data and can be numbers or names, arrays, or references that contain numbers (blanks are ignored).',
    'is the second array or range of data and can be numbers or names, arrays, or references that contain numbers (blanks are ignored).',
  ],
  GAMMADIST: [
    'x, alpha, beta, cumulative',
    'Returns the gamma distribution.' + COMPAT,
    'is the value at which you want to evaluate the distribution, a nonnegative number.',
    D.ALPHA,
    'is a parameter to the distribution, a positive number. If beta = 1, GAMMADIST returns the standard gamma distribution.',
    'is a logical value: return the cumulative distribution function = TRUE; return the probability mass function = FALSE or omitted.',
  ],
  GAMMAINV: [
    'probability, alpha, beta',
    'Returns the inverse of the gamma cumulative distribution: if p = GAMMADIST(x,...), then GAMMAINV(p,...) = x.' +
      COMPAT,
    'is the probability associated with the gamma distribution, a number between 0 and 1, inclusive.',
    D.ALPHA,
    'is a parameter to the distribution, a positive number. If beta = 1, GAMMAINV returns the inverse of the standard gamma distribution.',
  ],
  HYPGEOMDIST: [
    'sample_s, number_sample, population_s, number_pop',
    'Returns the hypergeometric distribution.' + COMPAT,
    'is the number of successes in the sample.',
    'is the size of the sample.',
    'is the number of successes in the population.',
    'is the population size.',
  ],
  LOGINV: [
    'probability, mean, standard_dev',
    'Returns the inverse of the lognormal cumulative distribution function of x, where ln(x) is normally distributed with parameters Mean and Standard_dev.' +
      COMPAT,
    'is a probability associated with the lognormal distribution, a number between 0 and 1, inclusive.',
    'is the mean of ln(x).',
    'is the standard deviation of ln(x), a positive number.',
  ],
  LOGNORMDIST: [
    'x, mean, standard_dev',
    'Returns the cumulative lognormal distribution of x, where ln(x) is normally distributed with parameters Mean and Standard_dev.' +
      COMPAT,
    'is the value at which to evaluate the function, a positive number.',
    'is the mean of ln(x).',
    'is the standard deviation of ln(x), a positive number.',
  ],
  MODE: [
    'number1, [number2], ...',
    'Returns the most frequently occurring, or repetitive, value in an array or range of data.' +
      COMPAT,
    'are 1 to 255 numbers, or names, arrays, or references that contain numbers for which you want the mode.',
  ],
  NEGBINOMDIST: [
    'number_f, number_s, probability_s',
    'Returns the negative binomial distribution, the probability that there will be Number_f failures before the Number_s-th success, with Probability_s probability of a success.' +
      COMPAT,
    'is the number of failures.',
    'is the threshold number of successes.',
    'is the probability of a success; a number between 0 and 1.',
  ],
  NORMDIST: [
    'x, mean, standard_dev, cumulative',
    'Returns the normal cumulative distribution for the specified mean and standard deviation.' +
      COMPAT,
    'is the value for which you want the distribution.',
    D.MEAN,
    D.STANDARD_DEV,
    D.CUMULATIVE,
  ],
  NORMINV: [
    'probability, mean, standard_dev',
    'Returns the inverse of the normal cumulative distribution for the specified mean and standard deviation.' +
      COMPAT,
    'is a probability corresponding to the normal distribution, a number between 0 and 1 inclusive.',
    D.MEAN,
    D.STANDARD_DEV,
  ],
  NORMSDIST: [
    'z',
    'Returns the standard normal cumulative distribution (has a mean of zero and a standard deviation of one).' +
      COMPAT,
    'is the value for which you want the distribution.',
  ],
  NORMSINV: [
    'probability',
    'Returns the inverse of the standard normal cumulative distribution (has a mean of zero and a standard deviation of one).' +
      COMPAT,
    'is a probability corresponding to the normal distribution, a number between 0 and 1 inclusive.',
  ],
  PERCENTILE: [
    'array, k',
    'Returns the k-th percentile of values in a range.' + COMPAT,
    'is the array or range of data that defines relative standing.',
    'is the percentile value that is between 0 through 1, inclusive.',
  ],
  PERCENTRANK: [
    'array, x, [significance]',
    'Returns the rank of a value in a data set as a percentage of the data set.' + COMPAT,
    'is the array or range of data with numeric values that defines relative standing.',
    'is the value for which you want to know the rank.',
    'is an optional value that identifies the number of significant digits for the returned percentage, three digits if omitted (0.xxx%).',
  ],
  POISSON: [
    'x, mean, cumulative',
    'Returns the Poisson distribution.' + COMPAT,
    'is the number of events.',
    'is the expected numeric value, a positive number.',
    'is a logical value: for the cumulative Poisson probability, use TRUE; for the Poisson probability mass function, use FALSE.',
  ],
  QUARTILE: [
    'array, quart',
    'Returns the quartile of a data set.' + COMPAT,
    'is the array or cell range of numeric values for which you want the quartile value.',
    'is a number: minimum value = 0; 1st quartile = 1; median value = 2; 3rd quartile = 3; maximum value = 4.',
  ],
  RANK: [
    'number, ref, [order]',
    'Returns the rank of a number in a list of numbers: its size relative to other values in the list.' +
      COMPAT,
    'is the number for which you want to find the rank.',
    'is an array of, or a reference to, a list of numbers. Nonnumeric values are ignored.',
    'is a number: rank in the list sorted descending = 0 or omitted; rank in the list sorted ascending = any nonzero value.',
  ],
  STDEV: [
    'number1, [number2], ...',
    'Estimates standard deviation based on a sample (ignores logical values and text in the sample).' +
      COMPAT,
    SAMPLE,
  ],
  STDEVP: [
    'number1, [number2], ...',
    'Calculates standard deviation based on the entire population given as arguments (ignores logical values and text).' +
      COMPAT,
    POPULATION,
  ],
  TDIST: [
    'x, deg_freedom, tails',
    "Returns the Student's t-distribution." + COMPAT,
    'is the numeric value at which to evaluate the distribution.',
    'is an integer indicating the number of degrees of freedom that characterize the distribution.',
    D.TAILS,
  ],
  TINV: [
    'probability, deg_freedom',
    "Returns the two-tailed inverse of the Student's t-distribution." + COMPAT,
    "is the probability associated with the two-tailed Student's t-distribution, a number between 0 and 1 inclusive.",
    'is a positive integer indicating the number of degrees of freedom to characterize the distribution.',
  ],
  TTEST: [
    'array1, array2, tails, type',
    "Returns the probability associated with a Student's t-Test." + COMPAT,
    'is the first data set.',
    'is the second data set.',
    D.TAILS,
    'is the kind of t-test: paired = 1, two-sample equal variance (homoscedastic) = 2, two-sample unequal variance = 3.',
  ],
  VAR: [
    'number1, [number2], ...',
    'Estimates variance based on a sample (ignores logical values and text in the sample).' +
      COMPAT,
    SAMPLE,
  ],
  VARP: [
    'number1, [number2], ...',
    'Calculates variance based on the entire population (ignores logical values and text in the population).' +
      COMPAT,
    POPULATION,
  ],
  WEIBULL: [
    'x, alpha, beta, cumulative',
    'Returns the Weibull distribution.' + COMPAT,
    'is the value at which to evaluate the function, a nonnegative number.',
    D.ALPHA,
    D.BETA,
    'is a logical value: for the cumulative distribution function, use TRUE; for the probability mass function, use FALSE.',
  ],
  ZTEST: [
    'array, x, [sigma]',
    'Returns the one-tailed P-value of a z-test.' + COMPAT,
    'is the array or range of data against which to test X.',
    'is the value to test.',
    'is the population (known) standard deviation. If omitted, the sample standard deviation is used.',
  ],
};
