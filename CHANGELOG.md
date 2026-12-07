# Changelog

Releases of `@blockbrawl-game/community-kit`. Each is a git tag `vX.Y.Z` with the packed kit attached to its
GitHub release; install it from
`https://github.com/blockbrawl-game/community-kit/releases/download/vX.Y.Z/blockbrawl-game-community-kit-X.Y.Z.tgz`.

## Versioning

There are two version numbers, and they mean different things.

- **The SDK line** (`"sdk": "0.1"` in `mode.json`) is the contract between a mode and the game server: the
  `defineMode` and `connect` interfaces, the runtime and the step protocol. A mode written for SDK `0.1` runs on
  every server and kit that supports `0.1`. A new line (`0.2`) is a breaking change; servers say which lines they
  run.
- **The kit version** (this changelog, `package.json`) is the version of this package: the CLI, the checks, the
  templates, the docs, the bundler.
  - **Patch** (`0.6.1`): fixes and docs. Build output is unchanged.
  - **Minor** (`0.7.0`): new commands, checks or limits within the same SDK line. A mode that passed `check`
    may need changes to pass again; the entry says which.
  - **Major** (`1.0.0`): a new SDK line, or anything that breaks existing modes.

**Hashes.** The server approves a mode by the sha256 of its built server bundle and client. Anything that changes
build output (the bundler, its options, the `sdk/` files) changes every hash, and approved modes must be
re-approved with the new kit. Every entry below says whether build output changed.

**Work units.** `bench` numbers are part of the contract too: an entry says when they change.

## 0.11.0

Shared libraries and the game's look.

- **Vendors** (`docs/vendors.md`). PixiJS is no longer bundled into a mode's client. The build points
  `@blockbrawl/mode-sdk/pixi` at `vendors/pixi@8.23.0.js` and names it in a `bb-vendors` meta tag after the doctype;
  the host puts the vendor scripts into the frame. A Pixi mode's client is about 930 KB smaller, and vendors do not
  count towards the 5 MB budget. Mode code does not change. `sdk/pixi.js` is gone (its types stay in `sdk/pixi.d.ts`).
- **The look** (`docs/look.md`): `@blockbrawl/mode-sdk/look` (themes, the player's cosmetics, tile styles, boards, HUD
  classes such as `.bb-btn` and `.bb-popup`, icons, the MyBloque font) and `@blockbrawl/mode-sdk/look-pixi` (tile and
  board textures, glyph atlas, particles, tweens, the winter scene), both vendors. Its images come from a **pack** the
  host supplies; the kit's stand-ins (`look/default`) have every image name at the game art's size.
- **Three reference modes, which are the templates.** `modes/` keeps `duel-lite` (turn), `stack-race` (realtime) and
  `tap-rush` (solo); `brawl-modes new --template turn|realtime|solo` copies one of them. `templates/` keeps only the
  workspace files. `tile-frenzy` moves to `devkit/fixtures` as the bench's load test; `bloom-blocks` and
  `trail-clash` are no longer kit examples (the game keeps its own copies).
- **Local play** (`docs/local-play.md`): `shell/runner.js` runs a solo mode's `server.js` on the device with no server, in
  a sandboxed frame with no network (`shell/runner-host.js` is the match host). `brawl-modes dev <mode> --local` plays
  it that way.
- **`tap-rush` 2.0.0** is an online solo mode: the server keeps the score; it is drawn with the look.
- **`runtime: "offline"` is deprecated.** It still builds and plays; `check` says so, and `new --offline` creates a
  solo mode.
- **Shell**: `createShell` and `createOfflineShell` take `vendors` (scripts) and `pack` (JSON text); `vendorsOf(html)`
  reads a document's vendors and `modeDocument` builds the frame's document.
- **CLI**: `brawl-modes pack <dir>` builds and checks a look pack; `dev --pack <dir>` plays a mode with one;
  `build` prints the vendors a client names. New schema `schema/pack.schema.json`.

- **The dev kit's sandbox is a V8 isolate** (`isolated-vm`) instead of Node's `vm` module, which a mode could leave:
  `this.constructor.constructor('return process')()` reached the host's `process` from a mode's top level, and so did
  the work counter's `.constructor`. Nothing from the host is in the isolate now; calls pass primitives in and get a
  string back, and the work counter is a closure inside the isolate. The isolate's heap is limited to `maxHeapMb`, as
  on the server; a mode that goes over it stops with a `maxHeapMb` error. **Node 24 or newer** is required (the
  package ships prebuilt binaries for Node 24 and 26 on Windows, macOS and Linux, so nothing is compiled at install).

**Build output changed** for modes that import `@blockbrawl/mode-sdk/pixi`: their client hashes change, and a host
must supply the vendors they name. Other modes' builds are unchanged. Server bundles and bench numbers are unchanged.

## 0.10.0

Matches of up to 20 players.

- `players.max` may be up to 20 (was 8), in `mode.json`, the schema and `check`.
- New optional `mode.json` field `actionRate` (1-30): the most actions per second one player may send. The server
  enforces it (default 30, as before), and the bench counts with it in the sustained-cost gate.
- The sustained-cost gate (`maxWorkPerSecond`) is per 8 seats: a mode of 9-16 players gets twice the budget, 17-20
  three times. The server admits such a match as that many matches.

Build output is unchanged: approved hashes stay valid. Bench numbers are unchanged for every mode of up to 8 players
without `actionRate`.

## 0.9.0

PixiJS for mode clients, a source policy that tells server code from client code, and device testing in `dev`.

- **`@blockbrawl/mode-sdk/pixi`**: PixiJS 8.22.0 built for the mode frame (`sdk/pixi.js`, made by
  `scripts/vendor-pixi.mjs` from the exact `pixi.js` dev dependency). The frame's content security policy has no
  `'unsafe-eval'`, so the build includes `pixi.js/unsafe-eval`, and everything Pixi loads lazily is bundled in. A
  mode that imports it gets about 910 KB of its 5 MB client budget. `sdk/pixi.d.ts` re-exports the types from
  `pixi.js`.
- **Two policy rule sets** (`devkit/policy.js`). Files the `server` or `clientModel` file imports keep every rule.
  The rest of the client may now use typed arrays (WebGL needs them) and `Math.random` (visual effects); `eval`,
  `new Function`, dynamic `import`, network and workers stay refused everywhere. Offline modes follow the client
  rules. `checkPolicy` is now async.
- **`dev --bots N`**: the mode's fuzz generator plays the last N seats, through a client model fed the same messages a
  real client gets, so one person can play a multiplayer mode. **`dev --host 0.0.0.0`** listens on the network so a
  phone or a game webview can open `player.html?player=<id>` (the links are printed at start).
- `docs/rendering.md`: PixiJS, rendering on demand, atlases, resolution caps, particle pools, a DOM HUD, themes as data
  and the budgets review uses. `docs/limits.md` and the agent guide describe the two rule sets.
- Build output is unchanged for every mode that does not import the new file, so every approved hash stays valid.
  Work units are unchanged. A mode that passed `check` still passes; a mode that was refused for typed arrays or
  `Math.random` in rendering code now passes.

## 0.8.0

The unified runner: one clock for every mode, woken on demand, cheaper calls, merged batches and per-player costs.

- **Prelude wire format v3** (`runtime/prelude.js`, `devkit/wire.js`). Calls take plain arguments
  (`tick(t)`, `action(playerIndex, actionText, t)`, `status(playerIndex, status, t)`, `sync(playerIndex)`) and
  return length-framed records instead of JSON. A call that does nothing returns the empty string. The prelude
  captures the built-ins it uses before a mode runs, so a mode that replaces `JSON` or array methods can no longer
  forge what the host reads, and it parses the action text itself (invalid JSON is rejected as `invalid_action`), so
  a client cannot splice anything into the call. The server (BlockBrawl) reads the same format.
- `WeakRef` and `FinalizationRegistry` are removed in the runtime and refused by the source policy: they expose
  garbage collection timing.
- `bench` reports `perPlayer`: units, batches and bytes per player-second; the baseline includes them.
- The output hash now skips calls that return nothing, on both hosts.
- **One clock for every mode; `tickRate` is gone.** Every match runs on a 50 ms grid (`devkit/clock.js`, the
  server's `MatchClock`). A mode with `onTick` is ticked on every slot while it is awake, and `dtMs` is the time
  since its previous `onTick`. `mode.json` no longer has `tickRate` (the key now fails `check`), and
  `maxTickRate` left `runtime/limits.json`.
- **`ctx.sleepUntil(t)` and `ctx.sleep()`**: skip ticks until match time `t`, or until the next action or status
  change. An action or status change wakes the mode unless that call sleeps again; a rejected action changes
  nothing. The prelude reports the wake time in a new `W` record and keeps it in the exported state. A sleeping
  mode costs the server nothing: duel-lite is now ticked about once per turn instead of twice a second.
- A late tick runs once on the latest slot (at most four slots late; the rest is dropped). Actions keep their exact
  time between ticks, and a tick that is due runs first, in `dev` as on the server (`MatchHost.advanceTo`).
  `MatchHost.tick(atTimeMs)` replays a tick at its recorded slot; journal tick entries no longer carry `dtMs`.
- The examples and templates move by time, not by counting ticks: duel-lite and bloom-blocks sleep until their turn
  deadlines, stack-race and trail-clash keep gravity and movement in milliseconds (`speed` steps now carry
  milliseconds) and sleep until the next fall or move (2 and 7 calls a second instead of 20), and the realtime
  template sleeps while nobody moves. tile-frenzy stays awake: something changes on every slot.
- The fuzz loop advances 100 ms per iteration, slot by slot, with actions between slots. `bench` measures per second
  of match time rather than per second of ticks.

- **The outbox** (`devkit/outbox.js`, the server's `MatchOutbox`). Each player's steps wait and are sent merged, one
  batch per player per flush, numbered when sent: the actor's acknowledgement goes out at once (after that player's
  pending steps), a rejection, sync, result or abort flushes what it concerns first, and the rest goes out at the
  end of the next tick, or at once when no tick is due within the next slot. Merged batches stay within the batch
  limit. tile-frenzy at 8 players: 19 batches per player-second instead of 27. On the server, each flush is one
  stream message, and players with the same steps share one entry in it.
- The batch limit is now on a call's steps for one player (16 KB minus 128 bytes for the envelope), on both hosts.
- Recordings are format 2 and carry `expect.wireHash`: what every player was sent, in order, which the server's
  parity tests compare. `test` checks that it survives sandbox restarts too.

This is not backward compatible and was not meant to be: SDK `0.1` has not shipped to creators yet, so it changes in
place.

Build output: the bundler and the `sdk/` runtime files are unchanged, but every example's source changed, so their
hashes changed. Work units: changed for every mode; the bench baseline and the parity recordings were regenerated.

## 0.7.0

Submitting modes to the game: the mode registry.

- **`brawl-modes publish <mode>`**: runs `check`, packs the mode's source (not `dist/`, `node_modules/` or hidden
  files) as a reproducible `.tar.gz` and uploads it to the game's registry with the creator token in
  `BRAWL_MODES_TOKEN`. `--server` or `BRAWL_MODES_SERVER` picks another server; `--skip-check` uploads without
  checking first.
- **`brawl-modes status [<submission> | <mode>] [--wait]`**: a submission's state and reasons, a mode's recent
  submissions, or your modes and their live versions.
- **`docs/publishing.md`**: tokens, the states of a submission, what the server does, and the rules (versions,
  ownership, 10 submissions an hour). The agent guide lists the new commands and says to publish only when asked.

Build output: unchanged. Work units: unchanged.

## 0.6.0

Agent-first developer support.

- **`brawl-modes new <id> [--template turn|realtime|offline] [--name "Name"]`** (also `--offline`): creates
  `modes/<id>` from a template that passes `check` as generated. In a new workspace it also writes `AGENTS.md`,
  `CLAUDE.md`, `jsconfig.json`, `.gitignore` and, if missing, `package.json`. It never overwrites a file.
- **`AGENTS.md` and `CLAUDE.md`**: instructions for AI assistants, at the root, in `modes/` and in every new
  workspace: the commands, what "done" means, the rules that fail review and how to read every failure.
- **`schema/mode.schema.json`** for `mode.json`, referenced from `$schema` in new modes.
- **Editor types**: `sdk/server.d.ts`, `sdk/client.d.ts`, `sdk/offline.d.ts` (with `OfflineGame`), so
  `jsconfig.json` with `checkJs` gives completion and checking in plain JavaScript.
- **Stricter `mode.json` checks**, matching the schema: unknown keys fail (most are typos), `orientation` must
  be `portrait`, `landscape` or `any`, an offline mode must not have `clientModel` or `fuzz`, and a thumbnail
  over 512 KB fails. A mode with any of these needs a fix to pass `check`.
- **Docs**: `getting-started.md`, `offline-modes.md`, `listing.md`, the source policy in `limits.md`, a README per
  example, this changelog. `interfaces.md` and `limits.md` no longer say `Math.random` is safe to use: the
  policy has always rejected it in online modes.
- **CLI**: help names the tool `brawl-modes` and describes every command; `--json`, `--offline`, `--remote` and
  `--help` never take a value.
- Issue templates for a mode idea and a question.

Build output: unchanged (every example's hashes are the same as in 0.5.0). Work units: unchanged.

## 0.5.0

- **`brawl-modes bench <mode>`**: server cost in work units, identical on every machine, against two gates in
  `runtime/limits.json` (`maxWorkPerCall` 1,000,000, `maxWorkPerSecond` 500,000; `workPerByte` 10). See
  `docs/benchmark.md`.
- **`brawl-modes check <mode>`**: source policy, `test`, `bench` and build hashes with one verdict and `--json`.
- CI requires the example modes to reproduce `scripts/bench-baseline.json` exactly.

Build output: unchanged.

## 0.4.2

- `@microsoft/signalr` 11.0.0 (the play shell's transport).

## 0.4.1

- esbuild 0.28.2.

## 0.4.0

- The first public release: the SDK, the dev kit (`dev`, `test`, `build`), the runtime prelude and limits, the play
  shell and the example modes, under the MIT license.
