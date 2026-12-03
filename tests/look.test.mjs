// The look: packs are checked data, a host's pack replaces the stand-ins name by name, and cosmetics lay over the
// base theme. Run with `node --test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, copyFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildPack, IMAGE_NAMES } from '../devkit/pack.js';
import { communityRoot } from '../devkit/build.js';
import { cleanLoadout, composeTheme } from '../look/src/cosmetics.js';
import { cleanPack, mergePacks } from '../look/src/pack-data.js';

const defaultDir = path.join(communityRoot, 'look', 'default');

test('the stand-in pack has every image name, at the names\' sizes', () => {
  const { pack, text } = buildPack(defaultDir);
  assert.deepEqual(Object.keys(pack.images).sort(), Object.keys(IMAGE_NAMES).sort());
  for (const [name, info] of Object.entries(pack.images)) {
    assert.equal(info.w, IMAGE_NAMES[name].w, name);
    assert.equal(info.h, IMAGE_NAMES[name].h, name);
    assert.deepEqual(info.slice, IMAGE_NAMES[name].slice, name);
  }
  assert.ok(pack.themes.classic && pack.themes.winter);
  assert.doesNotMatch(text, /</);
});

test('a pack is refused with every problem named', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'brawl-pack-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await copyFile(path.join(defaultDir, 'icon.close.svg'), path.join(dir, 'close.svg'));
  await writeFile(path.join(dir, 'pack.json'), JSON.stringify({
    format: 1, name: 'try', version: '1.0.0',
    images: { 'icon.close': 'close.svg', 'icon.nope': 'close.svg', 'icon.star': '../outside.svg' },
    themes: { classic: { background: ['#fff', 'red'], palette: ['#123456'] } },
    cosmetics: { hat: {}, block: { block_x: { style: 'shiny', palette: ['#123456'] } } },
  }));
  assert.throws(() => buildPack(dir), (error) => {
    for (const part of ['icon.nope is not an image name', 'icon.star', 'background must be two colors', 'cosmetics.hat', 'block_x']) {
      assert.ok(error.message.includes(part), `${part} in:\n${error.message}`);
    }
    return true;
  });
});

test('a host pack replaces images and themes by name, and a cosmetics slot as a whole', () => {
  const base = buildPack(defaultDir).pack;
  const over = cleanPack({
    format: 1, name: 'game', version: '2.0.0',
    images: { 'icon.close': { src: 'data:image/png;base64,AAAA', w: 10, h: 10 }, 'icon.bad': { src: 'javascript:alert(1)' } },
    cosmetics: { board: { board_gold: { rim: '#000000', bed: '#111111', light: '#222222', dark: '#333333' } } },
  }, IMAGE_NAMES).pack;
  const merged = mergePacks(base, over);
  assert.equal(merged.name, 'game');
  assert.equal(merged.images['icon.close'].src, 'data:image/png;base64,AAAA');
  assert.deepEqual(merged.images['icon.close'].slice, undefined);
  assert.equal(merged.images['icon.star'].src, base.images['icon.star'].src);
  assert.equal(merged.images['icon.bad'], undefined);
  assert.deepEqual(Object.keys(merged.cosmetics.board), ['board_gold']);
  assert.deepEqual(merged.cosmetics.block, base.cosmetics.block);
  assert.ok(merged.themes.classic);
});

test('cosmetics lay over the base theme and unknown ids fall back', () => {
  const { pack } = buildPack(defaultDir);
  const loadout = cleanLoadout({ board: 'board_wood', block: 'nope', effect: 'fx_stars', hat: 'x' }, pack.cosmetics);
  assert.deepEqual(loadout, { board: 'board_wood', effect: 'fx_stars' });
  const theme = composeTheme(pack.themes.winter, loadout, pack.cosmetics);
  assert.equal(theme.board.paint.rim, '#4a2c17');
  assert.equal(theme.fx.particle, 'star');
  assert.equal(theme.fx.shards, false);
  assert.deepEqual(theme.fx.ambient, { kind: 'winter' });
  assert.deepEqual(theme.palette, pack.themes.winter.palette);
  assert.equal(pack.themes.winter.fx.particle, 'flake');
});

test('every stand-in is an SVG with no repeated attribute (an image that fails to decode shows nothing)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  for (const file of readdirSync(defaultDir).filter((f) => f.endsWith('.svg'))) {
    const text = readFileSync(path.join(defaultDir, file), 'utf8');
    assert.match(text, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, file);
    for (const tag of text.match(/<[a-zA-Z][^>]*>/g)) {
      const names = [...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map((m) => m[1]);
      assert.equal(new Set(names).size, names.length, `${file}: ${tag}`);
    }
  }
});
