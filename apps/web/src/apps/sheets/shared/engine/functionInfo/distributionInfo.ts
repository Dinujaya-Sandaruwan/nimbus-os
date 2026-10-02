import type { InfoTable } from './infoTypes';

const CUMULATIVE =
  'is a logical value: for the cumulative distribution function, use TRUE; for the probability density function, use FALSE.';
const CUMULATIVE_MASS =
  'is a logical value: for the cumulative distribution function, use TRUE; for the probability mass function, use FALSE.';
const PROBABILITY =
  'is a probability associated with the distribution, a number between 0 and 1 inclusive.';
const DEG_FREEDOM =
  'is the number of degrees of freedom, a number between 1 and 10^10, excluding 10^10.';
const DEG_FREEDOM1 =
  'is the numerator degrees of freedom, a number between 1 and 10^10, excluding 10^10.';
const DEG_FREEDOM2 =
  'is the denominator degrees of freedom, a number between 1 and 10^10, excluding 10^10.';
const MEAN = 'is the arithmetic mean of the distribution.';
const STANDARD_DEV = 'is the standard deviation of the distribution, a positive number.';
const ALPHA = 'is a parameter to the distribution and must be greater than 0.';
const BETA = 'is a parameter to the distribution and must be greater than 0.';
const ACTUAL = 'is the range of data that contains observations to test against expected values.';
const EXPECTED =
  'is the range of data that contains the ratio of the product of row totals and column totals to the grand total.';
const TAILS =
  'specifies the number of distribution tails to return: one-tailed distribution = 1; two-tailed distribution = 2.';

/** Statistical functions for probability distributions and tests. */
export const DISTRIBUTION_INFO: InfoTable = {
  'BETA.DIST': [
    'x, alpha, beta, cumulative, [A], [B]',
    'Returns the beta probability distribution function.',
    'is the value between A and B at which to evaluate the function.',
    ALPHA,
    BETA,
    'is a logical value: for the cumulative distribution function, use TRUE; for the probability density function, use FALSE.',
    'is an optional lower bound to the interval of x. If omitted, A = 0.',
    'is an optional upper bound to the interval of x. If omitted, B = 1.',
  ],
  'BETA.INV': [
    'probability, alpha, beta, [A], [B]',
    'Returns the inverse of the cumulative beta probability density function (BETA.DIST).',
    'is a probability associated with the beta distribution.',
    ALPHA,
    BETA,
    'is an optional lower bound to the interval of x. If omitted, A = 0.',
    'is an optional upper bound to the interval of x. If omitted, B = 1.',
  ],
  'BINOM.DIST': [
    'number_s, trials, probability_s, cumulative',
    'Returns the individual term binomial distribution probability.',
    'is the number of successes in trials.',
    'is the number of independent trials.',
    'is the probability of success on each trial.',
    CUMULATIVE_MASS,
  ],
  'BINOM.DIST.RANGE': [
    'trials, probability_s, number_s, [number_s2]',
    'Returns the probability of a trial result using a binomial distribution.',
    'is the number of independent trials.',
    'is the probability of success on each trial.',
    'is the number of successes in trials.',
    'if provided this function returns the probability that the number of successful trials shall lie between number_s and number_s2.',
  ],
  'BINOM.INV': [
    'trials, probability_s, alpha',
    'Returns the smallest value for which the cumulative binomial distribution is greater than or equal to a criterion value.',
    'is the number of Bernoulli trials.',
    'is the probability of success on each trial, a number between 0 and 1 inclusive.',
    'is the criterion value, a number between 0 and 1 inclusive.',
  ],
  'CHISQ.DIST': [
    'x, deg_freedom, cumulative',
    'Returns the left-tailed probability of the chi-squared distribution.',
    'is the value at which you want to evaluate the distribution, a nonnegative number.',
    DEG_FREEDOM,
    'is a logical value for the function to return: the cumulative distribution function = TRUE; the probability density function = FALSE.',
  ],
  'CHISQ.DIST.RT': [
    'x, deg_freedom',
    'Returns the right-tailed probability of the chi-squared distribution.',
    'is the value at which you want to evaluate the distribution, a nonnegative number.',
    DEG_FREEDOM,
  ],
  'CHISQ.INV': [
    'probability, deg_freedom',
    'Returns the inverse of the left-tailed probability of the chi-squared distribution.',
    'is a probability associated with the chi-squared distribution, a value between 0 and 1 inclusive.',
    DEG_FREEDOM,
  ],
  'CHISQ.INV.RT': [
    'probability, deg_freedom',
    'Returns the inverse of the right-tailed probability of the chi-squared distribution.',
    'is a probability associated with the chi-squared distribution, a value between 0 and 1 inclusive.',
    DEG_FREEDOM,
  ],
  'CHISQ.TEST': [
    'actual_range, expected_range',
    'Returns the test for independence: the value from the chi-squared distribution for the statistic and the appropriate degrees of freedom.',
    ACTUAL,
    EXPECTED,
  ],
  'CONFIDENCE.NORM': [
    'alpha, standard_dev, size',
    'Returns the confidence interval for a population mean, using a normal distribution.',
    'is the significance level used to compute the confidence level, a number greater than 0 and less than 1.',
    'is the population standard deviation for the data range and is assumed to be known. Standard_dev must be greater than 0.',
    'is the sample size.',
  ],
  'CONFIDENCE.T': [
    'alpha, standard_dev, size',
    "Returns the confidence interval for a population mean, using a Student's T distribution.",
    'is the significance level used to compute the confidence level, a number greater than 0 and less than 1.',
    'is the population standard deviation for the data range and is assumed to be known. Standard_dev must be greater than 0.',
    'is the sample size.',
  ],
  'EXPON.DIST': [
    'x, lambda, cumulative',
    'Returns the exponential distribution.',
    'is the value of the function, a nonnegative number.',
    'is the parameter value, a positive number.',
    'is a logical value for the function to return: the cumulative distribution function = TRUE; the probability density function = FALSE.',
  ],
  'F.DIST': [
    'x, deg_freedom1, deg_freedom2, cumulative',
    'Returns the (left-tailed) F probability distribution (degree of diversity) for two data sets.',
    'is the value at which to evaluate the function, a nonnegative number.',
    DEG_FREEDOM1,
    DEG_FREEDOM2,
    'is a logical value for the function to return: the cumulative distribution function = TRUE; the probability density function = FALSE.',
  ],
  'F.DIST.RT': [
    'x, deg_freedom1, deg_freedom2',
    'Returns the (right-tailed) F probability distribution (degree of diversity) for two data sets.',
    'is the value at which to evaluate the function, a nonnegative number.',
    DEG_FREEDOM1,
    DEG_FREEDOM2,
  ],
  'F.INV': [
    'probability, deg_freedom1, deg_freedom2',
    'Returns the inverse of the (left-tailed) F probability distribution: if p = F.DIST(x,...), then F.INV(p,...) = x.',
    'is a probability associated with the F cumulative distribution, a number between 0 and 1 inclusive.',
    DEG_FREEDOM1,
    DEG_FREEDOM2,
  ],
  'F.INV.RT': [
    'probability, deg_freedom1, deg_freedom2',
    'Returns the inverse of the (right-tailed) F probability distribution: if p = F.DIST.RT(x,...), then F.INV.RT(p,...) = x.',
    'is a probability associated with the F cumulative distribution, a number between 0 and 1 inclusive.',
    DEG_FREEDOM1,
    DEG_FREEDOM2,
  ],
  'F.TEST': [
    'array1, array2',
    'Returns the result of an F-test, the two-tailed probability that the variances in Array1 and Array2 are not significantly different.',
    'is the first array or range of data and can be numbers or names, arrays, or references that contain numbers (blanks are ignored).',
    'is the second array or range of data and can be numbers or names, arrays, or references that contain numbers (blanks are ignored).',
  ],
  GAMMA: [
    'x',
    'Returns the Gamma function value.',
    'is the value for which you want to calculate Gamma.',
  ],
  'GAMMA.DIST': [
    'x, alpha, beta, cumulative',
    'Returns the gamma distribution.',
    'is the value at which you want to evaluate the distribution, a nonnegative number.',
    ALPHA,
    'is a parameter to the distribution, a positive number. If beta = 1, GAMMA.DIST returns the standard gamma distribution.',
    'is a logical value: return the cumulative distribution function = TRUE; return the probability mass function = FALSE or omitted.',
  ],
  'GAMMA.INV': [
    'probability, alpha, beta',
    'Returns the inverse of the gamma cumulative distribution: if p = GAMMA.DIST(x,...), then GAMMA.INV(p,...) = x.',
    'is the probability associated with the gamma distribution, a number between 0 and 1, inclusive.',
    ALPHA,
    'is a parameter to the distribution, a positive number. If beta = 1, GAMMA.INV returns the inverse of the standard gamma distribution.',
  ],
  GAMMALN: [
    'x',
    'Returns the natural logarithm of the gamma function.',
    'is the value for which you want to calculate GAMMALN, a positive number.',
  ],
  'GAMMALN.PRECISE': [
    'x',
    'Returns the natural logarithm of the gamma function.',
    'is the value for which you want to calculate GAMMALN.PRECISE, a positive number.',
  ],
  GAUSS: [
    'x',
    'Returns 0.5 less than the standard normal cumulative distribution.',
    'is the value for which you want the distribution.',
  ],
  'HYPGEOM.DIST': [
    'sample_s, number_sample, population_s, number_pop, cumulative',
    'Returns the hypergeometric distribution.',
    'is the number of successes in the sample.',
    'is the size of the sample.',
    'is the number of successes in the population.',
    'is the population size.',
    'is a logical value: for the cumulative distribution function, use TRUE; for the probability density function, use FALSE.',
  ],
  'LOGNORM.DIST': [
    'x, mean, standard_dev, cumulative',
    'Returns the lognormal distribution of x, where ln(x) is normally distributed with parameters Mean and Standard_dev.',
    'is the value at which to evaluate the function, a positive number.',
    'is the mean of ln(x).',
    'is the standard deviation of ln(x), a positive number.',
    CUMULATIVE,
  ],
  'LOGNORM.INV': [
    'probability, mean, standard_dev',
    'Returns the inverse of the lognormal cumulative distribution function of x, where ln(x) is normally distributed with parameters Mean and Standard_dev.',
    'is a probability associated with the lognormal distribution, a number between 0 and 1, inclusive.',
    'is the mean of ln(x).',
    'is the standard deviation of ln(x), a positive number.',
  ],
  'NEGBINOM.DIST': [
    'number_f, number_s, probability_s, cumulative',
    'Returns the negative binomial distribution, the probability that there will be Number_f failures before the Number_s-th success, with Probability_s probability of a success.',
    'is the number of failures.',
    'is the threshold number of successes.',
    'is the probability of a success; a number between 0 and 1.',
    CUMULATIVE_MASS,
  ],
  'NORM.DIST': [
    'x, mean, standard_dev, cumulative',
    'Returns the normal distribution for the specified mean and standard deviation.',
    'is the value for which you want the distribution.',
    MEAN,
    STANDARD_DEV,
    CUMULATIVE,
  ],
  'NORM.INV': [
    'probability, mean, standard_dev',
    'Returns the inverse of the normal cumulative distribution for the specified mean and standard deviation.',
    'is a probability corresponding to the normal distribution, a number between 0 and 1 inclusive.',
    MEAN,
    STANDARD_DEV,
  ],
  'NORM.S.DIST': [
    'z, cumulative',
    'Returns the standard normal distribution (has a mean of zero and a standard deviation of one).',
    'is the value for which you want the distribution.',
    'is a logical value for the function to return: the cumulative distribution function = TRUE; the probability density function = FALSE.',
  ],
  'NORM.S.INV': [
    'probability',
    'Returns the inverse of the standard normal cumulative distribution (has a mean of zero and a standard deviation of one).',
    'is a probability corresponding to the normal distribution, a number between 0 and 1 inclusive.',
  ],
  PHI: [
    'x',
    'Returns the value of the density function for a standard normal distribution.',
    'is the number for which you want the density of the standard normal distribution.',
  ],
  'POISSON.DIST': [
    'x, mean, cumulative',
    'Returns the Poisson distribution.',
    'is the number of events.',
    'is the expected numeric value, a positive number.',
    'is a logical value: for the cumulative Poisson probability, use TRUE; for the Poisson probability mass function, use FALSE.',
  ],
  PROB: [
    'x_range, prob_range, lower_limit, [upper_limit]',
    'Returns the probability that values in a range are between two limits or equal to a lower limit.',
    'is the range of numeric values of x with which there are associated probabilities.',
    'is the set of probabilities associated with values in X_range, values between 0 and 1 and excluding 0.',
    'is the lower bound on the value for which you want a probability.',
    'is the optional upper bound on the value. If omitted, PROB returns the probability that X_range values are equal to Lower_limit.',
  ],
  'T.DIST': [
    'x, deg_freedom, cumulative',
    "Returns the left-tailed Student's t-distribution.",
    'is the numeric value at which to evaluate the distribution.',
    'is an integer indicating the number of degrees of freedom that characterize the distribution.',
    'is a logical value: for the cumulative distribution function, use TRUE; for the probability density function, use FALSE.',
  ],
  'T.DIST.2T': [
    'x, deg_freedom',
    "Returns the two-tailed Student's t-distribution.",
    'is the numeric value at which to evaluate the distribution.',
    'is an integer indicating the number of degrees of freedom that characterize the distribution.',
  ],
  'T.DIST.RT': [
    'x, deg_freedom',
    "Returns the right-tailed Student's t-distribution.",
    'is the numeric value at which to evaluate the distribution.',
    'is an integer indicating the number of degrees of freedom that characterize the distribution.',
  ],
  'T.INV': [
    'probability, deg_freedom',
    "Returns the left-tailed inverse of the Student's t-distribution.",
    "is the probability associated with the two-tailed Student's t-distribution, a number between 0 and 1 inclusive.",
    'is a positive integer indicating the number of degrees of freedom to characterize the distribution.',
  ],
  'T.INV.2T': [
    'probability, deg_freedom',
    "Returns the two-tailed inverse of the Student's t-distribution.",
    "is the probability associated with the two-tailed Student's t-distribution, a number between 0 and 1 inclusive.",
    'is a positive integer indicating the number of degrees of freedom to characterize the distribution.',
  ],
  'T.TEST': [
    'array1, array2, tails, type',
    "Returns the probability associated with a Student's t-Test.",
    'is the first data set.',
    'is the second data set.',
    TAILS,
    'is the kind of t-test: paired = 1, two-sample equal variance (homoscedastic) = 2, two-sample unequal variance = 3.',
  ],
  'WEIBULL.DIST': [
    'x, alpha, beta, cumulative',
    'Returns the Weibull distribution.',
    'is the value at which to evaluate the function, a nonnegative number.',
    ALPHA,
    BETA,
    'is a logical value: for the cumulative distribution function, use TRUE; for the probability mass function, use FALSE.',
  ],
  'Z.TEST': [
    'array, x, [sigma]',
    'Returns the one-tailed P-value of a z-test.',
    'is the array or range of data against which to test X.',
    'is the value to test.',
    'is the population (known) standard deviation. If omitted, the sample standard deviation is used.',
  ],
};

/** Argument lines the Compatibility versions of these functions share. */
export const DISTRIBUTION_TEXT = {
  CUMULATIVE,
  CUMULATIVE_MASS,
  PROBABILITY,
  DEG_FREEDOM,
  DEG_FREEDOM1,
  DEG_FREEDOM2,
  MEAN,
  STANDARD_DEV,
  ALPHA,
  BETA,
  ACTUAL,
  EXPECTED,
  TAILS,
};
