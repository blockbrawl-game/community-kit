// Cosmetics: a player's loadout picks one item per slot (board, background, block skin, clear effect) from the
// pack's catalog, and composeTheme lays them over the mode's base theme, so an event theme still sets the scene while
// the player keeps their own look. The loadout comes from outside the frame and is cosmetic only: an unknown id
// falls back to the base theme's own look.

export const SLOTS = ['board', 'background', 'block', 'effect'];

/** Only ids the catalog knows survive. */
export function cleanLoadout(raw, catalog) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of SLOTS) {
    const id = raw[slot];
    if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(catalog[slot] ?? {}, id)) out[slot] = id;
  }
  return out;
}

/** The base theme with the loadout's items laid over it. Returns a new object; the base is not changed. */
export function composeTheme(base, loadout, catalog) {
  const theme = { ...base, hud: { ...base.hud }, fx: { ...base.fx }, board: { ...base.board } };
  const board = catalog.board?.[loadout?.board];
  if (board) theme.board = { ...theme.board, paint: board, tint: 0xffffff };
  const bg = catalog.background?.[loadout?.background];
  if (bg) {
    theme.background = bg.background;
    theme.hud = { ...theme.hud, ...bg.hud };
  }
  const block = catalog.block?.[loadout?.block];
  if (block) {
    theme.palette = block.palette;
    theme.tileStyle = block.style;
  }
  const fx = catalog.effect?.[loadout?.effect];
  if (fx) {
    // The clear effect replaces the burst, not the scene: an event's ambient snow stays, its shards go.
    theme.fx = { ...theme.fx, particle: fx.particle, burst: fx.burst, ring: !!fx.ring, rise: !!fx.rise, confetti: !!fx.confetti, shards: false };
  }
  return theme;
}
