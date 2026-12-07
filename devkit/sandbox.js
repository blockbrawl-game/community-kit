// V8 isolate host for a mode (isolated-vm): the dev kit twin of the ClearScript sandbox used in the silo.
//
// The mode runs in an isolate of its own, with its own heap and its own built-ins. Nothing from this process is put
// into it, no host function or object, so no constructor chain leads back to Node. Calls go in as primitives and
// come back as one string. (Node's `vm` module is not a security boundary: a host object's `.constructor` reaches
// the host's `process`.)
import ivm from 'isolated-vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { communityRoot, limits as defaultLimits } from './build.js';
import { counterName, instrument } from './work.js';
import { decodeFrames, legacyStepsJsonLength } from './wire.js';

const preludeSource = readFileSync(path.join(communityRoot, 'runtime', 'prelude.js'), 'utf8');
// The prelude's entry point, looked up on every call as it always was.
const callSource = '(function (fn, a, b, c) { return __bb[fn](a, b, c); })';

/** The mode threw something other than a rejection, or broke a limit. The match cannot continue. */
export class ModeError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'ModeError';
    this.details = details;
  }
}

export class Sandbox {
  /**
   * @param {string} bundle bundled mode script
   * @param {{ maxCallMs?: number, maxHeapMb?: number, countWork?: boolean }} [options] countWork: run an
   *   instrumented copy of the bundle that counts work units (devkit/work.js); each call's count is in `work`.
   */
  constructor(bundle, options = {}) {
    this.maxCallMs = options.maxCallMs ?? defaultLimits.maxCallMs;
    this.maxHeapMb = options.maxHeapMb ?? defaultLimits.maxHeapMb;
    this.callTimes = [];
    this.logs = [];
    /** With countWork: one { fn, units, bytes } per call, in order. */
    this.work = [];
    /** The players' ids in setup order (MatchHost sets it): private steps name a player by index. */
    this.playerIds = [];
    this.workUnits = 0;
    // A fresh isolate: JavaScript built-ins only. No require, process, timers or network.
    this.isolate = new ivm.Isolate({ memoryLimit: this.maxHeapMb });
    const context = this.isolate.createContextSync();
    let source = bundle;
    this.readUnits = null;
    if (options.countWork) {
      // The counter lives in the isolate, in a closure: the mode can only call it (which only adds), never read
      // or reset it, and its name is random so the mode cannot shadow it. Only this host holds the reader.
      const name = counterName();
      this.readUnits = this.isolate.compileScriptSync(`(function () {
        var units = 0;
        Object.defineProperty(globalThis, ${JSON.stringify(name)}, {
          value: function count() { units++; }, writable: false, configurable: false, enumerable: false,
        });
        return function read() { return units; };
      })()`, { filename: 'work-counter.js' }).runSync(context, { reference: true });
      source = instrument(bundle, name);
    }
    this.isolate.compileScriptSync(preludeSource, { filename: 'prelude.js' }).runSync(context);
    try {
      this.isolate.compileScriptSync(source, { filename: 'mode-server.js' }).runSync(context, { timeout: 1000 });
    } catch (error) {
      this.dispose();
      throw new ModeError(`Mode failed to load: ${error.message}`, { stack: error.stack });
    }
    this.callRef = this.isolate.compileScriptSync(callSource, { filename: 'host-call.js' }).runSync(context, { reference: true });
  }

  /** Frees the isolate. The sandbox cannot be called again. */
  dispose() {
    if (!this.isolate.isDisposed) this.isolate.dispose();
  }

  /** Runs one prelude entry point with up to three primitive arguments and returns what it returned. */
  #invoke(fn, args) {
    const unitsBefore = this.readUnits ? this.readUnits.applySync() : 0;
    try {
      // Primitives only cross: strings, numbers and undefined go in, a string comes out.
      return this.callRef.applySync(undefined, [fn, args[0], args[1], args[2]], { timeout: this.maxCallMs });
    } catch (error) {
      if (this.isolate.isDisposed) {
        throw new ModeError(`${fn}() exceeded the ${this.maxHeapMb} MB heap limit.`, { limit: 'maxHeapMb' });
      }
      if (/timed out/i.test(error.message)) {
        throw new ModeError(`${fn}() exceeded the ${this.maxCallMs} ms time limit.`, { limit: 'maxCallMs' });
      }
      throw new ModeError(`${fn}() crashed the sandbox: ${error.message}`, { stack: error.stack });
    } finally {
      if (this.readUnits && !this.isolate.isDisposed) this.workUnits += this.readUnits.applySync() - unitsBefore;
    }
  }

  /**
   * Calls one prelude entry point with up to three plain arguments. Returns the decoded output (devkit/wire.js,
   * steps carrying their JSON text and a player index) and the raw string (used for hashing).
   */
  call(fn, args = []) {
    const started = performance.now();
    const unitsBefore = this.workUnits;
    const raw = this.#invoke(fn, args);
    this.callTimes.push(performance.now() - started);
    if (typeof raw !== 'string') throw new ModeError(`${fn}() returned no result.`);
    let out;
    try {
      out = decodeFrames(raw);
    } catch (error) {
      throw new ModeError(`${fn}() returned malformed output: ${error.message}`);
    }
    // The data a mode is answerable for: the steps it emits and the actions its clients send. The fixed
    // wrapping around them (player ids, clock, envelope) is the platform's and the same for every mode. Measured
    // as it always was (devkit/wire.js), so the wire format does not change a mode's bench numbers.
    const actionText = fn === 'action' ? args[1] : undefined;
    // (A rejection used to carry an empty step list, "[]": 2 bytes.)
    const stepBytes = out.error !== null ? 0 : out.rejected !== null ? 2 : legacyStepsJsonLength(out.steps, this.playerIds);
    const bytes = (typeof actionText === 'string' ? actionText.length : 0) + stepBytes;
    this.work.push({ fn, units: this.workUnits - unitsBefore, bytes });
    if (out.logs.length > 0) this.logs.push(...out.logs);
    if (out.error !== null) {
      throw new ModeError(`${fn}() threw: ${out.error}`, { stack: out.stack ?? undefined });
    }
    return { out, raw };
  }

  /** The prelude's sync: JSON `{ ok, steps }`, or a failure frame. */
  sync(playerIndex) {
    const started = performance.now();
    const unitsBefore = this.workUnits;
    const raw = this.#plain('sync', [playerIndex]);
    this.callTimes.push(performance.now() - started);
    if (!raw.startsWith('{')) {
      const out = decodeFrames(raw);
      throw new ModeError(`sync() threw: ${out.error}`, { stack: out.stack ?? undefined });
    }
    const { steps } = JSON.parse(raw);
    // Counted like every other call: a join or reconnect costs the server this much.
    this.work.push({ fn: 'sync', units: this.workUnits - unitsBefore, bytes: JSON.stringify(steps).length });
    return steps;
  }

  #plain(fn, args) {
    const raw = this.#invoke(fn, args);
    if (typeof raw !== 'string') throw new ModeError(`${fn}() returned no result.`);
    return raw;
  }

  exportState() {
    return this.#plain('exportState', []);
  }

  /** Returns the restored wake time (devkit/wire.js). */
  importState(snapshotJson) {
    const raw = this.#plain('importState', [snapshotJson]);
    const out = decodeFrames(raw);
    if (out.error !== null || out.wake === null) throw new ModeError(`importState failed: ${out.error}`);
    return out.wake;
  }
}
