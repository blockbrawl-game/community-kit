// `brawl-modes pack <dir>`: builds a look pack (docs/look.md) from <dir>/pack.json and the images it names into one
// JSON document, the form a host puts into a mode frame: images as data URIs, checked like the look library checks
// them at runtime. Prints its sha256, the value the game approves.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { communityRoot, hashText } from './build.js';
import { cleanPack, PACK_FORMAT } from '../look/src/pack-data.js';

export const IMAGE_NAMES = JSON.parse(readFileSync(path.join(communityRoot, 'look', 'names.json'), 'utf8')).images;

const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

/** Width and height of a PNG (its IHDR) or an SVG (its width and height attributes); null otherwise. */
function imageSize(file, data) {
  if (file.endsWith('.png') && data.length > 24 && data.readUInt32BE(12) === 0x49484452) {
    return { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  }
  if (file.endsWith('.svg')) {
    const tag = /<svg\b[^>]*>/i.exec(data.toString('utf8'))?.[0] ?? '';
    const w = Number(/\bwidth="(\d+)"/.exec(tag)?.[1]);
    const h = Number(/\bheight="(\d+)"/.exec(tag)?.[1]);
    if (w > 0 && h > 0) return { w, h };
  }
  return null;
}

/** `"images": "*"`: every image name that has a <name>.png, .webp or .svg in the folder. */
function allImages(dir) {
  const files = new Set(readdirSync(dir));
  const images = {};
  for (const name of Object.keys(IMAGE_NAMES)) {
    const file = ['.png', '.webp', '.svg'].map((ext) => name + ext).find((f) => files.has(f));
    if (file) images[name] = file;
  }
  return images;
}

/**
 * Builds the pack in `dir`. Returns { pack, text, sha256 }; throws with every problem when it does not pass.
 * `text` is the JSON with `<` escaped, safe inside a <script type="application/json"> element.
 */
export function buildPack(dir) {
  const manifestPath = path.join(dir, 'pack.json');
  if (!existsSync(manifestPath)) throw new Error(`No pack.json in ${dir}.`);
  const source = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const problems = [];
  const images = {};
  const listed = source.images === '*' ? allImages(dir) : (source.images ?? {});
  for (const [name, entry] of Object.entries(listed)) {
    const spec = typeof entry === 'string' ? { file: entry } : entry ?? {};
    const file = path.resolve(dir, spec.file ?? '');
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!file.startsWith(path.resolve(dir) + path.sep) || !existsSync(file)) { problems.push(`images.${name}: "${spec.file}" is not a file in the pack folder.`); continue; }
    if (!type) { problems.push(`images.${name}: only PNG, WebP and SVG images.`); continue; }
    const data = readFileSync(file);
    const size = imageSize(file, data);
    const known = IMAGE_NAMES[name];
    const w = spec.w ?? size?.w;
    const h = spec.h ?? size?.h;
    if (!w || !h) problems.push(`images.${name}: give w and h for ${path.basename(file)} (its size cannot be read).`);
    if (known && w && h && (w !== known.w || h !== known.h)) {
      console.warn(`  note  images.${name} is ${w}x${h}; the stand-in is ${known.w}x${known.h}. CSS written for the stand-in may not fit.`);
    }
    images[name] = { src: `data:${type};base64,${data.toString('base64')}`, w, h, ...(spec.slice && { slice: spec.slice }) };
  }
  const raw = { format: source.format ?? PACK_FORMAT, name: source.name, version: source.version, images, themes: source.themes ?? {}, cosmetics: source.cosmetics ?? {} };
  const { pack, problems: dataProblems } = cleanPack(raw, IMAGE_NAMES);
  problems.push(...dataProblems);
  if (problems.length) throw new Error(`Pack ${dir} does not pass:\n  - ${problems.join('\n  - ')}`);
  const text = JSON.stringify({ format: PACK_FORMAT, ...pack }).replace(/</g, '\\u003c');
  return { pack, text, sha256: hashText(text), id: `${pack.name}@${pack.version}` };
}
