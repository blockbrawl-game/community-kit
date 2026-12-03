// The match host for playing with no server (docs/local-play.md): the dev kit's MatchHost (devkit/match.js, with
// clock.js, outbox.js and wire.js) as one plain script, the same rules as the game server's match, for a browser.
// A mode's server script runs on the kit's prelude (runtime/prelude.js) right after it, so the match plays exactly as
// it does online; nothing it produces leaves the device.
//
// shell/runner.js builds a worker from this text, the prelude and the mode's server script, in that order, inside a
// sandboxed frame with no network. This part comes first so it keeps the real clock and timers: the prelude then
// replaces Date and Math.random for the mode. It defines globalThis.BBLocalHost; BBLocalHost.listen(scope) starts
// the message loop on a worker's scope (or any object with onmessage and postMessage).
(function () {
  'use strict';

  var now = typeof performance !== 'undefined' ? performance.now.bind(performance) : Date.now;
  var later = setTimeout;
  var cancel = clearTimeout;
  var stringify = JSON.stringify;
  var parse = JSON.parse;

  // ---- The 50 ms grid (devkit/clock.js) -------------------------------------------------------------------------
  var SLOT_MS = 50;
  var MAX_LAG_MS = 4 * SLOT_MS;
  var ASLEEP = -1;

  function slotAfter(timeMs) {
    return Math.floor(timeMs / SLOT_MS) * SLOT_MS + SLOT_MS;
  }

  function nextTickMs(timeMs, wake) {
    if (wake === ASLEEP) return null;
    return Math.max(slotAfter(timeMs), Math.ceil(wake / SLOT_MS) * SLOT_MS);
  }

  function due(timeMs, hostMs, wake) {
    var next = nextTickMs(timeMs, wake);
    if (next === null || hostMs < next) return null;
    var latest = Math.floor(hostMs / SLOT_MS) * SLOT_MS;
    var droppedMs = Math.max(0, latest - next - MAX_LAG_MS);
    return { atMs: latest - droppedMs, droppedMs: droppedMs };
  }

  // ---- The prelude's output (devkit/wire.js) --------------------------------------------------------------------
  var TAGS = 'BPRXEKLW';

  function decodeFrames(raw) {
    var out = { steps: [], resultJson: null, rejected: null, error: null, wake: null };
    var i = 0;
    while (i < raw.length) {
      var tag = raw[i];
      var colon = raw.indexOf(':', i + 1);
      if (TAGS.indexOf(tag) < 0 || colon < 0) throw new Error('malformed output at ' + i);
      var length = Number(raw.slice(i + 1, colon));
      if (!Number.isInteger(length) || length < 0 || colon + 1 + length > raw.length) throw new Error('malformed output at ' + i);
      var payload = raw.slice(colon + 1, colon + 1 + length);
      i = colon + 1 + length;
      if (tag === 'B') out.steps.push({ to: -1, json: payload });
      else if (tag === 'P') {
        var comma = payload.indexOf(',');
        out.steps.push({ to: Number(payload.slice(0, comma)), json: payload.slice(comma + 1) });
      } else if (tag === 'R') out.resultJson = payload;
      else if (tag === 'X') out.rejected = payload;
      else if (tag === 'E') out.error = payload;
      else if (tag === 'W') out.wake = Number(payload);
    }
    return out;
  }

  // ---- The outbox (devkit/outbox.js) ----------------------------------------------------------------------------
  var MAX_STEPS_CHARS = 16384 - 128;

  function shouldWait(timeMs, next) {
    return next !== null && next - timeMs <= SLOT_MS;
  }

  function Outbox(playerCount, nextSeq, deliver) {
    this.nextSeq = nextSeq;
    this.deliver = deliver;
    this.pending = [];
    for (var p = 0; p < playerCount; p++) this.pending.push({ steps: [], chars: 0, timeMs: 0 });
  }

  Outbox.prototype.steps = function (p, stepJsons, timeMs, ackActionId) {
    if (stepJsons.length > 0) {
      var inner = stepJsons.length - 1;
      for (var i = 0; i < stepJsons.length; i++) inner += stepJsons[i].length;
      var before = this.pending[p];
      if (before.steps.length > 0 && before.chars + 1 + inner + 2 > MAX_STEPS_CHARS) this.send(p, undefined, before.timeMs);
      var pending = this.pending[p];
      pending.chars += (pending.steps.length > 0 ? 1 : 0) + inner;
      for (var j = 0; j < stepJsons.length; j++) pending.steps.push(stepJsons[j]);
      pending.timeMs = timeMs;
    }
    if (ackActionId !== undefined) this.send(p, ackActionId, timeMs);
  };

  Outbox.prototype.sync = function (p, message) {
    this.pending[p] = { steps: [], chars: 0, timeMs: 0 };
    this.deliver(p, message);
  };

  Outbox.prototype.message = function (p, message) {
    if (p >= 0) {
      this.send(p, undefined, this.pending[p].timeMs);
      this.deliver(p, message);
    } else {
      this.flush();
      for (var i = 0; i < this.pending.length; i++) this.deliver(i, message);
    }
  };

  Outbox.prototype.discard = function () {
    for (var p = 0; p < this.pending.length; p++) this.pending[p] = { steps: [], chars: 0, timeMs: 0 };
  };

  Outbox.prototype.flush = function () {
    for (var p = 0; p < this.pending.length; p++) this.send(p, undefined, this.pending[p].timeMs);
  };

  Outbox.prototype.send = function (p, ackActionId, timeMs) {
    var pending = this.pending[p];
    if (pending.steps.length === 0 && ackActionId === undefined) return;
    var message = { kind: 'steps', seq: this.nextSeq(p), timeMs: timeMs, steps: pending.steps.map(function (json) { return parse(json); }) };
    if (ackActionId !== undefined) message.ackActionId = ackActionId;
    this.pending[p] = { steps: [], chars: 0, timeMs: 0 };
    this.deliver(p, message);
  };

  // ---- The match (devkit/match.js, without the dev kit's hashing and statistics) --------------------------------
  /** The mode failed: the match cannot go on. */
  function ModeError(message) {
    this.message = message;
  }

  /** Calls one of the prelude's entry points. */
  function callMode(fn, a, b, c) {
    var bb = globalThis.__bb;
    if (!bb || typeof bb[fn] !== 'function') throw new ModeError('The mode is not loaded.');
    var raw;
    try {
      raw = bb[fn](a, b, c);
    } catch (error) {
      throw new ModeError(fn + '() crashed: ' + (error && error.message));
    }
    if (typeof raw !== 'string') throw new ModeError(fn + '() returned no result.');
    return raw;
  }

  /**
   * One match. `players`: [{ id, name, isBot }]; `info`: what a sync tells the client ({ modeId, version });
   * `onSend(playerId, message)` gets every message, in the wire protocol of devkit/match.js.
   */
  function LocalMatch(options) {
    this.players = options.players;
    this.seed = options.seed;
    this.info = options.info;
    this.onSend = options.onSend;
    this.timeMs = 0;
    this.wake = 0;
    this.seq = this.players.map(function () { return 0; });
    this.result = null;
    this.aborted = null;
    var self = this;
    this.outbox = new Outbox(
      this.players.length,
      function (p) { return ++self.seq[p]; },
      function (p, message) { self.onSend(self.players[p].id, message); },
    );
  }

  LocalMatch.prototype.isOver = function () {
    return this.result !== null || this.aborted !== null;
  };

  LocalMatch.prototype.indexOf = function (playerId) {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].id === playerId) return i;
    return -1;
  };

  LocalMatch.prototype.start = function () {
    var input = stringify({ players: this.players, seed: this.seed, limits: { maxStepsPerCall: 256 } });
    this.run('setup', [input], null, undefined);
    // The players start from a sync, which already has setup's opening steps.
    this.outbox.discard();
  };

  LocalMatch.prototype.endTurn = function (isTick) {
    var next = this.isOver() ? null : nextTickMs(this.timeMs, this.wake);
    if (isTick || !shouldWait(this.timeMs, next)) this.outbox.flush();
  };

  LocalMatch.prototype.action = function (playerId, actionId, action, atTimeMs) {
    var p = this.indexOf(playerId);
    if (this.isOver() || p < 0) return;
    if (typeof atTimeMs === 'number' && atTimeMs > this.timeMs) this.timeMs = atTimeMs;
    var text = action === undefined ? undefined : stringify(action);
    if (text !== undefined && text.length > 4096) {
      this.outbox.message(p, { kind: 'rejected', actionId: actionId, reason: 'action_too_large' });
      this.endTurn(false);
      return;
    }
    this.run('action', [p, text, this.timeMs], playerId, actionId);
    this.endTurn(false);
  };

  LocalMatch.prototype.tick = function (atTimeMs) {
    if (this.isOver()) return;
    this.timeMs = Math.max(this.timeMs, atTimeMs);
    this.run('tick', [this.timeMs], null, undefined);
    this.endTurn(true);
  };

  /** Runs the tick due at match time hostMs, if any. Returns the lag dropped, which the caller's clock gives up. */
  LocalMatch.prototype.advanceTo = function (hostMs) {
    if (this.isOver()) return 0;
    var tick = due(this.timeMs, hostMs, this.wake);
    if (!tick) return 0;
    this.tick(tick.atMs);
    return tick.droppedMs;
  };

  LocalMatch.prototype.msToNextTick = function (hostMs) {
    var next = this.isOver() ? null : nextTickMs(this.timeMs, this.wake);
    return next === null ? Infinity : Math.max(0, next - hostMs);
  };

  LocalMatch.prototype.sync = function (playerId) {
    var p = this.indexOf(playerId);
    if (p < 0) return;
    var steps;
    try {
      var raw = callMode('sync', p);
      if (raw.charAt(0) !== '{') throw new ModeError('sync() threw: ' + decodeFrames(raw).error);
      steps = parse(raw).steps;
    } catch (error) {
      this.fail(error);
      return;
    }
    this.outbox.sync(p, {
      kind: 'sync',
      seq: this.seq[p],
      timeMs: this.timeMs,
      steps: steps,
      info: { modeId: this.info.modeId, version: this.info.version, you: playerId, players: this.players },
    });
    if (this.result) this.outbox.message(p, { kind: 'result', result: this.result });
    if (this.aborted) this.outbox.message(p, { kind: 'aborted', reason: this.aborted });
  };

  LocalMatch.prototype.run = function (fn, args, actorId, actionId) {
    var out;
    try {
      out = decodeFrames(callMode(fn, args[0], args[1], args[2]));
      if (out.error !== null) throw new ModeError(fn + '() threw: ' + out.error);
    } catch (error) {
      this.fail(error);
      return;
    }
    if (out.wake !== null) this.wake = out.wake;
    if (out.rejected !== null) {
      if (actorId) this.outbox.message(this.indexOf(actorId), { kind: 'rejected', actionId: actionId, reason: out.rejected });
      return;
    }
    for (var p = 0; p < this.players.length; p++) {
      var mine = [];
      for (var i = 0; i < out.steps.length; i++) if (out.steps[i].to === -1 || out.steps[i].to === p) mine.push(out.steps[i].json);
      var isActor = this.players[p].id === actorId;
      this.outbox.steps(p, mine, this.timeMs, isActor && actionId !== undefined ? actionId : undefined);
    }
    if (out.resultJson !== null) {
      this.result = parse(out.resultJson);
      this.outbox.message(-1, { kind: 'result', result: this.result });
    }
  };

  LocalMatch.prototype.fail = function (error) {
    if (this.aborted) return;
    this.aborted = (error && error.message) || String(error);
    this.outbox.message(-1, { kind: 'aborted', reason: this.aborted });
  };

  // ---- The worker's message loop ----------------------------------------------------------------------------------
  //   page -> worker  { type: 'start', players, seed, info, you }   then { type: 'send', message } per client message
  //   worker -> page  { type: 'open' }, { type: 'message', message }
  // The match time follows the worker's clock from the start; lag beyond the grid's cap is dropped, as on the server.
  function listen(scope) {
    var match = null;
    var you = '';
    var startedAt = 0;
    var timer = null;

    function hostMs() {
      return now() - startedAt;
    }

    function schedule() {
      if (timer !== null) cancel(timer);
      timer = null;
      if (!match) return;
      var wait = match.msToNextTick(hostMs());
      if (wait === Infinity) return;
      timer = later(function () {
        timer = null;
        if (!match) return;
        startedAt += match.advanceTo(hostMs());
        schedule();
      }, wait);
    }

    scope.onmessage = function (event) {
      var data = event.data || {};
      if (data.type === 'start' && !match) {
        you = data.you;
        match = new LocalMatch({
          players: data.players,
          seed: data.seed,
          info: data.info,
          onSend: function (playerId, message) {
            if (playerId === you) scope.postMessage({ type: 'message', message: message });
          },
        });
        startedAt = now();
        match.start();
        scope.postMessage({ type: 'open' });
        schedule();
        return;
      }
      if (data.type !== 'send' || !match) return;
      var message = data.message || {};
      // A tick that came due goes first, so an action never lands before it.
      startedAt += match.advanceTo(hostMs());
      if (message.kind === 'action') match.action(you, message.actionId, message.action, hostMs());
      else if (message.kind === 'sync') match.sync(you);
      schedule();
    };
  }

  globalThis.BBLocalHost = { LocalMatch: LocalMatch, decodeFrames: decodeFrames, listen: listen };
})();
