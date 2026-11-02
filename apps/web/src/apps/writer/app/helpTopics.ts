import { COMMENT_KEY } from '../features/comments/plugin';
import { DATE_KEY, TIME_KEY, UPDATE_KEY } from '../features/fields/keymap';
import { FIND_KEY, GO_TO_KEY, REPLACE_KEY } from '../features/find/keymap';
import { FONT_KEYS } from '../features/font/keymap';
import { PAINTER_KEYS } from '../features/formatPainter/painter';
import type { HelpTopic } from '../features/help/help';
import { LINK_KEY } from '../features/links/keymap';
import { PARA_KEYS } from '../features/paragraph/keymap';
import { SEARCH_KEY } from '../features/search/key';
import { WORD_COUNT_KEY } from '../features/proofing/keymap';
import { SPELLING_KEY } from '../features/proofing/spellingKeys';
import { APPLY_STYLES_KEY, STYLE_KEYS, STYLES_PANE_KEY } from '../features/styles/keymap';
import { SPECIAL_CHARACTERS } from '../features/symbols/symbols';

/** "Heading1" as a reader knows it: "Heading 1". */
const styleName = (id: string) => id.replace(/(\D)(\d)/, '$1 $2');

/**
 * What the Help pane lists: each feature's shortcuts, by the constants it
 * binds them with so the two can't drift apart, and tips for what has none.
 */
export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    title: 'Editing',
    entries: [
      { label: 'Undo', keys: 'Mod-z' },
      { label: 'Redo', keys: 'Mod-y' },
      { label: 'Select all', keys: 'Mod-a' },
      { label: 'Cut', keys: 'Mod-x' },
      { label: 'Copy', keys: 'Mod-c' },
      { label: 'Paste', keys: 'Mod-v' },
      { label: 'Find', keys: FIND_KEY, text: 'Search the document in the Navigation pane.' },
      { label: 'Replace', keys: REPLACE_KEY },
      { label: 'Go To', keys: GO_TO_KEY, text: 'Jump to a page, heading, bookmark or note.' },
      {
        label: 'Search',
        keys: SEARCH_KEY,
        text: 'Find a command by name and run it, or search the document or Help, from the title bar.',
      },
      { label: 'Line break', keys: 'Shift-Enter' },
      { label: 'Page break', keys: 'Mod-Enter' },
    ],
  },
  {
    title: 'Character formatting',
    entries: [
      { label: 'Bold', keys: FONT_KEYS.bold },
      { label: 'Italic', keys: FONT_KEYS.italic },
      { label: 'Underline', keys: FONT_KEYS.underline },
      { label: 'Double underline', keys: FONT_KEYS.doubleUnderline },
      { label: 'Underline words only', keys: FONT_KEYS.wordUnderline },
      { label: 'Subscript', keys: FONT_KEYS.subscript },
      { label: 'Superscript', keys: FONT_KEYS.superscript },
      { label: 'All caps', keys: FONT_KEYS.caps },
      { label: 'Small caps', keys: FONT_KEYS.smallCaps },
      { label: 'Hidden text', keys: FONT_KEYS.hidden },
      { label: 'Grow font', keys: FONT_KEYS.grow },
      { label: 'Shrink font', keys: FONT_KEYS.shrink },
      { label: 'Grow font by 1 point', keys: FONT_KEYS.growPoint },
      { label: 'Shrink font by 1 point', keys: FONT_KEYS.shrinkPoint },
      { label: 'Change case', keys: FONT_KEYS.changeCase },
      { label: 'Clear character formatting', keys: FONT_KEYS.clear },
      { label: 'Font dialog', keys: FONT_KEYS.dialog },
      { label: 'Copy formatting', keys: PAINTER_KEYS.copy },
      {
        label: 'Paste formatting',
        keys: PAINTER_KEYS.paste,
        text: 'Double-click the Format Painter to paint more than once.',
      },
    ],
  },
  {
    title: 'Paragraph formatting',
    entries: [
      { label: 'Align left', keys: PARA_KEYS.alignLeft },
      { label: 'Center', keys: PARA_KEYS.center },
      { label: 'Align right', keys: PARA_KEYS.alignRight },
      { label: 'Justify', keys: PARA_KEYS.justify },
      { label: 'Indent', keys: PARA_KEYS.indent },
      { label: 'Decrease indent', keys: PARA_KEYS.outdent },
      { label: 'Hanging indent', keys: PARA_KEYS.hang },
      { label: 'Reduce hanging indent', keys: PARA_KEYS.unhang },
      { label: 'Single spacing', keys: PARA_KEYS.single },
      { label: 'Double spacing', keys: PARA_KEYS.double },
      { label: '1.5 line spacing', keys: PARA_KEYS.oneHalf },
      { label: 'Add or remove space before', keys: PARA_KEYS.spaceBefore },
      { label: 'Clear paragraph formatting', keys: PARA_KEYS.reset },
      { label: 'Show paragraph marks', keys: PARA_KEYS.showMarks },
    ],
  },
  {
    title: 'Styles',
    entries: [
      ...Object.entries(STYLE_KEYS).map(([keys, style]) => ({
        label: `Apply ${styleName(style)}`,
        keys,
      })),
      { label: 'Apply Styles', keys: APPLY_STYLES_KEY },
      { label: 'Styles pane', keys: STYLES_PANE_KEY },
    ],
  },
  {
    title: 'Inserting',
    entries: [
      { label: 'Link', keys: LINK_KEY },
      { label: 'Comment', keys: COMMENT_KEY },
      { label: 'Endnote', keys: 'Mod-Alt-d' },
      {
        label: 'Footnote',
        text: 'References ▸ Insert Footnote. Ctrl+Alt+F is Nimbus full screen.',
      },
      { label: 'Date', keys: DATE_KEY },
      { label: 'Time', keys: TIME_KEY },
      { label: 'Page number', keys: 'Alt-Shift-p' },
      { label: 'Equation', keys: 'Alt-=' },
      {
        label: 'Character from its code',
        keys: 'Alt-x',
        text: 'Type a code such as 2014, then Alt+X, to turn it into its character.',
      },
      ...SPECIAL_CHARACTERS.flatMap((character) =>
        character.keys ? [{ label: character.label, keys: character.keys }] : [],
      ),
    ],
  },
  {
    title: 'Fields',
    entries: [
      { label: 'Update fields', keys: UPDATE_KEY },
      { label: 'Turn fields into text', keys: 'Mod-Shift-F9' },
    ],
  },
  {
    title: 'Review',
    entries: [
      {
        label: 'Check spelling',
        keys: SPELLING_KEY,
        text: 'Or right-click a word with a red underline for its corrections.',
      },
      {
        label: 'Word Count',
        keys: WORD_COUNT_KEY,
        text: 'Or click the word count in the status bar.',
      },
    ],
  },
  {
    title: 'Tips',
    entries: [
      {
        label: 'Headers and footers',
        text: 'Double-click the top or bottom of a page to type in its header or footer, and the body to leave.',
      },
      {
        label: 'Footnotes and endnotes',
        text: 'Double-click a note mark to open its note.',
      },
      {
        label: 'Zoom',
        text: 'Hold Ctrl and scroll, or pinch, to zoom about the pointer. Click the zoom level for more.',
      },
      {
        label: 'Key tips',
        text: 'Press and let go of Alt, or press F10, to letter the tabs, then type a tab’s letters to letter its commands, and a command’s to run it. Esc goes back.',
      },
      {
        label: 'Right-click',
        text: 'Right-click the text for Cut, Copy and the Paste Options, Font and Paragraph, and the commands for a link, a comment or the table there.',
      },
      {
        label: 'ScreenTips',
        text: 'Rest the pointer on a ribbon button to see what it does and its shortcut.',
      },
    ],
  },
];
