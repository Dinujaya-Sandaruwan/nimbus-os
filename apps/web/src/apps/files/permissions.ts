/** "drwxr-xr-x" style rendering of a Unix mode. */
export function modeString(mode: number): string {
  const type = (mode & 0o170000) === 0o040000 ? 'd' : (mode & 0o170000) === 0o120000 ? 'l' : '-';
  const bits = ['r', 'w', 'x'];
  let result = type;
  for (let shift = 6; shift >= 0; shift -= 3) {
    for (let i = 0; i < 3; i++) {
      result += mode & (1 << (shift + 2 - i)) ? (bits[i] ?? '-') : '-';
    }
  }
  return result;
}
