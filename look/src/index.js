// The look: BlockBrawl's themes, cosmetics, tiles, boards, HUD pieces and font, for any mode client
// (`import { look } from '@blockbrawl/mode-sdk/look'`). It is a vendor: the host supplies it, with the pack it chose
// (the kit's stand-ins in the dev kit, the game's own art in the game). docs/look.md.
import DEFAULT_PACK from 'bb-look-default-pack';
import NAMES from '../names.json';
import CSS from './look.css';
import FONT_URL from './MyBloque.woff2';
import { cleanLoadout as cleanLoadoutIn, composeTheme as composeThemeIn, SLOTS } from './cosmetics.js';
import { cleanPack, mergePacks } from './pack-data.js';
import { BOARD_RIM, CLASSIC_BOARD, TILE_STYLES, boardSize, paintBoard, paintTile, shade } from './paint.js';

export { BOARD_RIM, CLASSIC_BOARD, SLOTS, TILE_STYLES, boardSize, paintBoard, paintTile, shade };

/** The font's family name, for CSS and canvas text. */
export const FONT = 'MyBloque';

/** The host's pack, put into the frame ahead of this script (data only, checked like any other input). */
function hostPack() {
  if (typeof document === 'undefined') return null;
  const element = document.getElementById('bb-look-pack');
  if (!element) return null;
  try {
    return cleanPack(JSON.parse(element.textContent), NAMES.images).pack;
  } catch {
    return null;
  }
}

const pack = mergePacks(DEFAULT_PACK, hostPack());

/** The base themes by id: classic and winter, and whatever the host's pack adds. */
export const THEMES = pack.themes;
export const THEME_IDS = Object.keys(THEMES);
/** The cosmetics catalog: { board, background, block, effect }, each items by id. */
export const CATALOG = pack.cosmetics;

/** Only ids the catalog knows survive. */
export const cleanLoadout = (raw) => cleanLoadoutIn(raw, CATALOG);
/** The base theme with the loadout's items laid over it. */
export const composeTheme = (base, loadout = {}) => composeThemeIn(base, loadout, CATALOG);

/** The image's data URI ('' for a name that does not exist). */
export const image = (name) => pack.images[name]?.src ?? '';
/** image('icon.' + name). */
export const icon = (name) => image(`icon.${name}`);
/** { src, w, h, slice? } for an image name, or null. */
export const imageInfo = (name) => pack.images[name] ?? null;

const cssName = (name) => name.replace(/\./g, '-');
// How big a 9-slice's borders are drawn, as a share of the image's own insets.
const BORDER_SCALE = [['ui.button.square', 0.44], ['ui.button.', 0.3], ['ui.popup', 0.44], ['ui.card', 0.3], ['ui.bar.', 0.5], ['ui.', 0.5]];
const borderScale = (name) => BORDER_SCALE.find(([prefix]) => name.startsWith(prefix))?.[1] ?? 0.5;

let baseId = 'classic';
let loadout = {};
let theme = composeTheme(THEMES.classic, loadout);
const listeners = new Set();
let started = null;

function update() {
  theme = composeTheme(THEMES[baseId] ?? THEMES.classic, loadout);
  for (const listener of listeners) listener(theme);
}

function install() {
  const root = document.documentElement.style;
  const rules = [CSS];
  for (const [name, info] of Object.entries(pack.images)) {
    const n = cssName(name);
    root.setProperty(`--bb-img-${n}`, `url("${info.src}")`);
    if (info.slice) {
      const scale = borderScale(name);
      root.setProperty(`--bb-slice-${n}`, info.slice.join(' '));
      root.setProperty(`--bb-border-${n}`, info.slice.map((v) => `${Math.round(v * scale * 10) / 10}px`).join(' '));
    }
    if (name.startsWith('icon.') || name.startsWith('ability.')) {
      rules.push(`.bb-icon--${name.startsWith('icon.') ? name.slice(5) : n}{background-image:var(--bb-img-${n})}`);
    }
  }
  const style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.prepend(style);

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.kind !== 'cosmetics') return;
    loadout = cleanLoadout(event.data.loadout);
    update();
  });
}

export const look = {
  /**
   * Installs the HUD classes, the images' custom properties and the font, and follows the player's cosmetics.
   * `base` is the mode's base theme id (classic when unknown). Resolves when the font can be drawn.
   */
  start({ base = 'classic' } = {}) {
    baseId = THEMES[base] ? base : 'classic';
    update();
    started ??= (async () => {
      install();
      try {
        const face = new FontFace(FONT, `url("${FONT_URL}") format("woff2")`);
        document.fonts.add(face);
        await face.load();
      } catch {
        // The fallback fonts in --bb-font are used.
      }
    })();
    return started;
  },
  /** The current theme: the base theme with the player's loadout laid over it. */
  get theme() { return theme; },
  get loadout() { return { ...loadout }; },
  /** Calls `listener(theme)` whenever the theme changes. Returns a function that stops it. */
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Switches the base theme (an event theme, say); the loadout stays. */
  setBase(id) {
    baseId = THEMES[id] ? id : 'classic';
    update();
  },
  /** Which pack the host supplied ('default' for the kit's stand-ins). */
  get pack() { return { name: pack.name, version: pack.version }; },
  image,
  icon,
  imageInfo,
  /** Every image name the pack has. */
  names: () => Object.keys(pack.images),
  /** Paints a tile in the current theme's style, or `style`. */
  paintTile(g, x, y, px, color, style = theme.tileStyle) { paintTile(g, x, y, px, color, style); },
  /** Paints a board in the current theme's board colors; see paintBoard for the options. */
  paintBoard(g, cellPx, options = {}) { return paintBoard(g, cellPx, { paint: theme.board.paint ?? CLASSIC_BOARD, ...options }); },
  shade,
  font: FONT,
};
