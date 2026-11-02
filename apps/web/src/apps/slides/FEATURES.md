# Slides — feature list

Slides is Nimbus's presentation app, modelled on Microsoft PowerPoint. It sits
beside Writer and Sheets in the Launcher's Office folder and shares their ribbon,
dialogs and colour palette. A deck is a model of slides, layouts and masters in
points (960 × 540 by default), the same structure as a `.pptx`, which is the
native format and is read and written directly.

`[x]` is built and tested; anything not ticked is listed under Cut, with why.

## Start and files

- [x] Start page with a blank deck, six templates and recent files
- [x] New, Open, Save, Save As, Close, with an unsaved-changes prompt on closing
- [x] `.pptx` read and written natively, with slide, layout, master, theme, notes and
      media parts, content types and relationships
- [x] `.potx` and `.ppsx` open, and can be saved as well
- [x] Double-click in Files opens them; dropping them on a Slides window opens them
- [x] Text, shapes, lines, pictures, tables, charts, groups, backgrounds, notes,
      transitions and entrance animations survive a trip through `.pptx`
- [x] File › Export writes a PDF with selectable words; File › Print goes through the browser's print window
- [x] Full page slides, notes pages and 2, 3 or 6 slide handouts, for both

## Slides

- [x] Thumbnail panel: add, duplicate, delete, drag to reorder, hide, copy and paste slides
- [x] Slide sorter view, multi-select in both
- [x] Zoom slider, 100% and fit to window
- [x] Speaker notes pane

## On the slide

- [x] Select, move, resize and rotate with handles, marquee and shift-select
- [x] Smart guides on moving and resizing
- [x] Group and ungroup, align and distribute, bring forward and send back, flip, rotate
- [x] Copy, cut, paste, duplicate, between slides; arrow keys nudge
- [x] Format painter
- [x] Undo and redo of every edit to the deck

## Text

- [x] Text in placeholders, text boxes, shapes and table cells
- [x] Font, size, bold, italic, underline, strikethrough, colour, highlight
- [x] Alignment, bullets and numbering, levels, line spacing
- [x] Autofit: shrink text to fit, or grow the box to fit the text
- [x] Links, with Ctrl+K; they open in the slide show
- [x] Find and Replace across the deck, which selects the box a match is in

## Design

- [x] Eight themes, sets of colours and sets of fonts from the Design tab
- [x] Slide size: 16:9, 4:3 and custom
- [x] Slide backgrounds: solid, gradient, picture; reset, apply to all, hide background graphics
- [x] Slide Master view: edit the master and layouts, insert, rename and delete layouts, add text placeholders
- [x] Title, title and content, two content, section header, title only and blank layouts
- [x] Date, footer and slide numbers through Header & Footer

## Things to put on slides

- [x] Shapes, by gallery, with fill, outline, shadow
- [x] Lines and arrows, with dashes and ends
- [x] Pictures from the OS's file system, the desktop's drag and drop, or paste; crop and resize
- [x] Tables: choose the size, add and remove rows and columns, merge, shade, table styles
- [x] Charts: column, bar, line, area, pie and doughnut with an editable data grid

## Slide show

- [x] Full screen from the beginning or the current slide; F5 and Shift+F5
- [x] Keyboard and click navigation; hidden slides are skipped
- [x] Transitions: fade, push, wipe, split, cover, uncover, zoom and cut, with preview and timed advance
- [x] Entrance animations in click order, with an animation pane to reorder them, and preview
- [x] Presenter view: notes, timer, next slide, and a switch to the audience's view

## Cut

- A second-screen presenter view: a browser window can't reliably open on another
  display without a permission prompt. Presenter view is on one screen.
- Pen and laser pointer during a show, and the see-all-slides grid.
- Exit and emphasis animations, and animating a text box paragraph by paragraph.
  Files holding them open with their entrance animations only.
- Video and audio on slides, SmartArt, WordArt, 3D, comments, sections, and slide zoom.
  A file holding them still opens; those parts are dropped with a warning.
- Find and Replace doesn't look in speaker notes, and selects the whole box rather than the word.
- Editing a chart in a spreadsheet: charts have their own small data grid.
