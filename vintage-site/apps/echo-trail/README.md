# Echo Trail

A Windows 95-styled desktop app for applying retro image effects, all rendered client-side. Drop in an image and layer topographic contours, dither, film grain, VHS scanlines, screen tear, vertical misalignment, motion echo, moire fingerprint texture, distortion glitches, and a text overlay — all with per-effect toggles and real-time preview.

## Running it

Echo Trail has no build step or package dependencies. Keep its shared assets in
the parent `apps/` directory when opening `index.html`, or serve the site statically:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

It also works great hosted on GitHub Pages — just point Pages at the repo root.

On mobile, the preview appears above the toolbar, with Randomize first. The
controls use three rows; swipe horizontally to reach additional effects, with
survey/topographic palette settings at the end. Text settings are hidden on
mobile. Desktop controls keep their original layout.

## Desktop preview navigation

Echo Trail and Record Label Designer share these controls on desktop layouts
with a mouse or trackpad:

- Scroll over the preview to zoom (25-300%): two-finger trackpad up zooms in,
  down zooms out. Trackpad pinch keeps its usual zoom direction.
- In **FX** mode with **Point Cloud** or **Moire Rodeo** enabled, left-drag
  rotates in 3D. Vertical rotation (pitch) is inverted; horizontal rotation is unchanged.
- Shift-drag pans the view. Without a 3D effect, plain dragging also pans.
- Use **Reset view** to recenter and restore the default zoom.

The bottom-left controls appear when a 3D effect is enabled. The drag hint
disappears after the first rotation; Reset view remains available while
the effect is enabled.

Pan and zoom only change the preview, not exported image framing. Point-cloud
rotation changes the effect and is included in exports. Switch to **TEXT** mode
to drag text; Record Label Designer's path-drawing mode keeps its editing controls.
Mobile touch, pinch, and rotation gestures are unchanged.

Point Cloud's **Zoom** (25-300%), **Move X**, and **Move Y** (-100 to 100)
sliders change the effect itself in both apps, so their framing is included in
exports. These are separate from preview navigation. Reset restores 100% effect
zoom and zero offsets.

Point Cloud's **Dot Size (px)** controls hard-edged dots from 1 to 2 output
pixels independently of **Density**, which controls how many points are sampled.
The default is 1 pixel, at the slider's far left.
Geometry is sampled at up to 700 pixels and cached per effect layer; changing
dot size does not rebuild it. High-DPI previews render at up to 1400 pixels.
Native-resolution exports redraw the cached points rather than enlarging a
preview bitmap, retaining the current pose with genuinely finer one-pixel dots.
Preview zoom and RLD's inherited label crop can still magnify those dots.

In Record Label Designer, plain dragging an imported jacket photo without Point
Cloud keeps the existing image-layer move behavior. Its resize handles remain
editable, including with Point Cloud enabled. These edits change exported artwork.
With a 3D effect enabled, plain dragging rotates instead of moving the photo,
Shift-drag pans the preview, and resize handles still edit the photo. Text and
path editing keep their own drag controls.

Serve `vintage-site/` and open `desktop-preview-tests.html` in a desktop browser
to run the navigation regression checks for both apps.

## Export destinations

File offers **Export to Desktop** for the site's virtual desktop and
**Export to Your IRL Desktop** for a browser download to your computer.
Virtual-desktop export requires opening the app inside the site. Browser
downloads use your browser's configured download location.
Echo Trail's computer export opens the native Save dialog before rendering when
supported. Point Cloud and Rodeo exports flatten the visible 3D pose into a PNG
at the document's output size; Point Cloud redraws cached geometry with hard-edged dots.
File export always saves a still image, even with a recorded loop. Use the
dedicated loop export controls for animations.
The toolbar's File dropdown also contains recent images, import, reset, About,
and Quit; there is no separate top File/About menu row.

RLD uses the same single File dropdown. On desktop, Randomize and Slide sit to
the right of Color in the document row; mobile keeps its separate compact toolbar.
Slide uses a compact fixed-width track rather than filling the desktop row.
Both uses the same blank document backdrop as Jacket, without a concrete wall or
shelf. Preview zoom keeps the jacket center anchored and does not affect exports.
Both zoom, pan and viewport resizing repaint the cached artwork once per animation
frame without rerunning effects or switching preview quality. Artwork edits still
rebuild and refine the preview.

RLD's computer export opens a native destination-folder picker when supported,
then writes all three PNGs there. Other browsers use regular downloads; enable
your browser's "ask where to save" setting to get a download-location dialog.
Virtual-desktop PNGs are stored in IndexedDB with small thumbnails in desktop
metadata, so full-resolution artwork does not exhaust localStorage. The app
confirms completed exports and reports storage or download failures.
Open `rld-export-tests.html` to exercise desktop persistence, the native picker,
download fallback and cancellation without signing into the desktop.

## Effects

Randomize excludes Rodeo, Point Cloud and Foreground Blur in Echo Trail and RLD.
These effects must be enabled manually; Randomize preserves their tuned values
and keeps manually enabled effects active.

- **Topographic** — posterizes luminance into contour bands with configurable palettes
- **Dither** — ordered (Bayer 4×4) dithering with adjustable levels and grayscale
- **Film Grain** — smooth, continuous hash-noise grain (no blocky artifacts)
- **Scanlines / VHS** — chroma aberration, tracking noise, vignette
- **Screen Tear** — positioned horizontal tear bands with adjustable density,
  shift, per-band shift variation, asymmetry (band thickness and spacing), and
  seam lineweight (0 removes seams). Off initially and after Reset, with the
  strength preset to 25% for activation. Randomize enables it 20% of the time;
  otherwise it is off.
- **V-Misalign** — glitchy vertical band displacement with occasional channel splitting
- **Motion Echo** — symmetric zoom-echo trail
- **Moire** — warped contour-line fingerprint texture
- **Dr. Pastrami mode** — cranks everything into glitchy, fluorescent chaos in one click (button label in the UI)

Screen Tear rendering and randomization are shared with Record Label Designer
in `../screen-tear.js`. Future apps should load that script rather than copy
the renderer. Serve `vintage-site/` and open `screen-tear-tests.html` to check
the shared effect and both apps' controls.

### New: Text Overlay

Add editable text on top of the processed image with full compositing controls and text-only distortion effects:

| Control | Range | Description |
|---------|-------|-------------|
| Layers | select / toggle | Choose which text layer the controls target, and toggle each layer on or off |
| + | button | Adds another text layer using the current layer as a starting point |
| Content | (text input) | Content to render on the selected layer |
| Stretch | 0–100 | Repeats text pixels in horizontal bands for a smear effect |
| Warp | 0–100 | Applies smooth noise-based displacement to the text layer |
| V-Tear | 0–100 | Adds a vertical rip to the text layer |
| H-Tear | 0–100 | Adds a horizontal rip to the text layer |
| Img Opacity | 0–100 % | Darkens the distorted text layer toward black before compositing |
| Font | dropdown | Built-in font or uploaded custom font |
| ↑ Font | button | Upload a custom font file |
| Font Size | 8–200 px | Pixel size at preview resolution; scales proportionally on full-res export |
| H-Stretch | 10–500 % | Horizontal text scaling relative to the base font width |
| V-Stretch | 10–500 % | Vertical text scaling relative to the base font height |
| Color | color picker | Text fill color |
| X Pos | 0–100 % | Horizontal position as a percentage of canvas width |
| Y Pos | 0–100 % | Vertical position as a percentage of canvas height |
| Rotation | −180–180 ° | Text rotation in degrees |
| Text Opacity | 0–100 % | Layer opacity of the text |
| Blend | dropdown | How text is composited onto the image (see below) |
| Drag on canvas | (mouse drag) | Reposition the text by clicking and dragging directly on the preview |

Each text layer has its own on/off toggle, position, styling, blend mode, and text-only distortion settings. The selection button to the left of a layer chooses which layer the text controls will edit.

## Font Upload

Supported formats: `.ttf`, `.otf`, `.woff`, `.woff2`

Click **↑ Font** to pick a font file. The font is loaded via the `FontFace` API and added to the Font dropdown immediately. Uploaded fonts persist for the current browser session only (they are not saved to disk).

## Text Blend Modes

| Mode | Behaviour | Implementation |
|------|-----------|----------------|
| Normal | Standard alpha compositing | Native `source-over` |
| Additive | Text colours add to image colours; bright text brightens the image | Native `lighter` |
| Subtractive | Image colours are reduced by text colour values; bright text darkens | Pixel fallback: `dst − src` |
| Exclusion | Inverts mid-tones; blacks/whites have no effect | Native `exclusion` |
| Division | Image is brightened proportional to inverse of text colour | Pixel fallback: `(dst / src) × 255` |

**Pixel fallback note:** Subtractive and Division are not natively supported by the Canvas 2D API. Echo Trail renders the text to an offscreen canvas and blends pixel-by-pixel, which is correct but slower on very large images.

## Known Limitations

- **Warp** and **pixel-blend text** (Subtractive / Division) iterate every pixel and can be slow on images near the 2400 px cap. All other effects are fast.
- Custom uploaded fonts are not persisted across page reloads.
- Each text layer is rendered as a single flat layer; the text input is still single-line only.

## Credit

created by dr. pastrami
