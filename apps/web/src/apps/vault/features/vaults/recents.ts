/** The vaults opened lately on this computer, shared by every Vault window. */

const KEY = 'vault:recent-vaults';
const LIMIT = 8;

/** The list with this vault first, and the oldest dropped once it's full. */
export function withRecent(list: readonly string[], root: string): string[] {
  return [root, ...list.filter((other) => other !== root)].slice(0, LIMIT);
}

export function loadRecentVaults(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    if (!Array.isArray(stored)) return [];
    return stored.filter((path): path is string => typeof path === 'string');
  } catch {
    return [];
  }
}

function store(list: readonly string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private windows and full storage: it just won't be remembered.
  }
}

export function rememberVault(root: string): void {
  store(withRecent(loadRecentVaults(), root));
}

export function forgetVault(root: string): void {
  store(loadRecentVaults().filter((other) => other !== root));
}
