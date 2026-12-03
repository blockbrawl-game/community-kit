# Local play: modes that play with no connection

A mode is always an online mode: `server.js` is the authority, the client renders and sends actions. A **solo** mode
(`players.min` is 1) can also be played on the player's device with no server: the game runs the same `server.js` on
the same runtime there, with the kit's **local runner** (`shell/runner.js`). You write nothing extra, and the mode plays
exactly as it does online.

| | Online | Local (on the device) |
|---|---|---|
| Who runs `server.js` | the game server | the device, in a sandboxed frame with no network |
| Players | `players.min` to `players.max` | one |
| Result | verified by the server, can earn rewards and rating | shown to the player, not verified, earns nothing |
| When | always | when the game offers it: no connection, or a bundled practice mode |

`modes/tap-rush` is the reference: `npx brawl-modes new my-mode --template solo` starts from it.

## Try it

```bash
npx brawl-modes dev my-mode --local
```

The page runs the match itself with the local runner, as the game does on a phone with no signal. `dev` without
`--local` runs the same mode with the dev server, as online play does. Both must behave the same; `check` replays
every match to prove the mode is deterministic, which is what makes this work.

## What to keep in mind

- **Everything that decides the game is in `server.js`**: randomness from `ctx.rng`, time from `ctx.timeMs` and
  `ctx.sleepUntil`. The client never decides a score; locally it would still be the client's word.
- **One player.** Locally the match has exactly one person. A mode that needs more players is online only. Seats for
  bots are the mode's own business (the server sees `isBot` players and plays them); the dev kit's `--bots` uses your
  `tests/fuzz.js` `nextAction` only for testing.
- **No network either way.** The runner's frame has an opaque origin and a policy with no network; the mode's server
  code cannot reach the page that hosts it or anything else.

## For hosts

```js
import { createShell } from './shell.js';
import { localRunner } from './runner.js';

const transport = localRunner({
  serverScript,           // the mode's dist/server.bundle.js, checked against its approved hash
  host, prelude,          // shell/runner-host.js and runtime/prelude.js, as text
  modeId, version,
  you: { id, name, isBot: false },
});
createShell({ frame, modeHtml, vendors, pack, transport, onEvent });
```

The runner creates a hidden `sandbox="allow-scripts"` frame (no `allow-same-origin`) whose policy is
`default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:`, and runs the match host, the prelude and the
server script in a worker there; where a worker cannot start, it runs them in the frame. The host page's own policy
must allow inline scripts in frames, as the mode frame already needs. Treat the result as unverified.

## Offline modes (deprecated)

`"runtime": "offline"` modes, a client with no server that reports its own score, still build and play, so published
ones keep working. `check` notes that the runtime is deprecated: write a solo mode instead. It is as simple, its score
can be trusted online, and it still plays with no connection. `brawl-modes new --offline` now creates a solo mode.
