// The local runner's match host (shell/runner-host.js) with the kit's prelude and a mode's server script: the code
// the game runs on a device with no connection (docs/local-play.md). shell/runner.js only relays these messages
// through its sandboxed frame. Run with `node --test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { bundleServer, loadMode } from '../devkit/build.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

/** Loads the worker's source into a fresh context and starts it as the runner does, with the given scope. */
async function boot(modeId) {
  const serverScript = await bundleServer(await loadMode(modeId));
  const out = [];
  const scope = { onmessage: null, postMessage: (data) => out.push(data) };
  // The round's end timer must not keep the test process alive.
  const later = (fn, ms) => { const timer = setTimeout(fn, ms); timer.unref(); return timer; };
  const context = vm.createContext({ setTimeout: later, clearTimeout, performance, scope, console });
  context.globalThis = context;
  vm.runInContext(`${read('shell/runner-host.js')}\n;\n${read('runtime/prelude.js')}\n;\n${serverScript}\n;BBLocalHost.listen(scope);`, context);
  const send = (data) => scope.onmessage({ data });
  send({ type: 'start', you: 'p1', players: [{ id: 'p1', name: 'P', isBot: false }], seed: 7, info: { modeId, version: '1.0.0' } });
  // Plain copies: the context's objects come from another realm.
  const plain = () => JSON.parse(JSON.stringify(out));
  return { out: plain, send, messages: () => plain().filter((d) => d.type === 'message').map((d) => d.message) };
}

test('the runner plays a solo mode: sync, a hit, a miss, all decided by the mode', async () => {
  const run = await boot('tap-rush');
  assert.deepEqual(run.out()[0], { type: 'open' });

  run.send({ type: 'send', message: { kind: 'sync' } });
  const sync = run.messages().find((m) => m.kind === 'sync');
  assert.equal(sync.info.you, 'p1');
  const { lit, score } = sync.steps[0];
  assert.equal(score, 0);

  run.send({ type: 'send', message: { kind: 'action', actionId: 'a1', action: { t: 'tap', i: lit } } });
  run.send({ type: 'send', message: { kind: 'action', actionId: 'a2', action: { t: 'tap', i: lit } } });
  run.send({ type: 'send', message: { kind: 'action', actionId: 'a3', action: { t: 'jump' } } });

  const steps = run.messages().filter((m) => m.kind === 'steps').flatMap((m) => m.steps);
  const hit = steps.find((s) => s.t === 'hit');
  assert.deepEqual([hit.i, hit.score], [lit, 1]);
  assert.notEqual(hit.lit, lit, 'a new block is lit');
  // The second tap on the old block is now a miss.
  assert.deepEqual(steps.find((s) => s.t === 'miss'), { t: 'miss', i: lit, score: 0 });
  assert.deepEqual(run.messages().find((m) => m.kind === 'rejected'), { kind: 'rejected', actionId: 'a3', reason: 'unknown_action' });
});

test('the runner frame allows no network, and starts the mode only inside it', () => {
  const runner = read('shell/runner.js');
  assert.match(runner, /default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:/);
  assert.match(runner, /setAttribute\('sandbox', 'allow-scripts'\)/);
  assert.doesNotMatch(runner, /allow-same-origin/);
});
