# Tap Rush

Thirty seconds, a five by five board, one lit block at a time: tap it for a point, miss and lose one. The reference
**solo** mode, and the one for the game's look. `brawl-modes new <id> --template solo` starts from it.

**What it teaches**

- **The server keeps the score.** It picks the lit block with `ctx.rng` and counts the taps, so the result can be
  trusted online, and the same script plays on the device with no connection ([docs/local-play.md](../../docs/local-play.md)).
- **One player is a match like any other.** `players: { min: 1, max: 1 }`, a `result` with one entry in `ranking`.
- **Sleeping until a deadline.** The mode sleeps until the round ends (`ctx.sleepUntil`); the client counts down with
  `game.timeMs()` in the DOM, and the canvas redraws only when a step arrives.
- **The look** ([docs/look.md](../../docs/look.md)): the board and tiles are `look.paintBoard` and `look.paintTile` in the
  player's theme, the HUD is `.bb-pill`, `.bb-popup`, `.bb-btn` and `.bb-icon`. The page carries no art: the host
  supplies it.

| | |
|---|---|
| Players | 1 |
| Ticks | asleep until the round ends |
| Files | `shared.js`, `server.js`, `client/model.js`, `client/index.html`, `tests/fuzz.js` |

```bash
npx brawl-modes dev tap-rush           # with the dev server
npx brawl-modes dev tap-rush --local   # the way the game plays it with no connection
npx brawl-modes check tap-rush
```
