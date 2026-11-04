import { afterEach, describe, expect, it, vi } from 'vitest';

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(() => Promise.resolve(true)),
  render: vi.fn((_id: string, text: string) => Promise.resolve({ svg: `<svg>${text}</svg>` })),
}));

vi.mock('mermaid', () => ({ default: mermaid }));

import { diagramDrawn, drawDiagram } from './diagram';

afterEach(() => vi.clearAllMocks());

describe('drawDiagram', () => {
  it('draws in the desktop’s colours, with nothing in a note able to run', async () => {
    await expect(drawDiagram('one', true)).resolves.toEqual({ html: '<svg>one</svg>' });
    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        securityLevel: 'strict',
        themeVariables: expect.objectContaining({
          darkMode: true,
          background: '#1c1d22',
        }) as object,
      }),
    );
    await drawDiagram('two', false);
    expect(mermaid.initialize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        themeVariables: expect.objectContaining({ darkMode: false }) as object,
      }),
    );
  });

  it('keeps a diagram’s own size, so a wide one scrolls rather than shrinks', async () => {
    await drawDiagram('sized', false);
    expect(mermaid.initialize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        flowchart: expect.objectContaining({ useMaxWidth: false }) as object,
        gantt: expect.objectContaining({ useMaxWidth: false, useWidth: 760 }) as object,
      }),
    );
  });

  it('lets no slice of a pie vanish into a dark page', async () => {
    await drawDiagram('pie', true);
    const [config] = mermaid.initialize.mock.lastCall as unknown as [
      { themeVariables: Record<string, string> },
    ];
    const luminance = (hex: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
        (at) => parseInt(hex.slice(at, at + 2), 16) / 255,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (let slice = 1; slice <= 12; slice += 1) {
      const colour = config.themeVariables[`pie${String(slice)}`] ?? '#000000';
      expect(luminance(colour)).toBeGreaterThan(0.25);
    }
  });

  it('draws again for the other theme, and only then', async () => {
    await drawDiagram('three', false);
    await drawDiagram('three', false);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
    expect(diagramDrawn('three', false)).not.toBeNull();
    expect(diagramDrawn('three', true)).toBeNull();
    await drawDiagram('three', true);
    expect(mermaid.render).toHaveBeenCalledTimes(2);
  });

  it('cleans what comes back', async () => {
    mermaid.render.mockResolvedValueOnce({ svg: '<svg onload="x()"><script>x()</script></svg>' });
    await expect(drawDiagram('four', false)).resolves.toEqual({ html: '<svg></svg>' });
  });

  it('gives Mermaid’s own words for a mistake, without trying to draw', async () => {
    mermaid.parse.mockRejectedValueOnce(new Error('Parse error on line 2'));
    await expect(drawDiagram('five', false)).resolves.toEqual({ error: 'Parse error on line 2' });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('draws one at a time, so one’s theme can’t land on another', async () => {
    const order: string[] = [];
    mermaid.render.mockImplementation(async (_id, text) => {
      order.push(`start ${text}`);
      await Promise.resolve();
      order.push(`end ${text}`);
      return { svg: '<svg></svg>' };
    });
    await Promise.all([drawDiagram('six', false), drawDiagram('seven', true)]);
    expect(order).toEqual(['start six', 'end six', 'start seven', 'end seven']);
  });
});
