import {
  closeDoubleQuote,
  closeSingleQuote,
  ellipsis,
  InputRule,
  inputRules,
  openDoubleQuote,
  openSingleQuote,
} from 'prosemirror-inputrules';
import type { EditorState, Plugin, Transaction } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

/**
 * AutoCorrect as you type, the parts of Word's people rely on without knowing
 * it: curly quotes, dashes and symbols, a capital to begin a sentence, common
 * typos, and web addresses made into links. Backspace straight after gives
 * back what was typed (the list AutoFormat's key takes back any input rule).
 */

/** Words whose full stop doesn't end a sentence. */
const ABBREVIATIONS =
  /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|al|approx|no|fig|[A-Z][a-z]{0,3}|[A-Za-z])\.\s+$/;

const TYPOS: Readonly<Record<string, string>> = {
  acheive: 'achieve',
  accomodate: 'accommodate',
  adn: 'and',
  beleive: 'believe',
  becuase: 'because',
  begining: 'beginning',
  calender: 'calendar',
  definately: 'definitely',
  dont: 'don’t',
  doesnt: 'doesn’t',
  didnt: 'didn’t',
  freind: 'friend',
  goverment: 'government',
  hte: 'the',
  occured: 'occurred',
  recieve: 'receive',
  recieved: 'received',
  seperate: 'separate',
  taht: 'that',
  teh: 'the',
  thier: 'their',
  tommorow: 'tomorrow',
  untill: 'until',
  wich: 'which',
  wont: 'won’t',
};

/** A replacement with `typed`'s capitals: "Teh" for "The". */
const withCase = (typed: string, word: string): string =>
  /^[A-Z]/.test(typed) ? word.charAt(0).toUpperCase() + word.slice(1) : word;

/** Replaces the word just ended, leaving the space or mark that ended it. */
const replaceWord = (
  state: EditorState,
  start: number,
  typed: string,
  word: string,
  after: string,
): Transaction => state.tr.insertText(word + after, start, start + typed.length);

const typo = new InputRule(/(?:^|[\s(“‘])([A-Za-z]+)([ ,.;:!?])$/, (state, match, _start, end) => {
  const [, typed = '', after = ''] = match;
  const word = TYPOS[typed.toLowerCase()];
  if (!word) return null;
  return replaceWord(state, end - typed.length, typed, withCase(typed, word), after);
});

/** "i" on its own and in its contractions. */
const pronoun = new InputRule(
  /(?:^|[\s(“])i((?:[’'](?:m|ll|ve|d))?[ ,.;:!?])$/,
  (state, match, _start, end) => {
    const after = match[1] ?? '';
    return state.tr.insertText(`I${after}`, end - after.length, end);
  },
);

const twoCapitals = new InputRule(
  /(?:^|[\s(])([A-Z])([A-Z])([a-z]{2,}) $/,
  (state, match, _start, end) => {
    const [, first = '', second = '', rest = ''] = match;
    const length = first.length + second.length + rest.length;
    return state.tr.insertText(`${first}${second.toLowerCase()}${rest} `, end - length, end);
  },
);

/** A new sentence's first word, once it's been finished with a space. */
const sentenceStart = new InputRule(
  /(?:^|[.!?]\s+)([a-z][a-z’']*) $/,
  (state, match, _start, end) => {
    const word = match[1] ?? '';
    const from = end - word.length;
    const $from = state.doc.resolve(from);
    const before = state.doc.textBetween($from.start(), from, undefined, '￼');
    if (ABBREVIATIONS.test(before)) return null;
    // Text after the cursor means this is a word put in mid-paragraph, not a beginning.
    if (!before && $from.parent.textContent.length > word.length) return null;
    return state.tr.insertText(`${word.charAt(0).toUpperCase()}${word.slice(1)} `, from, end);
  },
);

const linkMark = (href: string) => schema.marks.link.create({ href });

/** A web or e-mail address, linked once it's been finished with a space. */
const address = new InputRule(
  /(?:^|[\s(])((?:https?:\/\/|www\.)[^\s]+?\.?[^\s.]+|[\w.+-]+@[\w-]+\.[\w.-]*\w) $/,
  (state, match, _start, end) => {
    const text = match[1] ?? '';
    const from = end - text.length;
    const $from = state.doc.resolve(from);
    if (!$from.parent.type.allowsMarkType(schema.marks.link)) return null;
    const href =
      text.includes('@') && !/^(?:https?:|www\.)/.test(text)
        ? `mailto:${text}`
        : text.startsWith('www.')
          ? `https://${text}`
          : text;
    const tr = state.tr.insertText(' ', end);
    tr.addMark(from, end, linkMark(href));
    tr.addMark(from, end, schema.marks.char_style.create({ id: 'Hyperlink' }));
    tr.setStoredMarks($from.marks());
    return tr;
  },
);

const symbols = [
  new InputRule(/\(c\)$/i, '©'),
  new InputRule(/\(r\)$/i, '®'),
  new InputRule(/\(tm\)$/i, '™'),
  new InputRule(/(?:^|\s)(1\/2) $/, '½'),
  new InputRule(/(?:^|\s)(1\/4) $/, '¼'),
  new InputRule(/(?:^|\s)(3\/4) $/, '¾'),
  new InputRule(/-->$/, '→'),
  new InputRule(/<--$/, '←'),
  // A spaced pair is an en dash, a pair joined to a word an em dash, as in Word.
  new InputRule(/\s(--) $/, '–'),
  new InputRule(/\S(--)$/, '—'),
  ellipsis,
];

export function autoCorrect(): Plugin[] {
  return [
    inputRules({
      rules: [
        openDoubleQuote,
        closeDoubleQuote,
        openSingleQuote,
        closeSingleQuote,
        ...symbols,
        typo,
        pronoun,
        twoCapitals,
        address,
        sentenceStart,
      ],
    }),
  ];
}
