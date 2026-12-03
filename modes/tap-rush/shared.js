// Rules shared by the server and the client model. Pure functions, no state of their own.

export const SIZE = 5;
export const CELLS = SIZE * SIZE;
export const DURATION_MS = 30000;

/** The next lit block: any other than the one lit now. */
export function nextLit(rng, lit) {
  const next = rng.int(CELLS - 1);
  return next >= lit && lit >= 0 ? next + 1 : next;
}
