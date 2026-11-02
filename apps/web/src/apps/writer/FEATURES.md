# Writer — feature list

Writer is Nimbus's word processor, modelled on Microsoft Word (Microsoft 365,
2022). It is the first app in the Launcher's Office folder. This list maps
Word's features onto Writer and tracks what is built. Ticked items are done;
the phases are the build order, and what was left out is under Cut at the end.

Editing runs on ProseMirror with a schema shaped like Word's document model:
paragraphs carry a style, direct paragraph formatting and list numbering (as
in `w:pPr`), text carries run formatting (as in `w:rPr`), and page setup,
styles, numbering definitions, headers, footers and comments live in the
document's attributes so a single undo history covers everything. Pages are
laid out by measuring the rendered lines and inserting page gaps between them,
so text flows from page to page line by line, as in Word's Print Layout.

`.docx` is the native format, read and written directly (no conversion
service). Lengths are kept in points, as Word shows them. Fonts that Word
documents usually ask for fall back to bundled metric-compatible faces
(Calibri → Carlito, Cambria → Caladea, Times New Roman → Tinos, Arial →
Arimo, Courier New → Cousine), so documents lay out the same on every host.

Code lives in `apps/writer/` as `shared/` (model, ui kit, helpers),
`features/<name>/` (one per Word feature, never importing each other) and
`app/` (the window, ribbon and composition), enforced by eslint boundaries.

Out of scope: co-authoring and sharing, Editor's grammar service, Designer, Dictate, Translate, SmartArt,
charts, OLE objects, macros, and legacy binary `.doc` files.

## Phase 1 — Foundation

- [x] ProseMirror dependencies and the metric-compatible fonts
- [x] App registered in the Office folder in the Launcher, with its own icon,
      opening `.docx`, `.dotx`, `.rtf` and PDF documents from Files
- [x] Document model: paragraphs, headings, runs, breaks, tabs, tables,
      pictures, links, fields, footnotes, comments and tracked changes
- [x] Word styles: Normal, Headings 1–9, Title, Subtitle, Quote, Intense
      Quote, List Paragraph, No Spacing, Strong, Emphasis and more, with
      inheritance (`basedOn`) and next-paragraph style
- [x] Undo and redo for every edit, in the Quick Access Toolbar
- [x] Window: title bar with Quick Access Toolbar and Search, the ribbon with
      tabs, the document canvas and the status bar, in light and dark

## Phase 2 — Pages

- [x] Print Layout: pages with margins, text flowing between pages line by
      line, page gaps, page shadows
- [x] Page breaks, keep with next, keep lines together, page break before,
      widow and orphan control
- [x] Tables split between rows and across pages, with repeated header rows
- [x] Headers and footers: edit in place by double-clicking, different first
      page, different odd and even pages, page number fields
- [x] Horizontal and vertical rulers with margins, indent markers and tab stops
- [x] Zoom: slider, 100%, One Page, Page Width, Ctrl+scroll
- [x] Status bar: page X of Y, word count, language and zoom

## Phase 3 — Home

- [x] Clipboard: cut, copy, paste, Paste Options (keep source formatting,
      merge formatting, keep text only), Format Painter (click and double-click)
- [x] Font: face with previews, size, Grow and Shrink Font, Change Case, Clear
      All Formatting, bold, italic, underline styles and colours,
      strikethrough, double strikethrough, subscript, superscript, text
      highlight colours, font colour, small caps, all caps, hidden, character
      spacing, and the Font dialog
- [x] Paragraph: bullets and numbering with libraries, multilevel lists,
      restart and continue numbering, increase and decrease indent, sort,
      show formatting marks, alignment (left, centre, right, justify), line
      and paragraph spacing, shading, borders, and the Paragraph dialog with
      indents, special indents, spacing, line spacing rules, tabs and text flow
- [x] Styles gallery with live preview, Styles pane, new, modify and update a
      style to match the selection
- [x] Editing: Find in the Navigation pane, Replace and Go To dialog with match
      case, whole words, wildcards and formatting; Select All, Select Text with
      Similar Formatting

## Phase 4 — Insert

- [x] Pages: Cover Page (Classic, Ruled, Banded), Blank Page, Page Break
- [x] Tables: grid picker, Insert Table dialog, Convert Text to Table
- [x] Table Design: table styles with header row, total row, banded rows and
      columns, first and last column; shading; border styles, weights and colours
- [x] Table Layout: select, properties, insert and delete rows and columns,
      merge and split cells, split table, AutoFit, row heights and column
      widths, distribute, cell alignment, cell margins, repeat header rows,
      sort, convert to text
- [x] Pictures from the machine's files and the clipboard, or dropped; resize
      with handles, rotate, wrap text (in line, square, tight, top and bottom,
      behind, in front), drag to position, alt text, crop, borders, change, reset
- [x] Text Box, Drop Cap, WordArt-style text effects
- [x] Links: hyperlinks to web pages, places in the document and e-mail;
      bookmarks; cross-references
- [x] Comments, Header, Footer, Page Number (top, bottom, formats, start at)
- [x] Date & Time, Symbol and Special Characters, Equation

## Phase 5 — Layout and Design

- [x] Page Setup: margins presets and custom, orientation, paper sizes,
      columns, breaks (page, column, text wrapping), hyphenation
- [x] Page Setup dialog
- [x] Indent and spacing in the ribbon
- [x] Themes with theme colours and fonts, paragraph spacing presets
- [x] Watermark (confidential, draft, custom text, picture), page colour, page borders

## Phase 6 — References

- [x] Table of contents: built-in automatic tables, levels, update table,
      add text to the table, clickable entries
- [x] Footnotes and endnotes: insert, number, show at the page foot, go to next
- [x] Captions for figures, tables and equations, numbered by SEQ fields

## Phase 7 — Review

- [x] Spelling as you type with suggestions, the Spelling pane (F7), Word
      Count dialog
- [x] AutoCorrect as you type: smart quotes, dashes, common typos, capitals,
      symbols and fractions, web and e-mail addresses linked; Backspace undoes it
- [x] Comments: new, reply, edit, delete, resolve, next and previous, show
      comments in the margin
- [x] Tracked changes kept from a Word file: shown, stepped through, accepted
      and rejected one by one or all together

## Phase 8 — View

- [x] Ruler and Navigation pane (headings, pages, results) toggles
- [x] One Page, Page Width, 100% and a chosen zoom

## Phase 9 — File

- [x] Backstage: Home and New with templates (Blank, Report, Letter, CV, Cover
      Letter, Meeting Minutes), Open with recent documents, Info with
      properties and statistics, Save, Save As, Print, Export, Close
- [x] `.docx`: read and write text, styles, numbering, tables, pictures,
      headers and footers, footnotes, comments, tracked changes, page setup,
      bookmarks, hyperlinks, fields and document properties
- [x] PDF: open a PDF as an editable document (text, paragraphs, headings,
      pictures), Print with preview, export to PDF with selectable, searchable
      words (a picture of each page beneath a hidden text layer; words outside
      Western European characters are picture only)
- [x] Rich Text (`.rtf`), web pages (`.html`), Markdown and plain text: open,
      and export through File, Export; `.dotx` opens as a new document
- [x] AutoSave switch for a document that already has a Word file
- [x] Drag and drop documents onto the window; open several windows

## Phase 10 — Finish

- [x] Search box: find commands and help by name (Alt+Q)
- [x] Keyboard shortcuts as in Word, with Key Tips on Alt
- [x] Context menus for text, tables, pictures, links and comments
- [x] Changelog

## Cut

Rarely used, or too large to do properly here. They are not in the ribbon, so
nothing offers them and then fails. A Word file that uses them keeps what its
model can hold when it's saved again.

- Recording new tracked changes; Simple Markup, No Markup and Original views
- Read Mode, Web Layout, Outline and Draft views; Focus mode; Immersive Reader;
  Multiple Pages and side-by-side pages
- OpenDocument (`.odt`): opening one explains that it needs saving as `.docx`
- AutoRecover of never-saved documents
- Citations and bibliography, Index, table of figures, Mailings
- Read Aloud, Restrict Editing, Options, Set as Default, style sets
- Shapes (lines, ovals, arrows, callouts); Text Box covers the common case
- Draw Table, Quick Tables, Border Painter, table formulas, text direction in
  cells, deleting single cells
- Line numbers and the Arrange group beyond the Picture Format tab
- Newsletter and Flyer templates; the floating mini toolbar; gridlines
