# Sheets — feature list

Sheets is Nimbus's spreadsheet, modelled on Microsoft Excel (Microsoft 365,
2022). It sits next to Writer in the Launcher's Office folder. This list maps
Excel's features onto Sheets and tracks what is built. Ticked items are done;
the phases are the build order.

A workbook holds worksheets of 1,048,576 rows by 16,384 columns (A to XFD).
Cells are stored sparsely, so only cells that hold something cost memory, and
the grid draws only the rows and columns on screen. Each cell keeps what was
typed (a constant or a formula), its computed value and a style. Styles are
interned in a workbook-wide table, as `.xlsx` does with `cellXfs`.

Formulas run on Sheets' own engine: a lexer and parser that read Excel's
grammar (A1 and absolute references, ranges, whole rows and columns, sheet
references, defined names, array constants, structured table references), an
evaluator with Excel's coercion rules and error values, and a dependency graph
that recalculates only what a change affects, finds circular references and
spills dynamic arrays. Functions are registered by category, with the same
names, arguments and edge cases as Excel's.

Numbers are shown through Excel's number format codes (`#,##0.00`,
`0%`, `[Red]-$#,##0`, `d-mmm-yy`, `[h]:mm:ss`, `# ?/?`, ...), and dates are
serial numbers in the 1900 date system, 1900 leap-year bug included, so files
round-trip with Excel. Typing reads like Excel too: `12%`, `$1,200`, `3/4/2026`
and `1:30 PM` become numbers with a matching format.

`.xlsx` is the native format, read and written directly (no conversion
service). `.csv` and `.tsv` open and export as plain text. Excel's default
Calibri falls back to the bundled metric-compatible Carlito, as in Writer.

Code lives in `apps/sheets/` as `shared/` (model, engine, number formats,
store, helpers), `features/<name>/` (one per Excel feature, never importing
each other) and `app/` (the window, ribbon and composition), enforced by eslint
boundaries. The Office ribbon, dialogs and pickers Writer and Sheets both use
live in `components/office/`.

Out of scope: VBA and macros, Power Query and Power Pivot, the Data Model,
co-authoring and sharing, external data connections and linked data types,
Forms, 3D Maps, Ideas/Analyze Data, OLE objects, legacy binary `.xls` and
`.xlsb` files, and the Mac-only and web-only variants of commands.

## Phase 1 — Foundation

- [x] The Office ribbon kit shared with Writer in `components/office/`
- [x] App registered in the Office folder in the Launcher, with its own icon,
      opening `.xlsx`, `.xlsm`, `.xltx`, `.csv` and `.tsv` files from Files,
      which gain a spreadsheet file type and icon
- [x] Workbook model: sheets, sparse cells, values and errors, interned cell
      styles, column widths, row heights, hidden rows and columns, merged
      cells, defined names
- [x] A1 addressing: column letters, absolute and mixed references, ranges,
      whole rows and columns, sheet-qualified and quoted sheet names
- [x] Formula engine: lexer, parser, evaluator with Excel's coercion rules,
      operators (`+ - * / ^ & = <> < > <= >= %`, unary minus, range `:`, union
      `,`, intersection space), error values (`#DIV/0!`, `#N/A`, `#NAME?`,
      `#NULL!`, `#NUM!`, `#REF!`, `#VALUE!`, `#SPILL!`, `#CALC!`), array
      constants
- [x] Dependency graph: recalculating only what a change affects, volatile
      functions, circular reference warnings, iterative calculation option
- [x] Dynamic arrays: formulas that spill into neighbouring cells, `#` spill
      references and `#SPILL!` when blocked
- [x] References that follow edits: inserting, deleting and moving rows,
      columns, cells and sheets rewrites every formula, `#REF!` when a
      reference is deleted; copying a formula shifts its relative references
- [x] Number formats: Excel's format code language with sections,
      conditions, colours, dates and times, elapsed time, fractions,
      scientific, text and literal parts, and the General format
- [x] Typed input read as numbers, percentages, currency, dates, times,
      booleans and errors, with the format to match
- [x] Undo and redo for every edit, in the Quick Access Toolbar

## Phase 2 — Workbook window

- [x] Excel's window: green title bar with Quick Access Toolbar, the ribbon
      with its tabs, the Name Box, the formula bar, the grid, sheet tabs and
      the status bar
- [x] Grid: column and row headers, gridlines, scrolling across the whole
      sheet with only visible cells drawn, smooth with large data
- [x] Selection: cells, ranges, whole rows and columns, select all, several
      ranges with Ctrl, extending with Shift, the active cell inside the range
- [x] Keyboard: arrows, Ctrl+arrows to the data edge, Home, Ctrl+Home,
      Ctrl+End, Page Up and Down, Alt+Page Up and Down, Tab and Enter moving
      within a selection, Shift+Space and Ctrl+Space
- [x] Editing: typing replaces, F2 edits in the cell, Enter, Tab, Escape,
      Alt+Enter for a new line, Ctrl+Enter fills the selection, Delete clears
- [x] Formula bar: shows and edits the active cell, expands for long
      formulas, Cancel, Enter and Insert Function buttons
- [x] Formula editing: references coloured and outlined on the grid, pointing
      at cells and ranges with the mouse or arrows to insert them, F4 cycling
      absolute references, function autocomplete with argument tips
- [x] Name Box: shows the selection or name, goes to an address or name typed
- [x] Sheet tabs: add, rename, delete, move and copy, tab colour, hide and
      unhide, scrolling through many tabs, Ctrl+Page Up and Down
- [x] Status bar: Ready, Enter, Edit and Point modes, Average, Count and Sum
      of the selection (Min, Max and Numerical Count to choose), view buttons
      and the zoom slider
- [x] Column widths and row heights by dragging, double-click to AutoFit,
      hiding and unhiding

## Phase 3 — Home

- [x] Clipboard: cut, copy and paste within and between workbooks and with
      other apps (TSV and HTML), formulas shifting as they paste, the moving
      border around copied cells
- [x] Paste Special: all, formulas, values, formats, comments, validation,
      column widths, operations (add, subtract, multiply, divide), skip
      blanks, transpose, paste link, and the paste options menu
- [x] Format Painter, once or locked with a double-click
- [x] Font: family, size, grow and shrink, bold, italic, underline and
      double underline, strikethrough, borders, fill colour, font colour,
      theme and standard colours with More Colours
- [x] Borders: Excel's menu of edges and the Border tab's line styles and colours
      (Draw Border and Erase cut, below)
- [x] Alignment: horizontal (general, left, centre, right, fill, justify,
      centre across selection, distributed), vertical, indent, orientation and
      angled text, wrap text, shrink to fit
- [x] Merge & Centre, Merge Across, Merge Cells and Unmerge
- [x] Number group: format box with General, Number, Currency, Accounting,
      Short and Long Date, Time, Percentage, Fraction, Scientific and Text,
      Accounting and Percent and Comma styles, more and fewer decimals
- [x] Format Cells dialog (Ctrl+1): Number with every category and Custom
      codes, Alignment, Font, Border, Fill with patterns, Protection
- [x] Cell Styles gallery: Good, Bad and Neutral, Data and Model, Titles and
      Headings, Themed Cell Styles, Number Format (applied to the cells; new and
      modified styles cut, below)
- [x] Conditional Formatting: highlight cell rules, top and bottom rules,
      data bars, colour scales, icon sets, formula rules, the Rules Manager,
      clearing rules
- [x] Format as Table: the table style gallery, header row, banded rows and
      columns, total row, first and last column, filter buttons, tables that
      grow as you type next to them, the Table Design tab
- [x] Insert and delete cells (shifting right or down), rows, columns and
      sheets; Format menu with row height, column width, AutoFit, default
      width, hide and unhide, rename, move, tab colour, protect
- [x] AutoSum with Sum, Average, Count, Max and Min, guessing the range
- [x] Fill: the fill handle copying and extending series (numbers, dates,
      weekdays, months, text with numbers, custom lists), Ctrl+D and Ctrl+R,
      Fill Down, Right, Up, Left, Series dialog, Flash Fill (Ctrl+E)
- [x] Clear: all, formats, contents, comments and notes, hyperlinks
- [x] Sort & Filter: sort ascending and descending, Custom Sort with levels by
      value, cell colour, font colour and custom lists, AutoFilter
      (Ctrl+Shift+L)
- [x] Find & Select: Find and Replace (within sheet or workbook, by formulas,
      values or comments, match case and entire cell, Find All), Go To (F5),
      Go To Special (blanks, constants, formulas, errors, visible cells,
      current region, last cell, ...) (Look in Comments waits on comments)

## Phase 4 — Formulas

- [x] Math and trigonometry: SUM, SUMIF, SUMIFS, SUMPRODUCT, PRODUCT, ROUND,
      ROUNDUP, ROUNDDOWN, MROUND, CEILING, FLOOR, INT, TRUNC, MOD, ABS, SIGN,
      POWER, SQRT, EXP, LN, LOG, LOG10, PI, RAND, RANDBETWEEN, RANDARRAY,
      FACT, COMBIN, PERMUT, GCD, LCM, QUOTIENT, SUBTOTAL, AGGREGATE, the
      trigonometric and hyperbolic functions, ROMAN, ARABIC, BASE, DECIMAL,
      MMULT, MDETERM, MINVERSE, SEQUENCE and more
- [x] Statistical: AVERAGE, AVERAGEA, AVERAGEIF, AVERAGEIFS, COUNT, COUNTA,
      COUNTBLANK, COUNTIF, COUNTIFS, MAX, MAXIFS, MIN, MINIFS, MEDIAN, MODE,
      LARGE, SMALL, RANK, PERCENTILE, QUARTILE, STDEV, VAR and their .S and .P
      forms, CORREL, FORECAST, TREND, SLOPE, INTERCEPT, RSQ, the normal, t,
      binomial, Poisson and chi-squared distributions, and more
- [x] Text: CONCAT, CONCATENATE, TEXTJOIN, LEFT, RIGHT, MID, LEN, FIND,
      SEARCH, REPLACE, SUBSTITUTE, UPPER, LOWER, PROPER, TRIM, CLEAN, TEXT,
      VALUE, NUMBERVALUE, FIXED, DOLLAR, REPT, EXACT, CHAR, CODE, UNICHAR,
      UNICODE, TEXTBEFORE, TEXTAFTER, TEXTSPLIT, and more
- [x] Logical: IF, IFS, AND, OR, XOR, NOT, IFERROR, IFNA, SWITCH, TRUE,
      FALSE, LET, LAMBDA with MAP, REDUCE, SCAN, BYROW, BYCOL, MAKEARRAY
- [x] Lookup and reference: VLOOKUP, HLOOKUP, XLOOKUP, LOOKUP, INDEX, MATCH,
      XMATCH, CHOOSE, OFFSET, INDIRECT, ROW, ROWS, COLUMN, COLUMNS, ADDRESS,
      TRANSPOSE, FILTER, SORT, SORTBY, UNIQUE, VSTACK, HSTACK, TAKE, DROP,
      CHOOSEROWS, CHOOSECOLS, TOCOL, TOROW, WRAPROWS, WRAPCOLS, EXPAND,
      HYPERLINK, FORMULATEXT
- [x] Date and time: DATE, TIME, TODAY, NOW, YEAR, MONTH, DAY, HOUR, MINUTE,
      SECOND, WEEKDAY, WEEKNUM, ISOWEEKNUM, EDATE, EOMONTH, DATEDIF, DAYS,
      DAYS360, NETWORKDAYS, WORKDAY and their .INTL forms, YEARFRAC,
      DATEVALUE, TIMEVALUE
- [x] Financial: PMT, PPMT, IPMT, FV, PV, NPER, RATE, NPV, XNPV, IRR, XIRR,
      MIRR, SLN, SYD, DB, DDB, VDB, EFFECT, NOMINAL, CUMIPMT, CUMPRINC,
      DOLLARDE, DOLLARFR and more
- [x] Information: ISBLANK, ISNUMBER, ISTEXT, ISLOGICAL, ISERROR, ISERR,
      ISNA, ISREF, ISFORMULA, ISEVEN, ISODD, N, NA, TYPE, ERROR.TYPE, CELL,
      SHEET, SHEETS
- [x] Engineering: CONVERT, DEC2BIN, BIN2DEC, DEC2HEX, HEX2DEC, DEC2OCT,
      OCT2DEC and the rest of the base conversions, BITAND, BITOR, BITXOR,
      DELTA, GESTEP, ERF, the complex number functions
- [x] Database: DSUM, DAVERAGE, DCOUNT, DCOUNTA, DMAX, DMIN, DGET, DPRODUCT,
      DSTDEV, DVAR
- [x] Function Library on the ribbon, one menu per category, and the Insert
      Function dialog (Shift+F3) with search and Function Arguments
- [x] Defined Names: Name Manager, Define Name, Create from Selection, Use in
      Formula, names scoped to the workbook or a sheet
- [x] Formula Auditing: Trace Precedents and Dependents arrows, Remove
      Arrows, Show Formulas (Ctrl+\`), Error Checking (steps through the sheet's
      errors), Evaluate Formula (no Step In; Watch Window cut, below)
- [x] Calculation Options: automatic and manual, with Calculate Now (F9) and
      Calculate Sheet (automatic except tables cut, below)

## Phase 5 — Insert

- [x] Charts: column, bar, line, area, pie, doughnut, scatter, bubble, radar
      and combo charts, clustered, stacked and 100% stacked, Recommended
      Charts, charts as movable and resizable objects on the sheet
- [x] Chart Design and Format tabs: chart styles and colours, quick layouts,
      chart elements (titles, axes, axis titles, gridlines, legend, data
      labels, trendline), switch row and column, select data, change type,
      move chart
- [x] PivotTable: build from a range or table, the PivotTable Fields pane
      with Filters, Columns, Rows and Values, sum, count, average, min and max,
      refresh, the PivotTable Analyze tab
- [x] Pictures from the machine's files or pasted from the clipboard, moved,
      sized, nudged and deleted over the grid, printed, and kept in `.xlsx`
- [x] Links (Ctrl+K) to web pages, places in the workbook and email
- [x] Notes and threaded comments with indicators and hover cards, Review tab
      to show, hide, step through and delete them

## Phase 6 — Page Layout, Data, Review and View

- [x] Page Layout: margins, orientation, size, print area, breaks, print
      titles, scale to fit, gridlines and headings to view and print, Page Setup
      dialog with header and footer
- [x] Data: Text to Columns, Remove Duplicates, Data Validation (whole
      number, decimal, list with an in-cell drop-down, date, time, text length,
      custom, input message, error alert, circling invalid data)
- [x] What-If Analysis: Goal Seek, Scenario Manager, Data Table
- [x] Outline: Group and Ungroup rows and columns with the outline bar,
      Subtotal, Show and Hide Detail
- [x] Review: Protect Sheet and Protect Workbook with allowed actions and
      locked cells
- [x] View: Normal and Page Break Preview, gridlines, headings and formula bar
      toggles, zoom, Zoom to Selection, Freeze Panes, Freeze Top Row and First
      Column, Split

## Phase 7 — File

- [x] Backstage: Home, New with Blank workbook and templates (budgets,
      invoice, calendar, to-do list, loan calculator), Open, Info, Save, Save
      As, Print, Export, Close
- [x] Files: open and save `.xlsx` (values, formulas, shared formulas, styles,
      number formats, merges, widths and heights, freeze panes, names,
      conditional formats, validation, tables, comments, charts, hyperlinks),
      unsaved changes guard, recent files, Edited in the title
- [x] CSV and TSV: open with delimiter and type detection, save the active
      sheet
- [x] Print: print preview with pages laid out as Excel would, print area,
      scaling, gridlines and headings, titles repeated, PDF export

## Phase 8 — Finish

- [x] Context menus on cells, row and column headers and sheet tabs
- [x] Key Tips on Alt
- [x] Keyboard shortcuts Excel users expect (Ctrl+; date, Ctrl+Shift+; time,
      Ctrl+Shift+$ % # @ ! formats, Alt+= AutoSum, Ctrl+T table, Ctrl+Shift+L
      filter, F4 repeat, Ctrl+Space and Shift+Space, Ctrl+- and Ctrl++)
- [x] Dark mode with the grid kept light, as Excel does
- [x] Changelog

## Cut

Left out on purpose rather than half-built, because few people reach for them
on a budget or a sales sheet. None of these is on the ribbon.

- Insert: shapes, icons, text boxes, equations and symbols, slicers, timelines,
  PivotCharts, sparklines (the model in `shared/model/sparklines.ts` isn't drawn,
  and sparklines in an Excel file don't survive opening it)
- Page Layout and View: themes, sheet backgrounds, Arrange, Page Layout view and
  the ruler, Custom Views, New Window
- Data: Get Data, From Text/CSV (Open reads CSV), Consolidate, Relationships,
  Forecast Sheet
- Review: spelling, thesaurus, workbook statistics, the accessibility checker,
  translation
- Formulas: Watch Window, Evaluate Formula's Step In, Apply Names, automatic
  except tables
- Home: Draw Border and Erase, new and modified cell styles and table styles, Fill
  Across Worksheets and Justify, Go To Special's Objects, Precedents and Dependents
- PivotTable calculated fields and items, Merge and Center Cells with Labels,
  turning off Preserve Formatting (formats always stay; an Excel file keeps both
  settings); Scenario Manager's Merge and Summary
- The Help tab and the Alt+Q search box

## Known limits

- PDF export draws each page as a picture, so its text can't be selected.
- Cell Styles format the cells directly: Excel opens them as formatted cells, not
  as named styles.
