import { describe, expect, it, vi } from 'vitest';

import { NOTE_END } from '../../shared/topLine';

import { rangeOfWords, readingLine } from './scroll';

/** jsdom lays nothing out, so each heading says where it is. */
function page(tops: Record<number, number>, scroll = { top: 0, height: 900, client: 300 }) {
  const scroller = document.createElement('div');
  const article = document.createElement('article');
  article.setAttribute('data-note-page', '');
  scroller.append(article);
  for (const [line, top] of Object.entries(tops)) {
    const heading = document.createElement('h2');
    heading.dataset.line = line;
    heading.dataset.heading = line;
    vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
    article.append(heading);
  }
  Object.defineProperties(scroller, {
    scrollTop: { value: scroll.top },
    scrollHeight: { value: scroll.height },
    clientHeight: { value: scroll.client },
  });
  return { scroller, article };
}

describe('rangeOfWords', () => {
  it('finds words across the marks they run over, whatever their case', () => {
    const block = document.createElement('p');
    block.innerHTML = 'Some <strong>bold</strong> Words here';
    expect(rangeOfWords(block, 'bold')?.toString()).toBe('bold');
    expect(rangeOfWords(block, 'some bold words')?.toString()).toBe('Some bold Words');
  });

  it('has nothing to say about words that aren’t there', () => {
    const block = document.createElement('p');
    block.textContent = 'Some words';
    expect(rangeOfWords(block, 'other')).toBeNull();
    expect(rangeOfWords(block, '')).toBeNull();
  });
});

describe('readingLine', () => {
  it('is the last heading above a third of the way down', () => {
    expect(readingLine(page({ 2: -40, 9: 90, 20: 200 }).scroller)).toBe(9);
  });

  it('is nothing before the first heading comes up', () => {
    expect(readingLine(page({ 5: 250 }).scroller)).toBe(-1);
  });

  it('is the end of the note once there’s nowhere further to scroll', () => {
    const { scroller } = page({ 2: 0 }, { top: 600, height: 900, client: 300 });
    expect(readingLine(scroller)).toBe(NOTE_END);
  });

  it('ignores headings inside an embedded note', () => {
    const { scroller, article } = page({ 2: 0 });
    const embed = document.createElement('div');
    const inner = document.createElement('h2');
    inner.dataset.line = '40';
    inner.dataset.heading = 'x';
    embed.append(inner);
    article.append(embed);
    expect(readingLine(scroller)).toBe(2);
  });
});
