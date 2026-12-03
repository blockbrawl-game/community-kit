# Offline modes (deprecated)

`"runtime": "offline"` modes (a client with no server that reports its own score) still build and play, so published
ones keep working, but new modes should be **solo modes**: one player, a `server.js` that keeps the score, and local
play with no connection through the kit's runner. See [local-play.md](local-play.md).

To move an offline mode over: start a solo mode (`npx brawl-modes new my-mode --template solo`), move the rules that
decide the score into `server.js` (randomness from `ctx.rng`, the clock from `ctx.timeMs`), keep the client for
drawing and input, and replace `connectOffline` with `connect`.
