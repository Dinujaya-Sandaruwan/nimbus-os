import { describe, expect, it } from 'vitest';

import { htmlBlockEnd, htmlInterrupts, sanitizeHtml, type HtmlNode } from './html';
import { safeStyle } from './html-attrs';

function first(raw: string): Extract<HtmlNode, { kind: 'element' }> {
  const node = sanitizeHtml(raw)[0];
  if (node?.kind !== 'element') throw new Error(`no element from ${raw}`);
  return node;
}

const everything = (nodes: HtmlNode[]): HtmlNode[] =>
  nodes.flatMap((node) => [node, ...(node.kind === 'element' ? everything(node.children) : [])]);

describe('sanitizeHtml', () => {
  it('keeps the tags on the list, with what they hold', () => {
    const div = first('<div><b>bold</b> and <kbd>K</kbd></div>');
    expect(div.tag).toBe('div');
    expect(div.children.map((n) => (n.kind === 'element' ? n.tag : n.kind))).toEqual([
      'b',
      'text',
      'kbd',
    ]);
  });

  it('removes scripts and styles with their contents', () => {
    const text = JSON.stringify(
      sanitizeHtml('<p>safe</p><script>alert(1)</script><style>p{color:red}</style>'),
    );
    expect(text).toContain('safe');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('color');
  });

  it('drops event attributes wherever they are', () => {
    const nodes = sanitizeHtml(
      '<div onclick="alert(1)" onmouseover="alert(2)"><img src="https://example.com/a.png" onerror="alert(3)"></div>',
    );
    expect(JSON.stringify(nodes)).not.toMatch(/alert|onerror|onclick/);
    expect(everything(nodes).some((node) => node.kind === 'image')).toBe(true);
  });

  it('refuses links that would run or escape', () => {
    for (const href of [
      'javascript:alert(1)',
      ' JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:x',
    ]) {
      const link = first(`<a href="${href}">go</a>`);
      expect(link.tag).toBe('span');
      expect(link.href).toBeUndefined();
    }
    expect(first('<a href="https://example.com">go</a>').href).toBe('https://example.com');
  });

  it('never makes a remote frame, only something to open', () => {
    expect(sanitizeHtml('<iframe src="https://example.com/x" onload="alert(1)"></iframe>')).toEqual(
      [{ kind: 'frame', src: 'https://example.com/x' }],
    );
    expect(sanitizeHtml('<iframe src="javascript:alert(1)"></iframe>')).toEqual([]);
    expect(sanitizeHtml('<iframe srcdoc="<script>alert(1)</script>"></iframe>')).toEqual([]);
    expect(sanitizeHtml('<object data="https://example.com/o"></object>')).toEqual([
      { kind: 'frame', src: 'https://example.com/o' },
    ]);
  });

  it('removes svg and forms, which can carry code or pose as the app', () => {
    expect(sanitizeHtml('<svg onload="alert(1)"><script>alert(2)</script></svg>')).toEqual([]);
    expect(
      sanitizeHtml('<form action="https://example.com"><input name="p"><button>Go</button></form>'),
    ).toEqual([]);
  });

  it('only takes images from the web or the vault', () => {
    expect(sanitizeHtml('<img src="data:image/svg+xml,x">')).toEqual([]);
    expect(sanitizeHtml('<img src="javascript:alert(1)">')).toEqual([]);
    expect(sanitizeHtml('<img src="file:///etc/passwd">')).toEqual([]);
    expect(sanitizeHtml('<img src="pics/a.png" alt="A" width="200" height="50%">')).toEqual([
      { kind: 'image', src: 'pics/a.png', alt: 'A', width: 200, height: null },
    ]);
  });

  it('keeps the shape of unknown tags without the tags', () => {
    expect(sanitizeHtml('<section><foo>inside</foo></section>')).toEqual([
      { kind: 'text', text: 'inside' },
    ]);
  });

  it('turns old alignment and font tags into styles', () => {
    expect(first('<center>x</center>')).toMatchObject({
      tag: 'div',
      style: { textAlign: 'center' },
    });
    expect(first('<div align="center">x</div>').style).toEqual({ textAlign: 'center' });
    expect(first('<font color="red">x</font>')).toMatchObject({
      tag: 'span',
      style: { color: 'red' },
    });
  });

  it('comes back empty when nothing would show', () => {
    expect(sanitizeHtml('</div>')).toEqual([]);
    expect(sanitizeHtml('<!-- a note to self -->')).toEqual([]);
    expect(sanitizeHtml('   ')).toEqual([]);
  });

  it('drops whitespace between table parts, which React rejects', () => {
    const table = first('<table>\n <tr>\n  <td colspan="2" onclick="x">a</td>\n </tr>\n</table>');
    const cell = everything(table.children).find(
      (node) => node.kind === 'element' && node.tag === 'td',
    );
    expect(cell).toMatchObject({ colSpan: 2 });
    expect(everything(table.children).filter((node) => node.kind === 'text')).toHaveLength(1);
  });
});

describe('safeStyle', () => {
  it('keeps text styling', () => {
    expect(safeStyle('color: #ff0000; text-align:center; font-weight: 700')).toEqual({
      color: '#ff0000',
      textAlign: 'center',
      fontWeight: '700',
    });
  });

  it('drops anything that could load something or move the layout', () => {
    expect(
      safeStyle(
        'background: url(https://example.com/x); color: expression(alert(1)); position: fixed; width: 100vw; font-size: calc(1px + var(--x))',
      ),
    ).toBeUndefined();
    expect(safeStyle('color: red; position: fixed')).toEqual({ color: 'red' });
  });
});

describe('finding raw HTML blocks', () => {
  it('knows block tags by their start, and other tags only when alone', () => {
    expect(htmlBlockEnd('<div align="center">')).toBe('blank');
    expect(htmlBlockEnd('</div>')).toBe('blank');
    expect(htmlBlockEnd('<img src="a.png">')).toBe('blank');
    expect(htmlBlockEnd('<span>some</span> text')).toBeNull();
  });

  it('leaves text that only looks like a tag', () => {
    expect(htmlBlockEnd('<T>')).toBeNull();
    expect(htmlBlockEnd('<https://example.com>')).toBeNull();
    expect(htmlBlockEnd('a < b')).toBeNull();
    expect(htmlBlockEnd('<3 this')).toBeNull();
  });

  it('runs raw-text tags to their closing tag', () => {
    expect(htmlBlockEnd('<script>')).toEqual(/<\/script\s*>/i);
    expect(htmlBlockEnd('<!-- note')).toEqual(/-->/);
  });

  it('only lets block tags cut a paragraph short', () => {
    expect(htmlInterrupts('<div>')).toBe(true);
    expect(htmlInterrupts('<span>')).toBe(false);
  });
});
