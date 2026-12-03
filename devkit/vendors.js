// Vendors: big libraries (PixiJS, the look) that a mode client imports but does not carry. A vendor is a classic
// script in vendors/ that sets globalThis.__bbVendors[<name>@<version>]; the build points the import at a stub that
// reads it, and names the vendors the document needs in a meta tag. The host (the dev kit, the game's match page)
// puts the vendor scripts into the mode frame ahead of the mode's code. See docs/vendors.md.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const vendorsDir = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'vendors');

/** `<name>@<version>`, as the meta tag and the server name a vendor. */
export const VENDOR_ID = /^[a-z][a-z0-9-]{1,31}@\d+\.\d+\.\d+$/;

/** The meta tag that names a document's vendors, in the order they must run. */
export const VENDOR_META = 'bb-vendors';

/** vendors/vendors.json: { [id]: { specifier, file, sha256, requires } }, one id per specifier. */
export function readVendorIndex() {
  try {
    return JSON.parse(readFileSync(path.join(vendorsDir, 'vendors.json'), 'utf8'));
  } catch {
    return {};
  }
}

/** The vendor's script, as the host puts it into the frame. */
export function readVendor(id, index = readVendorIndex()) {
  const entry = index[id];
  if (!entry) throw new Error(`Unknown vendor ${id}.`);
  return readFileSync(path.join(vendorsDir, entry.file), 'utf8');
}

/** The ids and everything they require, each after what it requires. */
export function withRequires(ids, index = readVendorIndex()) {
  const out = [];
  const visit = (id) => {
    if (out.includes(id)) return;
    const entry = index[id];
    if (!entry) throw new Error(`Unknown vendor ${id}.`);
    for (const required of entry.requires ?? []) visit(required);
    out.push(id);
  };
  for (const id of ids) visit(id);
  return out;
}

/** The vendors a built document names, in order; [] for a document that carries everything itself. */
export function vendorsOf(html) {
  const match = /<meta\s+name="bb-vendors"\s+content="([^"]*)"\s*>/i.exec(html);
  if (!match) return [];
  return match[1].split(/\s+/).filter(Boolean);
}

/** The meta tag for these vendors. */
export function vendorMeta(ids) {
  return `<meta name="${VENDOR_META}" content="${ids.join(' ')}">`;
}

/**
 * An esbuild plugin that answers each vendor's import specifier with a stub reading the vendor's global, and adds
 * the vendor's id to `used`. esbuild turns `import { Sprite } from '@blockbrawl/mode-sdk/pixi'` into a property read
 * on the stub's exports, so mode code is the same as with the library bundled in.
 */
export function vendorStubPlugin(used = new Set(), index = readVendorIndex()) {
  const bySpecifier = new Map(Object.entries(index).map(([id, entry]) => [entry.specifier, id]));
  return {
    name: 'bb-vendors',
    setup(b) {
      b.onResolve({ filter: /^@blockbrawl\/mode-sdk\// }, (args) => {
        const id = bySpecifier.get(args.path);
        if (!id) return undefined;
        used.add(id);
        return { path: id, namespace: 'bb-vendor' };
      });
      b.onLoad({ filter: /.*/, namespace: 'bb-vendor' }, (args) => ({
        contents: `var v = globalThis.__bbVendors && globalThis.__bbVendors[${JSON.stringify(args.path)}];\n`
          + `if (!v) throw new Error(${JSON.stringify(`The host did not supply ${args.path}.`)});\n`
          + 'module.exports = v;\n',
        loader: 'js',
      }));
    },
  };
}
