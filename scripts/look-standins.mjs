// Writes look/default/<name>.svg: the stand-in for every image name in look/names.json. Stand-ins are plain shapes
// in the classic palette at the real art's size and 9-slice insets, so a mode's layout and CSS fit the game's own
// pack unchanged. The game replaces them with its art (docs/look.md). Run after adding a name:
//
//   node scripts/look-standins.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './vendor.mjs';

const { images } = JSON.parse(readFileSync(path.join(root, 'look', 'names.json'), 'utf8'));

const BUTTON = { yellow: '#f2b72e', green: '#2fae44', blue: '#2d7be0', gray: '#8a93a6', red: '#e04848' };
const ICON = {
  settings: '#5b6b8f', close: '#e04848', search: '#2d7be0', star: '#f2b72e', heart: '#e8364f', trophy: '#f2b72e',
  crown: '#f2b72e', vs: '#e04848', gold: '#f2b72e', mana: '#2db6e8', friends: '#2fae44', ranking: '#8a52d6',
  shop: '#ee7a26', mission: '#2fae44', home: '#2d7be0', globe: '#2db6e8', game: '#8a52d6', profile: '#5b6b8f',
  bomber: '#cc2c34', builder: '#2fae44', lock: '#3554d6', weld: '#ee7a26', architect: '#8a52d6', trap: '#ea6590',
};

// White symbols on a 100x100 badge.
const stroke = (width = 8) => `fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
const S = stroke();
const F = 'fill="#fff"';
const SYMBOL = {
  settings: `<circle cx="50" cy="50" r="13" ${S}/><path d="M50 22v8M50 70v8M22 50h8M70 50h8M30 30l6 6M64 64l6 6M30 70l6-6M64 36l6-6" ${S}/>`,
  close: `<path d="M32 32l36 36M68 32L32 68" ${stroke(11)}/>`,
  search: `<circle cx="44" cy="44" r="16" ${S}/><path d="M56 56l14 14" ${stroke(10)}/>`,
  star: `<path d="M50 22l8 18 19 2-14 13 4 19-17-10-17 10 4-19-14-13 19-2z" ${F}/>`,
  heart: `<path d="M50 74C30 60 24 50 24 41a13 13 0 0 1 26-3 13 13 0 0 1 26 3c0 9-6 19-26 33z" ${F}/>`,
  trophy: `<path d="M36 28h28v14a14 14 0 0 1-28 0zM50 56v10M38 72h24" ${S}/><path d="M36 32H28a8 8 0 0 0 8 12M64 32h8a8 8 0 0 1-8 12" ${stroke(5)}/>`,
  crown: `<path d="M26 66l-2-30 14 12 12-18 12 18 14-12-2 30z" ${F}/>`,
  vs: `<text x="50" y="62" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="34" ${F}>VS</text>`,
  gold: `<circle cx="50" cy="50" r="20" ${S}/><path d="M50 40v20" ${S}/>`,
  mana: `<path d="M50 24c12 16 18 25 18 33a18 18 0 0 1-36 0c0-8 6-17 18-33z" ${F}/>`,
  friends: `<circle cx="40" cy="40" r="9" ${F}/><circle cx="62" cy="42" r="8" ${F}/><path d="M24 72c2-12 9-18 16-18s14 6 16 18zM54 72c1-9 4-14 8-15 7 0 12 6 14 15z" ${F}/>`,
  ranking: `<path d="M28 72V52h12v20zM44 72V34h12v38zM60 72V44h12v28z" ${F}/>`,
  shop: `<path d="M30 40h40l-4 32H34z" ${F}/><path d="M40 40v-6a10 10 0 0 1 20 0v6" ${stroke(6)}/>`,
  mission: `<path d="M34 30h32v42H34z" ${stroke(6)}/><path d="M40 44l4 4 8-8M40 60h20" ${stroke(6)}/>`,
  home: `<path d="M24 50l26-22 26 22M32 46v26h36V46" ${S}/>`,
  globe: `<circle cx="50" cy="50" r="22" ${stroke(6)}/><path d="M28 50h44M50 28c-10 12-10 32 0 44M50 28c10 12 10 32 0 44" ${stroke(5)}/>`,
  game: `<path d="M26 44a10 10 0 0 1 10-10h28a10 10 0 0 1 10 10l4 18a8 8 0 0 1-14 6l-6-8H42l-6 8a8 8 0 0 1-14-6z" ${F}/>`,
  profile: `<circle cx="50" cy="40" r="12" ${F}/><path d="M28 74c2-14 11-22 22-22s20 8 22 22z" ${F}/>`,
  bomber: `<circle cx="46" cy="56" r="18" ${F}/><path d="M58 42l8-8M68 26l2-4" ${stroke(6)}/>`,
  builder: `<path d="M28 58h20v14H28zM52 58h20v14H52zM40 42h20v14H40z" ${F}/>`,
  lock: `<path d="M32 48h36v26H32z" ${F}/><path d="M40 48v-8a10 10 0 0 1 20 0v8" ${stroke(7)}/>`,
  weld: `<path d="M26 40h20v20H26zM54 40h20v20H54z" ${F}/><path d="M44 50h12" ${S}/>`,
  architect: `<path d="M50 26L30 72M50 26l20 46M36 58h28" ${stroke(7)}/>`,
  trap: `<path d="M28 28h44v44H28z" ${stroke(7)} stroke-dasharray="10 8"/>`,
};

function svg(w, h, body, viewBox = `0 0 ${w} ${h}`) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">${body}</svg>\n`;
}

function icon(name, { w, h }) {
  const key = name.split('.').pop();
  const body = `<circle cx="50" cy="50" r="44" fill="${ICON[key]}" stroke="#16204a" stroke-width="5"/>${SYMBOL[key]}`;
  return svg(w, h, body, '0 0 100 100');
}

// Buttons: the face fills the top part, a darker lip the bottom 12 px, as the real art does.
function button(color, { w, h, slice: [t, r, b, l] }) {
  const radius = Math.min(t, r, l) * 0.7;
  return svg(w, h, `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${radius}" fill="#20180a" opacity=".35"/>`
    + `<rect x="2" y="12" width="${w - 4}" height="${h - 14}" rx="${radius}" fill="${color}" style="filter:brightness(.7)"/>`
    + `<rect x="2" y="2" width="${w - 4}" height="${h - 14}" rx="${radius}" fill="${color}"/>`
    + `<rect x="${l * 0.5}" y="6" width="${w - l * 0.5 - r * 0.5}" height="${Math.max(4, t * 0.25)}" rx="3" fill="#fff" opacity=".35"/>`);
}

function frame({ w, h, slice }, fill, stroke, radius, extra = '') {
  const [t, r, , l] = slice ?? [12, 12, 12, 12];
  const rx = radius ?? Math.min(t, r, l) * 0.8;
  return svg(w, h, `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="3"` : ''}/>${extra}`);
}

const writers = {
  'ui.button.square': (n) => frame(n, '#26366f', '#0e1638', 12, `<rect x="6" y="6" width="${n.w - 12}" height="10" rx="5" fill="#fff" opacity=".2"/>`),
  'ui.popup': (n) => frame(n, '#1f2b5c', '#0e1638', 16, `<rect x="5" y="5" width="${n.w - 10}" height="12" rx="6" fill="#fff" opacity=".12"/>`),
  'ui.panel': (n) => frame(n, '#ffffff', null, 20),
  'ui.card': (n) => frame(n, '#e8eefc', '#3554d6', 14),
  'ui.card.focus': (n) => frame(n, 'none', '#ffd23f', 22, `<rect x="8" y="8" width="${n.w - 16}" height="${n.h - 16}" rx="18" fill="none" stroke="#fff3b0" stroke-width="2"/>`),
  'ui.card.glow': ({ w, h }) => svg(w, h, `<defs><radialGradient id="g"><stop offset=".55" stop-color="#ffd23f" stop-opacity=".9"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" rx="40" fill="url(#g)"/>`),
  'ui.pill': ({ w, h }) => svg(w, h, `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${(h - 2) / 2}" fill="#0a0f28" opacity=".6"/>`),
  'ui.bar.bg': (n) => frame(n, '#0a0f28', '#000', 14),
  'ui.bar.fill': ({ w, h }) => svg(w, h, `<rect x="0" y="2" width="${w}" height="${h - 4}" rx="14" fill="#f2b72e"/><rect x="0" y="6" width="${w}" height="8" fill="#fff" opacity=".35"/>`),
  'ui.input': (n) => frame(n, '#ffffff', '#8a93a6', 12),
  'ui.avatar-ring': ({ w, h }) => svg(w, h, `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2 - 5}" fill="none" stroke="#f2b72e" stroke-width="8"/>`),
  'ui.divider.left': ({ w, h }) => svg(w, h, `<path d="M0 ${h / 2}H${w - 10}" stroke="#ffd23f" stroke-width="3"/><path d="M${w - 10} ${h / 2 - 6}l6 6-6 6-6-6z" fill="#ffd23f"/>`),
  'ui.divider.right': ({ w, h }) => svg(w, h, `<path d="M10 ${h / 2}H${w}" stroke="#ffd23f" stroke-width="3"/><path d="M10 ${h / 2 - 6}l6 6-6 6-6-6z" fill="#ffd23f"/>`),
};

for (const [name, info] of Object.entries(images)) {
  let text;
  if (name.startsWith('ui.button.') && BUTTON[name.split('.').pop()]) text = button(BUTTON[name.split('.').pop()], info);
  else if (writers[name]) text = writers[name](info);
  else if (name.startsWith('icon.') || name.startsWith('ability.')) text = icon(name, info);
  else throw new Error(`No stand-in for ${name}: add one to scripts/look-standins.mjs.`);
  writeFileSync(path.join(root, 'look', 'default', `${name}.svg`), text);
}
console.log(`look/default: ${Object.keys(images).length} stand-ins`);
