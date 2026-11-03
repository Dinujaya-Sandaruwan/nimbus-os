// What goes into the projects pack: which files are worth carrying, which must
// never leave the machine, and how credentials inside source files are removed.
// See pack-projects.mjs.

/** Generated or installed folders, left out of folders that aren't git repositories. */
export const GENERATED_DIRS = new Set([
  '.build',
  '.cache',
  '.dart_tool',
  '.expo',
  '.gradle',
  '.idea',
  '.mypy_cache',
  '.next',
  '.nuxt',
  '.parcel-cache',
  '.pub-cache',
  '.pytest_cache',
  '.ruff_cache',
  '.svelte-kit',
  '.turbo',
  '.venv',
  '.vite',
  'DerivedData',
  'Pods',
  '__pycache__',
  'bower_components',
  'build',
  'coverage',
  'dist',
  'env',
  'node_modules',
  'out',
  'site-packages',
  'target',
  'vendor',
  'venv',
  'xcuserdata',
]);

/** Installed, not written: left out even where git would keep them. */
const INSTALLED_DIRS = new Set([
  '.dart_tool',
  '.gradle',
  '.next',
  '.venv',
  'DerivedData',
  'Pods',
  '__pycache__',
  'bower_components',
  'node_modules',
  'site-packages',
  'venv',
  'xcuserdata',
]);

/** Folders that exist to hold credentials or a database's contents. */
const PRIVATE_DIRS = new Set(['.aws', '.gnupg', '.secrets', '.ssh', 'secrets']);
const DUMP_DIR = /(dump|(database|db)[ _-]?backups?)$/i;

/** Never carried, git repository or not: dependencies, private folders, macOS's own files. */
export function isAlwaysSkipped(name) {
  return (
    INSTALLED_DIRS.has(name) ||
    PRIVATE_DIRS.has(name) ||
    DUMP_DIR.test(name) ||
    name === '.DS_Store' ||
    name === 'Icon\r' ||
    name.startsWith('._')
  );
}

/** A browser's profile folder, going by the files every Chromium profile has. */
function isBrowserProfile(tree) {
  if (tree['Local State'] === null) return true;
  const profile = tree.Default ?? tree;
  return profile !== null && profile.Preferences === null && 'Cookies' in profile;
}

/**
 * Removes browser profiles from a tree of { name: subtree, or null for a file }
 * and returns the paths removed. Automation scripts keep signed-in profiles next
 * to the code, with cookies, saved logins and whole message stores inside.
 */
export function removeBrowserProfiles(tree, parent = '') {
  const removed = [];
  for (const [name, sub] of Object.entries(tree)) {
    if (sub === null) continue;
    if (isBrowserProfile(sub)) {
      Reflect.deleteProperty(tree, name);
      removed.push(parent + name);
    } else {
      removed.push(...removeBrowserProfiles(sub, `${parent}${name}/`));
    }
  }
  return removed;
}

const SECRET_FILE =
  /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|jks|keystore|crx|mobileprovision|ppk|kdbx)|id_(rsa|dsa|ecdsa|ed25519)|credentials(\.json)?|.*service[-_]?account.*\.json|google-services\.json|GoogleService-Info\.plist|\.npmrc|\.netrc|\.pypirc|secrets?\..*|token\.json|auth\.json)$/i;
const SECRET_TEMPLATE = /\.(example|sample|template|dist)$/i;

/** Whether a file, going by its name, holds credentials rather than project code. */
export function isSecretFile(name) {
  return SECRET_FILE.test(name) && !SECRET_TEMPLATE.test(name);
}

const PRIVATE_DATA =
  /(\.(db|sqlite3?)(-(journal|shm|wal))?|\.(bak|bson|dmp|dump|har|log)|(^|[-_.])dump\.json|accounts?\.(csv|xlsx?)|^settings\.local\.json)$/i;
/** Whatever these hold can't be scanned for credentials, so they don't travel. */
const ARCHIVE = /\.(7z|gz|rar|tar|tgz|xz|zip)$/i;

/** Whether a file holds what an app or a person stored, rather than project code. */
export function isPrivateData(name) {
  return PRIVATE_DATA.test(name) || ARCHIVE.test(name);
}

const REDACTED = 'REDACTED';

/**
 * Values that sit where a password would and can't be one: the name of another
 * setting ('DB_PASSWORD' => 'admin_password') or a version ("passwd": "^1.0.0").
 */
const NOT_A_SECRET = /^([a-z_]*pass(word|wd)|[\^~]?\d+\.\d+(\.\d+)?)$/;

/** Keep the first group, whatever surrounds the credential, and replace the rest. */
const CREDENTIALS = [
  {
    kind: 'private key',
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    replace: () => REDACTED,
  },
  { kind: 'AWS key', pattern: /\bAKIA[0-9A-Z]{16}\b/g, replace: () => REDACTED },
  { kind: 'Google key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g, replace: () => REDACTED },
  { kind: 'API key', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g, replace: () => REDACTED },
  {
    kind: 'GitHub token',
    pattern: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g,
    replace: () => REDACTED,
  },
  { kind: 'Slack token', pattern: /\bxox[abeprs]-[A-Za-z0-9-]{10,}\b/g, replace: () => REDACTED },
  { kind: 'Stripe key', pattern: /\b[rs]k_live_[A-Za-z0-9]{10,}\b/g, replace: () => REDACTED },
  {
    kind: 'SendGrid key',
    pattern: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g,
    replace: () => REDACTED,
  },
  {
    kind: 'Telegram token',
    pattern: /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b/g,
    replace: () => REDACTED,
  },
  {
    kind: 'web token',
    pattern: /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\b/g,
    replace: () => REDACTED,
  },
  {
    kind: 'Google sign-in secret',
    pattern: /\b(GOCSPX-[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{20,})\b/g,
    replace: () => REDACTED,
  },
  { kind: 'Meta token', pattern: /\bEAA[A-Za-z0-9]{40,}\b/g, replace: () => REDACTED },
  {
    kind: 'setting in a script',
    pattern:
      /^(\s*(?:export\s+)?[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY)[A-Z0-9_]*=)([^\s"'$<{#][^\s]{5,})/gm,
    replace: (_match, before) => `${before}${REDACTED}`,
  },
  {
    kind: 'database password',
    pattern:
      /\b((?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqp):\/\/[^\s:@/'"]+:)[^\s@/'"]+(@)/g,
    replace: (_match, before, after) => `${before}${REDACTED}${after}`,
  },
  {
    kind: 'password or key in code',
    pattern:
      /((?:api[_-]?key|apikey|api[_-]?secret|secret[_-]?key|client[_-]?secret|auth[_-]?token|access[_-]?token|password|passwd|\bpwd)["']?\s*(?:=>|:|=)\s*["'])([^"'\s$<{][^"'\s]{5,})(["'])/gi,
    replace: (match, before, value, after) =>
      NOT_A_SECRET.test(value) ? match : `${before}${REDACTED}${after}`,
  },
];

/** Generated listings whose long strings look like credentials and aren't. */
const NOT_SCANNED = /(\.min\.(js|css)|\.map|lock\.json|lock\.yaml|\.lock)$/i;

/**
 * Removes credentials from a text file. Returns the cleaned text and the kinds
 * of credential found (never their values), or null when there's nothing to do
 * or the file isn't text. Matches holding a value in `keep` stay: demo passwords
 * that a project's README documents would otherwise stop it working.
 */
export function redactCredentials(name, data, { keep = [] } = {}) {
  if (NOT_SCANNED.test(name) || data.includes(0)) return null;
  const text = data.toString('utf8');
  let clean = text;
  const kinds = [];
  for (const { kind, pattern, replace } of CREDENTIALS) {
    const next = clean.replace(pattern, (match, ...groups) =>
      keep.some((value) => match.includes(value)) ? match : replace(match, ...groups),
    );
    if (next !== clean) kinds.push(kind);
    clean = next;
  }
  return kinds.length ? { text: clean, kinds } : null;
}

/** Already compressed, so a stronger setting would only cost time. */
export const COMPRESSED =
  /\.(7z|avif|deb|dmg|gif|gz|heic|jpe?g|m4a|mov|mp3|mp4|ogg|pack|png|rar|tgz|wasm|webm|webp|woff2?|xz|zip|zst)$/i;
