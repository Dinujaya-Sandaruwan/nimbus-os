/**
 * An open EPUB: the small engine under the reader. It turns the archive into
 * a reading order, a table of contents and sanitised chapters whose images,
 * fonts and media are blob URLs. Everything is built on demand and revoked
 * when the book closes.
 */
import { BookError } from '../errors';

import { deobfuscateFont } from './fonts';
import { parseChapter } from './markup';
import { readEncryption, readPackage, type ObfuscatedFonts, type PackageInfo } from './opf';
import { resolveHref } from './paths';
import { sanitizeChapter, type SanitizedChapter } from './sanitize';
import { flattenToc, headingOf, parseNav, parseNcx, type TocEntry } from './toc';
import { EpubZip, memorySource } from './zip';

export interface SpineItem {
  index: number;
  path: string;
  mediaType: string;
  /** Uncompressed bytes, the measure of how long a chapter is. */
  size: number;
  linear: boolean;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  css: 'text/css',
};

/** How many sanitised chapters to keep ready before rebuilding them. */
const CHAPTER_CACHE = 16;

export class EpubBook {
  readonly spine: SpineItem[];
  toc: TocEntry[] = [];
  flatToc: TocEntry[] = [];
  readonly totalSize: number;
  private readonly blobs = new Map<string, Promise<string | null>>();
  private readonly chapters = new Map<number, Promise<SanitizedChapter>>();
  private readonly spineIndex = new Map<string, number>();
  private readonly mime = new Map<string, string>();
  private disposed = false;

  private constructor(
    private readonly zip: EpubZip,
    readonly info: PackageInfo,
    private readonly fonts: ObfuscatedFonts,
  ) {
    this.spine = info.spine.map(({ item, linear }, index) => ({
      index,
      path: item.path,
      mediaType: item.mediaType,
      size: Math.max(1, zip.size(item.path)),
      linear,
    }));
    this.totalSize = this.spine.reduce((sum, item) => sum + item.size, 0);
    for (const item of this.spine) this.spineIndex.set(item.path.toLowerCase(), item.index);
    for (const item of info.manifest) this.mime.set(item.path.toLowerCase(), item.mediaType);
  }

  /** Opens a book. Throws a BookError saying why when it can't be read. */
  static async open(bytes: Uint8Array): Promise<EpubBook> {
    const zip = await EpubZip.open(memorySource(bytes));
    const fonts = await readEncryption(zip);
    const info = await readPackage(zip);
    const book = new EpubBook(zip, info, fonts);
    await book.readToc();
    return book;
  }

  get title(): string {
    return this.info.title;
  }

  get author(): string {
    return this.info.authors.join(', ');
  }

  get language(): string {
    return this.info.language;
  }

  spineOf = (path: string): number => this.spineIndex.get(path.toLowerCase()) ?? -1;

  private async readToc(): Promise<void> {
    const { navPath, ncxPath } = this.info;
    const sources: { path: string; parse: typeof parseNav }[] = [];
    if (navPath) sources.push({ path: navPath, parse: parseNav });
    if (ncxPath) sources.push({ path: ncxPath, parse: parseNcx });
    for (const { path, parse } of sources) {
      if (!this.zip.has(path)) continue;
      try {
        const entries = parse(await this.zip.readText(path), path, this.spineOf);
        if (entries.length > 0) {
          this.setToc(entries);
          return;
        }
      } catch {
        // A broken contents page is no reason not to read the book.
      }
    }
    const built: TocEntry[] = [];
    for (const item of this.spine) {
      let label: string | null = null;
      try {
        if (/x?html/.test(item.mediaType)) {
          label = headingOf(parseChapter(await this.zip.readText(item.path)));
        }
      } catch {
        // Falls back to a plain name below.
      }
      built.push({
        id: `toc-${item.index}`,
        label: label ?? `Section ${item.index + 1}`,
        spine: item.index,
        fragment: null,
        depth: 0,
        children: [],
      });
    }
    this.setToc(built);
  }

  private setToc(entries: TocEntry[]): void {
    this.toc = entries;
    this.flatToc = flattenToc(entries);
  }

  private mimeOf(path: string): string {
    const declared = this.mime.get(path.toLowerCase());
    if (declared) return declared;
    const extension = path.split('.').pop()?.toLowerCase() ?? '';
    return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
  }

  private asset = (path: string): Promise<string | null> => {
    const key = path.toLowerCase();
    const known = this.blobs.get(key);
    if (known) return known;
    const created = (async () => {
      if (!this.zip.has(path)) return null;
      let bytes: Uint8Array | null = await this.zip.read(path);
      const scheme = this.fonts.get(path);
      if (scheme) bytes = await deobfuscateFont(bytes, scheme, this.info.identifier);
      if (!bytes || this.disposed) return null;
      return URL.createObjectURL(
        new Blob([bytes as Uint8Array<ArrayBuffer>], { type: this.mimeOf(path) }),
      );
    })().catch(() => null);
    this.blobs.set(key, created);
    return created;
  };

  private cssText = async (path: string): Promise<string | null> => {
    if (!this.zip.has(path)) return null;
    return this.zip.readText(path).catch(() => null);
  };

  private async chapterSource(item: SpineItem): Promise<string> {
    if (item.mediaType.startsWith('image/') && item.mediaType !== 'image/svg+xml') {
      // A picture listed as a page of its own.
      const name = item.path.split('/').pop() ?? '';
      return `<html xmlns="http://www.w3.org/1999/xhtml"><body><img src="${encodeURI(name)}" alt=""/></body></html>`;
    }
    return this.zip.readText(item.path);
  }

  /** A chapter ready for a frame, built once and kept while it is recent. */
  chapter(index: number): Promise<SanitizedChapter> {
    const known = this.chapters.get(index);
    if (known) {
      // Moves it to the most recent end.
      this.chapters.delete(index);
      this.chapters.set(index, known);
      return known;
    }
    const item = this.spine[index];
    if (!item) return Promise.reject(new BookError('damaged', 'That page is not in this book.'));
    const built = this.chapterSource(item).then((source) =>
      sanitizeChapter(source, {
        path: item.path,
        spineOf: this.spineOf,
        asset: this.asset,
        text: this.cssText,
      }),
    );
    built.catch(() => this.chapters.delete(index));
    this.chapters.set(index, built);
    if (this.chapters.size > CHAPTER_CACHE) {
      const oldest = this.chapters.keys().next().value;
      if (oldest !== undefined) this.chapters.delete(oldest);
    }
    return built;
  }

  /** Inert document of a chapter, parsed just as its frame will parse it. */
  async chapterDocument(index: number): Promise<Document> {
    const chapter = await this.chapter(index);
    return new DOMParser().parseFromString(
      `<!doctype html><html><head></head><body>${chapter.body}</body></html>`,
      'text/html',
    );
  }

  resolve(base: string, href: string): { spine: number; fragment: string | null } | null {
    const target = resolveHref(base, href);
    const spine = this.spineOf(target.path);
    return spine < 0 ? null : { spine, fragment: target.fragment };
  }

  /** Where in the whole book a position within a chapter is, from 0 to 1. */
  progressAt(spine: number, fraction: number): number {
    let before = 0;
    for (let i = 0; i < spine; i++) before += this.spine[i]?.size ?? 0;
    const size = this.spine[spine]?.size ?? 0;
    return this.totalSize ? Math.min(1, (before + fraction * size) / this.totalSize) : 0;
  }

  /** The chapter and position within it for a point in the whole book. */
  positionAt(progress: number): { spine: number; fraction: number } {
    let remaining = Math.max(0, Math.min(1, progress)) * this.totalSize;
    for (const item of this.spine) {
      if (remaining < item.size) return { spine: item.index, fraction: remaining / item.size };
      remaining -= item.size;
    }
    return { spine: Math.max(0, this.spine.length - 1), fraction: 1 };
  }

  /** The next or previous chapter in reading order, skipping out-of-flow ones. */
  neighbour(spine: number, direction: 1 | -1): number | null {
    for (let i = spine + direction; i >= 0 && i < this.spine.length; i += direction) {
      if (this.spine[i]?.linear) return i;
    }
    return null;
  }

  dispose(): void {
    this.disposed = true;
    for (const blob of this.blobs.values()) {
      void blob.then((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    }
    this.blobs.clear();
    this.chapters.clear();
  }
}
