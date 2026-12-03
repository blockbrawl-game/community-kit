// Tap Rush: authoritative rules for one player.
//
// The server decides which block is lit and keeps the score, so a result can be trusted online, and the same script
// runs on the player's device when there is no connection (docs/local-play.md). Nothing moves on its own except the
// clock: the mode sleeps until the end of the round.
import { defineMode, reject } from '@blockbrawl/mode-sdk/server';
import { CELLS, DURATION_MS, nextLit } from './shared.js';

export default defineMode({
  setup(ctx) {
    const state = { player: ctx.players[0].id, lit: nextLit(ctx.rng, -1), score: 0, endsAt: ctx.timeMs + DURATION_MS, over: false };
    ctx.sleepUntil(state.endsAt);
    return state;
  },

  onAction(state, action, ctx) {
    // Validate everything first. Nothing below the last `throw` may fail.
    if (state.over) throw reject('round_over');
    if (!action || action.t !== 'tap' || !Number.isInteger(action.i) || action.i < 0 || action.i >= CELLS) throw reject('unknown_action');

    if (action.i === state.lit) {
      state.score++;
      state.lit = nextLit(ctx.rng, state.lit);
      ctx.emit({ t: 'hit', i: action.i, lit: state.lit, score: state.score });
    } else {
      state.score = Math.max(0, state.score - 1);
      ctx.emit({ t: 'miss', i: action.i, score: state.score });
    }
    ctx.sleepUntil(state.endsAt);
  },

  // Woken at the end of the round.
  onTick(state, dtMs, ctx) {
    if (!state.over && ctx.timeMs >= state.endsAt) {
      state.over = true;
      state.lit = -1;
      ctx.emit({ t: 'over', score: state.score });
    }
    if (state.over) ctx.sleep();
    else ctx.sleepUntil(state.endsAt);
  },

  onPlayerStatus(state, playerId, status, ctx) {
    if (status === 'forfeited' && !state.over) {
      state.over = true;
      state.lit = -1;
      ctx.emit({ t: 'over', score: state.score });
    }
    if (state.over) ctx.sleep();
    else ctx.sleepUntil(state.endsAt);
  },

  sync(state) {
    return [{ t: 'state', lit: state.lit, score: state.score, endsAt: state.endsAt, over: state.over }];
  },

  result(state) {
    if (!state.over) return null;
    return { ranking: [state.player], scores: { [state.player]: state.score } };
  },
});
