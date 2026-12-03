// A look pack is data only: images (as data URIs) by name, base themes by id, and the cosmetics catalog. The host
// chooses it, so the look library takes nothing from it that it does not check here: known image names and types,
// colors, numbers in range. `brawl-modes pack` runs the same checks and reports every problem (docs/look.md).

export const PACK_FORMAT = 1;
export const MAX_IMAGE_BYTES = 256 * 1024;

const COLOR = /^#[0-9a-fA-F]{6}$|^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/;
const IMAGE = /^data:image\/(png|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
const ID = /^[a-z][a-z0-9_-]{1,39}$/;
const GLYPH = /^[a-z][A-Za-z]{1,23}$/;
const STYLES = ['bevel', 'glow', 'gem', 'flat'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const color = (v) => typeof v === 'string' && COLOR.test(v);
const colors = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(color);

function cleanHud(raw, at, problems) {
  if (raw === undefined) return undefined;
  const out = {};
  for (const key of ['text', 'dim', 'accent', 'card']) {
    if (raw?.[key] === undefined) continue;
    if (color(raw[key])) out[key] = raw[key];
    else problems.push(`${at}.${key} must be a color (#rrggbb or rgb()/rgba()).`);
  }
  return out;
}

function cleanBoardPaint(raw, at, problems) {
  if (!isObject(raw) || !['rim', 'bed', 'light', 'dark'].every((k) => color(raw[k]))) {
    problems.push(`${at} must have the colors rim, bed, light and dark.`);
    return null;
  }
  return { rim: raw.rim, bed: raw.bed, light: raw.light, dark: raw.dark };
}

function cleanFx(raw, at, problems) {
  const out = {};
  if (!isObject(raw)) { problems.push(`${at} must be an object.`); return out; }
  if (raw.particle !== undefined) { if (typeof raw.particle === 'string' && GLYPH.test(raw.particle)) out.particle = raw.particle; else problems.push(`${at}.particle must be a glyph name.`); }
  if (raw.burst !== undefined) { if (int(raw.burst, 0, 64)) out.burst = raw.burst; else problems.push(`${at}.burst must be 0 to 64.`); }
  if (raw.shake !== undefined) { if (num(raw.shake, 0, 30)) out.shake = raw.shake; else problems.push(`${at}.shake must be 0 to 30.`); }
  for (const key of ['shards', 'ring', 'rise', 'confetti']) {
    if (raw[key] === undefined) continue;
    if (typeof raw[key] === 'boolean') out[key] = raw[key]; else problems.push(`${at}.${key} must be true or false.`);
  }
  if (raw.ambient !== undefined) {
    if (raw.ambient === null) out.ambient = null;
    else if (isObject(raw.ambient) && typeof raw.ambient.kind === 'string' && ID.test(raw.ambient.kind)
      && (raw.ambient.count === undefined || int(raw.ambient.count, 0, 400)) && (raw.ambient.fps === undefined || int(raw.ambient.fps, 1, 60))) {
      out.ambient = { kind: raw.ambient.kind, ...(raw.ambient.count !== undefined && { count: raw.ambient.count }), ...(raw.ambient.fps !== undefined && { fps: raw.ambient.fps }) };
    } else problems.push(`${at}.ambient must be null or { kind, count?, fps? }.`);
  }
  return out;
}

function cleanTheme(raw, at, problems) {
  if (!isObject(raw)) { problems.push(`${at} must be an object.`); return null; }
  const theme = {};
  theme.name = typeof raw.name === 'string' ? raw.name.slice(0, 40) : '';
  if (colors(raw.background, 2, 2)) theme.background = [...raw.background]; else problems.push(`${at}.background must be two colors.`);
  if (colors(raw.palette, 1, 16)) theme.palette = [...raw.palette]; else problems.push(`${at}.palette must be 1 to 16 colors.`);
  theme.board = { tint: 0xffffff };
  if (raw.board !== undefined) {
    if (isObject(raw.board) && (raw.board.tint === undefined || int(raw.board.tint, 0, 0xffffff))) {
      if (raw.board.tint !== undefined) theme.board.tint = raw.board.tint;
      if (raw.board.paint !== undefined) theme.board.paint = cleanBoardPaint(raw.board.paint, `${at}.board.paint`, problems) ?? undefined;
    } else problems.push(`${at}.board must be { tint?, paint? }.`);
  }
  if (raw.shadow === null || raw.shadow === undefined) theme.shadow = null;
  else if (isObject(raw.shadow) && num(raw.shadow.alpha, 0, 1) && num(raw.shadow.offset, -1, 1)) theme.shadow = { alpha: raw.shadow.alpha, offset: raw.shadow.offset };
  else problems.push(`${at}.shadow must be null or { alpha, offset }.`);
  if (raw.tileStyle !== undefined) { if (STYLES.includes(raw.tileStyle)) theme.tileStyle = raw.tileStyle; else problems.push(`${at}.tileStyle must be one of ${STYLES.join(', ')}.`); }
  theme.hud = cleanHud(raw.hud ?? {}, `${at}.hud`, problems);
  if (raw.snowCaps !== undefined) theme.snowCaps = raw.snowCaps === true;
  theme.fx = cleanFx(raw.fx ?? {}, `${at}.fx`, problems);
  return theme.background && theme.palette ? theme : null;
}

const ITEM_CLEANERS = {
  board: (raw, at, problems) => cleanBoardPaint(raw, at, problems),
  background: (raw, at, problems) => {
    if (!isObject(raw) || !colors(raw.background, 2, 2)) { problems.push(`${at}.background must be two colors.`); return null; }
    return { background: [...raw.background], hud: cleanHud(raw.hud ?? {}, `${at}.hud`, problems) };
  },
  block: (raw, at, problems) => {
    if (!isObject(raw) || !colors(raw.palette, 1, 16) || !STYLES.includes(raw.style)) {
      problems.push(`${at} must be { style: ${STYLES.join('|')}, palette: colors }.`);
      return null;
    }
    return { style: raw.style, palette: [...raw.palette] };
  },
  effect: (raw, at, problems) => {
    const fx = cleanFx(raw, at, problems);
    if (!fx.particle || fx.burst === undefined) { problems.push(`${at} must have particle and burst.`); return null; }
    return fx;
  },
};

function cleanImage(raw, at, names, problems) {
  const known = names[at.slice('images.'.length)];
  if (!isObject(raw) || typeof raw.src !== 'string' || !IMAGE.test(raw.src)) {
    problems.push(`${at} must be { src: a base64 data URI of a PNG, WebP or SVG image, ... }.`);
    return null;
  }
  if (raw.src.length * 0.75 > MAX_IMAGE_BYTES) { problems.push(`${at} is over ${MAX_IMAGE_BYTES} bytes.`); return null; }
  const w = int(raw.w, 1, 4096) ? raw.w : known.w;
  const h = int(raw.h, 1, 4096) ? raw.h : known.h;
  let slice = known.slice;
  if (raw.slice !== undefined) {
    if (Array.isArray(raw.slice) && raw.slice.length === 4 && raw.slice.every((v) => int(v, 0, 4096))) slice = [...raw.slice];
    else problems.push(`${at}.slice must be four whole numbers: top, right, bottom, left.`);
  }
  return { src: raw.src, w, h, ...(slice && { slice }) };
}

/**
 * Checks a built pack against `names` (look/names.json's images). Returns the pack with only what passed, and one
 * message per problem.
 */
export function cleanPack(raw, names) {
  const problems = [];
  const pack = { name: '', version: '', images: {}, themes: {}, cosmetics: { board: {}, background: {}, block: {}, effect: {} } };
  if (!isObject(raw)) return { pack, problems: ['a pack must be a JSON object.'] };
  if (raw.format !== PACK_FORMAT) problems.push(`format must be ${PACK_FORMAT}.`);
  if (typeof raw.name === 'string' && ID.test(raw.name)) pack.name = raw.name; else problems.push('name must be 2-40 chars: lowercase letters, digits, dashes, underscores.');
  if (typeof raw.version === 'string' && /^\d+\.\d+\.\d+$/.test(raw.version)) pack.version = raw.version; else problems.push('version must be semver, for example 1.0.0.');
  for (const [name, image] of Object.entries(isObject(raw.images) ? raw.images : {})) {
    if (!Object.prototype.hasOwnProperty.call(names, name)) { problems.push(`images.${name} is not an image name (look/names.json).`); continue; }
    const clean = cleanImage(image, `images.${name}`, names, problems);
    if (clean) pack.images[name] = clean;
  }
  for (const [id, theme] of Object.entries(isObject(raw.themes) ? raw.themes : {})) {
    if (!ID.test(id)) { problems.push(`themes.${id}: ids are lowercase letters, digits, dashes, underscores.`); continue; }
    const clean = cleanTheme(theme, `themes.${id}`, problems);
    if (clean) pack.themes[id] = clean;
  }
  const cosmetics = isObject(raw.cosmetics) ? raw.cosmetics : {};
  for (const slot of Object.keys(cosmetics)) {
    if (!ITEM_CLEANERS[slot]) { problems.push(`cosmetics.${slot} is not a slot (board, background, block, effect).`); continue; }
    for (const [id, item] of Object.entries(isObject(cosmetics[slot]) ? cosmetics[slot] : {})) {
      if (!ID.test(id)) { problems.push(`cosmetics.${slot}.${id}: ids are lowercase letters, digits, dashes, underscores.`); continue; }
      const clean = ITEM_CLEANERS[slot](item, `cosmetics.${slot}.${id}`, problems);
      if (clean) pack.cosmetics[slot][id] = clean;
    }
  }
  return { pack, problems };
}

/** `base` with `over` laid on it: images and themes by name, each cosmetics slot replaced by the host's when it has one. */
export function mergePacks(base, over) {
  if (!over) return base;
  const cosmetics = {};
  for (const slot of Object.keys(base.cosmetics)) {
    cosmetics[slot] = Object.keys(over.cosmetics[slot] ?? {}).length ? over.cosmetics[slot] : base.cosmetics[slot];
  }
  return {
    name: over.name,
    version: over.version,
    images: { ...base.images, ...over.images },
    themes: { ...base.themes, ...over.themes },
    cosmetics,
  };
}
