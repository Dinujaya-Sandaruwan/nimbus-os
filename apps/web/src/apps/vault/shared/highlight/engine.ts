import { LanguageDescription, ParseContext } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { Parser, type Input, type PartialParse, type TreeFragment } from '@lezer/common';
import { highlightTree } from '@lezer/highlight';

import { normalizeLanguage } from './languages';
import { prismaLanguage } from './prisma';
import { codeHighlighter } from './tags';

/** A run of code text, and the colour class it has if any. */
export interface Segment {
  text: string;
  className: string | null;
}

/** How long to hold the main thread before letting the page breathe. */
const SLICE_MS = 8;
const STEPS_BETWEEN_CLOCK_CHECKS = 64;
const COLOURING_CHUNK = 16_384;

/**
 * Most fenced PHP in notes has no opening tag, and the stock grammar reads that
 * as HTML. So look at the block itself and pick the matching flavour.
 */
class PhpParser extends Parser {
  constructor(
    private readonly bare: Parser,
    private readonly tagged: Parser,
  ) {
    super();
  }

  createParse(
    input: Input,
    fragments: readonly TreeFragment[],
    ranges: readonly { from: number; to: number }[],
  ): PartialParse {
    const from = ranges[0]?.from ?? 0;
    const to = ranges[ranges.length - 1]?.to ?? input.length;
    const opened = input.read(from, Math.min(to, from + 4096)).includes('<?');
    return (opened ? this.tagged : this.bare).createParse(input, fragments, ranges);
  }
}

let phpParser: Promise<Parser> | null = null;

function loadPhp(): Promise<Parser> {
  phpParser ??= import('@codemirror/lang-php').then(
    ({ php }) =>
      new PhpParser(
        php({ plain: true, baseLanguage: null }).language.parser,
        php().language.parser,
      ),
  );
  return phpParser;
}

function descriptionFor(language: string): LanguageDescription | null {
  return LanguageDescription.matchLanguageName(languages, language, false);
}

/** Parsers already loaded, so the editor can use them without waiting a turn. */
const loaded = new Map<string, Parser | null>();
const loading = new Map<string, Promise<Parser | null>>();

/** The parser for a language name, loading its chunk the first time; null if there isn't one. */
export function loadParser(info: string): Promise<Parser | null> {
  const language = normalizeLanguage(info);
  if (!language) return Promise.resolve(null);
  const known = loaded.get(language);
  if (known !== undefined) return Promise.resolve(known);
  const pending = loading.get(language);
  if (pending) return pending;

  let parser: Promise<Parser | null>;
  if (language === 'php') parser = loadPhp();
  else if (language === 'prisma') parser = Promise.resolve(prismaLanguage.parser);
  else {
    const description = descriptionFor(language);
    parser = description
      ? description.load().then((support) => support.language.parser)
      : Promise.resolve(null);
  }
  const settled = parser
    .catch(() => null)
    .then((result) => {
      loaded.set(language, result);
      loading.delete(language);
      return result;
    });
  loading.set(language, settled);
  return settled;
}

/**
 * The parser for a fence inside the editor. Until a language has loaded, CM's
 * skipping parser leaves the block plain and re-parses it once the load lands.
 */
export function parserForFence(info: string): Parser | null {
  const language = normalizeLanguage(info);
  if (!language) return null;
  const known = loaded.get(language);
  if (known !== undefined) return known;
  if (language !== 'php' && language !== 'prisma' && !descriptionFor(language)) return null;
  return ParseContext.getSkippingParser(loadParser(info).then(() => undefined));
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Colours a block of code a little at a time, so a huge block can't freeze the
 * page. Null if the language has no parser or the signal fired part way.
 */
export async function highlightSegments(
  code: string,
  info: string,
  signal?: AbortSignal,
): Promise<Segment[] | null> {
  const parser = await loadParser(info);
  if (!parser || signal?.aborted) return null;

  const parse = parser.startParse(code);
  let deadline = performance.now() + SLICE_MS;
  const pause = async () => {
    if (performance.now() < deadline) return;
    await nextTask();
    deadline = performance.now() + SLICE_MS;
  };

  let tree = null;
  while (!tree) {
    for (let step = 0; step < STEPS_BETWEEN_CLOCK_CHECKS && !tree; step++) tree = parse.advance();
    if (!tree) {
      await pause();
      if (signal?.aborted) return null;
    }
  }

  const segments: Segment[] = [];
  let reached = 0;
  const push = (text: string, className: string | null) => {
    const last = segments[segments.length - 1];
    if (last?.className === className) last.text += text;
    else segments.push({ text, className });
  };
  for (let from = 0; from < code.length; from += COLOURING_CHUNK) {
    highlightTree(
      tree,
      codeHighlighter,
      (start, end, classes) => {
        if (start > reached) push(code.slice(reached, start), null);
        push(code.slice(start, end), classes);
        reached = end;
      },
      from,
      Math.min(code.length, from + COLOURING_CHUNK),
    );
    await pause();
    if (signal?.aborted) return null;
  }
  if (reached < code.length) push(code.slice(reached), null);
  return segments;
}
