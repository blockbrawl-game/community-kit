// Tap Rush client model: rebuilt from steps, no DOM access, so the dev kit can run it headless.

export function createModel() {
  const m = { lit: -1, score: 0, endsAt: 0, over: false };

  function apply(step) {
    switch (step.t) {
      case 'state':
        m.lit = step.lit;
        m.score = step.score;
        m.endsAt = step.endsAt;
        m.over = step.over;
        break;
      case 'hit':
        m.lit = step.lit;
        m.score = step.score;
        break;
      case 'miss':
        m.score = step.score;
        break;
      case 'over':
        m.score = step.score;
        m.over = true;
        m.lit = -1;
        break;
    }
  }

  return {
    state: m,
    applySync(steps) {
      for (const step of steps) apply(step);
    },
    applySteps(batch) {
      for (const step of batch.steps) apply(step);
    },
    snapshot() {
      return { ...m };
    },
  };
}
