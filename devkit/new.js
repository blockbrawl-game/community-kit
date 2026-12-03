// `brawl-modes new <id>`: creates modes/<id> as a copy of one of the kit's reference modes, which pass `check`, and
// the files an editor or an AI assistant needs next to it (AGENTS.md, CLAUDE.md, jsconfig.json) when they are missing.
// The templates are the references themselves, so what a mode starts from is the code the docs explain.
import { existsSync } from 'node:fs';
import { cp, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ID_PATTERN, communityRoot } from './build.js';

/** Each template is a reference mode in modes/: turn-based, real time with prediction, and solo. */
export const TEMPLATE_MODES = { turn: 'duel-lite', realtime: 'stack-race', solo: 'tap-rush' };
export const TEMPLATES = Object.keys(TEMPLATE_MODES);
/** Old template names: offline modes are now solo modes, which also play with no connection (docs/local-play.md). */
const TEMPLATE_ALIASES = { offline: 'solo' };

const templatesDir = path.join(communityRoot, 'templates');
const modesDir = path.join(communityRoot, 'modes');
const TEXT_FILE = /\.(js|mjs|json|html|css|md)$/;

/** "coin-chase" -> "Coin Chase". */
function titleCase(id) {
  return id.split('-').filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

/** A relative path with forward slashes, as JSON files and import maps expect on every OS. */
function relative(from, to) {
  const rel = path.relative(from, to).split(path.sep).join('/');
  return rel === '' ? '.' : rel;
}

/** Renames the copy: the reference's display name becomes the new one in every text file. */
async function rename(dir, from, to) {
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !TEXT_FILE.test(entry.name)) continue;
    const file = path.join(entry.parentPath ?? entry.path, entry.name);
    const text = await readFile(file, 'utf8');
    const renamed = text.split(from).join(to);
    if (renamed !== text) await writeFile(file, renamed);
  }
}

function readme(name, reference, template) {
  return [
    `# ${name}`,
    '',
    `Started from \`${reference}\`, the kit's ${template} reference mode: its README (in the kit's modes/${reference}) says`,
    'what each part teaches. Replace this with what your mode is, and give mode.json a tagline and a description for the',
    'store.',
    '',
  ].join('\n');
}

/**
 * Creates the mode. Returns the list of files written (relative to `cwd`); throws with a message a person or an
 * agent can act on when the id, template or target folder is wrong.
 */
export async function createMode({ id, template = 'turn', name, cwd = process.cwd() }) {
  template = TEMPLATE_ALIASES[template] ?? template;
  if (!ID_PATTERN.test(id ?? '')) {
    throw new Error(`"${id}" is not a valid mode id: use 3-32 chars, lowercase letters, digits and dashes, starting with a letter (for example coin-chase).`);
  }
  if (!TEMPLATES.includes(template)) throw new Error(`Unknown template "${template}". Choose one of: ${TEMPLATES.join(', ')}.`);
  const root = path.resolve(cwd);
  const modeDir = path.join(root, 'modes', id);
  if (existsSync(modeDir)) throw new Error(`${relative(root, modeDir)} already exists. Pick another id, or delete the folder first.`);

  const written = [];
  const reference = TEMPLATE_MODES[template];
  const referenceDir = path.join(modesDir, reference);
  await cp(referenceDir, modeDir, { recursive: true, filter: (src) => !['dist', 'node_modules'].includes(path.basename(src)) });
  const source = JSON.parse(await readFile(path.join(referenceDir, 'mode.json'), 'utf8'));
  const displayName = name || titleCase(id);
  await rename(modeDir, source.name, displayName);
  // The store listing describes the reference; the new mode gets its own.
  const { tagline, description, tags, ...rest } = source;
  const manifest = {
    ...rest,
    $schema: relative(modeDir, path.join(communityRoot, 'schema', 'mode.schema.json')),
    id,
    name: displayName,
    version: '1.0.0',
    author: '',
  };
  await writeFile(path.join(modeDir, 'mode.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeFile(path.join(modeDir, 'README.md'), readme(displayName, reference, template));
  written.push(`modes/${id}/`);

  // The kit's own repository has its own AGENTS.md, CLAUDE.md and jsconfig.json at the root.
  if (root !== communityRoot) {
    const workspace = path.join(templatesDir, 'workspace');
    const files = { 'AGENTS.md': 'AGENTS.md', 'CLAUDE.md': 'CLAUDE.md', 'jsconfig.json': 'jsconfig.json', '.gitignore': 'gitignore' };
    for (const [target, sourceFile] of Object.entries(files)) {
      if (existsSync(path.join(root, target))) continue;
      const text = await readFile(path.join(workspace, sourceFile), 'utf8');
      const kit = relative(root, communityRoot);
      await writeFile(path.join(root, target), text.replace(/__KIT__/g, kit.startsWith('.') ? kit : `./${kit}`));
      written.push(target);
    }
    const packageFile = path.join(root, 'package.json');
    if (!existsSync(packageFile)) {
      const pkg = {
        name: path.basename(root).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-modes',
        private: true,
        type: 'module',
        scripts: { dev: 'brawl-modes dev', check: 'brawl-modes check', test: 'brawl-modes test', bench: 'brawl-modes bench' },
      };
      await writeFile(packageFile, `${JSON.stringify(pkg, null, 2)}\n`);
      written.push('package.json');
    }
  }
  return written;
}

/** Prints what the type of the workspace's package.json means for the mode, if it is not ESM. */
export async function packageWarning(cwd = process.cwd()) {
  const file = path.join(path.resolve(cwd), 'package.json');
  if (!existsSync(file) || path.resolve(cwd) === communityRoot) return null;
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  return pkg.type === 'module'
    ? null
    : 'package.json has no "type": "module". Mode files are ES modules; add it so node loads them without a warning.';
}
