/**
 * Header and footer codes, as Excel writes them: &P is the page number, &N
 * the number of pages, &D the date, &T the time, &F the file, &Z its folder,
 * &A the sheet; &B, &I, &U and &S turn bold, italic, underline and strike on
 * and off, &"Font,Style" and a number set the font and its size; && is an &.
 */

export interface PageFacts {
  page: number;
  pages: number;
  date: Date;
  file: string;
  /** The folder it's in; '' for a file not yet saved. */
  folder: string;
  sheet: string;
}

export interface HeaderRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  font?: string;
  /** In points. */
  size?: number;
}

type Look = Omit<HeaderRun, 'text'>;

/** A font code's "Name,Style": the style words set bold and italic. */
function fontLook(look: Look, code: string): Look {
  const [name, style = ''] = code.split(',');
  return {
    ...look,
    ...(name && name !== '-' && { font: name }),
    ...(/bold/i.test(style) && { bold: true }),
    ...(/italic|oblique/i.test(style) && { italic: true }),
    ...(/regular/i.test(style) && { bold: false, italic: false }),
  };
}

/** The runs of text one box of a header or footer prints. */
export function headerRuns(source: string, facts: PageFacts): HeaderRun[] {
  const runs: HeaderRun[] = [];
  let look: Look = {};
  let text = '';
  const flush = () => {
    if (text) runs.push({ ...look, text });
    text = '';
  };
  const restyle = (next: Look) => {
    flush();
    look = next;
  };
  let at = 0;
  while (at < source.length) {
    const char = source.charAt(at);
    if (char !== '&') {
      text += char;
      at++;
      continue;
    }
    const code = source[at + 1];
    at += 2;
    switch (code?.toUpperCase()) {
      case undefined:
        break;
      case '&':
        text += '&';
        break;
      case 'P':
        text += String(facts.page);
        break;
      case 'N':
        text += String(facts.pages);
        break;
      case 'D':
        text += facts.date.toLocaleDateString();
        break;
      case 'T':
        text += facts.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        break;
      case 'F':
        text += facts.file;
        break;
      case 'Z':
        text += facts.folder ? `${facts.folder}/` : '';
        break;
      case 'A':
        text += facts.sheet;
        break;
      case 'B':
        restyle({ ...look, bold: !look.bold });
        break;
      case 'I':
        restyle({ ...look, italic: !look.italic });
        break;
      case 'U':
      case 'E':
        restyle({ ...look, underline: !look.underline });
        break;
      case 'S':
        restyle({ ...look, strike: !look.strike });
        break;
      case '"': {
        const end = source.indexOf('"', at);
        const stop = end < 0 ? source.length : end;
        restyle(fontLook(look, source.slice(at, stop)));
        at = stop + 1;
        break;
      }
      case 'K':
        // A colour: six digits or a theme code. Headers print in black here.
        at += /^[0-9A-Fa-f]{6}/.test(source.slice(at)) ? 6 : 0;
        break;
      case 'G':
      case 'X':
      case 'Y':
        // Pictures, superscript and subscript aren't printed.
        break;
      default: {
        const digits = /^\d+/.exec(source.slice(at - 1))?.[0];
        if (digits) {
          restyle({ ...look, size: Number(digits) });
          at += digits.length - 1;
        }
      }
    }
  }
  flush();
  return runs;
}
