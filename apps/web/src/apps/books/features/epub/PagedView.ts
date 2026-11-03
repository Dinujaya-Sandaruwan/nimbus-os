/**
 * Pages made with CSS columns: a chapter is one wide strip inside a frame the
 * size of a page, and turning a page scrolls the strip by one page's width.
 * Frames for the chapters either side are kept ready, so a turn is immediate.
 */
import { excerptAt, firstVisiblePoint, fragmentTarget, rectAt } from './locate';
import { createFrame, wireFrame, type BookFrame } from './frame';
import { buildUserCss, type FrameGeometry } from './frameStyles';
import { frameDocument } from '../../shared/epub/sanitize';
import type { EpubLocation } from '../../shared/types';
import { maxTextWidth, type BookView, type Target, type ViewContext, type ViewStats } from './view';

const TOP_MARGIN = 58;
const BOTTOM_MARGIN = 50;
/** Below this a window has no room for two pages side by side. */
const SPREAD_MIN_WIDTH = 720;
const TURN_MS = 200;
const MAX_FRAMES = 3;

interface PageGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
  columns: number;
  columnWidth: number;
  gap: number;
  stride: number;
}

export { excerptAt };

export class PagedView implements BookView {
  readonly mode = 'paged';
  private readonly loaded = new Map<number, Promise<BookFrame>>();
  private current: BookFrame | null = null;
  private page = 0;
  private pages = 1;
  private anchor: EpubLocation | null = null;
  private geometry: PageGeometry;
  private token = 0;
  private animation = 0;
  private settling = false;
  private destroyed = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly ctx: ViewContext,
  ) {
    this.geometry = this.measure();
  }

  private measure(): PageGeometry {
    const prefs = this.ctx.prefs();
    const stageWidth = this.host.clientWidth;
    const stageHeight = this.host.clientHeight;
    const available = Math.max(160, stageWidth - prefs.margin * 2);
    const columns = prefs.layout === 'spread' && stageWidth >= SPREAD_MIN_WIDTH ? 2 : 1;
    const gap = columns === 2 ? Math.max(48, prefs.margin * 1.5 | 0) : Math.max(24, prefs.margin);
    const limit = maxTextWidth(prefs);
    const columnWidth = Math.floor(
      Math.min(limit, (available - gap * (columns - 1)) / columns),
    );
    const width = columnWidth * columns + gap * (columns - 1);
    const height = Math.max(120, stageHeight - TOP_MARGIN - BOTTOM_MARGIN);
    return {
      left: Math.floor((stageWidth - width) / 2),
      top: TOP_MARGIN,
      width,
      height,
      columns,
      columnWidth,
      gap,
      stride: width + gap,
    };
  }

  private flowGeometry(): FrameGeometry {
    const g = this.geometry;
    return {
      mode: 'paged',
      width: g.width,
      height: g.height,
      columnWidth: g.columnWidth,
      gap: g.gap,
      rtl: this.ctx.book.info.rtl,
    };
  }

  /** A fixed-layout page's design size, if it has one and the book asks for it. */
  private async fixedSize(spine: number) {
    if (!this.ctx.book.info.fixedLayout) return null;
    return (await this.ctx.book.chapter(spine)).viewport;
  }

  private cssFor(fixed: boolean): string {
    return buildUserCss(
      this.ctx.prefs(),
      this.ctx.theme(),
      fixed ? { ...this.flowGeometry(), mode: 'fixed' } : this.flowGeometry(),
    );
  }

  private place(frame: BookFrame, viewport: { width: number; height: number } | null): void {
    const g = this.geometry;
    const { style } = frame.el;
    if (viewport) {
      const scale = Math.min(g.width / viewport.width, g.height / viewport.height);
      style.width = `${String(viewport.width)}px`;
      style.height = `${String(viewport.height)}px`;
      style.left = `${String(Math.round((this.host.clientWidth - viewport.width * scale) / 2))}px`;
      style.top = `${String(Math.round(g.top + (g.height - viewport.height * scale) / 2))}px`;
      style.transformOrigin = '0 0';
      style.transform = `scale(${String(scale)})`;
      return;
    }
    style.left = `${String(g.left)}px`;
    style.top = `${String(g.top)}px`;
    style.width = `${String(g.width)}px`;
    style.height = `${String(g.height)}px`;
    style.transform = '';
  }

  private frameOf(spine: number): Promise<BookFrame> {
    const known = this.loaded.get(spine);
    if (known) return known;
    const made = (async () => {
      const chapter = await this.ctx.book.chapter(spine);
      const fixed = await this.fixedSize(spine);
      const css = buildUserCss(
        this.ctx.prefs(),
        this.ctx.theme(),
        fixed ? { ...this.flowGeometry(), mode: 'fixed' } : this.flowGeometry(),
      );
      const frame = await createFrame(this.host, frameDocument(chapter, '', this.ctx.book.language), spine, css);
      this.place(frame, fixed);
      wireFrame(frame, this.ctx.handlers);
      this.ctx.onFrame(frame);
      return frame;
    })();
    made.catch(() => this.loaded.delete(spine));
    this.loaded.set(spine, made);
    return made;
  }

  /** Drops frames too far from the current chapter to be turned to. */
  private trim(center: number): void {
    if (this.loaded.size <= MAX_FRAMES) return;
    for (const [spine, promise] of this.loaded) {
      if (Math.abs(spine - center) <= 1) continue;
      this.loaded.delete(spine);
      void promise.then((frame) => {
        frame.dispose();
      });
    }
  }

  private preloadAround(spine: number): void {
    const { book } = this.ctx;
    const later = book.neighbour(spine, 1);
    const earlier = book.neighbour(spine, -1);
    const idle = () => {
      if (this.destroyed || this.current?.spine !== spine) return;
      if (later !== null) void this.frameOf(later).catch(() => undefined);
      if (earlier !== null) void this.frameOf(earlier).catch(() => undefined);
    };
    setTimeout(idle, 250);
  }

  private countPages(frame: BookFrame): number {
    if (this.ctx.book.info.fixedLayout) return 1;
    const { stride, gap } = this.geometry;
    const scrollWidth = frame.doc.documentElement.scrollWidth;
    return Math.max(1, Math.ceil((scrollWidth + gap - 1) / stride));
  }

  private pageForRect(frame: BookFrame, rect: DOMRect): number {
    const scrollLeft = frame.doc.documentElement.scrollLeft;
    return Math.floor((rect.left + scrollLeft + 1) / this.geometry.stride);
  }

  private pageForTarget(frame: BookFrame, target: Target, pages: number): number {
    if (target.atEnd) return pages - 1;
    if (target.fragment) {
      const element = fragmentTarget(frame.doc, target.fragment);
      if (element) {
        const rect = element.getClientRects()[0] ?? element.getBoundingClientRect();
        return this.pageForRect(frame, rect);
      }
    }
    if (target.path !== undefined) {
      const rect = rectAt(frame, target.path, target.offset ?? 0);
      if (rect) return this.pageForRect(frame, rect);
    }
    if (target.fraction !== undefined) {
      return Math.floor(target.fraction * pages);
    }
    return 0;
  }

  private setScroll(frame: BookFrame, left: number): void {
    frame.doc.documentElement.scrollLeft = left;
  }

  private clampPage(page: number): number {
    return Math.max(0, Math.min(this.pages - 1, page));
  }

  private remember(): void {
    const frame = this.current;
    if (!frame) return;
    const found = firstVisiblePoint(frame, (rect) => rect.right > 1);
    const fraction = this.pages > 1 ? this.page / this.pages : 0;
    this.anchor = {
      kind: 'epub',
      spine: frame.spine,
      path: found?.path ?? '',
      offset: found?.offset ?? 0,
      fraction,
    };
  }

  async show(target: Target): Promise<void> {
    const token = ++this.token;
    try {
      const frame = await this.frameOf(target.spine);
      if (token !== this.token || this.destroyed) return;
      this.swapTo(frame, target);
    } catch (error) {
      if (token === this.token) this.ctx.onError(error);
    }
  }

  private swapTo(frame: BookFrame, target: Target): void {
    const previous = this.current;
    this.stopAnimation();
    this.current = frame;
    this.pages = this.countPages(frame);
    this.page = this.clampPage(this.pageForTarget(frame, target, this.pages));
    this.settling = true;
    this.setScroll(frame, this.page * this.geometry.stride);
    this.settling = false;
    if (previous !== frame) {
      const { style } = frame.el;
      style.visibility = 'visible';
      style.zIndex = '1';
      if (previous) {
        previous.el.style.visibility = 'hidden';
        previous.el.style.zIndex = '';
        if (!this.ctx.reducedMotion()) {
          frame.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
        }
      }
    }
    if (target.path !== undefined && target.fraction !== undefined) {
      // Going back to a known place keeps its exact point for later relayouts.
      this.anchor = {
        kind: 'epub',
        spine: frame.spine,
        path: target.path,
        offset: target.offset ?? 0,
        fraction: this.pages > 1 ? this.page / this.pages : 0,
      };
    } else {
      this.remember();
    }
    // It may have been loaded before the latest highlights were made.
    this.ctx.onFrame(frame);
    this.trim(frame.spine);
    this.preloadAround(frame.spine);
    this.ctx.onMoved('user');
  }

  private stopAnimation(): void {
    if (this.animation) cancelAnimationFrame(this.animation);
    this.animation = 0;
    this.settling = false;
  }

  private slideTo(frame: BookFrame, to: number): void {
    this.stopAnimation();
    const scroller = frame.doc.documentElement;
    if (this.ctx.reducedMotion()) {
      this.setScroll(frame, to);
      return;
    }
    const from = scroller.scrollLeft;
    const started = performance.now();
    this.settling = true;
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / TURN_MS);
      const eased = 1 - (1 - t) * (1 - t) * (1 - t);
      scroller.scrollLeft = from + (to - from) * eased;
      if (t < 1) {
        this.animation = requestAnimationFrame(step);
      } else {
        this.animation = 0;
        this.settling = false;
      }
    };
    this.animation = requestAnimationFrame(step);
  }

  private turnWithin(page: number): void {
    const frame = this.current;
    if (!frame) return;
    this.page = page;
    this.slideTo(frame, page * this.geometry.stride);
    // The strip is still moving, but where it ends up is already known.
    const offset = page * this.geometry.stride - frame.doc.documentElement.scrollLeft;
    const found = firstVisiblePoint(
      frame,
      (rect) => rect.right - offset > 1,
    );
    this.anchor = {
      kind: 'epub',
      spine: frame.spine,
      path: found?.path ?? '',
      offset: found?.offset ?? 0,
      fraction: this.pages > 1 ? page / this.pages : 0,
    };
    this.ctx.onMoved('user');
  }

  next(): void {
    const frame = this.current;
    if (!frame) return;
    this.pages = this.countPages(frame);
    if (this.page + 1 < this.pages) {
      this.turnWithin(this.page + 1);
      return;
    }
    const spine = this.ctx.book.neighbour(frame.spine, 1);
    if (spine !== null) void this.show({ spine });
  }

  prev(): void {
    const frame = this.current;
    if (!frame) return;
    if (this.page > 0) {
      this.turnWithin(this.page - 1);
      return;
    }
    const spine = this.ctx.book.neighbour(frame.spine, -1);
    if (spine !== null) void this.show({ spine, atEnd: true });
  }

  relayout(): void {
    const frame = this.current;
    this.geometry = this.measure();
    this.stopAnimation();
    for (const promise of this.loaded.values()) {
      void promise.then(async (loaded) => {
        const fixed = await this.fixedSize(loaded.spine);
        loaded.setCss(this.cssFor(fixed !== null));
        this.place(loaded, fixed);
      });
    }
    if (!frame) return;
    const anchor = this.anchor;
    // After the promises above have run, and the browser has laid out again.
    requestAnimationFrame(() => {
      if (this.destroyed || this.current !== frame) return;
      this.pages = this.countPages(frame);
      const target: Target = anchor
        ? {
            spine: frame.spine,
            path: anchor.path || undefined,
            offset: anchor.offset,
            fraction: anchor.fraction,
          }
        : { spine: frame.spine };
      this.setScroll(frame, 0);
      this.page = this.clampPage(this.pageForTarget(frame, target, this.pages));
      this.setScroll(frame, this.page * this.geometry.stride);
      this.ctx.onMoved('layout');
    });
  }

  /** Puts the strip back on a page if a selection drag or a focus moved it. */
  snap(frame: BookFrame): void {
    if (this.settling || frame !== this.current) return;
    const wanted = this.page * this.geometry.stride;
    if (Math.abs(frame.doc.documentElement.scrollLeft - wanted) > 1) this.setScroll(frame, wanted);
  }

  location(): EpubLocation | null {
    return this.anchor;
  }

  stats(): ViewStats {
    return { page: this.page, pages: this.pages };
  }

  frames(): BookFrame[] {
    return this.current ? [this.current] : [];
  }

  frameFor(spine: number): BookFrame | null {
    return this.current?.spine === spine ? this.current : null;
  }

  isVisible(location: EpubLocation): boolean {
    const frame = this.current;
    if (frame?.spine !== location.spine) return false;
    const rect = rectAt(frame, location.path, location.offset);
    if (!rect) return false;
    return this.pageForRect(frame, rect) === this.page;
  }

  reveal(frame: BookFrame, range: Range, along = 1): boolean {
    if (frame !== this.current) return false;
    const rects = range.getClientRects();
    const rect = rects[Math.min(rects.length - 1, Math.floor(along * rects.length))];
    if (!rect) return true;
    const page = this.clampPage(this.pageForRect(frame, rect));
    if (page !== this.page) this.turnWithin(page);
    return true;
  }

  pageOf(frame: BookFrame, rect: DOMRect): number {
    return this.pageForRect(frame, rect);
  }

  stageFraction(frame: BookFrame, clientX: number): number {
    const box = frame.el.getBoundingClientRect();
    const stage = this.host.getBoundingClientRect();
    return (box.left + clientX - stage.left) / Math.max(1, stage.width);
  }

  toStage(frame: BookFrame, rect: DOMRect): DOMRect {
    const box = frame.el.getBoundingClientRect();
    const stage = this.host.getBoundingClientRect();
    const scale = box.width / Math.max(1, frame.el.offsetWidth);
    return new DOMRect(
      box.left - stage.left + rect.left * scale,
      box.top - stage.top + rect.top * scale,
      rect.width * scale,
      rect.height * scale,
    );
  }

  destroy(): void {
    this.destroyed = true;
    this.stopAnimation();
    for (const promise of this.loaded.values()) {
      void promise.then((frame) => {
        frame.dispose();
      });
    }
    this.loaded.clear();
  }
}
