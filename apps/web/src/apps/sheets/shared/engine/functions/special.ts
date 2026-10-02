/**
 * Special functions behind the Math & Trig and Statistical categories:
 * factorials, binomial coefficients, the gamma and beta functions and
 * their incomplete forms, the error function, and a root finder for
 * inverting distributions. Pure numerics, no worksheet types.
 */

const FACTORIALS: number[] = [1];
for (let n = 1; n <= 170; n++) FACTORIALS.push((FACTORIALS[n - 1] ?? 1) * n);

/** n! for a whole n from 0; Infinity past 170!. */
export function factorial(n: number): number {
  return n > 170 ? Infinity : (FACTORIALS[n] ?? NaN);
}

/**
 * The binomial coefficient n choose k for whole 0 <= k <= n, exact while it
 * fits in a double's 53 bits: each step's product is divisible by i.
 */
export function combin(n: number, k: number): number {
  const j = Math.min(k, n - k);
  if (j < 0) return 0;
  // Past this many factors the result overflows whatever n is.
  if (j > 1100) return Infinity;
  let c = 1;
  for (let i = 1; i <= j; i++) c = (c * (n - j + i)) / i;
  return Math.round(c);
}
