// Builds the look vendors (docs/look.md): vendors/look@<version>.js (themes, cosmetics, painters, HUD classes, the
// font and the kit's stand-in pack, look/default) and vendors/look-pixi@<version>.js (atlas, particles, the winter
// scene), which uses the pixi and look vendors. LOOK_VERSION goes up with any change to look/: a published mode pins
// the version it was built with, and the game keeps every version it has approved.
//
//   node scripts/look-standins.mjs && node scripts/vendor-look.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildPack } from '../devkit/pack.js';
import { readVendorIndex } from '../devkit/vendors.js';
import { root, writeVendor } from './vendor.mjs';

export const LOOK_VERSION = '1.0.0';

const license = readFileSync(path.join(root, 'LICENSE'), 'utf8').trim();
const header = (what) => `/*! BlockBrawl look ${LOOK_VERSION}: ${what} (scripts/vendor-look.mjs). The MyBloque font is free to use.\n${license}\n*/\n`;
const defaultPack = buildPack(path.join(root, 'look', 'default'));

await writeVendor({
  id: `look@${LOOK_VERSION}`,
  specifier: '@blockbrawl/mode-sdk/look',
  contents: "export * from './look/src/index.js';\n",
  header: header('themes, cosmetics, tiles, boards, HUD classes and the stand-in pack'),
  loader: { '.css': 'text', '.woff2': 'dataurl', '.json': 'json' },
  plugins: [{
    name: 'default-pack',
    setup(b) {
      b.onResolve({ filter: /^bb-look-default-pack$/ }, () => ({ path: 'default-pack', namespace: 'bb-look' }));
      b.onLoad({ filter: /.*/, namespace: 'bb-look' }, () => ({ contents: defaultPack.text, loader: 'json' }));
    },
  }],
});

const pixi = Object.keys(readVendorIndex()).find((id) => id.startsWith('pixi@'));
await writeVendor({
  id: `look-pixi@${LOOK_VERSION}`,
  specifier: '@blockbrawl/mode-sdk/look-pixi',
  contents: "export * from './look/src/pixi.js';\n",
  header: header('atlas, particles, tweens and the winter scene for PixiJS views'),
  requires: [pixi, `look@${LOOK_VERSION}`],
});
