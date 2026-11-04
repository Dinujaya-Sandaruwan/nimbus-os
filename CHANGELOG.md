# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Vault offers to create My Notes when a new visitor opens it and the folder isn't there
  yet, instead of stopping at a dead end.
- A visitor on a phone is told, once the room has loaded, that the full experience needs a
  computer or laptop, and can carry on anyway.
- A deployment can now fill the file manager: `pnpm package --with-media` or
  `pnpm image:ship` puts the books in `~/Books`, the songs in `~/Music` and the films in
  `~/Videos`, while `~/Pictures` starts empty. Songs and films stream from the server and
  can seek. Anyone who can reach the server can download these files, so `docs/deploy.md`
  explains how to put a login in front of it.
- `pnpm image:music` packs songs for `~/Music`, from the Music folder or any folder you
  name, and drops duplicates.
- Packing projects with `--without-locked` leaves the locked folders out of what a
  public server hands out. See `docs/deploy.md`.
- Cinema, an app for everything in `~/Videos`: a library with posters and Continue
  watching, and a player that fills the whole screen with F, a double-click or its
  button. It has a timeline with chapter marks and pictures on hover, sound up to 200%,
  speed, picture fit, an A-B loop, a sleep timer, screenshots, picture in picture and an
  up-next countdown, and it picks up where each film was left. Subtitles in SRT, VTT and
  ASS load from `~/Videos/Subtitles` in any language, or by dropping a file on the player.
- Cinema goes deeper. Two subtitle languages at once, with font, outline, box and height
  that preview live; picture shape, zoom, rotation, brightness and contrast; any speed
  from a quarter to four times; Clear voices and Night sound with a sound delay; a
  floating window that brings its subtitles along; and a Finished screen with Replay.
  The library searches, sorts by name, last watched or length, and marks films seen to
  the end, and Next and Previous follow that order. If the browser refuses full screen,
  the window fills the desktop instead.
- `pnpm image:videos` packs a folder of films for a machine's `~/Videos` with posters,
  seek pictures and chapters. Films stream from the server in pieces, whatever their
  size, and a deployment only gets the pack when it is shipped with `pnpm image:ship`.
- Tools that make subtitles on this computer: text from a film's picture track or its
  sound, and a Sinhala translation of English subtitles, labelled as a machine translation.
- Space in Files previews a film of any size, and Files shows film posters.
- Password-protected folders. Files marks them with a padlock and asks for the
  password before opening one, and they can't be moved, copied or deleted while shut.
  The password comes from the `PEPOL_LOCKED_FOLDERS_PASSWORD` environment setting
  and only its hash reaches the page. This keeps out people using the desktop, not
  someone with a terminal or the server's files: `docs/deploy.md` says more.
- An address bar at the foot of Files. Click a folder in the path to go there, its
  arrow to see the folders inside, or an empty part of the bar to type a path with
  suggestions. Option+G and Go > Go to Folder… do the same.
- Vault, an app for a folder of linked Markdown notes. It opens `~/Documents/My Notes`
  or any folder holding a `.obsidian` folder, which double-clicking in Files now opens.
  A file tree, tabs, a quick switcher, full-text search, wikilinks, embeds, callouts,
  properties, backlinks, tags and a graph, with edits saved to the real files.
- Vault's editor is now Live Preview, as in Obsidian: headings, links, lists, tasks,
  tables, images and code show as they will read, and a line's markup appears only
  while the caret is on it. Cmd+B, Cmd+I and Cmd+K format text, Cmd+F finds in the
  note, each tab keeps its own undo history, and Source (Cmd+Shift+E) shows the plain
  markdown. The editor loads the first time it's opened, so reading notes stays light.
- Vault is more like Obsidian to live in. It opens on a note or a home pane with recent
  notes and today's note; tabs reorder, and the note's name sits at the top of the page,
  where changing it renames the note and updates every link to it. There are hover
  previews, a command palette on Option+P, daily notes and templates, drag between
  folders, backlinks with unlinked mentions, an outline that follows your scrolling,
  nested tags, search operators, an image lightbox and a graph coloured by folder that
  can be filtered. Side panels float over the note in a narrow window.
- Code in Vault's notes is in colour, in both the reader and the editor, with a Copy
  button that says when it has copied.
- Vault draws maths and Mermaid diagrams, plays sound and video embedded in a note, and
  switches vaults from a list of recents or any folder, including an empty one. Tabs
  share their row and list themselves when they don't all fit. The graph names only a
  hovered note's closest neighbours and has settings for note size, link length, push
  and when names appear. Moving a note to the Trash offers to bring it back, and the
  image lightbox zooms and pans.
- Vault's diagrams look as light as the note around them and scroll sideways when wide,
  its graph's colour key folds away and its sliders show their effect at once, and the
  folder dialog marks vaults and opens nothing until a folder is chosen.
- A rebuilt Music with square covers everywhere. My Playlist streams a 57-song
  playlist through YouTube's official player, which stays on show as the artwork
  while a song plays, and shuffles by default. My Music plays the files in
  `~/Music`: add more with a button or by dropping them on the window.
- Covers come from a song's own tags, then MusicBrainz, the Cover Art Archive and
  iTunes, then a generated square. Looking one up sends the song's title, artist
  and album to those services.
- Songs, Albums, Artists, Playlists, Favourites, Recently Played, search and
  sorting, with a queue you can reorder, honest shuffle, repeat modes, keyboard
  shortcuts and system media controls. The queue and your place in it come back
  when you reopen Music.
- For your own files: crossfade, near-gapless playback, a ten-band equalizer with
  presets, a visualizer, and lyrics from a `.lrc` file beside the song. An immersive
  Now Playing view takes its colour from the cover.
- Books, a reader for your EPUBs and PDFs and now what opens them by default.
  The library is a shelf of real covers with Continue Reading, filters, sorting
  and search, and it picks up changes to `~/Books`. Each book keeps its place
  to the word through font and window changes, along with its bookmarks and its
  highlights with notes, which you can export as Markdown.
- EPUBs read as one page, a two-page spread or a continuous scroll, with contents,
  search, footnote popups, links with a way back, your choice of type and margins,
  and Light, Sepia, Dark, Black or system themes. A book's own HTML runs without
  scripts or network access, and a damaged or DRM-protected book says so.
- PDFs read continuously, a page or two at a time, with thumbnails, outline, search,
  zoom, fit, rotation, text selection, working links and dark pages. Long PDFs stay
  smooth because only the pages near you are drawn.
- Read Aloud uses a natural voice that runs on your computer. It downloads once,
  about 310 MB, the first time you press play, then follows the audio through the
  book with a choice of voices and speeds. If it can't load or keep up, the best
  system voice takes over and the panel says so.
- A Books folder in your home folder and the Files sidebar, for your own EPUB and
  PDF books. Files shows them on a bookshelf with their real covers, in the list
  and in Quick Look, and sets a cover for any book without one. `pnpm image:books`
  packs a folder of books for machines to pick up when they next start. Books stay
  on your computer: only the development and preview servers serve them, and a
  build leaves them out.
- Code can run the open folder as a VS Code extension: "Developer: Run This
  Folder as an Extension" loads it into the window, the way F5 does on a
  desktop. Run it again after a change to pick the change up.
- `~/Development Tools` now holds the projects, sorted into a folder for each
  language and framework, each with its own icon, and it has a place in the
  Files sidebar. Open a project in Code and run it from the terminal. Machines
  that already exist get the projects and any new system files the next time
  they start, and files you already have are never replaced. Files are only
  downloaded when something first reads them.
- `~/Development Tools` gains new projects with their Git history: assembly,
  Shell, JavaScript, TypeScript, PHP, SCSS, Three.js, Electron, Flutter,
  Ballerina and VS Code extensions. Electron and Flutter projects run in the
  browser from a small server; the Electron desktop shell, Flutter's tooling
  and Ballerina need a machine that has them.
- The Web app opens pages served inside the machine: start a server in the
  Terminal or in Code and go to `http://localhost:<port>`.
- The machine now has the tools to build and run these projects, including
  PHP, Python, NASM, GCC and SQLite.
- The Terminal has a new look. Each window opens with a welcome, the prompt shows
  your folder and Git branch on its own line, and it turns red with the exit code
  when a command fails. Messages and errors share one tidy layout, in both the
  light and dark themes. The account is now Dinujaya, on existing machines too.
- The light and dark themes each have their own wallpaper, Dunes and Midnight
  Dunes by default. Pepol follows the theme of your computer until you pick one
  in Appearance, and Settings > Wallpaper sets the picture for each theme. Both
  choices are saved.
- Pepol now opens in a 3D programmer's room. The PC stays dark until
  it is turned on. Click anywhere on its case: the button clicks and its ring
  blinks at once, then the build climbs from dark to full colour over about three
  and a half seconds, each fan's ring a colour wheel chasing round it as it spins
  up, then the parts inside lit by their own LEDs, the LED strips and a soft glow
  on the wall behind it, in a slow rainbow wave. The monitor then wakes to the Pepol logo, and the camera flies into it and Pepol boots on it. Linux starts during the
  fly-in, so the desktop is ready sooner. The power button's ring is always
  lit, so it is easy to find, and a chalk note on the wall points to it.
  The notice board can be read up close: a handwritten note explains why
  a whole operating system in the browser is slow on low-end devices and
  links to the developer's portfolio, and "Back to room" at the bottom
  left (or Esc) returns to the room. A framed pencil sketch hangs by the
  desk, which holds Spinner energy drink cans, and the shelf holds real
  books such as Deep Work and Atomic Habits, with The 48 Laws of Power
  standing face-out at the start of the row. Under the desk, a
  perforated wastepaper bin is full of crumpled paper, a crushed can and a
  used sticky note, and a few balls that missed lie on the floor. Add `?skip-intro` to the
  address to go straight to the desktop. Drag, pinch, scroll or use the
  arrow keys to look around the whole room: a made bed with a bedside
  lamp, a window onto the city, a wardrobe, a door, a rug, a
  plant, a guitar, a wall clock and a brass sconce lighting the desk.
  The room follows your local time: daylight from 6:30, a sunset with
  the lamps on from 17:00, and night from 19:00. It changes on its own
  as the clock moves on. The button in the corner switches between day,
  evening and night, and `?time=day`, `?time=evening` or `?time=night`
  holds one of them. The room only draws when something changes, and a
  frame now costs about a third of what it did. On weaker graphics
  cards it drops the least visible effects first, steps down further on
  its own when frames stay slow, and remembers that for the next visit.
  Where the room can't be drawn at all, Pepol goes straight to the
  desktop with a short notice. `?quality=low` or `?quality=medium`
  forces a lighter room.
- Saano, a friendly gamer who plays your games for you:
  - **Visits:** opening Saano brings him to the right edge of the
    desktop, where he asks what to play in a picker window. Clicking
    him gets a remark, and a small button sends him home.
  - **Playing:** the picked game opens in its own window beside him and
    he plays it with its keys and mouse, like a good human player:
    quick, but with a late turn or a fumbled jump now and then, more
    often as he tires. He plays until the game is over, then asks for
    another. Snake, Minesweeper, Block Drop, Space Rocks, Solitaire,
    Brick Breaker, Invaders, Maze Muncher, Cloud Hopper and Space
    Pinball are all his.
  - **Talking:** comic speech bubbles about his lives, levels, scores,
    close calls and slips, with friendly small talk in between. With
    reduced motion he holds still and his lines appear at once.
  - Games he plays don't go into the high scores or unlock levels.
- Montage, a video editor in the spirit of Premiere Pro:
  - **Project:** import video, audio and stills into bins, make
    sequences, subclips and holds, and undo any edit.
  - **Monitors:** Source and Program monitors play at any shuttle
    speed (J, K, L), set in and out points and loop, with safe margins
    and playback resolution in a View menu. Either monitor can play full
    screen. Drag the Source monitor's picture onto the Timeline, or only
    its video or audio with the Drag Video Only and Drag Audio Only
    handles. In the Program monitor, click a clip's picture to select it,
    drag it to move it, drag its corners to scale it and just outside
    them to rotate it. Playback decodes a few frames ahead of the
    playhead, and frames just shown stay ready to step or scrub back to.
  - **Proxies:** Proxy › Create Proxies in the Project panel makes a
    small copy of each selected video file in ~/Videos/Proxies, and
    Toggle Proxies in either monitor plays from them, so heavy footage
    scrubs and plays smoothly. Export always reads the original files.
    Detach Proxies goes back to the files alone.
  - **Multi-camera editing:** Create Multi-Camera Source Sequence in the
    Project panel lines up video files of the same moment by their In
    Points, Out Points or first clip marker, one angle per track, with
    the sound of the camera you pick. Cut the sequence into an edit and
    turn on Multi-Camera in the Program monitor's wrench menu to see
    every angle beside the program: click one or press 1 to 9 to cut to
    it while playing, or to change the clip's angle while stopped.
    Clip › Multi-Camera switches the selected clips too.
  - **Timeline:** video and audio tracks with insert and overwrite
    edits, ripple, roll, slip, slide, razor and rate stretch tools,
    snapping, linked clips, and track mute, solo and lock. Drag a video
    clip's Opacity band on the Timeline, or click it with the pen to add
    a keyframe. Sequence
    audio plays through clip, track and master levels. Replace With Clip
    swaps a clip's media for the Source monitor's clip, its match frame
    or the item picked in the bin.
  - **Sequences:** File › New › Sequence (Ctrl+N) makes a sequence from
    a preset, among them 1080p, 720p, 4K, vertical and square, or from a
    custom frame size, frame rate, sample rate and track count.
    Sequence › Sequence Settings renames one and changes its size and
    sample rate, and its frame rate while it is empty.
  - **Markers:** the Markers panel lists the sequence's markers with
    their colour, name, in and out, duration and comments, all editable
    in place. Search them, show only some colours, click one to jump to
    it, and recolour, retype or clear them from the right-click menu.
  - **Effects:** 43 video effects in an Effects panel, among them
    colour corrections, blurs, Ultra, colour, luma and track matte keys, crops,
    flips, distortions, gradients, shapes, drop shadows and timecode
    burn-ins. Drag one onto a clip or double-click it to apply it.
    Right-click to keep effects and transitions in a Favourites folder,
    and save a clip's effects as a preset whose keyframes scale to the
    clip or stay anchored to its in or out point.
  - **Effect Controls:** set Motion, Opacity and every applied effect
    at the playhead, animate any setting with keyframes and their
    interpolation, shape the animation in value and velocity graphs
    (drag keyframes and Bezier handles), add ellipse and polygon masks,
    draw free masks point by point on the Program monitor, and reorder
    or reset effects. Pick a mask to reshape it in the Program monitor:
    drag its points or the whole mask, and add or remove points on a
    free mask. Adjustment layers apply their effects to everything
    below.
  - **Transitions:** video transitions such as dissolves, dips, wipes,
    irises, pushes and slides, and audio crossfades. Drag one onto a
    clip's end, apply the defaults with Ctrl+D, Ctrl+Shift+D and
    Shift+D, resize it on the Timeline, and set its duration, alignment
    and settings in Effect Controls.
  - **Audio:** Audio Meters with peak hold and clip lamps, an Audio
    Track Mixer with a fader, pan knob, mute and solo per track and a
    master fader, and 17 audio effects, among them Amplify, channel
    swaps, bass, treble and pass filters, a Parametric Equalizer,
    Dynamics with gate, compressor and limiter, Delay, Reverb and a
    Pitch Shifter. They play live and follow keyframes. Audio Gain (G)
    sets, adjusts or normalizes the peaks of selected clips. Volume
    rubber bands on audio clips can be dragged and keyframed, and an
    Audio Clip Mixer mixes the clip under the playhead on each track.
  - **Essential Sound:** tag audio as Dialogue, Music, SFX or Ambience,
    Auto-Match its loudness in LUFS, and generate keyframes that duck
    music under dialogue.
  - **Speed/Duration:** Ctrl+R sets clip speed or length, reverses clips
    and ripples the clips after them. Time Remapping in Effect Controls
    keyframes a video clip's Speed to ramp it up, slow it down or freeze
    it within the clip.
  - **Scene Edit Detection:** Clip › Scene Edit Detection looks through
    the selected clips for changes of shot, then cuts them there (with
    their linked audio), marks each change or makes a subclip of each
    scene in the bin.
  - **Export:** Ctrl+M exports the sequence, its In to Out or a custom
    range to MP4 or WebM in H.264, HEVC, VP9 or AV1 where the browser
    can encode them, or to WAV, at a chosen size, frame rate and quality
    or target bitrate, with a progress bar and Cancel. Ctrl+Shift+E or
    the Program monitor's camera button saves the frame at the playhead
    as a PNG or JPEG. Exports go into Files or download to the host
    computer.
  - **Projects:** Save, Save As, Open and Revert `.montage` files, which
    reopen with the Timelines that were open and where each was left.
    Opening a video from Files starts a project with it in a sequence.
    File › Open Recent lists the last ten projects, and closing a window
    with unsaved changes asks first. Double-click a `.montage` file in
    Files to open it.
  - **Preferences and Auto Save:** Edit › Preferences sets new projects'
    default still and transition durations, and how often unsaved
    projects are copied to ~/Videos/Montage Auto-Save and how many copies
    are kept.
  - **Keyboard Shortcuts:** Help › Keyboard Shortcuts (Ctrl+Alt+K) lists
    every shortcut by menu, with a search.
  - **New items:** File › New makes colour mattes, black video, bars and
    tone, counting leaders, transparent video and adjustment layers.
  - **Lumetri Color:** grade the selected clip from Basic Correction,
    Creative, Curves, Color Wheels, HSL Secondary and Vignette sections.
    Creative applies a built-in look or a `.cube` LUT at any intensity,
    and Curves draws RGB, Hue vs Saturation, Hue vs Hue, Hue vs Luma and
    Luma vs Saturation curves.
  - **Lumetri Scopes:** a waveform (luma or RGB), RGB parade, vectorscope
    and histogram of the Program picture.
  - **Voice-over:** a mic button on each audio track counts down in the
    Program monitor, records while the sequence plays and lays the take
    over the track, saved as a WAV in ~/Videos/Voice-overs.
  - **Graphics:** the Type tool (T) types titles straight onto the
    Program monitor, the Rectangle and Ellipse tools draw shapes, and the
    Pen tool draws a shape point by point (click the first point, double-
    click or press Enter to close it).
    Click a layer to pick it, drag it to move it, drag a corner to scale
    it, double-click text to edit it and press Delete to remove it. The
    Essential Graphics panel lists a graphic's layers to add, reorder,
    hide and delete, and edits the picked one's text, font, shape,
    alignment, fill, stroke, background, shadow and roll or crawl. Its
    Browse tab holds lower thirds, titles, a chapter card, a quote,
    rolling credits and a news crawl, fitted to the sequence, to click
    in at the playhead or drag onto a track.
  - **Captions:** caption tracks above the video tracks hold timed
    captions that show over the Program monitor. Add them at the
    playhead, drag them to move them or their edges to retime them, and
    type their words in the Text panel, which also sets the track's
    font, size, colour, background and position. File › Import Captions
    reads SubRip (`.srt`) and WebVTT (`.vtt`) files, File › Export ›
    Captions writes them, and exports can burn captions into the video.
  - **Info and Media Browser:** Info describes the clip you click, and
    Media Browser finds and imports media from your folders.
  - **Clip gain in the waveform:** a clip's waveform grows and shrinks
    with its gain, so you can see the level you set.
- Writer, a word processor modelled on Microsoft Word, in a new Office
  folder in the Launcher:
  - **Workspace:** Word's title bar with Undo, Redo and a Search box that
    finds and runs any ribbon command, or looks for the words in the
    document or in Help. The ribbon has Home, Insert, Design,
    Layout, References, Review, View and Help tabs, plus Header & Footer,
    Shape Format and Equation tabs when they apply. It collapses and
    peeks like Word's, and Alt or F10 letters every command with key
    tips. The status bar shows pages, words, language and zoom, and a
    right-click on the text offers Cut, Copy, the Paste Options, Font,
    Paragraph, and link, comment and table commands.
  - **Pages:** Print Layout flows the text across pages line by line,
    with rulers for indents, tabs and margins, zoom by Ctrl+scroll,
    pinching or the Zoom dialog, and One Page and Page Width views.
  - **Text and paragraphs:** fonts, sizes, bold, italic, underlines,
    case, colour, highlight, text effects and WordArt, all with Word's
    shortcuts and a Font dialog (Ctrl+D). Alignment, indents, spacing,
    shading, borders, tab stops and sorting, with a Paragraph dialog.
    Bulleted, numbered and multilevel lists, including heading
    numbering, custom bullets and number formats, and lists that start
    as you type "* " or "1. ".
  - **Styles:** Word's built-in styles in a gallery, the Styles and
    Apply Styles panes, and dialogs to create and change styles. The
    Design tab changes the theme, colours, fonts, spacing, page colour,
    watermark and page borders.
  - **Insert:** tables with Word's table styles and AutoFit, pictures,
    text boxes, WordArt, drop caps, symbols, equations typed in LaTeX,
    links, bookmarks, cross-references, comments, headers and footers
    with page numbers, the date and time, fields and blank pages or
    breaks.
  - **References and Review:** a table of contents, footnotes and
    endnotes, and word counts.
  - **Editing:** the Clipboard group with Word's paste options and the
    Format Painter, Find and Replace with Go To, the Navigation pane's
    headings and search, selecting text with similar formatting, Show/
    Hide ¶, and a Help pane of shortcuts and tips.
  - **Files:** opens and saves Word documents (`.docx`), opens PDFs as
    editable documents, prints with a preview of each page and exports
    PDFs. The File tab's backstage has Home, New, Open, Info, Save,
    Save As, Print, Export and Close, with recent files and document
    properties, and Writer asks before closing unsaved changes. Files
    and the Dock open Word documents in Writer.
- Writer is ready for reports, letters and CVs:
  - **Start and save:** File New offers Report, Letter, Résumé, Cover Letter
    and Meeting Minutes templates, an AutoSave switch saves a Word document as
    you go, and Markdown, HTML, RTF and plain text files open and export.
    Documents dropped on a window open in it.
  - **Tables and pictures:** Table Design and Table Layout tabs with a style
    gallery, borders, shading, header rows and rows that break across pages;
    a Picture Format tab with text wrapping, crop, rotation and alt text.
    Captions and cover pages join the Insert and References tabs.
  - **Proofing:** spelling as you type in US or UK English, with right-click
    suggestions and the Spelling pane (F7), and AutoCorrect for quotes,
    dashes, common typos, capitals and web addresses.
  - **Review:** tracked changes in a Word file show, step and accept or reject.
  - **Exports:** PDFs carry selectable text, and what Writer saves as `.docx`
    keeps to the rules Word holds a package to.
- Studio, a layered image editor in the spirit of Photoshop:
  - **Layers:** pixel, type, shape, fill and adjustment layers, groups
    with pass-through blending, 27 blend modes, opacity and fill,
    clipping, locks, and layer masks that can be painted, feathered,
    applied or loaded as a selection. Layer styles add drop and inner
    shadows, outer and inner glows, strokes, colour and gradient
    overlays, and bevel and emboss.
  - **Tools:** move and free transform, rectangular and elliptical
    marquees, lasso and polygonal lasso, magic wand, crop, eyedropper,
    spot healing, clone stamp, brush, pencil, eraser, paint bucket,
    gradient, blur, sharpen, smudge, dodge, burn, sponge, type, shapes,
    hand and zoom. The options bar shows each tool's settings, such as
    brush size, hardness, opacity and flow, selection mode and feather,
    crop ratio, and type face and size.
  - **Adjustments:** Levels, Curves, Brightness/Contrast, Exposure,
    Vibrance, Hue/Saturation, Color Balance, Black & White, Photo
    Filter, Channel Mixer, Selective Color, Gradient Map, Posterize,
    Threshold, Invert and Desaturate. Each can be applied directly or
    kept as an adjustment layer.
  - **Filters:** 34 filters, among them Gaussian, Motion and Radial
    Blur, Tilt-Shift, Unsharp Mask, High Pass, Reduce Noise, Oil Paint,
    Twirl, Pinch, Spherize, Ripple, Wave, Lens Correction, Clouds, Lens
    Flare and Shadows/Highlights, with live previews.
  - **Panels:** Navigator, Histogram, Color, Swatches, Properties,
    Layers and History, with unlimited undo and jumping back to any
    step.
  - **Files:** opens and saves PNG, JPEG and WebP, and keeps layers,
    masks, type and guides in OpenRaster (`.ora`) files. Opens Photoshop
    (`.psd`) files with their layers and exports a layered copy. Places
    pictures as new layers from the File menu or by dropping them on the
    canvas. Export As has a quality choice and an estimated size.
  - **Workspace:** a start page with recent files, blank sizes and six
    poster and social templates, rulers with guides dragged from them,
    and apply and cancel buttons during Free Transform. Long operations
    show a spinner, and filter previews stay responsive on big canvases.
  - **Speed:** a 12-megapixel canvas paints and pans at 60 frames a second,
    undo takes about 20 ms, and big blurs run three times faster.
- Display, an app that shows the Linux graphical desktop (X11 with the JWM
  window manager) so X programs run in Pepol. Open a terminal there with
  Ctrl+Alt+T or the right-click menu. The desktop follows the window's
  size at one screen pixel per pixel, the pointer goes exactly where you
  point without being captured, and copy and paste work between the
  browser and Linux programs.
- Machines are now saved with the emulator options they started with, so
  an image that changes them no longer discards saved machines.
- App Center offers 331 more apps to install, 381 in all: desktop apps
  such as GIMP, Inkscape, LibreOffice, VLC and SuperTuxKart, games and
  toys, and terminal tools. They are grouped in 12 categories: Developer
  Tools, Editors, Utilities, Files, Internet, Games, Multimedia, Graphics
  & Photos, Productivity, Education, Science & Math and System. Discover
  has a Featured Apps row of desktop apps.
- Installed desktop apps open from App Center in Pepol windows of their
  own.
- An app's download in App Center can be stopped: its progress ring is a
  stop button. App Center downloads everything first and installs after,
  so a stopped download leaves nothing behind, and apps waiting their
  turn can be stopped too.
- Ten classic 2D games, in a new Games folder in the Launcher, each with
  original art, synthesised sound and saved high scores:
  - **Snake:** grow the snake on a lawn, with golden apples and a choice
    of solid or wrap-around walls.
  - **Minesweeper:** three board sizes, a safe first click, flags,
    chording and best times.
  - **Block Drop:** falling blocks with hold, a next queue, a ghost piece
    and spins.
  - **Space Rocks:** a vector ship with thrust and hyperspace among
    splitting rocks and saucers.
  - **Solitaire:** Klondike, draw one or three, with drag or click to
    move, undo and a winning cascade.
  - **Brick Breaker:** hand-made levels of tough, metal and explosive
    bricks, and power-up capsules.
  - **Invaders:** a marching formation, wearing shields and a mystery
    ship.
  - **Maze Muncher:** pellets, power pellets and four chasers that each
    hunt their own way.
  - **Space Pinball:** a portrait table with bumpers, targets, an orbit,
    a saucer, missions and a dot-matrix display.
  - **Cloud Hopper:** a platformer across four worlds with springs,
    moving platforms, checkpoints and hidden gems.
- Code, a code editor built on Visual Studio Code's own workbench:
  - **Files:** the Explorer, editors, search and Quick Open work on the
    machine's real files, and changes made elsewhere show up at once.
  - **Editing:** VS Code's languages, syntax highlighting, snippets,
    formatting, themes, settings and keybindings, with the Command
    Palette, split editors, minimap and outline.
  - **Terminal:** the integrated terminal opens a shell in the machine.
    Tasks from `tasks.json` run there too.
  - **Running code:** a Run button runs the file in the editor in
    JavaScript, TypeScript, Python, shell, C, C++, Go, Rust, Ruby, Perl,
    PHP, Lua and more, offering to install the language first if need be.
  - **Extensions:** search and install extensions from Open VSX. Web
    extensions run in the browser and can open terminals in the machine.
  - **Opening things:** Open in Code on folders and files in Files and on
    the desktop, or drop them on Code in the dock or on a Code window.
  - Code follows the desktop's light or dark appearance.
- Podcasts, a podcast player in the spirit of Google Podcasts:
  - **Finding shows:** Apple's top charts by genre, search, or any RSS
    feed address (Anchor, Spotify for Podcasters and the rest) pasted in.
  - **Following:** followed shows are checked for new episodes while
    Podcasts is open, with a notification and, if chosen, a download.
    Subscriptions can be imported from and exported to OPML.
  - **Listening:** episodes pick up where they left off and carry on
    through Up Next, with chapters, transcripts, speeds from 0.5× to 3×,
    skip back and forward, and a sleep timer.
  - **Downloads:** episodes download to `~/Podcasts/<Show>/` to play
    without a connection, and can be removed once played.
  - Saved episodes and listening history, with keyboard shortcuts and the
    menu bar for playback.
- Sheets, a spreadsheet modelled on Microsoft Excel, in the Office
  folder in the Launcher:
  - **Workspace:** Excel's title bar and ribbon, a formula bar with the
    Name Box, sheet tabs to add, rename, move, copy, colour and hide
    sheets, and a status bar that sums, counts and averages the
    selection, with zoom. Right-click cells, headers and sheet tabs for
    Excel's menus, and press Alt for key tips that reach every ribbon
    command from the keyboard. In a narrow window the ribbon scrolls
    sideways with arrows and the wheel. Tab along a row and Enter returns
    to the column it began in. Every change can be undone and redone.
  - **Cells:** select with the mouse and keyboard, type or edit in place,
    point at cells while writing formulas, resize, AutoFit and hide
    columns and rows, insert and delete cells, rows and columns, cut,
    copy and paste (with Paste Special and Paste Options), fill with
    Ctrl+D, Ctrl+R, Home > Fill and the fill handle, Flash Fill, AutoSum,
    Clear, and Find, Replace, Go To and Go To Special.
  - **Links:** Insert > Link (Ctrl+K) links cells to web pages, files,
    e-mail addresses and places in the workbook, with ScreenTips; click
    a link to follow it, and edit, open or remove it from the
    right-click menu or Home > Clear.
  - **Notes:** Review > Notes, Shift+F2 and the right-click menu add a
    note signed with your name to a cell, marked by a red triangle and
    shown on hover; step through notes, show one or all of them, and
    delete or clear them. Notes move with their cells and are kept in
    Excel files.
  - **Comments:** Review > New Comment, Ctrl+Shift+F2 and the
    right-click menu start a conversation on a cell, marked by a purple
    corner; reply, edit, resolve, reopen and delete posts, step through
    threads with Previous and Next Comment, and see every thread in the
    Comments pane. Threads move with their cells and are kept in Excel
    files.
  - **Formulas:** Excel's operators and over 400 functions, among them
    XLOOKUP, FILTER, SORT, LET, LAMBDA, the statistical, financial,
    engineering, database and text functions, spilled arrays,
    structured references to tables and iterative calculation. The
    Formulas tab has the Function Library, Insert Function, the Name
    Manager and Evaluate Formula.
  - **Formatting:** the Home tab's Font, Alignment and Number groups and a
    Format Cells dialog (Ctrl+1), with Excel's number format codes, fill
    patterns, gradients and borders, and Conditional Formatting with
    highlight rules, data bars, colour scales, icon sets and a Rules
    Manager.
  - **Data:** sort by many levels, colours and icons, AutoFilter with
    value checklists, Custom and Top 10 filters, Advanced Filter, Text to
    Columns, Remove Duplicates, and Data Validation with input messages,
    list drop-downs, error alerts and Circle Invalid Data.
  - **What-If Analysis:** Goal Seek, which finds the input that gives a
    formula the value wanted and can be paused and stepped; Data Tables
    with one or two input cells, worked out again as the sheet changes;
    and Scenario Manager, to save sets of input values and show them in
    turn.
  - **Outline:** group and ungroup rows and columns up to eight levels,
    Auto Outline, Subtotal with sum, count, average and other functions
    at each change in a column, and an outline bar beside the headers
    whose level and + / − buttons hide and show detail.
  - **PivotTables:** Insert > PivotTable and Recommended PivotTables,
    a PivotTable Fields pane to drag fields into rows, columns, filters
    and values, filter and sort drop-downs on the sheet, GETPIVOTDATA,
    and the PivotTable Analyze and Design tabs for Options, Refresh,
    Clear, subtotals, grand totals, report layouts and 84 styles.
  - **Charts:** Insert > Recommended Charts and drop-downs of column,
    bar, line, area, pie and scatter charts made from the selection,
    drawn on the sheet to pick, move, resize and delete, with Chart
    Design and Format tabs for layouts, styles, colours, elements, Switch
    Row/Column, Select Data, Change Chart Type and size, and a Format
    pane for each part of the chart.
  - **Protection:** Review > Protect Sheet with an optional password and
    Excel's list of what everyone may still do, keeping locked cells,
    formats, rows, columns and charts as they are; Allow Edit Ranges with
    their own passwords; Hidden formulas kept out of the formula bar;
    Protect Workbook to stop sheets being added, moved, renamed, hidden
    or deleted; and the same from File › Info.
  - **Tables:** Insert > Table (Ctrl+T) and Format as Table in Excel's 60
    styles, a Table Design tab to rename, resize, style and convert them
    to ranges, filter buttons on their header rows, a total row whose
    functions are picked from a drop-down, and calculated columns and
    tables that grow as data is typed beside them.
  - **View:** freeze and split panes, gridlines, headings and the formula
    bar shown or hidden, zoom to selection and Page Break Preview.
  - **Print and PDF:** File > Print with a live preview, Page Setup
    (margins, orientation, scaling, print titles and areas, headers and
    footers), and File > Export to save a PDF.
  - **Formatting tools:** Format Painter, Cell Styles and the Format menu
    for row heights, column widths and hiding.
  - **Pictures:** insert pictures on a sheet, move and resize them, kept
    in the `.xlsx` file and on printed pages.
  - **Checking formulas:** Trace Precedents and Dependents, Evaluate
    Formula, and Find & Select's Go To Special, including notes,
    conditional formats and validation.
  - **Files:** opens and saves Excel workbooks (`.xlsx`) with their
    formats, tables, filters, validation and links, opens templates and CSV
    files, and starts new workbooks from budget, invoice, to-do, loan
    and calendar templates. The File tab's backstage has Home, New,
    Open, Info, Save As and Close, and Sheets asks before closing
    unsaved changes. Files opens Excel workbooks in Sheets.

- Slides, a presentation app modelled on Microsoft PowerPoint, in the
  Office folder beside Writer and Sheets.
  - Start from a blank deck or one of six templates. Add, duplicate, hide,
    delete and drag slides in the thumbnail panel or the slide sorter.
  - Move, resize and rotate things on a slide with smart guides, group,
    align and distribute them, and undo any of it.
  - Text with fonts, colours, bullets, line spacing, autofit and links.
    Eight themes, colour and font sets, slide size, backgrounds, Slide Master
    view, the date, footer and slide numbers, and Find and Replace.
  - Shapes, lines and arrows, pictures from your files with cropping, tables
    and charts with their own data grid.
  - Slide shows in full screen with transitions, entrance animations in click
    order and a presenter view with notes, a timer and the next slide.
  - PowerPoint files (`.pptx`) are the native format, read and written with
    their slides, layouts, masters and themes; `.potx` and `.ppsx` open too.
    Print or export a PDF of slides, notes pages or handouts.

### Changed

- The account avatar on the lock screen and in Settings is now a photo instead of coloured
  initials. Every account shows the same picture.
- Files fits a window of any width, down to 320 px. In a narrow window the sidebar
  becomes a drawer, list columns give way, and search folds to an icon.
- Files shows a folder as loading, never as empty, and reads ahead so most open at once.
- New icons for the main apps. Writer, Sheets and Slides are one office family of
  a letter tile over layered pages, Studio and Montage are dark tiles with a bright
  two-letter mark, Code is a folded blue bracket, Terminal a silver-edged black screen with a white prompt, System Monitor a gauge and Viewer a landscape. Web is simpler, and document
  files carry the tile or badge of the app that opens them.
- The dock now holds the main apps out of the box. Saved docks gain the new apps once
  and keep your own pins and order, and anything you unpin later stays out. Dock icons
  shrink to fit when the window can't hold them all at the size you chose.
- A proper boot screen from the first moment the page paints to the desktop: the
  logo rises piece by piece, light crosses it, five dots orbit above a plain status
  line and the bar runs underneath, all in step from one screen to the next.
- The notice board's two dark prints are gone. It has a Neovim cheat sheet and 17
  stickers in place of them: die-cut logos, hexagons, a bumper sticker and the
  University of Colombo's crest.
- The Terminal icon is a black screen with a white prompt in a silver bezel.
- The 48 Laws of Power on the shelf has its red and blue cover.
- The OS is now Pepol OS, with the tagline ලංකාවෙන් ලෝකයටම පැපොල්. A papaya logo replaces the
  cloud on the boot screen, menu bar, About, Settings, browser tab and in the room
  of the intro. Every menu, dialog, message and document it writes uses the new
  name, and so do the machine name and greeting in Terminal. The web browser's own
  pages are pepol:start and pepol:history; old addresses still work.
- Saved machines, settings and files carry over. Their storage keeps its old
  names, and so do the system's files inside Linux (such as /etc/nimbus).
- The seven built-in wallpapers are redrawn at 4K with real light, water and
  atmosphere, so they stay sharp and free of banding on large screens. Their
  names are the same and your chosen wallpaper stays selected.
- The genie effect is slower, about 0.9 seconds to minimise and 0.8 to restore,
  and a dropped frame no longer skips part of it, so you can follow a window
  into the dock.
- Code replaces Editor, and opens the files Editor used to.

- Commands from other systems' package and service managers (`apt`,
  `dnf`, `pacman`, `systemctl` and many more), their admin tools and
  common Windows commands say that they don't work here and give the
  command to use instead (`apt install python3-pip` suggests
  `sudo apk add py3-pip`), in Terminal and with `sudo`. They no longer run
  anything themselves. Any other missing command names the package that
  installs it.
- The Linux image has 16 MiB of video memory (was 2 MiB) and a kernel with
  the Bochs display driver and PS/2 keyboard and mouse input. X starts only
  when Display is opened, so machines that never use it pay nothing for it.

### Fixed

- The desktop no longer crashes in Safari right after login. It relied on a browser feature
  Safari doesn't have.
- Code keeps its syntax colours, outline, Markdown preview and extension search on a real
  server. The security policy for the desktop was also being applied to Code's own frames.
- Frosted glass is back in release builds. The CSS minifier was removing the blur that
  Chrome reads, so the launcher, dock and menus showed sharp windows behind them.
- App names in the launcher stay readable over a bright window or light wallpaper.
- A playlist song whose owner doesn't allow playing outside YouTube now says so on its
  card and offers a link to YouTube, instead of skipping with no reason.
- A playlist video now shows whole at 16:9, without YouTube's controls over it.
- Songs named "Singer - Song" show the singer when the file has no tags, and
  `pnpm image:music` can take proper names from `work/names.json` and tidies names
  spoiled by a download.
- The frame over the bed in the room holds the owner's chalkboard chart.

- A release package keeps its YouTube player: the security policy now allows it, in
  the server and in the Caddy and nginx examples alike.
- Montage records voice-overs from a release package, where the policy had blocked the
  way the recorder was loaded.
- The stuck-loading message works on a release server. It had been an inline script,
  which the policy refuses.
- Screen readers name the boot screen's logo again.
- Opening a note in Vault no longer deletes an image embed the first time it draws in
  Edit, and no longer freezes the tab on a video embed when a speed extension is on.
- Links inside Vault's diagrams are kept as plain labels and do nothing when clicked.
- Scanned PDFs draw their pages instead of showing blanks, in Viewer, in book covers
  and in Writer as well as in Books.
- A window restored from the dock takes keyboard focus again, so a Terminal can
  be typed in without clicking it first.
- Clicking a window, or choosing it in the dock, brings it to the front. Windows
  used to stay stacked in the order they were opened.
- Sheets, Writer and Slides take the keyboard as soon as their window opens or
  comes to the front, so you can start typing without clicking first.
- Pepol could sit on a black page while it loaded or after a failure. A
  splash now shows straight away, a file that won't load or a desktop that
  crashes ends in a message with a way back, and the room's curtain can no
  longer stay down over nothing.
- The first visit froze for about 7 s when the PC's button was pressed, and
  for about 4.7 s soon after the room appeared, while the graphics driver
  prepared its shaders. That now happens a little at a time while the room
  is idle.
- A file saved just before closing the tab could be lost, because files were
  only written to browser storage every 2 minutes. They are now written soon
  after any change, and the browser asks before closing while one is unsaved.
- An app that crashed or failed to load blanked the whole desktop. Its
  window now says the app quit unexpectedly, with Close and Reopen, and
  everything else keeps running. Windows also show a spinner while a slow
  app loads.
- Montage's audio mixer and Writer's Tabs dialog failed to load on macOS
  and Windows, whose disks don't tell capital letters apart.
- Linux programs that draw with OpenGL, such as GNOME 2048, crashed
  because Mesa's software renderer was missing. The image now includes
  it, App Center adds it to older systems, and X restarts to load it.
- A machine saved while Linux was waiting for a file to load no longer
  comes back with that program stuck for good. Saves now wait for pending
  file loads to finish.
- Folders dragged in from the computer into Files or onto the desktop
  failed to copy. They now arrive as folders with everything inside them,
  ready to open in Code.
- Opening a song from Files keeps Music's queue. The song plays now, the queue waits
  behind it, and a file that won't play only brings a notification, with the current
  song playing on. Up Next's rows have a menu, Play Next moves a song already waiting
  rather than queueing it twice, and deleting a playlist or clearing Up Next offers Undo.
- Music's volume is within reach at every window size. Space plays and pauses after
  clicking a button, the Up Next button works under a streamed song, Pause works while
  a song loads, and a stream that is only slow to start says so instead of blaming the
  browser. The Mac's media controls are told whether Music is playing.
- Files says where each search result is, keeps dates and sizes whole in a narrow
  window and always offers a way to change view. Film posters fill their tiles, a
  double-click works straight after closing Quick Look, the drop outline clears when a
  drag ends, and a Trash that was never used reads as empty.

## [0.7.1] - 2026-09-25

### Added

- `sudo` for administrators: the desktop user can install software and
  change the system from Terminal (`sudo apk add git`). It asks for your
  password only if you have set one in System Settings → Users.
- `apt`, `apt-get` and `apt-cache` explain that Alpine Linux uses `apk`
  and run the matching `apk` command (`apt install htop` runs
  `sudo apk add htop`).
- A notification when your saved machine still runs an older system than
  the one installed, with the way to switch to it.

### Fixed

- Terminal had no way to install software: there was no `sudo`, `su` did
  not work, and the login message suggested an `apk add` that failed.
- After a restored session, System Settings and Control Center said the
  session had not been saved yet.
- Image builds from a checkout owned by an ordinary user gave the desktop
  user ownership of system files from the overlay.

## [0.7.0] - 2026-09-25

### Added

- Release packages: unzip `nimbus-os-<version>.zip` and run
  `node start.mjs`. It serves the desktop, the Linux image and the network
  relay on one port (127.0.0.1:4747, or the next free port) and opens the
  browser. Node.js 20 or newer is the only requirement. `pnpm package`
  builds the package.
- The relay can serve the built desktop itself (`RELAY_APP_DIR`), with its
  endpoints under `/relay/`, so one process runs everything.

### Changed

- The relay resolves names through the host's own DNS servers by default
  (then 1.1.1.1), so the Linux machine's internet access works on networks
  that block outside DNS and with VPNs. `RELAY_DNS_UPSTREAM` still accepts
  `udp://` and DNS-over-HTTPS upstreams.

## [0.6.1] - 2026-09-25

### Fixed

- Without a Linux image, the desktop stopped with “Unexpected token '<' …
  is not valid JSON”. It now says the image is missing and how to get one.
- The development and preview servers answered missing files with the
  app's page instead of a 404.
- The deployment guide's server examples fell back to `index.html` for
  missing files, and Caddy's page never got `Cache-Control: no-cache`.

### Changed

- The README explains that the image is not part of the source, that
  building it needs x86-64 Linux, and what to do on macOS and Windows.

## [0.6.0] - 2026-09-25

### Added

- Editor: a code and text editor (Monaco) with syntax highlighting chosen
  from the file name, light and dark themes, Open and Save panels, and a
  warning before closing with unsaved changes or when the file changes on
  disk.
- System Monitor: processes with CPU and memory use (sortable, searchable,
  and quittable), CPU and memory graphs, and disk usage.
- Viewer: pictures with zoom, pan and rotation, and PDFs rendered page by
  page with thumbnails.
- Notes: Markdown notes saved in ~/Notes, with a formatted preview,
  clickable checklists and search.
- Calculator with basic and scientific modes, keyboard input and live
  results.
- Calendar: events stored as iCalendar files in ~/Calendar, with day, week
  and month views, all-day and repeating events, and several calendars.
- Music: plays the songs in ~/Music, reading titles, artists, albums,
  artwork and lengths from MP3, WAV, FLAC and Ogg files; shuffle, repeat,
  media keys, Now Playing in Control Center, and sample songs rendered in
  the browser for an empty library.
- Web: a tabbed browser with history, bookmarks, address suggestions, a
  start page, local HTML files and error pages. Pages load through the
  relay's new web proxy, so sites that refuse to be framed still show.
- Relay: `/web` fetches pages for the Web app through the same connection
  rules as the guest and serves them sandboxed; `RELAY_WEB=0` turns it off.
  With an origin allow-list it requires short-lived tokens.
- System Settings: general (system details, saved session and reset),
  appearance and accent colour, wallpaper (including your own pictures),
  dock and menu bar (size, magnification, position, auto-hide and the
  clock), sound and alert sounds, notifications, network, users (full
  name and password) and keyboard shortcuts.
- Alerts and sheets for questions, confirmations before deleting files
  for good or emptying the Trash, and apps can ask before their windows
  close.
- Synthesised alert sounds and interface sounds that follow the volume.
- A deployment guide with Caddy and nginx configurations, a systemd unit,
  caching rules and a tested Content Security Policy.

### Changed

- Links in notes and on App Center pages open in the Web app.
- Opening a file in a single-window app that is already open hands it the
  file.

### Fixed

- Files written by Linux programs kept their old modification time.
- Destructive alerts started with the destructive button focused.
- Focus was lost after closing an alert or file panel.

## [0.5.0] - 2026-09-25

### Added

- Network relay (`apps/relay`): Wisp over WebSocket for the guest's TCP
  connections and DNS over HTTPS, with local name overrides, an optional
  upstream HTTP proxy, and protections for public deployments (private
  addresses and SMTP refused, origin allow-list, client and stream limits).
- The virtual machine is online through the relay: DHCP, DNS and TCP work
  in the guest, and the menu bar and Control Center show the connection.
- App Center: discover curated tools by category, search every Alpine
  package, view details, and install, open, update or remove packages with
  live download progress and notifications.
- A signed test package repository for testing installs without internet.
- `pnpm dev` starts the relay alongside the web app.

### Changed

- Commands opened in Terminal are typed after the shell's greeting.

### Fixed

- Messages in the guest used other systems' app names.

## [0.4.0] - 2026-09-25

### Added

- File system bridge: apps read and write the Linux file system directly
  through the emulator's 9p root, with Unix permission checks for the
  signed-in user and live change notifications.
- Files app with a sidebar, grid and list views, sortable columns,
  history, search, image thumbnails, Quick Look previews, Get Info, inline
  rename, marquee selection, a shared clipboard, drag and drop between
  folders, windows and the desktop, uploads from and downloads to the host
  computer, and a freedesktop-compatible Trash with Put Back.
- Apps can draw their own title bar and replace default menu bar menus.
- Desktop icons for `~/Desktop` on a remembered grid, with the same
  selection, rename, preview and drag and drop as Files.
- The dock's Trash opens the Trash, shows when it is full and accepts
  dropped items.
- Search finds files and folders in the home folder.

### Fixed

- Menu labels stay aligned when only some items have icons.

## [0.3.0] - 2026-09-25

### Added

- Window manager: draggable and resizable windows (all edges), traffic
  light controls, maximise, full screen, snapping to halves and the top
  edge, spring animations and focus handling.
- WebGL genie effect when minimising and restoring windows.
- Dock with magnification, launch bounce, running indicators, tooltips,
  context menus, auto-hide and bottom/left/right placement.
- Translucent menu bar with system and per-app menus, status icons and a
  clock; frosted menus with submenus and keyboard navigation.
- Control Center (network, Do Not Disturb, dark mode, reduce motion, save
  session, brightness, volume) and screen brightness dimming.
- Notification banners and Notification Center with calendar and live
  system widgets.
- Overview of windows with multiple desktops, drag windows between
  desktops, and a desktop switch indicator.
- Launcher (full-screen app grid) and Search with apps, system actions
  and an inline calculator.
- Global keyboard shortcuts with customisable bindings.
- Original app icon set and an About window.

### Fixed

- Guest `sleep` and other time calls returned immediately: the kernel now
  includes 32-bit time syscalls that musl relies on.
- CPU usage accounting in the tickless guest.

## [0.2.0] - 2026-09-25

### Added

- Linux image builder (`pnpm image:build`): Linux 6.12 built from a
  v86-tuned config, Alpine 3.22 x86 root filesystem with a fast BusyBox
  init, content-addressed 9p packing and a boot snapshot.
- `nimbus-agent`, a guest-side C bridge over a serial port providing PTY
  terminals, command execution and system statistics.
- v86 running in a dedicated Web Worker with typed RPC, boot progress and
  batched serial output.
- Animated boot screen following real boot progress, with a kernel log on
  Esc and a retry on failure.
- Login / lock screen with blurred wallpaper, clock, avatar and password
  verification against the guest's `/etc/shadow`.
- Terminal backed by xterm.js and a real login shell.
- Seven original 4K wallpapers generated from code.
- Settings persisted in IndexedDB; light / dark / automatic appearance and
  accent colours.
- The complete machine is saved to OPFS (IndexedDB fallback) periodically,
  when the tab is hidden and before shutdown, and resumed on the next visit.
- Shut down and restart.

## [0.1.0] - 2026-09-25

### Added

- pnpm workspace monorepo with `apps/web` and `apps/relay`.
- Strict shared TypeScript configuration, ESLint with type-aware rules and
  Prettier.
- React 19 + Vite web client skeleton with design tokens for light and dark
  themes, Inter as the UI font, and Vitest with Testing Library.
- Node.js relay server skeleton with configuration and a health endpoint.
- GitHub Actions workflow running format, lint, typecheck, test and build.
- Contributing guide describing branches, commits and releases.

[0.5.0]: https://github.com/GalacticGazelle/browser-os/releases/tag/v0.5.0
[0.4.0]: https://github.com/GalacticGazelle/browser-os/releases/tag/v0.4.0
[0.3.0]: https://github.com/GalacticGazelle/browser-os/releases/tag/v0.3.0
[0.2.0]: https://github.com/GalacticGazelle/browser-os/releases/tag/v0.2.0
[0.1.0]: https://github.com/GalacticGazelle/browser-os/releases/tag/v0.1.0
