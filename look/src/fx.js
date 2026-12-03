// Animation and particles (look-pixi). Everything that moves is a tween or a pooled particle; when there is none
// and no ambient effect, a view can stop rendering, which is what keeps a turn-based game cool and quiet on a phone
// (docs/rendering.md).
import { Container, Sprite } from '@blockbrawl/mode-sdk/pixi';

export const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  outBack: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  inQuad: (t) => t * t,
  linear: (t) => t,
};

/** Visual-only randomness: the client may use Math.random (the source policy allows it outside the model). */
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

export function createTweens() {
  const list = [];
  return {
    /** Runs `update(eased 0..1)` for `ms`, then `done`. Returns a cancel function. */
    add(ms, update, { delay = 0, curve = ease.outCubic, done } = {}) {
      const tween = { t: -delay, ms, update, curve, done, dead: false };
      list.push(tween);
      return () => { tween.dead = true; };
    },
    step(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const tw = list[i];
        if (tw.dead) { list.splice(i, 1); continue; }
        tw.t += dt;
        if (tw.t < 0) continue;
        const k = Math.min(1, tw.t / tw.ms);
        tw.update(tw.curve(k));
        if (k >= 1) {
          list.splice(i, 1);
          tw.done?.();
        }
      }
    },
    get busy() { return list.length > 0; },
  };
}

/**
 * Particles: a fixed pool of sprites (no allocation during play). `max` is the budget for the quality level; when
 * it is spent, new bursts reuse the oldest particles instead of adding more.
 */
export function createParticles(max) {
  const layer = new Container();
  const pool = [];
  let next = 0;
  for (let i = 0; i < max; i++) {
    const s = new Sprite();
    s.anchor.set(0.5);
    s.visible = false;
    layer.addChild(s);
    pool.push({ s, life: 0, ttl: 1, vx: 0, vy: 0, g: 0, spin: 0, scale0: 1, fade: true });
  }
  let alive = 0;
  return {
    layer,
    emit(texture, x, y, { count = 8, speed = 300, spread = Math.PI * 2, angle = 0, ttl = 600, gravity = 900, size = 16, tint = 0xffffff, fade = true } = {}) {
      for (let i = 0; i < count; i++) {
        const p = pool[next];
        next = (next + 1) % pool.length;
        if (!p.s.visible) alive++;
        const a = angle + rand(-spread / 2, spread / 2);
        const v = speed * rand(0.4, 1);
        p.s.texture = texture;
        p.s.tint = tint;
        p.s.position.set(x, y);
        p.s.alpha = 1;
        p.s.rotation = rand(0, Math.PI * 2);
        p.scale0 = (size * rand(0.6, 1.2)) / texture.width;
        p.s.scale.set(p.scale0);
        p.s.visible = true;
        p.vx = Math.cos(a) * v;
        p.vy = Math.sin(a) * v;
        p.g = gravity;
        p.spin = rand(-8, 8);
        p.life = 0;
        p.ttl = ttl * rand(0.7, 1.2);
        p.fade = fade;
      }
    },
    step(dt) {
      if (alive === 0) return;
      const sec = dt / 1000;
      for (const p of pool) {
        if (!p.s.visible) continue;
        p.life += dt;
        if (p.life >= p.ttl) {
          p.s.visible = false;
          alive--;
          continue;
        }
        p.vy += p.g * sec;
        p.s.x += p.vx * sec;
        p.s.y += p.vy * sec;
        p.s.rotation += p.spin * sec;
        const k = p.life / p.ttl;
        if (p.fade) p.s.alpha = 1 - k * k;
        p.s.scale.set(p.scale0 * (1 - 0.5 * k));
      }
    },
    get busy() { return alive > 0; },
    get alive() { return alive; },
  };
}

/** An ambient effect that never ends (falling snow): it keeps the view rendering, capped at `fps`. */
export function createAmbient(spec, texture, width, height) {
  const layer = new Container();
  const flakes = [];
  for (let i = 0; i < spec.count; i++) {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.alpha = rand(0.25, 0.7);
    s.scale.set(rand(6, 14) / texture.width);
    s.position.set(rand(0, width), rand(0, height));
    layer.addChild(s);
    flakes.push({ s, vy: rand(20, 60), sway: rand(0, Math.PI * 2) });
  }
  return {
    layer,
    fps: spec.fps,
    resize(w, h) { width = w; height = h; },
    step(dt) {
      const sec = dt / 1000;
      for (const f of flakes) {
        f.sway += sec;
        f.s.y += f.vy * sec;
        f.s.x += Math.sin(f.sway) * 12 * sec;
        if (f.s.y > height + 10) { f.s.y = -10; f.s.x = rand(0, width); }
      }
    },
  };
}
