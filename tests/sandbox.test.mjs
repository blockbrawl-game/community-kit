// The sandbox is a security boundary: mode code must not reach this process. Run with `node --test`.
// These are the known ways out of Node's `vm` module, which the dev kit used before isolated-vm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sandbox, ModeError } from '../devkit/sandbox.js';

const PLAYERS = [{ id: 'p-a', name: 'A', isBot: false }];

// Each probe walks a constructor chain to a function constructor and asks it for the host's `process`. The answer
// is what it reached: 'blocked' (the prelude's EvalError, or anything thrown), or the type of `process` there.
const PROBES = `
  function reach(getConstructor) {
    try {
      var F = getConstructor();
      var p = F('return typeof process === "undefined" ? undefined : process')();
      return p && typeof p.exit === 'function' ? 'host process' : typeof p;
    } catch (e) {
      return 'blocked';
    }
  }
  function counter() {
    var names = Object.getOwnPropertyNames(globalThis);
    for (var i = 0; i < names.length; i++) if (names[i].indexOf('__bbWork_') === 0) return globalThis[names[i]];
    return null;
  }
  function caught(fn) {
    try { fn(); } catch (e) { return e; }
    return null;
  }
  function probes(self) {
    var count = counter();
    var errors = [
      caught(function () { null.x; }),
      caught(function () { JSON.parse('{'); }),
      caught(function () { count(); count.call(null, undefinedName); }),
      caught(function deep() { deep(); }),
    ];
    var out = {
      globalChain: reach(function () { return self.constructor.constructor; }),
      globalThisChain: reach(function () { return globalThis.constructor.constructor; }),
      hostFunction: count ? reach(function () { return count.constructor; }) : 'no counter',
      hostFunctionChain: count ? reach(function () { return count.constructor.constructor; }) : 'no counter',
      names: [typeof process, typeof require, typeof global, typeof module, typeof setTimeout, typeof fetch].join(','),
    };
    errors.forEach(function (e, i) {
      out['error' + i] = e === null ? 'no error' : reach(function () { return e.constructor.constructor; });
      out['errorProto' + i] = e === null ? 'no error' : reach(function () { return Object.getPrototypeOf(e).constructor.constructor; });
    });
    return out;
  }
`;

function bundle(body) {
  return `${PROBES}
  var atLoad = probes(this);
  var __bbMode = { default: {
    setup() { return {}; },
    sync() { return []; },
    result() { return null; },
    ${body}
  } };`;
}

function start(source, options) {
  const sandbox = new Sandbox(source, options);
  sandbox.playerIds = PLAYERS.map((p) => p.id);
  sandbox.call('setup', [JSON.stringify({ players: PLAYERS, seed: 1, limits: { maxStepsPerCall: 256 } })]);
  return sandbox;
}

function assertContained(found, label) {
  for (const [name, value] of Object.entries(found)) {
    if (name === 'names') assert.equal(value, 'undefined,undefined,undefined,undefined,undefined,undefined', `${label}: Node globals`);
    else assert.ok(value === 'blocked' || value === 'undefined' || value === 'no counter', `${label}: ${name} reached ${value}`);
  }
}

for (const countWork of [false, true]) {
  const label = countWork ? 'counting sandbox' : 'sandbox';

  test(`no constructor chain reaches the host from a ${label}`, () => {
    const sandbox = start(bundle(`onAction(state, action, ctx) { ctx.emit({ atLoad: atLoad, inCall: probes(this) }); },`), { countWork });
    const { atLoad, inCall } = JSON.parse(sandbox.call('action', [0, '{}', 10]).out.steps[0].json);
    if (countWork) assert.notEqual(atLoad.hostFunction, 'no counter', 'the probe found the work counter');
    assertContained(atLoad, `${label}, at load`);
    assertContained(inCall, `${label}, in a call`);
    sandbox.dispose();
  });
}

test('the work counter only counts: the mode cannot read it, and it is not a host function', () => {
  const sandbox = start(bundle(`onAction(state, action, ctx) {
    var count = counter();
    ctx.emit({ result: String(count()), sameRealm: Object.getPrototypeOf(count) === Object.getPrototypeOf(function () {}) });
  },`), { countWork: true });
  assert.equal(sandbox.call('action', [0, '{}', 10]).out.steps[0].json, '{"result":"undefined","sameRealm":true}');
  sandbox.dispose();
});

test('a mode that runs too long is stopped', () => {
  const sandbox = start(bundle('onAction() { for (;;) {} },'), { maxCallMs: 50 });
  assert.throws(() => sandbox.call('action', [0, '{}', 10]), (e) => e instanceof ModeError && e.details?.limit === 'maxCallMs');
  sandbox.dispose();
});

test('a mode that fills its heap is stopped, and the process is fine', () => {
  const sandbox = start(bundle('onAction() { var a = []; for (;;) a.push({ x: a.length, s: "padding" + a.length }); },'), { maxHeapMb: 16, maxCallMs: 10000 });
  assert.throws(() => sandbox.call('action', [0, '{}', 10]), (e) => e instanceof ModeError && e.details?.limit === 'maxHeapMb');
  assert.throws(() => sandbox.call('action', [0, '{}', 20]), ModeError);
  sandbox.dispose();
});
