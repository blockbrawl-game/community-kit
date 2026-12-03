// Locates, validates and bundles a mode package.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vendorMeta, vendorStubPlugin, withRequires } from './vendors.js';

export const communityRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const limits = JSON.parse(await readFile(path.join(communityRoot, 'runtime', 'limits.json'), 'utf8'));

/** The SDK line this kit and its runtime implement; the server checks the same rule (ModeRegistry.SupportedSdk). */
export const SUPPORTED_SDK = '0.1';

export const ID_PATTERN = /^[a-z][a-z0-9-]{2,31}$/;
const TAG_PATTERN = /^[a-z0-9][a-z0-9-]{1,19}$/;
// Every key mode.json may have; schema/mode.schema.json lists the same ones. Anything else is most likely a typo.
const MANIFEST_KEYS = ['$schema', 'id', 'name', 'version', 'sdk', 'author', 'runtime', 'tagline', 'description', 'tags',
  'players', 'actionRate', 'orientation', 'server', 'client', 'clientModel', 'fuzz'];
/** The most players a match can have. */
export const MAX_PLAYERS = 20;
/** Seats one unit of the per-second budget pays for: a match of more players gets a budget per this many. */
export const SEATS_PER_BUDGET = 8;

/** The actions per second a player of this mode may send: its `actionRate`, else the server's limit. */
export function actionRateOf(manifest) {
  return manifest.actionRate ?? limits.maxActionsPerSecond;
}

/** How many per-second budgets a match of this mode gets: one per SEATS_PER_BUDGET seats (the server admits it as as many matches). */
export function budgetsOf(manifest) {
  return Math.max(1, Math.ceil((manifest.players?.max ?? 1) / SEATS_PER_BUDGET));
}
const ORIENTATIONS = ['portrait', 'landscape', 'any'];
/** Store thumbnail files, looked for in this order (the server's ModeRegistry uses the same list and limit). */
export const THUMBNAIL_FILES = ['thumb.webp', 'thumb.png', 'thumb.jpg'];
export const MAX_THUMBNAIL_BYTES = 512 * 1024;

/** sha256 of the UTF-8 text, lowercase hex: the value a reviewer approves and the server checks. */
export function hashText(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** True when the mode is only a client document: no server script, no match. */
export function isOffline(manifest) {
  return manifest.runtime === 'offline';
}

/**
 * Accepts a path to a mode folder or a mode id, looked up in ./modes (the folder the command runs in, e.g. a game's
 * community folder with the kit installed as a package) and then in the kit's own modes and fixtures.
 */
export function resolveModeDir(nameOrPath) {
  const candidates = [
    path.resolve(nameOrPath),
    path.resolve('modes', nameOrPath),
    path.join(communityRoot, 'modes', nameOrPath),
    path.join(communityRoot, 'devkit', 'fixtures', nameOrPath),
  ];
  const found = candidates.find((dir) => existsSync(path.join(dir, 'mode.json')));
  if (!found) throw new Error(`Mode "${nameOrPath}" not found (no mode.json in ${candidates.join(', ')}).`);
  return found;
}

export async function loadMode(nameOrPath) {
  const dir = resolveModeDir(nameOrPath);
  const manifest = JSON.parse(await readFile(path.join(dir, 'mode.json'), 'utf8'));
  const problems = validateManifest(manifest, dir);
  if (problems.length > 0) {
    throw new Error(`Invalid mode.json in ${dir}:\n  - ${problems.join('\n  - ')}`);
  }
  return { dir, manifest };
}

export function validateManifest(manifest, dir) {
  const problems = [];
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) return ['mode.json must be a JSON object.'];
  for (const key of Object.keys(manifest)) {
    if (!MANIFEST_KEYS.includes(key)) problems.push(`unknown key "${key}". Allowed: ${MANIFEST_KEYS.slice(1).join(', ')}.`);
  }
  if (!ID_PATTERN.test(manifest.id ?? '')) problems.push('id must be 3-32 chars: lowercase letters, digits, dashes.');
  if (dir && path.basename(dir) !== manifest.id) problems.push(`folder name must equal id ("${manifest.id}").`);
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version ?? '')) problems.push('version must be semver, for example 1.0.0.');
  if (manifest.sdk !== undefined
    && (typeof manifest.sdk !== 'string' || (manifest.sdk !== SUPPORTED_SDK && !manifest.sdk.startsWith(`${SUPPORTED_SDK}.`)))) {
    problems.push(`sdk ${manifest.sdk} is not supported; this kit and the server run SDK ${SUPPORTED_SDK}.`);
  }
  if (typeof manifest.name !== 'string' || manifest.name.length === 0) problems.push('name is required.');
  const { min, max } = manifest.players ?? {};
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > MAX_PLAYERS) {
    problems.push(`players must be { min, max } with 1 <= min <= max <= ${MAX_PLAYERS}.`);
  }
  if (manifest.actionRate !== undefined
    && (!Number.isInteger(manifest.actionRate) || manifest.actionRate < 1 || manifest.actionRate > limits.maxActionsPerSecond)) {
    problems.push(`actionRate must be a whole number of actions per second, 1 to ${limits.maxActionsPerSecond}.`);
  }
  const runtime = manifest.runtime ?? 'online';
  if (runtime !== 'online' && runtime !== 'offline') problems.push('runtime must be "online" or "offline".');
  const offline = runtime === 'offline';
  if (manifest.tags !== undefined) {
    if (!Array.isArray(manifest.tags) || manifest.tags.length > 8 || manifest.tags.some((tag) => !TAG_PATTERN.test(tag ?? ''))) {
      problems.push('tags must be at most 8 strings of 2-20 chars: lowercase letters, digits, dashes.');
    }
  }
  if (typeof manifest.tagline === 'string' && manifest.tagline.length > 80) problems.push('tagline must be at most 80 characters.');
  if (typeof manifest.description === 'string' && manifest.description.length > 2000) problems.push('description must be at most 2000 characters.');
  if (manifest.orientation !== undefined && !ORIENTATIONS.includes(manifest.orientation)) {
    problems.push(`orientation must be one of ${ORIENTATIONS.join(', ')}.`);
  }
  for (const key of ['server', 'clientModel', 'fuzz']) {
    if (offline && manifest[key] !== undefined) problems.push(`an offline mode has no server; remove "${key}" or set runtime to "online".`);
  }
  if (dir) {
    for (const file of THUMBNAIL_FILES) {
      const full = path.join(dir, file);
      if (existsSync(full) && statSync(full).size > MAX_THUMBNAIL_BYTES) {
        problems.push(`${file} is ${statSync(full).size} bytes; the store ignores thumbnails over ${MAX_THUMBNAIL_BYTES} bytes.`);
      }
    }
  }
  for (const key of offline ? ['client'] : ['server', 'client', 'clientModel']) {
    if (typeof manifest[key] !== 'string') problems.push(`${key} is required.`);
    else if (dir && !existsSync(path.join(dir, manifest[key]))) problems.push(`${key} file "${manifest[key]}" does not exist.`);
  }
  if (manifest.fuzz && dir && !existsSync(path.join(dir, manifest.fuzz))) problems.push(`fuzz file "${manifest.fuzz}" does not exist.`);
  return problems;
}

/**
 * Runs a build on copies laid out as `<root>/sdk` and `<root>/modes/<id>`. esbuild writes each source file's path
 * into the bundle, relative to its working directory; building in this fixed layout makes the bundle, and so the
 * hash a reviewer approves, the same wherever the kit is installed (in a repository or in node_modules) and
 * wherever the mode lives.
 */
async function inBuildRoot(mode, run) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'brawl-mode-build-'));
  try {
    const dir = path.join(root, 'modes', mode.manifest.id || path.basename(mode.dir));
    await cp(mode.dir, dir, { recursive: true, filter: (src) => !['dist', 'node_modules'].includes(path.basename(src)) });
    await cp(path.join(communityRoot, 'sdk'), path.join(root, 'sdk'), { recursive: true });
    return await run({ ...mode, dir }, root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** Bundles server.js and everything it imports into one script that defines `globalThis.__bbMode`. */
export function bundleServer(mode) {
  return inBuildRoot(mode, (m, root) => bundleServerIn(m, root));
}

async function bundleServerIn(mode, root) {
  const result = await build({
    entryPoints: [path.join(mode.dir, mode.manifest.server)],
    absWorkingDir: root,
    bundle: true,
    write: false,
    format: 'iife',
    globalName: '__bbMode',
    platform: 'neutral',
    target: 'es2022',
    alias: { '@blockbrawl/mode-sdk': path.join(root, 'sdk') },
    logLevel: 'silent',
  });
  return result.outputFiles[0].text;
}

const ASSET_LOADERS = {
  '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.gif': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl',
  '.mp3': 'dataurl', '.ogg': 'dataurl', '.wav': 'dataurl', '.woff2': 'dataurl', '.css': 'text',
};

function attribute(tag, name) {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return match ? match[1] ?? match[2] ?? match[3] : null;
}

function localFile(clientDir, modeDir, reference) {
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(reference)) {
    throw new Error(`Client references external resource "${reference}". Everything must be part of the mode package.`);
  }
  const file = path.resolve(clientDir, reference);
  if (!file.startsWith(modeDir + path.sep)) throw new Error(`Client references "${reference}" outside the mode folder.`);
  return file;
}

/**
 * Builds the mode client into one HTML document: module scripts are bundled and inlined, stylesheets are inlined,
 * and imported assets become data URIs. The mode frame has no network access at all, so this document is everything
 * the client will ever have, except its vendors: the kit's libraries it imports (PixiJS, the look) are not bundled.
 * The document names them in a `bb-vendors` meta tag, and the host puts them into the frame (devkit/vendors.js).
 */
export function bundleClient(mode) {
  return inBuildRoot(mode, (m, root) => bundleClientIn(m, root));
}

async function bundleClientIn(mode, root) {
  const htmlPath = path.join(mode.dir, mode.manifest.client);
  const clientDir = path.dirname(htmlPath);
  let html = await readFile(htmlPath, 'utf8');

  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if ((attribute(tag, 'rel') ?? '').toLowerCase() !== 'stylesheet') continue;
    const css = await readFile(localFile(clientDir, mode.dir, attribute(tag, 'href') ?? ''), 'utf8');
    html = html.replace(tag, () => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`);
  }

  const used = new Set();
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [whole, attrs, body] of scripts) {
    const src = attribute(attrs, 'src');
    const isModule = (attribute(attrs, 'type') ?? '').toLowerCase() === 'module';
    let code;
    if (isModule) {
      const result = await build({
        ...(src
          ? { entryPoints: [localFile(clientDir, mode.dir, src)] }
          : { stdin: { contents: body, resolveDir: clientDir, sourcefile: 'index.html', loader: 'js' } }),
        absWorkingDir: root,
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'browser',
        target: 'es2022',
        alias: { '@blockbrawl/mode-sdk': path.join(root, 'sdk') },
        loader: ASSET_LOADERS,
        plugins: [vendorStubPlugin(used)],
        logLevel: 'silent',
      });
      code = result.outputFiles[0].text;
    } else if (src) {
      code = await readFile(localFile(clientDir, mode.dir, src), 'utf8');
    } else {
      continue;
    }
    const open = isModule ? '<script type="module">' : '<script>';
    html = html.replace(whole, () => `${open}\n${code.replace(/<\/script/gi, '<\\/script')}</script>`);
  }
  if (used.size === 0) return html;
  // The meta goes right after the doctype, where the host looks for it.
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? '';
  return doctype + vendorMeta(withRequires([...used].sort())) + html.slice(doctype.length);
}
