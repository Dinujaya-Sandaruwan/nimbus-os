# Montage — feature list

Montage is Nimbus's video editor, modelled on Adobe Premiere Pro. This list
maps Premiere's features onto Montage and tracks what is built. Ticked items
are done; the phases are the build order.

Media runs on WebCodecs through Mediabunny: decoding for playback and
scrubbing, and encoding for export, all in the browser. Media files live in
the Linux filesystem and are read in ranges, never copied whole into memory.

Out of scope: features that need downloaded AI models (Speech to Text,
Auto Reframe, Generative Extend, Enhance Speech), Dynamic Link, Team
Projects, Frame.io, VR/360 and HDR workflows.

## Phase 1 — Foundation

- [x] Mediabunny dependency
- [x] App registered in the Launcher and Dock
- [ ] Opens video and `.montage` files from Files
- [x] Media reading straight from the Linux filesystem in byte ranges
- [x] Project model: media, bins, sequences, tracks, clips, markers
- [x] Undo and redo for every edit, with a History panel
- [x] Workspace layout: Project, Source, Program, Timeline, Effect Controls,
      Effects, Audio Meters, Tools, resizable panels, maximize a panel with `` ` ``
- [x] Workspaces: Editing, Assembly, Color, Effects, Audio, Captions and Graphics

## Phase 2 — Project panel and import

- [ ] Import from a file dialog, from Files, and from the host computer by drag
      and drop (folders included)
- [ ] Media probing: duration, frame rate, size, codecs, channels, sample rate
- [ ] Thumbnails, hover scrub in icon view, audio waveforms
- [ ] Bins, list and icon views, metadata columns, sort, search, rename
- [ ] Colour labels, delete, offline media and Link Media
- [ ] New Sequence from Clip, subclips, still images and image durations

## Phase 3 — Timeline

- [ ] Multiple sequences in tabs, sequence settings (size, frame rate, sample rate)
      and presets
- [ ] Video and audio tracks: add, delete, rename, lock, sync lock, toggle output,
      mute, solo, track height
- [ ] Source patching and track targeting
- [ ] Clips with names, thumbnails, waveforms and labels; linked audio and video
- [ ] Playhead, timecode, time ruler, zoom (`=`, `-`, `\`), scroll
- [ ] Snapping (`S`), linked selection, marquee selection
- [ ] Sequence in/out points and markers; clip markers; Markers panel

## Phase 4 — Playback and monitors

- [ ] WebGL compositor for all video tracks
- [ ] Decoded-frame cache and read-ahead for smooth playback
- [ ] Web Audio mixing engine, kept in sync with video
- [ ] Program monitor: play, J/K/L shuttle, frame step, go to edits, loop,
      playback resolution, safe margins, zoom, full screen
- [ ] Source monitor: preview media, in/out, drag video only or audio only
- [ ] Direct manipulation of position, scale and rotation in the Program monitor

## Phase 5 — Editing

- [ ] Tools: Selection (`V`), Track Select Forward/Backward (`A`, `Shift+A`),
      Ripple Edit (`B`), Rolling Edit (`N`), Rate Stretch (`R`), Razor (`C`),
      Slip (`Y`), Slide (`U`), Pen (`P`), Hand (`H`), Zoom (`Z`), Type (`T`)
- [ ] Insert (`,`) and Overwrite (`.`), Lift (`;`) and Extract (`'`)
- [ ] Ripple Delete, Close Gap, Add Edit (`Ctrl+K`), Add Edit to All Tracks
- [ ] Ripple Trim Previous/Next Edit to Playhead (`Q`, `W`), Extend Edit (`E`)
- [ ] Nudge, cut, copy, paste, Paste Insert, Paste Attributes, Alt-drag duplicate
- [ ] Link, unlink, group, ungroup, enable and disable clips
- [ ] Speed/Duration with reverse and ripple, Frame Hold, Time Remapping
- [ ] Nest, Replace With Clip, Match Frame, Scene Edit Detection

## Phase 6 — Effects and keyframes

- [ ] Effect Controls: Motion (position, scale, rotation, anchor point), Opacity
      with blend modes, Time Remapping, Volume, Channel Volume, Panner
- [ ] Keyframes: add, delete, next/previous, linear, Bezier, hold, ease in/out,
      keyframes on the timeline, value and velocity graphs
- [ ] Masks: ellipse, rectangle and pen, feather, opacity, expansion, invert,
      tracked by keyframes
- [ ] Effects panel with search, favourites and presets
- [ ] Video effects: Brightness & Contrast, Tint, Black & White, Invert,
      Posterize, Gaussian Blur, Directional Blur, Sharpen, Unsharp Mask, Noise,
      Mosaic, Crop, Transform, Mirror, Horizontal/Vertical Flip, Edge Feather,
      Ultra Key, Track Matte Key, Lens Distortion, Twirl, Wave Warp, Drop Shadow,
      Gradient Ramp, Four-Color Gradient, Timecode, Clip Name
- [ ] Adjustment layers
- [ ] Video transitions: Cross Dissolve, Dip to Black, Dip to White, Film
      Dissolve, Additive Dissolve, Push, Slide, Wipe, Iris (box, round, cross,
      diamond), Barn Doors, Split, Cross Zoom; default transitions
      (`Ctrl+D`, `Ctrl+Shift+D`)

## Phase 7 — Audio

- [ ] Audio Track Mixer with faders, pan, mute, solo and meters; Audio Clip Mixer
- [ ] Audio Meters panel, clip gain (`G`), normalize, volume rubber bands
- [ ] Audio effects: Amplify, Gain, Parametric EQ, Bass, Treble, Highpass,
      Lowpass, Dynamics (compressor, limiter, gate), Delay, Reverb, Pitch
      Shifter, Fill Left/Right, Swap Channels, Invert
- [ ] Audio transitions: Constant Power, Constant Gain, Exponential Fade
- [ ] Essential Sound: Dialogue, Music, SFX, Ambience; loudness auto-match;
      auto-ducking
- [ ] Voice-over recording from the microphone

## Phase 8 — Graphics, titles and captions

- [ ] Type tool in the Program monitor, Essential Graphics panel: font, size,
      tracking, leading, alignment, fill, stroke, shadow, background
- [ ] Shapes: rectangle, ellipse, pen
- [ ] Title templates: lower thirds, titles, rolling and crawling credits
- [ ] New Item: Color Matte, Bars and Tone, Black Video, Transparent Video,
      Universal Counting Leader, Adjustment Layer
- [ ] Caption tracks: create, edit, style, import and export SRT and WebVTT,
      burn in on export

## Phase 9 — Colour

- [ ] Lumetri Color: Basic Correction (temperature, tint, exposure, contrast,
      highlights, shadows, whites, blacks, saturation, vibrance), Creative
      (look LUTs from `.cube` files, faded film, sharpen, tint balance), RGB
      and hue/saturation curves, colour wheels, HSL Secondary, Vignette
- [ ] Lumetri Scopes: waveform, RGB parade, vectorscope, histogram

## Phase 10 — Export

- [ ] Export: MP4 (H.264, HEVC where supported, AAC), WebM (VP9, AV1, Opus)
- [ ] Presets (Match Source, 4K, 1080p, 720p, vertical 1080×1920), frame rate,
      bitrate and quality
- [ ] Range: entire sequence, in to out, work area
- [ ] Export Frame (`Ctrl+Shift+E`) as PNG or JPEG, audio-only export as WAV
- [ ] Progress, cancel, save to the Linux filesystem or download

## Phase 11 — Project and polish

- [ ] `.montage` project files: save, save as, open, recent, autosave
- [ ] Preferences: default still and transition durations, autosave interval
- [ ] Keyboard shortcuts reference
- [ ] Proxies for large media
- [ ] Multi-camera editing
