// Vendors: the build points vendor imports at stubs and names the vendors in a meta tag; the shell puts the vendor
// scripts and the look pack into the frame ahead of the mode. Run with `node --test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { build } from 'esbuild';
import { readVendorIndex, vendorStubPlugin, vendorsDir, vendorsOf, withRequires } from '../devkit/vendors.js';
import { modeDocument, vendorsOf as shellVendorsOf } from '../shell/shell.js';

const index = readVendorIndex();
const idOf = (specifier) => Object.keys(index).find((id) => index[id].specifier === specifier);

test('every vendor file matches its hash and can be put into a page inline', () => {
  assert.ok(Object.keys(index).length >= 3);
  for (const [id, entry] of Object.entries(index)) {
    const text = readFileSync(path.join(vendorsDir, entry.file), 'utf8');
    assert.equal(createHash('sha256').update(text, 'utf8').digest('hex'), entry.sha256, id);
    assert.doesNotMatch(text, /<\/script/i, id);
    assert.ok(text.includes(`__bbVendors[${JSON.stringify(id)}]`) || text.includes(`[${JSON.stringify(id)}]=`), `${id} sets its global`);
  }
});

test('a vendor import becomes a read of the vendor global, with named imports intact', async () => {
  const used = new Set();
  const result = await build({
    stdin: { contents: "import { Sprite, Text } from '@blockbrawl/mode-sdk/pixi'; globalThis.out = [new Sprite().kind, Text];", loader: 'js' },
    bundle: true, write: false, format: 'iife', plugins: [vendorStubPlugin(used)], logLevel: 'silent',
  });
  const pixi = idOf('@blockbrawl/mode-sdk/pixi');
  assert.deepEqual([...used], [pixi]);
  const context = { __bbVendors: { [pixi]: { Sprite: class { kind = 'sprite'; }, Text: 'text' } } };
  context.globalThis = context;
  vm.runInNewContext(result.outputFiles[0].text, context);
  assert.equal(JSON.stringify(context.out), '["sprite","text"]');
});

test('a missing vendor fails with a clear message', async () => {
  const result = await build({
    stdin: { contents: "import { Sprite } from '@blockbrawl/mode-sdk/pixi'; globalThis.out = Sprite;", loader: 'js' },
    bundle: true, write: false, format: 'iife', plugins: [vendorStubPlugin()], logLevel: 'silent',
  });
  const context = {};
  context.globalThis = context;
  assert.throws(() => vm.runInNewContext(result.outputFiles[0].text, context), /did not supply pixi@/);
});

test('look-pixi brings pixi and look ahead of it', () => {
  const ordered = withRequires([idOf('@blockbrawl/mode-sdk/look-pixi')]);
  assert.deepEqual(ordered.map((id) => id.split('@')[0]), ['pixi', 'look', 'look-pixi']);
  assert.throws(() => withRequires(['nope@1.0.0']), /Unknown vendor/);
});

test('the kit and the shell read the meta the same way, and ignore anything that is not an id', () => {
  const html = '<!doctype html><meta name="bb-vendors" content="pixi@8.23.0 look@1.0.0 ../evil">';
  assert.deepEqual(shellVendorsOf(html), ['pixi@8.23.0', 'look@1.0.0']);
  assert.deepEqual(vendorsOf('<!doctype html><p>no vendors</p>'), []);
});

test('the frame document puts the policy first, then the pack, then the vendors, then the mode', () => {
  const doc = modeDocument('<!DOCTYPE html><meta name="bb-vendors" content="a@1.0.0"><p>mode</p>', {
    vendors: ['var a = "</script>";', 'var b = 2;'],
    pack: '{"name":"<b>x</b>"}',
  });
  assert.ok(doc.startsWith('<!doctype html><meta http-equiv="Content-Security-Policy"'));
  const csp = doc.indexOf('Content-Security-Policy');
  const pack = doc.indexOf('id="bb-look-pack"');
  const a = doc.indexOf('var a');
  const b = doc.indexOf('var b');
  const mode = doc.indexOf('<p>mode</p>');
  assert.ok(csp < pack && pack < a && a < b && b < mode, doc);
  assert.doesNotMatch(doc.slice(pack, mode), /<\/script>"|<b>/);
  assert.equal(doc.match(/<!doctype/gi).length, 1);
});
