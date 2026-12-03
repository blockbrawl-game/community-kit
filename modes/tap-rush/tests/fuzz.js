// Action generator for `brawl-modes test` and the dev kit's bots: usually the lit block, sometimes a miss.
import { CELLS } from '../shared.js';

export function nextAction(model, playerId, rng) {
  const s = model.state;
  if (s.over || s.lit < 0) return null;
  return { t: 'tap', i: rng.next() < 0.8 ? s.lit : rng.int(CELLS) };
}
