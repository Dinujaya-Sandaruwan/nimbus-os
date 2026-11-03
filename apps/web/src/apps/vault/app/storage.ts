/** Small remembered things for each vault. They can go missing, and nothing depends on them. */

const keyOf = (root: string, what: string) => `vault:${root}:${what}`;

export function loadStored(root: string, what: string): unknown {
  try {
    const raw = localStorage.getItem(keyOf(root, what));
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveStored(root: string, what: string, value: unknown): void {
  try {
    localStorage.setItem(keyOf(root, what), JSON.stringify(value));
  } catch {
    // Private windows and full storage: it just won't be remembered.
  }
}
