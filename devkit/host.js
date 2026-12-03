// What a host supplies to a mode frame besides the document: the scripts of the vendors it names and, for a mode that
// uses the look, a look pack. The dev servers use it; the game's match page does the same with its own approved copies.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { buildPack } from './pack.js';
import { readVendor, readVendorIndex, vendorsOf } from './vendors.js';

/** The pack's JSON text from `--pack`: a pack folder (built here) or a built .pack.json file. */
export function loadPackOption(option) {
  if (!option) return null;
  const full = path.resolve(option);
  if (!existsSync(full)) throw new Error(`--pack ${option}: no such file or folder.`);
  return statSync(full).isDirectory() ? buildPack(full).text : readFileSync(full, 'utf8');
}

/** { ids, vendors: their scripts in order, pack: JSON text or null } for a built document. */
export function hostSupplies(html, packText = null) {
  const index = readVendorIndex();
  const ids = vendorsOf(html);
  return {
    ids,
    vendors: ids.map((id) => readVendor(id, index)),
    pack: ids.some((id) => id.startsWith('look@')) ? packText : null,
  };
}
