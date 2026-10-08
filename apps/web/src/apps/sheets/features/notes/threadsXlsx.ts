import { cellName } from '../../shared/model/address';
import { commentsInOrder, type CommentPost, type CommentThread } from '../../shared/model/comment';
import { parseSqref } from '../../shared/model/rangeList';
import type {
  SheetReadContext,
  SheetWriteContext,
  WorkbookWriteContext,
} from '../../shared/ooxml/extension';
import type { PackageReader } from '../../shared/ooxml/package';
import { attr, el, findAll, NS, part, text, textOf } from '../../shared/ooxml/xml';

export const REL_THREADED =
  'http://schemas.microsoft.com/office/2017/10/relationships/threadedComment';
export const REL_PERSON = 'http://schemas.microsoft.com/office/2017/10/relationships/person';
const THREADED_NS = 'http://schemas.microsoft.com/office/spreadsheetml/2018/threadedcomments';
const THREADED_TYPE = 'application/vnd.ms-excel.threadedcomments+xml';
const PERSON_TYPE = 'application/vnd.ms-excel.person+xml';
export const PERSONS_PATH = 'xl/persons/person.xml';

/** The legacy author Excel gives a thread's stand-in note: `tc=` and the thread's id. */
const PLACEHOLDER = 'tc=';

/**
 * A person's id, made from their name so every sheet and the person list
 * agree on it without passing it around: a braced GUID from four FNV-1a
 * hashes of the name.
 */
export function personId(name: string): string {
  const hex = [0x811c9dc5, 0x01000193, 0x2166136, 0x5bd1e995]
    .map((seed) => {
      let hash = seed >>> 0;
      for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
      return hash.toString(16).toUpperCase().padStart(8, '0');
    })
    .join('');
  return `{${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}}`;
}

/**
 * The note Excel writes in the legacy comments part for each thread, so
 * older versions show something: its author marks it as the thread's.
 */
export function placeholder(thread: CommentThread): { author: string; text: string } {
  const [first, ...replies] = thread.posts;
  const lines = [
    '[Threaded comment]',
    '',
    'Your version of Excel allows you to read this threaded comment; however, any edits to it will get removed if the file is opened in a newer version of Excel. Learn more: https://go.microsoft.com/fwlink/?linkid=870924',
    '',
    'Comment:',
    `    ${first?.text ?? ''}`,
    ...replies.flatMap((reply) => ['Reply:', `    ${reply.text}`]),
  ];
  return { author: `${PLACEHOLDER}${first?.id ?? ''}`, text: lines.join('\n') };
}

/** Whether a legacy comment is a thread's stand-in, which threads are read from instead. */
export const isPlaceholder = (author: string): boolean => author.startsWith(PLACEHOLDER);

/** Writes the sheet's `xl/threadedComments/threadedCommentN.xml` and points the sheet at it. */
export function writeThreads(ctx: SheetWriteContext, threads: readonly CommentThread[]): void {
  const posts = threads.flatMap((thread) => {
    const ref = cellName(thread.row, thread.col);
    const parentId = thread.posts[0]?.id;
    return thread.posts.map((post, index) =>
      el(
        'threadedComment',
        {
          ref,
          dT: post.date,
          personId: personId(post.author),
          id: post.id,
          parentId: index ? parentId : undefined,
          done: !index && thread.resolved ? 1 : undefined,
        },
        el('text', {}, text(post.text)),
      ),
    );
  });
  const path = ctx.pkg.freePath('xl/threadedComments/threadedComment', '.xml');
  ctx.pkg.addPart(
    path,
    THREADED_TYPE,
    part(el('ThreadedComments', { xmlns: THREADED_NS, 'xmlns:x': NS.main }, ...posts)),
  );
  ctx.addRel(REL_THREADED, path);
}

/** Writes `xl/persons/person.xml`, everyone who posted in the workbook's threads. */
export function writePersons(ctx: WorkbookWriteContext): void {
  const names = new Set(
    ctx.workbook.sheets.flatMap((sheet) =>
      (sheet.comments ?? []).flatMap((thread) => thread.posts.map((post) => post.author)),
    ),
  );
  if (!names.size) return;
  const people = [...names].sort().map((name) =>
    el('person', {
      displayName: name,
      id: personId(name),
      userId: name,
      providerId: 'None',
    }),
  );
  ctx.pkg.addPart(
    PERSONS_PATH,
    PERSON_TYPE,
    part(el('personList', { xmlns: THREADED_NS, 'xmlns:x': NS.main }, ...people)),
  );
  ctx.addRel(REL_PERSON, PERSONS_PATH);
}

/** Display names by person id, from every person part in the package. */
const peopleOf = new WeakMap<PackageReader, Map<string, string>>();

function people(pkg: PackageReader): Map<string, string> {
  let found = peopleOf.get(pkg);
  if (!found) {
    found = new Map();
    for (const path of pkg.paths())
      if (/^xl\/persons\/[^/]+\.xml$/i.test(path))
        for (const person of findAll(pkg.xml(path), 'person'))
          found.set(attr(person, 'id') ?? '', attr(person, 'displayName') ?? '');
    peopleOf.set(pkg, found);
  }
  return found;
}

/** The sheet's threads, from its threaded comments parts. */
export function readThreads(ctx: SheetReadContext): CommentThread[] {
  const names = people(ctx.pkg);
  const threads = new Map<string, CommentThread>();
  for (const rel of ctx.rels.values()) {
    if (rel.type !== REL_THREADED) continue;
    for (const element of findAll(ctx.pkg.xml(rel.target), 'threadedComment')) {
      const id = attr(element, 'id');
      if (!id) continue;
      const post: CommentPost = {
        id,
        author: names.get(attr(element, 'personId') ?? '') ?? '',
        text: textOf(findAll(element, 'text')[0]),
        date: attr(element, 'dT') ?? '',
      };
      const parent = attr(element, 'parentId');
      if (parent) {
        threads.get(parent)?.posts.push(post);
        continue;
      }
      const ref = parseSqref(attr(element, 'ref'))[0];
      if (!ref) continue;
      threads.set(id, {
        row: ref.top,
        col: ref.left,
        posts: [post],
        ...(attr(element, 'done') === '1' && { resolved: true }),
      });
    }
  }
  return commentsInOrder([...threads.values()]);
}
