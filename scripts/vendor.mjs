// Writes one vendor file: a library bundled into a classic script that sets globalThis.__bbVendors[<id>], plus its
// entry in vendors/vendors.json (the file, its sha256, the import specifier it answers and the vendors it needs
// first). The match page puts vendor scripts into the mode frame ahead of the mode's own code (docs/vendors.md).
//
// Vendor files are checked in and hashed like modes: rebuild one only with a deliberate version bump.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vendorStubPlugin } from '../devkit/vendors.js';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexFile = path.join(root, 'vendors', 'vendors.json');

/**
 * @param {object} options
 * @param {string} options.id `<name>@<version>`
 * @param {string} options.specifier the import path modes use, e.g. '@blockbrawl/mode-sdk/pixi'
 * @param {string} options.contents the entry module's source
 * @param {string} options.header a comment put first (licence)
 * @param {string[]} [options.requires] vendors this one imports through their stubs
 * @param {object} [options.loader] esbuild loaders for the entry's imports
 * @param {object[]} [options.plugins] more esbuild plugins
 */
export async function writeVendor({ id, specifier, contents, header, requires = [], loader, plugins = [] }) {
  const result = await build({
    stdin: { contents, resolveDir: root, sourcefile: `${id}-entry.js` },
    absWorkingDir: root,
    bundle: true,
    write: false,
    format: 'iife',
    globalName: `__bbVendors[${JSON.stringify(id)}]`,
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    loader,
    plugins: [vendorStubPlugin(), ...plugins],
    logLevel: 'warning',
  });
  // LF only, so the file and its hash are the same whatever line endings a checkout gave the licence it quotes.
  const code = `${header}${result.outputFiles[0].text}`.replace(/\r\n/g, '\n');
  if (/<\/script/i.test(code)) throw new Error(`${id} contains "</script": it could not be put into the frame inline.`);
  const file = `${id}.js`;
  writeFileSync(path.join(root, 'vendors', file), code);
  const sha256 = createHash('sha256').update(code, 'utf8').digest('hex');

  let index = {};
  try { index = JSON.parse(readFileSync(indexFile, 'utf8')); } catch { /* the first vendor */ }
  for (const [key, entry] of Object.entries(index)) if (entry.specifier === specifier && key !== id) delete index[key];
  index[id] = { specifier, file, sha256, requires };
  const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(indexFile, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`vendors/${file}: ${(code.length / 1024) | 0} KB, sha256 ${sha256}`);
}
