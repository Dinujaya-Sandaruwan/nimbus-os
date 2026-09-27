/** VS Code's file error codes for the desktop's (errno-style) ones. */
export type ProviderErrorCode =
  | 'EntryExists'
  | 'EntryNotFound'
  | 'EntryNotADirectory'
  | 'EntryIsADirectory'
  | 'NoPermissions'
  | 'Unknown';

export function providerErrorCode(error: unknown): ProviderErrorCode {
  // Errors from the desktop come from another realm, so no `instanceof`.
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'ENOENT':
      return 'EntryNotFound';
    case 'EEXIST':
      return 'EntryExists';
    case 'ENOTDIR':
      return 'EntryNotADirectory';
    case 'EISDIR':
      return 'EntryIsADirectory';
    case 'EACCES':
      return 'NoPermissions';
    default:
      return 'Unknown';
  }
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message);
  }
  return String(error);
}
