/**
 * Continuous reading: chapters stacked in a scroller, each in a frame as tall
 * as its text. Only the chapters around the view are kept, and the scroll
 * position is corrected whenever one is added or dropped above it.
 */
import { frameDocument } from '../../shared/epub/sanitize';
import type { EpubLocation } from '../../shared/types';

import { createFrame, wireFrame, type BookFrame } from './frame';
import { buildUserCss, type FrameGeometry } from './frameStyles';
import { firstVisiblePoint, fragmentTarget, rectAt } from './locate';
import { maxTextWidth, type BookView, type Target, type ViewContext, type ViewStats } from './view';

const LOAD_MARGIN = 1200;
const MAX_CHAPTERS = 5;
const TOP_MARGIN = 58;

/**
 * How tall a chapter's text is. The page's own scrollHeight never drops below the frame's
 * height, so with it a chapter could grow but never shrink when the type got smaller.
 */
function textHeight(frame: BookFrame): number {
  return Math.ceil(frame.doc.documentElement.getBoundingClientRect().height);
}

interface Section {
  spine: number;
  element: HTMLDivElement;
  frame: BookFrame;
  observer: ResizeObserver;
}

export class ScrollView implements BookView {
  readonly mode = 'scroll';
  private readonly scroller: HTMLDivElement;
  private sections: Section[] = [];
  private anchor: EpubLocation | null = null;
  private token = 0;
  private extending = false;
  private destroyed = false;
  private animation = 0;
  private scrollTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly onScroll = () => {
    if (this.settling) return;
    void this.extend();
    clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = undefined;
      this.remember();
      this.ctx.onMoved('user');
    }, 120);
  };
  private settling = false;

  private stale(token: number): boolean {
    return token !== this.token || this.destroyed;
  }

  constructor(
    private readonly host: HTMLElement,
    private readonly ctx: ViewContext,
  ) {
    this.scroller = document.createElement('div');
    this.scroller.style.cssText =
      'position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;overflow-anchor:none;outline:0';
    host.appendChild(this.scroller);
    this.scroller.addEventListener('scroll', this.onScroll, { passive: true });
  }

  private width(): number {
    const prefs = this.ctx.prefs();
    const available = Math.max(160, this.scroller.clientWidth - prefs.margin * 2);
    return Math.floor(Math.min(available, maxTextWidth(prefs)));
  }

  private geometry(): FrameGeometry {
    const width = this.width();
    return {
      mode: 'scroll',
      width,
      height: 0,
      columnWidth: width,
      gap: 0,
      rtl: false,
    };
  }

  /**
   * Loads a chapter in the place it will have. A frame only loads once it's in the page and
   * reloads if it's moved, so it goes in straight away, taking no room until `settle`.
   */
  private async makeSection(spine: number, before: Section | undefined): Promise<Section> {
    const chapter = await this.ctx.book.chapter(spine);
    const element = document.createElement('div');
    element.style.cssText = 'position:relative;margin:0 auto';
    element.dataset.spine = String(spine);
    const geometry = this.geometry();
    element.style.width = `${String(geometry.width)}px`;
    this.scroller.insertBefore(element, before?.element ?? null);
    let frame: BookFrame;
    try {
      frame = await createFrame(
        element,
        frameDocument(chapter, '', this.ctx.book.language),
        spine,
        buildUserCss(this.ctx.prefs(), this.ctx.theme(), geometry),
      );
    } catch (error) {
      element.remove();
      throw error;
    }
    frame.el.style.width = '100%';
    wireFrame(frame, this.ctx.handlers);
    const section: Section = {
      spine,
      element,
      frame,
      observer: new ResizeObserver(() => {
        this.fit(section);
      }),
    };
    return section;
  }

  /** Sizes a frame to its text, keeping the view still if it is above the view. */
  private fit(section: Section): void {
    const height = textHeight(section.frame);
    const current = section.frame.el.offsetHeight;
    if (Math.abs(height - current) < 2) return;
    const above = section.element.offsetTop + current <= this.scroller.scrollTop;
    section.frame.el.style.height = `${String(height)}px`;
    if (above) this.scroller.scrollTop += height - current;
  }

  /** Brings a loaded frame into the stack at the height of its text. */
  private settle(section: Section): void {
    const { el, doc } = section.frame;
    el.style.height = `${String(textHeight(section.frame))}px`;
    el.style.position = 'static';
    el.style.visibility = 'visible';
    section.observer.observe(doc.body);
  }

  private drop(section: Section): void {
    section.observer.disconnect();
    section.frame.dispose();
    section.element.remove();
  }

  private clear(): void {
    for (const section of this.sections) this.drop(section);
    this.sections = [];
  }

  async show(target: Target): Promise<void> {
    const token = ++this.token;
    try {
      let section = this.sections.find((s) => s.spine === target.spine);
      if (!section) {
        section = await this.makeSection(target.spine, undefined);
        if (this.stale(token)) {
          this.drop(section);
          return;
        }
        this.clear();
        // A book's first chapter leaves room under the title bar.
        this.scroller.style.paddingTop = `${String(TOP_MARGIN)}px`;
        this.settle(section);
        this.sections = [section];
        this.ctx.onFrame(section.frame);
      }
      this.scrollToTarget(section, target);
      this.remember(target);
      this.ctx.onMoved('user');
      void this.extend();
    } catch (error) {
      if (token === this.token) this.ctx.onError(error);
    }
  }

  private scrollToTarget(section: Section, target: Target): void {
    const { frame, element } = section;
    let y = 0;
    if (target.atEnd) {
      y = Math.max(0, element.offsetHeight - this.scroller.clientHeight);
    } else if (target.fragment) {
      const found = fragmentTarget(frame.doc, target.fragment);
      if (found) y = found.getBoundingClientRect().top;
    } else if (target.path !== undefined) {
      const rect = rectAt(frame, target.path, target.offset ?? 0);
      if (rect) y = rect.top;
      else if (target.fraction !== undefined) y = element.offsetHeight * target.fraction;
    } else if (target.fraction !== undefined) {
      y = element.offsetHeight * target.fraction;
    }
    this.settling = true;
    this.scroller.scrollTop = element.offsetTop + y - TOP_MARGIN;
    requestAnimationFrame(() => {
      this.settling = false;
    });
  }

  private async extend(): Promise<void> {
    if (this.extending || this.destroyed || this.sections.length === 0) return;
    this.extending = true;
    const token = this.token;
    try {
      const { book } = this.ctx;
      for (;;) {
        const last = this.sections.at(-1);
        const first = this.sections[0];
        if (!last || !first) return;
        const { scrollTop, clientHeight } = this.scroller;
        const below = last.element.offsetTop + last.element.offsetHeight - scrollTop - clientHeight;
        const above = scrollTop - first.element.offsetTop;
        if (below < LOAD_MARGIN) {
          const spine = book.neighbour(last.spine, 1);
          if (spine === null) {
            if (above >= LOAD_MARGIN || book.neighbour(first.spine, -1) === null) return;
          } else {
            const section = await this.makeSection(spine, undefined);
            if (this.stale(token)) {
              this.drop(section);
              return;
            }
            this.settle(section);
            this.sections.push(section);
            this.ctx.onFrame(section.frame);
            this.trim();
            continue;
          }
        }
        if (above < LOAD_MARGIN) {
          const spine = book.neighbour(first.spine, -1);
          if (spine === null) return;
          const section = await this.makeSection(spine, first);
          if (this.stale(token)) {
            this.drop(section);
            return;
          }
          const before = this.scroller.scrollTop;
          this.settle(section);
          this.sections.unshift(section);
          this.scroller.scrollTop = before + section.element.offsetHeight;
          this.ctx.onFrame(section.frame);
          this.trim();
          continue;
        }
        return;
      }
    } catch {
      // A chapter that can't load stops the stack growing; the reader says so if it's shown.
    } finally {
      this.extending = false;
    }
  }

  /** Drops the chapter furthest from the view once too many are loaded. */
  private trim(): void {
    while (this.sections.length > MAX_CHAPTERS) {
      const top = this.scroller.scrollTop;
      const first = this.sections[0];
      const last = this.sections.at(-1);
      if (!first || !last) return;
      const distanceAbove = top - first.element.offsetTop;
      const distanceBelow = last.element.offsetTop - top;
      if (distanceAbove > distanceBelow) {
        const height = first.element.offsetHeight;
        this.drop(first);
        this.sections.shift();
        this.scroller.scrollTop = top - height;
      } else {
        this.drop(last);
        this.sections.pop();
      }
    }
  }

  private inView(): { section: Section; y: number } | null {
    const top = this.scroller.scrollTop + TOP_MARGIN;
    for (const section of this.sections) {
      const start = section.element.offsetTop;
      if (top < start + section.element.offsetHeight) return { section, y: Math.max(0, top - start) };
    }
    const last = this.sections.at(-1);
    return last ? { section: last, y: last.element.offsetHeight } : null;
  }

  private remember(target?: Target): void {
    if (target?.path !== undefined && target.fraction !== undefined) {
      this.anchor = {
        kind: 'epub',
        spine: target.spine,
        path: target.path,
        offset: target.offset ?? 0,
        fraction: target.fraction,
      };
      return;
    }
    const at = this.inView();
    if (!at) return;
    const { section, y } = at;
    const found = firstVisiblePoint(section.frame, (rect) => rect.bottom > y + 1);
    this.anchor = {
      kind: 'epub',
      spine: section.spine,
      path: found?.path ?? '',
      offset: found?.offset ?? 0,
      fraction: y / Math.max(1, section.element.offsetHeight),
    };
  }

  next(): void {
    this.glide(this.scroller.clientHeight * 0.88);
  }

  prev(): void {
    this.glide(-this.scroller.clientHeight * 0.88);
  }

  private glide(by: number): void {
    if (this.ctx.reducedMotion()) {
      this.scroller.scrollTop += by;
      return;
    }
    this.scroller.scrollBy({ top: by, behavior: 'smooth' });
  }

  relayout(): void {
    const anchor = this.anchor;
    const geometry = this.geometry();
    for (const section of this.sections) {
      section.element.style.width = `${String(geometry.width)}px`;
      section.frame.setCss(buildUserCss(this.ctx.prefs(), this.ctx.theme(), geometry));
    }
    requestAnimationFrame(() => {
      if (this.destroyed) return;
      for (const section of this.sections) {
        section.frame.el.style.height = `${String(textHeight(section.frame))}px`;
      }
      const section = anchor && this.sections.find((s) => s.spine === anchor.spine);
      if (anchor && section) {
        this.scrollToTarget(section, {
          spine: anchor.spine,
          path: anchor.path || undefined,
          offset: anchor.offset,
          fraction: anchor.fraction,
        });
      }
      this.ctx.onMoved('layout');
    });
  }

  location(): EpubLocation | null {
    return this.anchor;
  }

  stats(): ViewStats {
    const at = this.inView();
    if (!at) return { page: 0, pages: 1 };
    const per = Math.max(1, this.scroller.clientHeight * 0.88);
    return {
      page: Math.floor(at.y / per),
      pages: Math.max(1, Math.ceil(at.section.element.offsetHeight / per)),
    };
  }

  frames(): BookFrame[] {
    return this.sections.map((section) => section.frame);
  }

  frameFor(spine: number): BookFrame | null {
    return this.sections.find((section) => section.spine === spine)?.frame ?? null;
  }

  isVisible(location: EpubLocation): boolean {
    const section = this.sections.find((s) => s.spine === location.spine);
    if (!section) return false;
    const rect = rectAt(section.frame, location.path, location.offset);
    if (!rect) return false;
    const y = section.element.offsetTop + rect.top - this.scroller.scrollTop;
    return y >= 0 && y < this.scroller.clientHeight;
  }

  reveal(frame: BookFrame, range: Range): boolean {
    const section = this.sections.find((s) => s.frame === frame);
    if (!section) return false;
    const rect = range.getBoundingClientRect();
    const y = section.element.offsetTop + rect.top;
    const { scrollTop, clientHeight } = this.scroller;
    if (y < scrollTop + TOP_MARGIN || y + rect.height > scrollTop + clientHeight - 60) {
      this.scroller.scrollTo({
        top: y - clientHeight * 0.3,
        behavior: this.ctx.reducedMotion() ? 'auto' : 'smooth',
      });
    }
    return true;
  }

  pageOf(_frame: BookFrame, rect: DOMRect): number {
    return Math.floor(rect.top / Math.max(1, this.scroller.clientHeight * 0.88));
  }

  snap(): void {
    // A continuous scroll has no pages to stay on.
  }

  stageFraction(frame: BookFrame, clientX: number): number {
    const box = frame.el.getBoundingClientRect();
    const stage = this.host.getBoundingClientRect();
    return (box.left + clientX - stage.left) / Math.max(1, stage.width);
  }

  toStage(frame: BookFrame, rect: DOMRect): DOMRect {
    const box = frame.el.getBoundingClientRect();
    const stage = this.host.getBoundingClientRect();
    return new DOMRect(
      box.left - stage.left + rect.left,
      box.top - stage.top + rect.top,
      rect.width,
      rect.height,
    );
  }

  destroy(): void {
    // Leaving within moments of a scroll still keeps the place it reached.
    if (this.scrollTimer !== undefined) {
      clearTimeout(this.scrollTimer);
      this.scrollTimer = undefined;
      this.remember();
      this.ctx.onMoved('user');
    }
    this.destroyed = true;
    cancelAnimationFrame(this.animation);
    this.scroller.removeEventListener('scroll', this.onScroll);
    this.clear();
    this.scroller.remove();
  }
}
