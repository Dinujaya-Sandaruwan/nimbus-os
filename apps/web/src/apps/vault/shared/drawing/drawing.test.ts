import { describe, expect, it, vi } from 'vitest';

import { cleanDrawing, DrawingCache } from './drawing';

describe('cleanDrawing', () => {
  it('takes out what could run', () => {
    const clean = cleanDrawing(
      '<span onclick="x()">a</span><script>x()</script><iframe src="/x"></iframe>',
    );
    expect(clean).toBe('<span>a</span>');
  });

  it('stops a drawn link leaving the page, keeping its label', () => {
    const clean = cleanDrawing(
      '<svg viewBox="0 0 1 1"><a xlink:href="https://a.example" href="https://a.example" target="_top"><text>go</text></a></svg>',
    );
    expect(clean).not.toContain('a.example');
    expect(clean).toContain('<text>go</text>');
  });

  it('takes out addresses that run, but keeps those within the picture', () => {
    const clean = cleanDrawing(
      '<svg viewBox="0 0 1 1"><a href="javascript:x()">a</a><use href="#marker"></use></svg>',
    );
    expect(clean).not.toContain('javascript');
    expect(clean).toContain('href="#marker"');
    expect(clean).toContain('viewBox="0 0 1 1"');
  });

  it('keeps a picture’s own style and labels', () => {
    const svg =
      '<svg><style>.a{fill:red}</style><foreignObject><div>Label</div></foreignObject></svg>';
    expect(cleanDrawing(svg)).toBe(svg);
  });
});

describe('DrawingCache', () => {
  it('draws once for those asking at the same time, and has it at once afterwards', async () => {
    const cache = new DrawingCache(2);
    const draw = vi.fn(() => Promise.resolve({ html: 'a' }));
    expect(cache.peek('k')).toBeNull();
    await Promise.all([cache.get('k', draw), cache.get('k', draw)]);
    await cache.get('k', draw);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(cache.peek('k')).toEqual({ html: 'a' });
  });

  it('remembers a mistake in a formula', async () => {
    const cache = new DrawingCache(2);
    await cache.get('k', () => Promise.resolve({ error: 'Bad' }));
    expect(cache.peek('k')).toEqual({ error: 'Bad' });
  });

  it('tries again after its code wouldn’t load', async () => {
    const cache = new DrawingCache(2);
    const failed = await cache.get('k', () => Promise.reject(new Error('offline')));
    expect(failed).toHaveProperty('error');
    expect(cache.peek('k')).toBeNull();
    await expect(cache.get('k', () => Promise.resolve({ html: 'a' }))).resolves.toEqual({
      html: 'a',
    });
  });

  it('lets go of the oldest beyond its limit', async () => {
    const cache = new DrawingCache(2);
    for (const key of ['a', 'b', 'c']) {
      await cache.get(key, () => Promise.resolve({ html: key }));
    }
    expect(cache.peek('a')).toBeNull();
    expect(cache.peek('c')).toEqual({ html: 'c' });
  });
});
