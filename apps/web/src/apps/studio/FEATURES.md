# Studio — feature list

Studio is Nimbus's image editor, modelled on Photoshop. The bar is that someone
can retouch a photo or make a poster here without reaching for the real thing,
on a 12-megapixel canvas, without it feeling slow.

A document is immutable: layers from bottom to top, the selection and the guides.
History keeps whole-document states that share their pixel buffers, and stores
only changed tiles for paint strokes (50 steps, 512 MB). Pixels are
non-premultiplied 8-bit RGBA.

**[x]** is built and was exercised in this list's last audit. "(unit)" means it was
checked by Vitest, "(browser)" by driving the real app and reading the pixels back.
Everything without a note is built and has unit tests on its engine, but nobody
has clicked through it since the audit.

## Layers

- [x] Pixel, type, shape, fill (solid, gradient) and adjustment layers, and groups
- [x] 27 blend modes, opacity and fill opacity, group pass-through (unit); Multiply
      from the panel, new layer and new group buttons (browser)
- [x] Layer masks: reveal, hide, from selection, paint, enable, link, density,
      feather, apply, delete, load as selection; adding one, painting on it and
      keeping it through `.ora` (browser)
- [x] Clipping masks, locks, show and hide, drag to reorder, arrange shortcuts
- [x] Layer styles: drop and inner shadow, outer and inner glow, stroke, colour and
      gradient overlay, bevel and emboss
- [x] New via Copy and via Cut, duplicate, merge down, merge visible, stamp visible,
      flatten, rasterize
- [x] Thumbnails, Properties panel for the active layer

## Selection

- [x] Rectangular and elliptical marquee, lasso, polygonal lasso, magic wand
      (replace, add, subtract, intersect; feather; anti-alias); marquee, lasso and
      wand (browser)
- [x] All, deselect, reselect, inverse, colour range, grow, similar
- [x] Modify: border, smooth, expand, contract, feather
- [x] Load from layer transparency or mask, edges hidden with Ctrl+H

## Painting and retouching

- [x] Brush, pencil, eraser (size, hardness, opacity, flow, blend mode, smoothing);
      brush and eraser (browser)
- [x] Clone stamp (Alt-click the source), spot healing; clone stamp (browser)
- [x] Blur, sharpen, smudge, dodge, burn, sponge brushes
- [x] Paint bucket (tolerance, contiguous), gradient (from the colours), Fill and
      Stroke dialogs; bucket inside a selection and gradient (browser)
- [x] Eyedropper, colour picker, Color and Swatches panels

## Type and shapes

- [x] Type layers edited in place (face, size, colour, alignment, box or point);
      typing one (browser)
- [x] Shape layers (rectangle, ellipse, polygon, star, line, fill, stroke); drawing
      a rectangle (browser)

## Canvas

- [x] Crop tool with ratios, Image > Crop to the selection, Trim, Reveal All; crop
      and its undo (browser)
- [x] Free Transform (scale, rotate, skew, distort), rotate 90/180, flip; scale,
      cancel and canvas rotation (browser)
- [x] Image Size (with resampling), Canvas Size (with anchor), image rotation,
      flip canvas

## Adjustments and filters

- [x] Levels, Curves, Brightness/Contrast, Exposure, Vibrance, Hue/Saturation, Color
      Balance, Black & White, Photo Filter, Channel Mixer, Selective Color, Gradient
      Map, Posterize, Threshold, Invert, Desaturate, Equalize, Auto Tone, Auto Contrast,
      Auto Color, either applied or kept as an adjustment layer; Levels, Curves,
      Hue/Saturation and Brightness/Contrast dialogs with undo (browser)
- [x] 34 filters with live previews, including Gaussian, Motion and Radial Blur,
      Unsharp Mask, High Pass, Reduce Noise and Shadows/Highlights; Last Filter;
      Gaussian Blur and Unsharp Mask dialogs with undo (browser)

## Workspace

- [x] History panel, undo and redo for every edit, jumping to any step; undo and
      redo take about 20 ms on 12 megapixels (browser)
- [x] Rulers (pixels), guides dragged from them, Show/Clear Guides
- [x] Zoom, hand, Fit on Screen, 100%, Navigator, Histogram; pan and zoom hold
      60 frames a second on 12 megapixels (browser)
- [x] Start page with recent files, blank sizes and six poster and social templates
- [x] Follows the desktop's light or dark, asks before closing unsaved work (browser)
- [x] Long operations show a spinner on the status bar and a strip over the canvas;
      filter previews on a big canvas show one in their dialog

## Files

- [x] Open PNG, JPEG, WebP and other browser-decodable pictures from the file system,
      from the Files app, by dropping on the canvas; double-clicking `.ora` in Files
      (browser). Pictures open in Viewer by default, and in Studio through Open With.
- [x] Place Image as a new layer, by menu or drop (unit); drop (browser)
- [x] Save and Save As to OpenRaster (`.ora`), which keeps layers, masks, text and guides,
      or to flat PNG, JPEG or WebP; `.ora` written, reopened and its layers compared
      (browser)
- [x] Export As with a format choice, quality and an estimated size; PNG, JPEG and
      WebP written and decoded, quality changing the size (browser)
- [x] Open Photoshop `.psd` (layers, masks, blend modes, opacity, groups, in 8-bit)
      and export a layered copy (unit); export and reread with this app's reader
      (browser)

## Cut, on purpose

- PSD adjustment and fill layers on open: dropped, with a notice in the status bar.
  On export, type, shapes and styles are baked into pixels, and adjustment layers
  count only in the merged picture.
- `.psb`, 16- and 32-bit, CMYK editing. A PSD in those is refused with a message.
- Channels panel, paths and the pen tool, smart objects, actions, and brush presets.

## Unverified

- The PSD reader has only read this app's own writer and hand-built files: no file
  made by Photoshop was available to test with.
- Saving `.ora` took about 8 s on 12 megapixels with 4 layers, under a spinner. It is
  the slowest common operation left. Exports take 1 to 2 s.
- Double-clicking a PNG in Files once only selected it and opened no window, though
  the same gesture opened an `.ora` straight after. Not reproduced or explained. Open
  With > Studio has not been clicked through.
- The other filters and adjustments, styles, clipping, spot healing and the smudge,
  dodge, burn and sponge brushes have engine tests only. Small windows were last
  looked at before the panel change.
