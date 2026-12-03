# The look: BlockBrawl's themes, cosmetics and HUD for any mode

The look gives a mode the game's own pieces, so it fits in without drawing everything itself: tile styles, boards,
base themes, the player's equipped cosmetics, buttons, popups, panels, bars, icons and the MyBloque font. It is
optional: use what you like, or none of it.

It is a vendor ([vendors.md](vendors.md)), so it costs your client nothing. **The art comes from the host.** In the
dev kit you see the kit's stand-ins: plain shapes at the real art's sizes. In the game you see the game's own art,
which is not part of the public kit. Write your layout against the stand-ins and it fits the game's art unchanged.

[`modes/look-gallery`](../modes/look-gallery) shows every piece: `npx brawl-modes dev look-gallery`.

## Start

```js
import { look } from '@blockbrawl/mode-sdk/look';

await look.start({ base: 'classic' }); // or 'winter'; resolves when the font is ready
document.body.style.background = `linear-gradient(${look.theme.background.join(', ')})`;
look.onChange((theme) => redraw(theme)); // the player's cosmetics arrived, or setBase was called
```

`look.start` installs the HUD classes and the font, publishes every image as CSS custom properties, and follows the
player's cosmetics (the host posts them after the first sync). Call it once.

## HUD pieces (HTML and CSS)

```html
<button class="bb-btn">Play</button>                 <!-- yellow; also --green, --blue, --red, --gray, :disabled -->
<button class="bb-btn bb-btn--square"><i class="bb-icon bb-icon--settings"></i></button>
<div class="bb-popup bb-outline">Round 3</div>       <!-- a dark dialog frame -->
<div class="bb-panel">Plain white panel</div>
<span class="bb-pill">120</span>
<div class="bb-bar"><i style="width: 40%"></i></div>
<input class="bb-input" placeholder="Name">
<h2 class="bb-divider bb-outline">Results</h2>
<i class="bb-icon bb-icon--trophy"></i>               <!-- every icon.<name>, and bb-icon--ability-<name> -->
```

`.bb-outline` is the game's lettering (MyBloque with a black outline). For your own CSS, every image `<name>` is
`--bb-img-<name>` with dots as dashes, and a 9-slice also has `--bb-slice-<name>` and `--bb-border-<name>`:

```css
.my-frame { border: 0 solid transparent;
  border-image: var(--bb-img-ui-popup) var(--bb-slice-ui-popup) fill / var(--bb-border-ui-popup); }
```

In script: `look.image('ui.button.green')` and `look.icon('close')` are data URIs (for `<img>`, a canvas or a Pixi
texture); `look.imageInfo(name)` gives `{ src, w, h, slice }`.

## Image names

[`look/names.json`](../look/names.json) is the list, with each image's size, 9-slice insets and purpose:

- **UI**: `ui.button.{yellow,green,blue,gray,red}`, `ui.button.square`, `ui.popup`, `ui.panel`, `ui.card`,
  `ui.card.focus`, `ui.card.glow`, `ui.pill`, `ui.bar.bg`, `ui.bar.fill`, `ui.input`, `ui.avatar-ring`,
  `ui.divider.left`, `ui.divider.right`.
- **Icons**: `icon.{settings,close,search,star,heart,trophy,crown,vs,gold,mana,friends,ranking,shop,mission,home,globe,game,profile}`.
- **Abilities**: `ability.{bomber,builder,lock,weld,architect,trap}`.

## Tiles, boards and themes

```js
look.paintTile(ctx, x, y, px, look.theme.palette[0]);        // in the theme's tile style
look.paintTile(ctx, x, y, px, '#2fae44', 'gem');             // or bevel, glow, gem, flat
const size = boardSize(cellPx, { cols: 8 });                 // import { boardSize } from the look
look.paintBoard(ctx, cellPx, { cols: 8, sector: 4 });        // rim, bed and sector shading in the theme's colors
```

A **theme** is data: `background` (two colors), `palette` (tile colors), `tileStyle`, `board` (`tint`, `paint`),
`shadow`, `hud` (`text`, `dim`, `accent`, `card` colors) and `fx` (the clear burst: `particle`, `burst`, `shake`,
`ring`, `rise`, `confetti`, `shards`, `ambient`). `THEMES` has `classic` and `winter`; the game may add more.

**Cosmetics** are the player's: one item per slot (`board`, `background`, `block`, `effect`), laid over your base
theme by `composeTheme`. An event theme keeps its scene and the player keeps their own look. `look.theme` is already
composed; you only redraw on `onChange`. Cosmetics never reach the server: they cannot change a result.

## Pixi views

```js
import { buildAtlas, createParticles, createTweens, ease } from '@blockbrawl/mode-sdk/look-pixi';

const atlas = buildAtlas(look.theme.palette, { tileStyle: look.theme.tileStyle, board: look.theme.board.paint }, { cols: 8, sector: 4 });
atlas.setCellSize(cellPx * app.renderer.resolution); // tiles and board drawn at the size they are shown
const particles = createParticles(400);
particles.emit(atlas.glyph.spark, x, y, { count: 10, tint: 0xffd23f });
```

`atlas.glyph` has the particle and effect glyphs (`spark`, `square`, `ring`, `star`, `confetti`, `bubble`, `flake`,
`shard`, the `+10` and `x2` coins, cell overlays, the winter dressing). `createWinterScene({ app, atlas })` is the
winter theme's whole backdrop. See [rendering.md](rendering.md) for the frame budgets.

## Packs (for hosts)

A **pack** is the art and data a host gives the look: images by name, themes by id and the cosmetics catalog. It is
data only. The look checks every value (known names, PNG/WebP/SVG data URIs, colors, numbers in range) and replaces
the stand-ins name by name, so a name a pack lacks shows its stand-in.

```json
{
  "format": 1, "name": "mygame", "version": "1.0.0",
  "images": { "ui.button.yellow": "art/btn-yellow.png", "icon.close": { "file": "art/close.png", "slice": [0, 0, 0, 0] } },
  "themes": { "classic": { "background": ["#4a67ac", "#4a67ac"], "palette": ["#cc2c34"] } },
  "cosmetics": { "board": { "board_wood": { "rim": "#4a2c17", "bed": "#6b4426", "light": "#a87545", "dark": "#8f5f36" } } }
}
```

`"images": "*"` takes every `<name>.png|webp|svg` in the folder. Keep each image at its name's size, or say its own
`slice`. `brawl-modes pack <folder>` checks the pack and writes `dist/<name>@<version>.pack.json` (the text a host
passes as `pack`) with its sha256; `brawl-modes dev <mode> --pack <folder>` plays a mode with it.
[`schema/pack.schema.json`](../schema/pack.schema.json) is the file's schema.
