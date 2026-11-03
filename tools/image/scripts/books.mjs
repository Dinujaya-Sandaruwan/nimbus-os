// The rules of the books pack, free of any file handling: what a book is
// called, going by its metadata and failing that its file name, and what's
// inside an EPUB. pack-books.mjs does the rest.
//
// The cover rules here match apps/web/src/system/books/epub-cover.ts, which
// does the same for books added to a machine later.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webApp = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web');
const { strFromU8, unzipSync } = createRequire(join(webApp, 'package.json'))('fflate');

/** Room for a sidecar's extra extension, within the 255 bytes of a file name. */
const MAX_NAME_BYTES = 200;

const ENTITIES = { amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"' };

function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole;
    const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
}

/** Plain text from a metadata value: entities decoded, typographic marks made plain. */
function plainText(raw) {
  return decodeEntities(raw.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/<[^>]+>/g, ''))
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s[–—]\s/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Marks that download sites add to a file's name, or sometimes its title. */
const SITE_MARKS = [
  /^pdfcoffee\.com_/i,
  /\s*\(?\bz-?lib(?:rary)?(?:\.(?:io|org))?\b\)?/gi,
  /\s*-\s*libgen\.\w+/gi,
  /(?:-\d+)?-pdf-free$/i,
  /\s*\(v\d+(?:\.\d+)*\)/gi,
  /\s*\(\d\)(?=\s*$)/,
  /\s*\b[0-9a-f]{32}\b/gi,
  /\s*\bAnna's Archive\b/gi,
];

function stripSiteMarks(text) {
  return SITE_MARKS.reduce((clean, mark) => clean.replace(mark, ''), text).trim();
}

/** An edition's note, not part of the title. */
const EDITION = /,?\s*\(?(?:(?:revised|expanded|updated|new|\d+(?:st|nd|rd|th)|\w+)(?: and updated)? edition|expanded and updated|revised and updated)\)?\s*$/i;

/** The title alone: no subtitle, edition or site mark. */
export function cleanTitle(raw) {
  let title = stripSiteMarks(plainText(raw));
  // "[Name 01] • Rest" is a catalogue's way to write a series entry.
  title = title.replace(/^\[([^\]]+?)\s+\d+\]\s*[•·]\s*.*$/, '$1');
  title = title.replace(/_\s+/g, ': ');
  const subtitle = /:\s|\s-\s|\s--\s/.exec(title);
  if (subtitle && subtitle.index > 0) title = title.slice(0, subtitle.index);
  title = title.replace(EDITION, '');
  return title.replace(/[\s,.;:_-]+$/, '').trim();
}

/** A title that is really a file name, a placeholder or a typesetter's note. */
export function isJunkTitle(title) {
  const text = title.trim();
  return (
    !text ||
    /\.(azw3?|docx?|epub|indd|mobi|p65|pdf|qxd|rtf|txt)\b/i.test(text) ||
    /libgen|z-?lib|pdfcoffee/i.test(text) ||
    // Downloads write "Title: Subtitle" in a file name as "Title_ Subtitle".
    /\w_\s/.test(text) ||
    /^(unknown|untitled)\b/i.test(text) ||
    /printomatic|microsoft word|acrobat|^document\d*$/i.test(text)
  );
}

function titleCaseWord(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'for', 'in', 'of', 'on', 'or', 'the', 'to']);

function titleCase(text) {
  return text
    .split(' ')
    .map((word, index) => (index > 0 && SMALL_WORDS.has(word) ? word : titleCaseWord(word)))
    .join(' ');
}

/** One writer's name in reading order, or undefined when there's no real name. */
export function cleanAuthor(raw) {
  let names = plainText(raw ?? '').replace(/\[[^\]]*\]/g, ' ');
  [names] = names.split(/\s*;\s*|\s*&\s*|\s+and\s+|_(?=\s*\w)/);
  let author = (names ?? '')
    .replace(/,?\s*\b(?:Ph\.?\s?D|M\.?\s?D|Jr|Sr)\b\.?/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,]+$/, '')
    .trim();
  if (!author || /^(unknown|anonymous|n\/a)$/i.test(author) || /\.(com|net|org)\b/i.test(author)) {
    return undefined;
  }
  const comma = author.indexOf(',');
  if (comma > 0) {
    const first = author.slice(0, comma).trim();
    const rest = author.slice(comma + 1).trim();
    const restWords = rest.split(/[\s,]+/).filter(Boolean);
    // "Graham Ann, Lee Bo" is two people; "Lee, Bo" and "Lee, Bo, Ann" are one, backwards.
    author =
      first.split(' ').length >= 2 && restWords.length >= 2
        ? first
        : `${restWords.join(' ')} ${first}`.trim();
  }
  return author === author.toLowerCase() ? titleCase(author) : author;
}

/** Whether "X - Y" in a file name has the writer first, as catalogue downloads do. */
function looksLikePerson(text) {
  if (/,/.test(text)) return true;
  const words = text.split(' ');
  return (
    words.length >= 2 &&
    words.length <= 5 &&
    !/^(the|a|an)$/i.test(words[0]) &&
    !/\d/.test(text) &&
    words.every((word) => /^[\p{Lu}]/u.test(word) || /^(de|van|von|der|don|bin)$/.test(word))
  );
}

/** What a file's name says about the book. The name is all a badly made file has. */
export function parseFileName(fileName) {
  let base = stripSiteMarks(fileName.replace(/\.[a-z\d]{2,5}$/i, '').normalize('NFC'));
  base = base.replace(/\(\s*\)/g, '').trim();
  // A leading "Publisher._" and "(Series)" or "[Series]".
  base = base.replace(/^[^_()[\]]{2,40}\._(?=\S)/, '');
  base = base.replace(/^[([][^)\]]{3,}[)\]]\s*/, '');

  // "Title -- Author -- year -- publisher ...".
  const fields = base.split(/\s+--\s+/);
  if (fields.length >= 2) {
    return named(fields[0], fields[1]);
  }

  // A trailing "-Publisher (2010)", "(2010, Publisher)" or "(2010_2012)".
  base = base.replace(/-(?=\S)[^-()]+\(\d{4}(?:_\d{4})?\)\s*$/, '');
  base = base.replace(/\s*\(\d{4}[^)]*\)\s*$/, '');
  base = base.replace(/\s*\([^)]*\bseries\)\s*$/i, '');
  base = base.replace(/(\d)pdf$/i, '$1').trim();

  // Nothing but single words joined up: file_name_like_this.
  if (!/\s/.test(base)) base = base.replace(/[_-]+/g, ' ').trim();

  const dashed = /^(.+?)\s+-\s+(.+)$/.exec(base);
  if (dashed) {
    const [, left, right] = dashed;
    return looksLikePerson(left) ? named(right, left) : named(left, right);
  }
  const brackets = /^(.+\S)\s*\(([^()]+)\)$/.exec(base);
  if (brackets) return named(brackets[1], brackets[2]);
  const by = /^(.+\S)\s+by\s+(\p{Lu}.+)$/u.exec(base);
  if (by) return named(by[1], by[2]);
  return named(base);
}

function named(title, author) {
  const clean = cleanTitle(title);
  return {
    title: clean === clean.toLowerCase() ? titleCase(clean) : clean,
    author: author ? cleanAuthor(author) : undefined,
  };
}

/** Safe in a file name on any of the systems this might pass through. */
export function sanitiseName(name) {
  return name
    .normalize('NFC')
    .replace(/\p{Cc}/gu, '')
    .replace(/[*/\\]/g, '-')
    .replace(/\s*:\s*/g, ' - ')
    .replace(/[?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '');
}

function clipToBytes(text, bytes) {
  let clipped = text;
  while (Buffer.byteLength(clipped) > bytes) clipped = [...clipped].slice(0, -1).join('');
  return clipped.trimEnd();
}

/** "Title - Author.ext", the name a book goes by on the shelf. */
export function bookFileName({ title, author }, extension) {
  const by = author ? ` - ${sanitiseName(author)}` : '';
  const room = MAX_NAME_BYTES - Buffer.byteLength(by) - extension.length;
  return `${clipToBytes(sanitiseName(title), room) || 'Untitled'}${by}${extension}`;
}

/** The name unless `taken` has it, ignoring case; otherwise "Name (2).ext". */
export function uniqueBookName(name, taken) {
  const known = (candidate) => taken.has(candidate.toLowerCase());
  let result = name;
  if (known(result)) {
    const dot = name.lastIndexOf('.');
    let count = 2;
    do {
      result = `${name.slice(0, dot)} (${count++})${name.slice(dot)}`;
    } while (known(result));
  }
  taken.add(result.toLowerCase());
  return result;
}

/** The name for an EPUB: what's inside it, or its file name where that's junk. */
export function epubBook(metadata, fileName) {
  const fromFile = parseFileName(fileName);
  const title = isJunkTitle(metadata.title ?? '') ? fromFile.title : cleanTitle(metadata.title);
  return { title, author: cleanAuthor(metadata.author) ?? fromFile.author };
}

/** The name for a PDF. Junk in the title means the rest of the metadata isn't the book's either. */
export function pdfBook(info, fileName) {
  const fromFile = parseFileName(fileName);
  if (isJunkTitle(info.title ?? '')) return fromFile;
  return { title: cleanTitle(info.title), author: cleanAuthor(info.author) ?? fromFile.author };
}

function attributes(tag) {
  const found = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    found[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return found;
}

function tags(xml, name) {
  const pattern = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>`, 'gi');
  return [...xml.matchAll(pattern)].map((match) => attributes(match[0]));
}

function firstElement(xml, name) {
  const pattern = new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i');
  return pattern.exec(xml)?.[1];
}

function resolveLink(from, href) {
  let path = href.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // A stray % is just part of the name.
  }
  const parts = path.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

const IMAGE = /\.(avif|gif|jpe?g|png|svg|tiff?|webp)$/i;

function firstImageIn(xhtml) {
  const match =
    /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(xhtml) ??
    /<image\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(xhtml);
  return match?.[1] ?? match?.[2];
}

function coverLinks(opf) {
  const manifest = tags(opf, 'item');
  const byId = (id) => manifest.find((item) => item.id === id);
  const named = tags(opf, 'meta').find((tag) => tag.name?.toLowerCase() === 'cover')?.content;
  return [
    manifest.find((item) => /\bcover-image\b/.test(item.properties ?? ''))?.href,
    byId(named)?.href ?? named,
    tags(opf, 'reference').find((tag) => tag.type?.toLowerCase() === 'cover')?.href,
    manifest.find(
      (item) => item['media-type']?.startsWith('image/') && /cover/i.test(item.id + item.href),
    )?.href,
    byId(tags(opf, 'itemref')[0]?.idref)?.href,
  ].filter(Boolean);
}

/**
 * Whether encryption.xml locks the book's content. Publishers may also obfuscate
 * embedded fonts this way, which any reader can undo; that isn't DRM.
 */
export function hasContentEncryption(encryptionXml) {
  if (!encryptionXml) return false;
  const blocks = encryptionXml.match(/<(?:[\w-]+:)?EncryptedData\b[\s\S]*?<\/(?:[\w-]+:)?EncryptedData>/g);
  return (blocks ?? []).some((block) => {
    const algorithm = tags(block, 'EncryptionMethod')[0]?.algorithm ?? '';
    const uri = tags(block, 'CipherReference')[0]?.uri ?? '';
    const obfuscation = /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i.test(algorithm);
    return !(obfuscation && /\.(otf|ttf|woff2?)$/i.test(uri));
  });
}

/**
 * Reads what the pack needs from an EPUB: its title and author, whether it's
 * locked, and images that may be its cover, best first. Throws if it isn't a
 * readable EPUB.
 */
export function readEpub(file) {
  const read = (wanted) => unzipSync(file, { filter: (entry) => wanted(entry.name) });
  const meta = read((name) => /^meta-inf\/(container|encryption)\.xml$/i.test(name));
  const entry = (pattern) => Object.entries(meta).find(([name]) => pattern.test(name))?.[1];
  const container = entry(/container\.xml$/i);
  if (!container) throw new Error('no container.xml');
  const opfPath = tags(strFromU8(container), 'rootfile')[0]?.['full-path'];
  const opfData = opfPath && read((name) => name === opfPath)[opfPath];
  if (!opfData) throw new Error('no package file');
  const opf = strFromU8(opfData);
  const encryption = entry(/encryption\.xml$/i);

  const covers = function* covers() {
    const offered = new Set();
    for (const link of coverLinks(opf)) {
      let path = resolveLink(opfPath, link);
      if (!IMAGE.test(path)) {
        const page = read((name) => name === path)[path];
        const inside = page && firstImageIn(strFromU8(page));
        if (!inside) continue;
        path = resolveLink(path, inside);
      }
      if (offered.has(path)) continue;
      offered.add(path);
      const data = read((name) => name === path)[path];
      if (data) yield data;
    }
  };

  return {
    title: firstElement(opf, 'title'),
    author: firstElement(opf, 'creator'),
    encrypted: hasContentEncryption(encryption ? strFromU8(encryption) : ''),
    covers,
  };
}
