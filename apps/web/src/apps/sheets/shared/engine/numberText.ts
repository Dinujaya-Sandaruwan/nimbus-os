/**
 * A number as Excel spells it when a formula turns it into text (`&`,
 * CONCAT, LEN) or prints it in a formula: up to 15 significant digits,
 * trailing zeros dropped, and scientific notation (`1.5E+20`) for numbers
 * of 1E+15 and up or below 1E-9, where plain digits would run long.
 */
export function numberToText(n: number): string {
  if (n === 0 || Object.is(n, -0)) return '0';
  if (!Number.isFinite(n)) return n > 0 ? '1E+308' : '-1E+308';
  const [mantissa = '0', expText = '0'] = n.toExponential(14).split('e');
  const exponent = Number(expText);
  const negative = mantissa.startsWith('-');
  const digits = mantissa.replace(/[-.]/g, '').replace(/0+$/, '') || '0';
  const sign = negative ? '-' : '';
  if (exponent >= 15 || exponent < -9) {
    const tail = digits.length > 1 ? `.${digits.slice(1)}` : '';
    const expDigits = String(Math.abs(exponent)).padStart(2, '0');
    return `${sign}${digits.charAt(0)}${tail}E${exponent < 0 ? '-' : '+'}${expDigits}`;
  }
  if (exponent < 0) return `${sign}0.${'0'.repeat(-exponent - 1)}${digits}`;
  const whole = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
  const fraction = digits.slice(exponent + 1);
  return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}
