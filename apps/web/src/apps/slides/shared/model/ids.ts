let next = 1;

/** A short id, unique within this session and those of files read so far. */
export function newId(prefix = 'e'): string {
  return `${prefix}${Date.now().toString(36)}${(next++).toString(36)}`;
}

/** A name for a new element, numbered past those on the surface: "Rectangle 3". */
export function nextName(base: string, taken: readonly { name: string }[]): string {
  let highest = 0;
  for (const { name } of taken) {
    const match = /(\d+)$/.exec(name);
    if (match?.[1] && name.startsWith(base)) highest = Math.max(highest, Number(match[1]));
  }
  return `${base} ${highest + 1}`;
}
