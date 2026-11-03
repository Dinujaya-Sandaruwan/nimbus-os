import { describe, expect, it } from 'vitest';

import { highlightSegments, parserForFence, loadParser } from './engine';
import styles from './highlight.module.css';
import { cachedHighlight, canHighlight, highlightCode, MAX_HIGHLIGHT_CHARS } from './highlight';
import { normalizeLanguage } from './languages';

const classOf = async (code: string, language: string, text: string) => {
  const segments = await highlightSegments(code, language);
  return segments?.find((segment) => segment.text === text)?.className ?? null;
};

describe('normalizeLanguage', () => {
  it.each([
    ['js', 'javascript'],
    ['JS', 'javascript'],
    ['ts', 'typescript'],
    ['sh', 'shell'],
    ['bash', 'shell'],
    ['shell', 'shell'],
    ['zsh', 'shell'],
    ['env', 'properties'],
    ['docker', 'dockerfile'],
    ['Dockerfile', 'dockerfile'],
    ['yml', 'yaml'],
    ['py', 'python'],
    ['tsx', 'tsx'],
    ['jsx', 'jsx'],
    ['php', 'php'],
    ['prisma', 'prisma'],
  ])('reads %s as %s', (word, language) => {
    expect(normalizeLanguage(word)).toBe(language);
  });

  it('keeps only the language from a longer fence line', () => {
    expect(normalizeLanguage('  ts title="a.ts"')).toBe('typescript');
    expect(normalizeLanguage('js{1,3}')).toBe('javascript');
  });

  it.each(['', '  ', 'text', 'TXT', 'plain', 'none'])('leaves %j plain', (word) => {
    expect(normalizeLanguage(word)).toBeNull();
  });
});

describe('every fence the vault uses gets a parser', () => {
  it.each([
    'bash',
    'php',
    'javascript',
    'html',
    'typescript',
    'json',
    'dart',
    'scss',
    'css',
    'jsx',
    'java',
    'env',
    'yaml',
    'tsx',
    'dockerfile',
    'xml',
    'js',
    'python',
    'prisma',
  ])('%s', async (language) => {
    expect(await loadParser(language)).not.toBeNull();
  });
});

describe('highlightSegments', () => {
  it('colours keywords, strings and comments', async () => {
    const code = 'const a = "hi"; // note';
    expect(await classOf(code, 'js', 'const')).toBe(styles.keyword);
    expect(await classOf(code, 'js', '"hi"')).toBe(styles.string);
    expect(await classOf(code, 'js', '// note')).toBe(styles.comment);
  });

  it('gives back exactly the text it was given', async () => {
    const code = 'if true; then\n  echo "a b"\nfi\n\n# done\n';
    const segments = await highlightSegments(code, 'bash');
    expect(segments?.map((segment) => segment.text).join('')).toBe(code);
  });

  it('reads PHP without an opening tag as PHP', async () => {
    expect(await classOf('function a() { return 1; }', 'php', 'function')).toBe(styles.keyword);
  });

  it('reads PHP inside HTML when there is an opening tag', async () => {
    const code = '<div><?php echo 1; ?></div>';
    expect(await classOf(code, 'php', 'echo')).toBe(styles.keyword);
    expect(await classOf(code, 'php', 'div')).toBe(styles.tag);
  });

  it('colours a Prisma schema', async () => {
    const code = 'model User {\n  id Int @id\n}';
    expect(await classOf(code, 'prisma', 'model')).toBe(styles.keyword);
    expect(await classOf(code, 'prisma', 'Int')).toBe(styles.type);
    expect(await classOf(code, 'prisma', '@id')).toBe(styles.meta);
  });

  it('reads an env file as keys and values', async () => {
    const segments = await highlightSegments('# a\nKEY=value', 'env');
    expect(segments?.some((segment) => segment.className === styles.comment)).toBe(true);
  });

  it('stays plain for a language nobody knows', async () => {
    expect(await highlightSegments('whatever', 'klingon')).toBeNull();
    expect(await highlightSegments('whatever', 'text')).toBeNull();
  });

  it('stops part way when the block goes away', async () => {
    const stop = new AbortController();
    const work = highlightSegments('const a = 1;\n'.repeat(5000), 'js', stop.signal);
    stop.abort();
    expect(await work).toBeNull();
  });

  it('copes with a big block', async () => {
    const code = 'const a = 1;\n'.repeat(2000);
    const segments = await highlightSegments(code, 'js');
    expect(segments?.map((segment) => segment.text).join('')).toBe(code);
  });
});

describe('parserForFence', () => {
  it('has nothing for plain or unknown fences', () => {
    expect(parserForFence('text')).toBeNull();
    expect(parserForFence('klingon')).toBeNull();
  });

  it('gives a stand-in until the language has loaded, then the real parser', async () => {
    expect(parserForFence('xml')).not.toBeNull();
    const real = await loadParser('xml');
    expect(parserForFence('xml')).toBe(real);
  });
});

describe('highlightCode', () => {
  it('remembers what it has coloured', async () => {
    const code = 'let remembered = 1;';
    expect(cachedHighlight(code, 'js')).toBeNull();
    const segments = await highlightCode(code, 'js');
    expect(segments).not.toBeNull();
    expect(cachedHighlight(code, 'js')).toBe(segments);
    expect(cachedHighlight(code, 'javascript')).toBe(segments);
  });

  it('leaves oversized blocks plain without trying', async () => {
    const code = 'x'.repeat(MAX_HIGHLIGHT_CHARS + 1);
    expect(canHighlight(code, 'js')).toBe(false);
    expect(await highlightCode(code, 'js')).toBeNull();
  });

  it('does nothing once aborted', async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await highlightCode('let aborted = 1;', 'js', stop.signal)).toBeNull();
  });
});
