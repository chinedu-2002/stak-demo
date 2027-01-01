# Figma references

The two **"00 · References (desktop)"** sections of the Figma file `SGodL9Eyc2FkEejpv5ixQE` (page "Web updated"): every layer's properties and every asset, exported on 2026-10-10 with read-only tools. Nothing in the Figma file was changed. 2,857 layers inside the two sections (2,859 counting the two section frames).

## Folders

**[`references-2-6310/`](references-2-6310/)** — section `2:6310` (`overview.png` = the whole section)

- [`01-prototype-sidebar-open-close__2-8317/`](references-2-6310/01-prototype-sidebar-open-close__2-8317/) — 01 · Prototype · sidebar open / close (section, 3080×1224, 328 layers)
- [`sidebar-account-row__2-7362/`](references-2-6310/sidebar-account-row__2-7362/) — Sidebar · Account row (component set, 560×88, 41 layers)
- [`preview-sidebar-open-closed__2-7358/`](references-2-6310/preview-sidebar-open-closed__2-7358/) — _preview · sidebar open/closed (frame, 664×1104, 157 layers)
- [`button-audit-all-dialects-vs-reference__2-7307/`](references-2-6310/button-audit-all-dialects-vs-reference__2-7307/) — Button audit · all dialects vs reference (frame, 565×1243, 51 layers)
- [`desktop-sidebar-nav-locked__2-6692/`](references-2-6310/desktop-sidebar-nav-locked__2-6692/) — Desktop Sidebar · Nav (locked) (component set, 2228×1082, 697 layers)
- [`example-desktop-onboarding-centered-card__2-6664/`](references-2-6310/example-desktop-onboarding-centered-card__2-6664/) — EXAMPLE · Desktop · Onboarding (centered card) (frame, 1440×1024, 28 layers)
- [`example-desktop-buy-ticket-centered-modal__2-6486/`](references-2-6310/example-desktop-buy-ticket-centered-modal__2-6486/) — EXAMPLE · Desktop · Buy ticket (centered modal) (frame, 1440×1128, 238 layers)
- [`example-desktop-discover-deck-click-keyboard__2-6451/`](references-2-6310/example-desktop-discover-deck-click-keyboard__2-6451/) — EXAMPLE · Desktop · Discover deck (click + keyboard) (frame, 1440×1024, 95 layers)
- [`example-desktop-stock-detail-saved-two-column__2-6311/`](references-2-6310/example-desktop-stock-detail-saved-two-column__2-6311/) — EXAMPLE · Desktop · Stock detail · Saved (two-column) (frame, 1440×1128, 200 layers)

**[`references-2-7403/`](references-2-7403/)** — section `2:7403` (`overview.png` = the whole section)

- [`frame-267__2-8226/`](references-2-7403/frame-267__2-8226/) — Frame 267 (frame, 1718×1076, 110 layers)
- [`tablet-taskbar__2-8167/`](references-2-7403/tablet-taskbar__2-8167/) — Tablet taskbar (component set, 690×467.352, 59 layers)
- [`mobile-taskbar__2-8111/`](references-2-7403/mobile-taskbar__2-8111/) — mobile taskbar (component set, 370.18×449, 56 layers)
- [`sidebar-account-row__2-8070/`](references-2-7403/sidebar-account-row__2-8070/) — Sidebar · Account row (component set, 560×88, 41 layers)
- [`button-audit-all-dialects-vs-reference__2-8019/`](references-2-7403/button-audit-all-dialects-vs-reference__2-8019/) — Button audit · all dialects vs reference (frame, 565×1243, 51 layers)
- [`desktop-sidebar-nav-locked__2-7404/`](references-2-7403/desktop-sidebar-nav-locked__2-7404/) — Desktop Sidebar · Nav (locked) (component set, 2228×1082, 697 layers)
- [`captions.md`](references-2-7403/captions.md) — the section's caption texts

**[`layers-index.tsv`](layers-index.tsv)** — one row per layer of both sections: section, item, layer id, depth, type, name, x/y inside the item, width, height, SVG file, image hash. Search it by name or id.

## Each item folder

| File | What it is |
|---|---|
| `render.png` | Figma's own render of the item (its export settings, else PNG at 1x) |
| `layers.md` | Every layer, indented like Figma's Layers panel (top-most first), with its size, position in the item and the main values (fill, stroke, radius, effects, auto layout, text) |
| `properties.json` | The same layers as a tree with every value Figma reports (field guide below) |
| `assets/` | The item's SVG files (Figma's SVG export of each vector layer: icons, logos, lines, illustrations), `images/` for bitmap fills, and `assets.md` saying which layer uses which file |

## Finding something

- **A screen or component:** open its folder; look at `render.png`, read `layers.md`, take exact numbers from `properties.json`.
- **A layer by name or id:** search `layers-index.tsv` (e.g. `Learn more` or `2:3087`); the row gives the item folder, the position and size, and its asset file.
- **An icon or image:** `assets/assets.md` in the item folder lists every file and the layers that use it. Files are named `<layer name>__<layer id>.svg`.

## Units and conventions

- Sizes and positions in px, Figma's values rounded to 4 decimals.
- `x`/`y` are Figma's own X/Y (relative to the parent layer); `positionInItem` and the positions in `layers.md` are relative to the item's top-left; `boundsInSection` is `[x, y, width, height]` from the section's top-left.
- Colours are `#rrggbb`, or `#rrggbbaa` when the colour itself carries alpha; a paint's own `opacity` is a separate field.
- Gradients: `gradientStops` = `[position, colour]` pairs and `transform` = Figma's gradientTransform matrix.
- Children are listed top-most first, as in the Layers panel; `stackIndex` 0 is the bottom layer.
- Layers hidden in Figma are included and marked `visible: false` (`HIDDEN` in `layers.md`).

## properties.json field guide

| Field | Meaning |
|---|---|
| `id`, `name`, `type`, `depth` | Figma layer id, name, type and depth below the section |
| `x`, `y`, `width`, `height`, `rotation` | Figma's X, Y (relative to the parent), W, H and rotation |
| `boundsInSection`, `renderBoundsInSection`, `positionInItem` | Box from the section's top-left; the render box when strokes or effects extend it; top-left inside the item |
| `opacity`, `blendMode`, `mask`, `clipsContent`, `locked`, `visible` | As in Figma's layer panel |
| `fills`, `strokes` | Paints: `type`, `color`, `opacity`, `gradientStops` + `transform`, `imageHash` + `scaleMode`, `blendMode`, bound `variables` |
| `strokeWeight`, `strokeAlign`, `dashPattern`, `strokeCap`, `strokeJoin` | Stroke settings (per-side weights as `[top, right, bottom, left]`) |
| `cornerRadius`, `cornerSmoothing` | Radius (or `[top-left, top-right, bottom-right, bottom-left]`) and smoothing |
| `effects` | Shadows (`offsetX`, `offsetY`, `radius`, `spread`, `color`, `showShadowBehindNode`), blurs (`radius`) and newer effects as Figma reports them |
| `autoLayout` | `mode`, `itemSpacing`, `padding[top,right,bottom,left]`, alignment, sizing modes, wrap |
| `layoutChild` | How the layer sits in its auto-layout parent: `layoutSizingHorizontal` / `Vertical` (FIXED, HUG, FILL), `layoutGrow`, `layoutAlign`, `layoutPositioning` |
| `constraints`, `minMaxSize`, `layoutGrids` | Constraints (horizontal/vertical), min/max sizes, grids |
| `text` | `chars`, `font`, `style`, `size`, `weight`, `lh` (line height px, % or AUTO), `ls` (letter spacing px or %), `fill`, alignment, `autoResize`, decoration/case, and `segments` when one text mixes styles |
| `component` | Instances: `main` component, its `set`, `props`; components: `variant`, `key`, `desc`; sets: property `defs` |
| `styles`, `variables` | Names of the Figma styles and variables bound to the layer |
| `exportSettings`, `prototypeReactions` | Export settings and prototype interactions set on the layer |

