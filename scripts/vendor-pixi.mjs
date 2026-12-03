// Builds vendors/pixi@<version>.js: PixiJS as a vendor script that works inside the mode frame.
//
// The mode frame's CSP has no 'unsafe-eval', so the bundle includes pixi.js/unsafe-eval, which replaces Pixi's
// generated functions with plain ones. Everything Pixi loads lazily is bundled in, so it never fetches code.
// Modes import it as '@blockbrawl/mode-sdk/pixi'; the build points that import at the vendor instead of bundling it
// (docs/vendors.md). Rebuild only with a deliberate version bump (see CHANGELOG.md), then rebuild the look vendors,
// which name it:
//
//   npm i -D --save-exact pixi.js@<version> && node scripts/vendor-pixi.mjs && node scripts/vendor-look.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { root, writeVendor } from './vendor.mjs';

const { version } = JSON.parse(readFileSync(path.join(root, 'node_modules/pixi.js/package.json'), 'utf8'));
const license = readFileSync(path.join(root, 'node_modules/pixi.js/LICENSE'), 'utf8').trim();

await writeVendor({
  id: `pixi@${version}`,
  specifier: '@blockbrawl/mode-sdk/pixi',
  contents: "import 'pixi.js/unsafe-eval';\nexport * from 'pixi.js';\n",
  header: `/*! PixiJS ${version} with pixi.js/unsafe-eval, a vendor for BlockBrawl mode clients (scripts/vendor-pixi.mjs).\n${license}\n*/\n`,
});
