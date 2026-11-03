/** A line of Markdown as it reads on the page, for showing in a list of results. */
export function plainLine(line: string): string {
  return line
    .trim()
    .replace(/^(?:>[ \t]*)+/, '')
    .replace(/^\[![^\]]*\][+-]?[ \t]*/, '')
    .replace(/^#{1,6}[ \t]+/, '')
    .replace(/^(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?/, '')
    .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|==|~~|`)(?=\S)(.*?\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=\S)(.*?\S)\*(?![\w*])/g, '$1')
    .replace(/(?<![\w_])_(?=\S)(.*?\S)_(?![\w_])/g, '$1');
}
