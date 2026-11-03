/**
 * What a code fence's language word means. Kept free of parser imports so the
 * reader can decide a block stays plain without loading anything.
 */

/** Words that mean "no language at all". */
const PLAIN = new Set([
  'text',
  'txt',
  'plain',
  'plaintext',
  'none',
  'output',
  'log',
  'nohighlight',
]);

/** The names people type, mapped to the name the parser list knows. */
const ALIASES: Readonly<Record<string, string>> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  bash: 'shell',
  sh: 'shell',
  zsh: 'shell',
  fish: 'shell',
  console: 'shell',
  terminal: 'shell',
  shellsession: 'shell',
  // .env files are key=value lines with # comments, exactly what the properties parser reads.
  env: 'properties',
  dotenv: 'properties',
  conf: 'properties',
  docker: 'dockerfile',
  containerfile: 'dockerfile',
  yml: 'yaml',
  py: 'python',
  python3: 'python',
  htm: 'html',
  svg: 'xml',
  jsonc: 'json',
  md: 'markdown',
  rb: 'ruby',
  rs: 'rust',
  golang: 'go',
  kt: 'kotlin',
  cs: 'c#',
  csharp: 'c#',
  cpp: 'c++',
  ps1: 'powershell',
  psql: 'postgresql',
  postgres: 'postgresql',
  gql: 'graphql',
};

/**
 * The language a fence asks for, or null when it should stay plain. Accepts
 * the whole info string, since fences can carry more after the language.
 */
export function normalizeLanguage(info: string): string | null {
  const word =
    info
      .trim()
      .split(/[\s,{:]/)[0]
      ?.toLowerCase() ?? '';
  if (!word || PLAIN.has(word)) return null;
  return ALIASES[word] ?? word;
}
