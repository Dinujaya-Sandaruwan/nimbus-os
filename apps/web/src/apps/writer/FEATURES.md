# Writer — feature list

Writer is Nimbus's word processor, modelled on Microsoft Word (Microsoft 365,
2022). It is the first app in the Launcher's Office folder. This list maps
Word's features onto Writer and tracks what is built. Ticked items are done;
the phases are the build order.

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

Out of scope: Mailings (mail merge, envelopes, labels), co-authoring and
sharing, Editor's grammar service, Designer, Dictate, Translate, SmartArt,
charts, OLE objects, macros, and legacy binary `.doc` files.

## Phase 1 — Foundation

- [ ] ProseMirror dependencies and the metric-compatible fonts
- [ ] App registered in a new Office folder in the Launcher, with its own icon,
      opening `.docx`, `.odt`, `.rtf` and text documents from Files
- [ ] Document model: paragraphs, headings, runs, breaks, tabs, tables,
      pictures, links, fields, footnotes, comments and tracked changes
- [ ] Word styles: Normal, Headings 1–9, Title, Subtitle, Quote, Intense
      Quote, List Paragraph, No Spacing, Strong, Emphasis and more, with
      inheritance (`basedOn`) and next-paragraph style
- [ ] Undo and redo for every edit, in the Quick Access Toolbar
- [ ] Window: title bar with Quick Access Toolbar and Search, the ribbon with
      tabs, the document canvas and the status bar, in light and dark

## Phase 2 — Pages

- [ ] Print Layout: pages with margins, text flowing between pages line by
      line, page gaps, page shadows
- [ ] Page breaks, keep with next, keep lines together, page break before,
      widow and orphan control
- [ ] Tables split between rows, with repeated header rows
- [ ] Headers and footers: edit in place by double-clicking, different first
      page, different odd and even pages, page number fields
- [ ] Horizontal and vertical rulers with margins, indent markers and tab stops
- [ ] Zoom: slider, 100%, One Page, Multiple Pages, Page Width, Ctrl+scroll
- [ ] Status bar: page X of Y, word count, language, view buttons and zoom

## Phase 3 — Home

- [ ] Clipboard: cut, copy, paste, Paste Special (keep source formatting,
      merge formatting, keep text only), Format Painter (click and double-click)
- [ ] Font: face with previews, size, Grow and Shrink Font, Change Case, Clear
      All Formatting, bold, italic, underline styles and colours,
      strikethrough, double strikethrough, subscript, superscript, text
      highlight colours, font colour, small caps, all caps, hidden, character
      spacing, and the Font dialog
- [ ] Paragraph: bullets and numbering with libraries, multilevel lists,
      restart and continue numbering, increase and decrease indent, sort,
      show formatting marks, alignment (left, centre, right, justify), line
      and paragraph spacing, shading, borders, and the Paragraph dialog with
      indents, special indents, spacing, line spacing rules, tabs and text flow
- [ ] Styles gallery with live preview, Styles pane, new, modify and update a
      style to match the selection
- [ ] Editing: Find in the Navigation pane, Replace and Go To dialog with match
      case, whole words, wildcards and formatting; Select All, Select Text with
      Similar Formatting

## Phase 4 — Insert

- [ ] Pages: Cover Page, Blank Page, Page Break
- [ ] Tables: grid picker, Insert Table dialog, Draw Table, Convert Text to
      Table, Quick Tables
- [ ] Table Design: table styles with header row, total row, banded rows and
      columns, first and last column; shading; border styles, weights, colours
      and border painter
- [ ] Table Layout: select, gridlines, properties, insert and delete rows,
      columns and cells, merge and split cells, split table, AutoFit, row
      heights and column widths, distribute, cell alignment, text direction,
      cell margins, repeat header rows, sort, convert to text, formula
- [ ] Pictures from Linux files, the host computer and the clipboard; resize
      with handles, rotate, alignment, wrap text (in line, square, tight,
      top and bottom, behind, in front), position, alt text, crop, borders
- [ ] Shapes: lines, rectangles, ovals, arrows, callouts and stars with fill,
      outline and text
- [ ] Text Box, Drop Cap, WordArt-style text effects
- [ ] Links: hyperlinks to web pages, places in the document and e-mail;
      bookmarks; cross-references
- [ ] Comments, Header, Footer, Page Number (top, bottom, formats, start at)
- [ ] Date & Time, Symbol and Special Characters, Equation, Horizontal Line

## Phase 5 — Layout and Design

- [ ] Page Setup: margins presets and custom, orientation, paper sizes,
      columns, breaks (page, column, text wrapping), line numbers, hyphenation
- [ ] Page Setup dialog
- [ ] Indent and spacing in the ribbon; Arrange: position, wrap, bring
      forward, send backward, align, rotate
- [ ] Themes with theme colours and fonts, style sets, paragraph spacing
      presets, set as default
- [ ] Watermark (confidential, draft, custom text), page colour, page borders

## Phase 6 — References

- [ ] Table of contents: built-in automatic tables, levels, update table,
      add text to the table, clickable entries
- [ ] Footnotes and endnotes: insert, number, show at the page foot, go to
      next, convert
- [ ] Captions for tables and figures, table of figures
- [ ] Citations and bibliography (APA, MLA, Chicago), source manager
- [ ] Index: mark entries, insert index

## Phase 7 — Review

- [ ] Spelling as you type, Word Count dialog
- [ ] Comments: new, reply, edit, delete, resolve, next and previous, show
      comments in the margin
- [ ] Track Changes: record insertions, deletions and formatting with the
      author and date, Simple Markup, All Markup, No Markup, Original; accept
      and reject one, all, or all shown; next and previous change
- [ ] Read Aloud
- [ ] Restrict Editing (read-only)

## Phase 8 — View

- [ ] Read Mode, Print Layout, Web Layout, Outline and Draft views
- [ ] Focus mode, Immersive Reader (column width, page colour, line focus)
- [ ] Ruler, Gridlines and Navigation pane (headings, pages, results) toggles
- [ ] One Page, Multiple Pages, Page Width, side-by-side pages
- [ ] Switch the page between light and dark

## Phase 9 — File

- [ ] Backstage: Home and New with templates (Blank, Resume, Cover Letter,
      Report, Newsletter, Letter, Meeting Minutes, Flyer), Open with recent
      documents, Info with properties and statistics, Save, Save As, Print,
      Export, Close, Options
- [ ] `.docx`: read and write text, styles, numbering, tables, pictures,
      headers and footers, footnotes, comments, tracked changes, page setup,
      bookmarks, hyperlinks, fields and document properties
- [ ] PDF: open a PDF as an editable document (text, paragraphs, headings,
      pictures), export to PDF with fonts embedded, Print with preview
- [ ] OpenDocument text (`.odt`), Rich Text (`.rtf`), web pages (`.html`),
      Markdown and plain text: open and save
- [ ] AutoSave to the open file, AutoRecover of unsaved documents
- [ ] Drag and drop documents onto the window; open several windows

## Phase 10 — Finish

- [ ] Search box: find commands and help by name (Alt+Q)
- [ ] Keyboard shortcuts as in Word, with Key Tips on Alt
- [ ] Context menus for text, tables, pictures, links and comments, and the
      floating mini toolbar
- [ ] Changelog
