# Montage — feature list

Montage is Nimbus's video editor, modelled on Adobe Premiere Pro. This list
maps Premiere's features onto Montage and tracks what is built. Ticked items
are done; the phases are the build order. "How the ticks were proven", at the
end, says which ones were driven in a real browser and which were not.

Media runs on WebCodecs through Mediabunny: decoding for playback and
scrubbing, and encoding for export, all in the browser. Media files live in
the Linux filesystem and are read in ranges, never copied whole into memory.

Out of scope: features that need downloaded AI models (Speech to Text,
Auto Reframe, Generative Extend, Enhance Speech), Dynamic Link, Team
Projects, Frame.io, VR/360 and HDR workflows.

## Phase 1 — Foundation

- [x] Mediabunny dependency
- [x] App registered in the Launcher and Dock
- [x] Opens video and `.montage` files from Files
- [x] Media reading straight from the Linux filesystem in byte ranges
- [x] Project model: media, bins, sequences, tracks, clips, markers
- [x] Undo and redo for every edit, with a History panel
- [x] Workspace layout: Project, Source, Program, Timeline, Effect Controls,
      Effects, Audio Meters, Tools, Info, Media Browser, resizable panels,
      maximize a panel with `` ` ``
- [x] Workspaces: Editing, Assembly, Color, Effects, Audio, Captions and Graphics

## Phase 2 — Project panel and import

- [x] Import from a file dialog, from Files, and from the host computer by drag
      and drop (folders included)
- [x] Media probing: duration, frame rate, size, codecs, channels, sample rate
- [x] Thumbnails, hover scrub in icon view, audio waveforms
- [x] Bins, list and icon views, metadata columns, sort, search, rename
- [x] Colour labels, delete, offline media and Link Media
- [x] New Sequence from Clip, subclips, still images and image durations

## Phase 3 — Timeline

- [x] Multiple sequences in tabs, sequence settings (size, frame rate, sample rate)
      and presets
- [x] Video and audio tracks: add, delete, rename, lock, sync lock, toggle output,
      mute, solo, track height
- [x] Source patching and track targeting
- [x] Clips with names, thumbnails, waveforms and labels; linked audio and video
- [x] Playhead, timecode, time ruler, zoom (`=`, `-`, `\`), scroll
- [x] Snapping (`S`), linked selection, marquee selection
- [x] Sequence in/out points and markers; clip markers; Markers panel

## Phase 4 — Playback and monitors

- [x] WebGL compositor for all video tracks
- [x] Decoded-frame cache and read-ahead for smooth playback
- [x] Web Audio mixing engine, kept in sync with video
- [x] Program monitor: play, J/K/L shuttle, frame step, go to edits, loop,
      playback resolution, safe margins, zoom, full screen
- [x] Source monitor: preview media, in/out, drag video only or audio only
- [x] Direct manipulation of position, scale and rotation in the Program monitor

## Phase 5 — Editing

- [x] Tools: Selection (`V`), Track Select Forward/Backward (`A`, `Shift+A`),
      Ripple Edit (`B`), Rolling Edit (`N`), Rate Stretch (`R`), Razor (`C`),
      Slip (`Y`), Slide (`U`), Pen (`P`), Hand (`H`), Zoom (`Z`), Type (`T`)
- [x] Insert (`,`) and Overwrite (`.`), Lift (`;`) and Extract (`'`)
- [x] Ripple Delete, Close Gap, Add Edit (`Ctrl+K`), Add Edit to All Tracks
- [x] Ripple Trim Previous/Next Edit to Playhead (`Q`, `W`), Extend Edit (`E`)
- [x] Nudge, cut, copy, paste, Paste Insert, Paste Attributes, Alt-drag duplicate
- [x] Link, unlink, group, ungroup, enable and disable clips
- [x] Speed/Duration with reverse and ripple, Frame Hold, Time Remapping
- [x] Nest, Replace With Clip, Match Frame, Scene Edit Detection

## Phase 6 — Effects and keyframes

- [x] Effect Controls: Motion (position, scale, rotation, anchor point), Opacity
      with blend modes, Time Remapping, Volume, Channel Volume, Panner
- [x] Keyframes: add, delete, next/previous, linear, Bezier, hold, ease in/out,
      keyframes on the timeline, value and velocity graphs
- [x] Masks: ellipse, rectangle and pen, feather, opacity, expansion, invert,
      tracked by keyframes
- [x] Effects panel with search, favourites and presets
- [x] Video effects: Brightness & Contrast, Tint, Black & White, Invert,
      Posterize, Gaussian Blur, Directional Blur, Sharpen, Unsharp Mask, Noise,
      Mosaic, Crop, Transform, Mirror, Horizontal/Vertical Flip, Edge Feather,
      Ultra Key, Track Matte Key, Lens Distortion, Twirl, Wave Warp, Drop Shadow,
      Gradient Ramp, Four-Color Gradient, Timecode, Clip Name
- [x] Adjustment layers
- [x] Video transitions: Cross Dissolve, Dip to Black, Dip to White, Film
      Dissolve, Additive Dissolve, Push, Slide, Wipe, Iris (box, round, cross,
      diamond), Barn Doors, Split, Cross Zoom; default transitions
      (`Ctrl+D`, `Ctrl+Shift+D`)

## Phase 7 — Audio

- [x] Audio Track Mixer with faders, pan, mute, solo and meters; Audio Clip Mixer
- [x] Audio Meters panel, clip gain (`G`), normalize, volume rubber bands
- [x] Audio effects: Amplify, Gain, Parametric EQ, Bass, Treble, Highpass,
      Lowpass, Dynamics (compressor, limiter, gate), Delay, Reverb, Pitch
      Shifter, Fill Left/Right, Swap Channels, Invert
- [x] Audio transitions: Constant Power, Constant Gain, Exponential Fade
- [x] Essential Sound: Dialogue, Music, SFX, Ambience; loudness auto-match;
      auto-ducking
- [x] Voice-over recording from the microphone

## Phase 8 — Graphics, titles and captions

- [x] Type tool in the Program monitor, Essential Graphics panel: font, size,
      tracking, leading, alignment, fill, stroke, shadow, background
- [x] Shapes: rectangle, ellipse, pen
- [x] Title templates: lower thirds, titles, rolling and crawling credits
- [x] New Item: Color Matte, Bars and Tone, Black Video, Transparent Video,
      Universal Counting Leader, Adjustment Layer
- [x] Caption tracks: create, edit, style, import and export SRT and WebVTT,
      burn in on export

## Phase 9 — Colour

- [x] Lumetri Color: Basic Correction (temperature, tint, exposure, contrast,
      highlights, shadows, whites, blacks, saturation, vibrance), Creative
      (look LUTs from `.cube` files, faded film, sharpen, tint balance), RGB
      and hue/saturation curves, colour wheels, HSL Secondary, Vignette
- [x] Lumetri Scopes: waveform, RGB parade, vectorscope, histogram

## Phase 10 — Export

- [x] Export: MP4 (H.264, HEVC where supported, AAC), WebM (VP9, AV1, Opus)
- [x] Presets (Match Source, 4K, 1080p, 720p, vertical 1080×1920), frame rate,
      bitrate and quality
- [x] Range: entire sequence, in to out, custom. Premiere's work area is cut:
      in and out points and a custom range do its job
- [x] Export Frame (`Ctrl+Shift+E`) as PNG or JPEG, audio-only export as WAV
- [x] Progress, cancel, save to the Linux filesystem or download

## Phase 11 — Project and polish

- [x] `.montage` project files: save, save as, open, recent, autosave
- [x] Preferences: default still and transition durations, autosave interval
- [x] Keyboard shortcuts reference
- [x] Proxies for large media
- [x] Multi-camera editing

## How the ticks were proven

The list above was audited on 2026-11-02 by driving Montage in Chrome with
footage generated in the browser, whose frames can be identified by colour, and
reading exported files back with Mediabunny.

Driven end to end with the real mouse and keyboard: import, cut, trim, move,
transition, title, audio levels, playback and export; every tool in Phase 5;
snapping, zoom, ripple delete, undo across all edits; project save, reopen and
Link Media; export progress and cancel; the unsupported-codec message.

Read back from exported files: MP4 (H.264, HEVC, AAC), WebM (VP9, AV1, Opus),
WAV, PNG and JPEG, sizes, frame rates, ranges, speed, reverse and burned-in
captions.

Run but only checked for not failing: all 46 video effects, 16 video
transitions, 17 audio effects and 3 audio transitions render and export without
an error. Not every one's picture or sound was judged by eye or ear.

Not proven in a browser:

- Voice-over recording: it needs a microphone. Its logic has unit tests only.
- Track Matte Key with a real matte above it, and Mirror at an angle.
- Download to the host computer on export: the save-to-filesystem route was the
  one tested.
