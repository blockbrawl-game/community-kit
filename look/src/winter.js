// The winter scene (the `winter` theme): the heavy end of what a mode client can draw, kept inside the rules of
// docs/rendering.md so it doubles as a performance test.
//
// - Sky: a fragment shader (aurora curtains and twinkling stars over the opponent's half, a warm dusk over yours,
//   split at the board's middle), rendered at half resolution into a texture. High quality redraws it on every
//   ambient frame; low quality draws it once.
// - Hills, pines and a village with lit windows: drawn once into a canvas texture.
// - Snowfall: three depth layers of pooled sprites (far dots, mid crystals, near soft bokeh), all behind the board,
//   pushed by a slow wind with gusts that lean each layer by its depth.
// - Board dressing: a string of twinkling bulbs around the rim (additive glow), a snow pile along the top edge that
//   grows during the match, and candy canes at the bottom corners.
//
// Quality: high or low (flake counts, sky animation). Stress: four times the flakes and the frame rate, for testing.
// Everything comes from the view's glyph atlas, so it all draws in a few batches.
import { Container, Filter, GlProgram, RenderTexture, Sprite, Texture, defaultFilterVert } from '@blockbrawl/mode-sdk/pixi';
import { rand } from './fx.js';

const SKY_FRAGMENT = `
in highp vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp float uTime;
uniform float uSplit;
uniform vec2 uScreen;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
float stars(vec2 px, float size, float density, float t) {
  vec2 cell = floor(px / size);
  float h = hash(cell);
  if (h < 1.0 - density) return 0.0;
  vec2 f = fract(px / size) - 0.5;
  float twinkle = 0.55 + 0.45 * sin(t * (2.0 + h * 3.0) + h * 80.0);
  return twinkle * smoothstep(0.22, 0.0, length(f));
}

void main() {
  vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  vec2 px = uv * uScreen;
  vec3 col;
  if (uv.y < uSplit) {
    // The opponent's half: aurora night.
    float y = uv.y / uSplit;
    col = mix(vec3(0.015, 0.03, 0.10), vec3(0.07, 0.13, 0.30), y);
    float glow = 0.0;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float centre = 0.22 + 0.14 * fk + 0.07 * sin(uv.x * 2.6 + uTime * 0.13 + fk * 2.1) + 0.05 * fbm(vec2(uv.x * 3.0 + fk, uTime * 0.04));
      float curtain = fbm(vec2(uv.x * 9.0 + fk * 3.7, uTime * 0.18 + fk));
      float rays = 0.65 + 0.35 * sin(uv.x * 46.0 + curtain * 6.0 + uTime * 0.5);
      glow += smoothstep(0.16, 0.0, abs(y - centre)) * (0.35 + 0.9 * curtain) * rays;
    }
    vec3 aurora = mix(vec3(0.15, 0.95, 0.62), vec3(0.55, 0.32, 0.95), smoothstep(0.15, 0.65, y));
    col += aurora * glow * 0.5;
    col += vec3(stars(px, 7.0, 0.02, uTime)) * (1.0 - 0.7 * glow) * (1.0 - y * 0.6);
  } else {
    // Your half: a warm dusk.
    float y = (uv.y - uSplit) / (1.0 - uSplit);
    col = mix(vec3(0.16, 0.13, 0.30), vec3(0.62, 0.34, 0.36), smoothstep(0.0, 1.0, y));
    col += vec3(0.30, 0.14, 0.05) * smoothstep(0.55, 1.0, y);
    col += vec3(stars(px, 9.0, 0.012, uTime)) * (1.0 - y) * 0.8;
  }
  finalColor = vec4(col, 1.0);
}
`;

/** Hills, pines and a village with warm windows, drawn once for the bottom of the screen. */
function drawHills(width, height, res) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * res);
  canvas.height = Math.ceil(height * res);
  const g = canvas.getContext('2d');
  g.scale(res, res);
  const hill = (base, amp, color, phase) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, height);
    for (let x = 0; x <= width; x += 8) g.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x / width * 5.2 + phase)) - amp * 0.3 * Math.sin(x / width * 13 + phase * 2));
    g.lineTo(width, height);
    g.closePath();
    g.fill();
  };
  const pine = (x, y, h, color) => {
    g.fillStyle = color;
    for (let k = 0; k < 3; k++) {
      const w = h * (0.5 - k * 0.11);
      const top = y - h + k * h * 0.22;
      g.beginPath(); g.moveTo(x, top); g.lineTo(x - w / 2, top + h * 0.45); g.lineTo(x + w / 2, top + h * 0.45); g.closePath(); g.fill();
    }
    g.fillRect(x - h * 0.04, y - h * 0.12, h * 0.08, h * 0.12);
  };
  hill(height * 0.45, height * 0.25, '#2a2346', 0.4);
  for (let k = 0; k < 9; k++) pine(rand(0, width), height * rand(0.45, 0.6), height * rand(0.25, 0.4), '#1d1a35');
  hill(height * 0.7, height * 0.18, '#3b2f55', 2.1);
  // The village: houses with lit windows and a warm glow.
  for (let k = 0; k < 6; k++) {
    const x = width * (0.08 + k * 0.16) + rand(-10, 10);
    const y = height * rand(0.62, 0.72);
    const w = height * rand(0.16, 0.22);
    const h = w * rand(0.6, 0.8);
    const glow = g.createRadialGradient(x + w / 2, y - h / 2, 2, x + w / 2, y - h / 2, w * 1.4);
    glow.addColorStop(0, 'rgba(255,190,100,0.35)'); glow.addColorStop(1, 'rgba(255,190,100,0)');
    g.fillStyle = glow; g.fillRect(x - w, y - h * 2.5, w * 3, h * 3.5);
    g.fillStyle = '#2b2140'; g.fillRect(x, y - h, w, h);
    g.beginPath(); g.moveTo(x - w * 0.1, y - h); g.lineTo(x + w / 2, y - h - w * 0.45); g.lineTo(x + w * 1.1, y - h); g.closePath();
    g.fillStyle = '#eef4ff'; g.fill();
    g.fillStyle = '#ffd27a';
    g.fillRect(x + w * 0.18, y - h * 0.65, w * 0.2, h * 0.25);
    g.fillRect(x + w * 0.6, y - h * 0.65, w * 0.2, h * 0.25);
  }
  hill(height * 0.9, height * 0.12, '#e9f1ff', 4.0);
  for (let k = 0; k < 5; k++) pine(rand(0, width), height * rand(0.88, 0.98), height * rand(0.3, 0.45), '#24304f');
  return Texture.from(canvas);
}

const QUALITY = {
  high: { far: 200, mid: 170, near: 80, skyLive: true, fps: 30 },
  low: { far: 70, mid: 55, near: 25, skyLive: false, fps: 24 },
};
const BULB_COLORS = [0xff4d5e, 0x3ddc84, 0xffd23f, 0x4fc3ff, 0xff9a3c];

/**
 * @param {{ app: object, atlas: object }} options  app: the view's Pixi Application; atlas: from buildAtlas
 * @returns the scene: `back` (behind the board), `front` (in front of the board and hand), `dressing` (in board
 *   coordinates), and step / resize / setQuality / setStress / setProgress.
 */
export function createWinterScene({ app, atlas }) {
  const glyph = atlas.glyph;
  const back = new Container();
  const front = new Container();
  const dressing = new Container();

  // ---- Sky ----
  const skyFilter = new Filter({
    glProgram: new GlProgram({ vertex: defaultFilterVert, fragment: SKY_FRAGMENT, name: 'winter-sky' }),
    resources: {
      skyUniforms: {
        uTime: { value: 0, type: 'f32' },
        uSplit: { value: 0.5, type: 'f32' },
        uScreen: { value: [1, 1], type: 'vec2<f32>' },
      },
    },
  });
  const skySource = new Sprite(Texture.WHITE);
  skySource.filters = [skyFilter];
  let skyTexture = null;
  const sky = new Sprite();
  const hills = new Sprite();
  back.addChild(sky, hills);

  // ---- Snow ----
  const farLayer = new Container();
  const midLayer = new Container();
  const nearLayer = new Container();
  // All three behind the board: a flake drifting over the cells or the hand hides what the player is reading.
  back.addChild(farLayer, midLayer, nearLayer);
  const flakes = [];

  // ---- Board dressing ----
  const pile = new Container();
  const bulbs = new Container();
  const glows = new Container();
  const canes = new Container();
  dressing.addChild(glows, bulbs, pile, canes);
  const lights = [];

  let quality = 'high';
  let stress = false;
  let width = 1;
  let height = 1;
  let rect = { x: 0, y: 0, size: 1, cell: 1 };
  let time = 0;
  let wind = 0;
  let gust = 0;
  let nextGust = rand(4000, 9000);
  let progress = 0;
  let skyDirty = true;

  function makeFlake(layer) {
    const kind = layer === 'far' ? glyph.dot : layer === 'mid' ? glyph.flake : glyph.bokeh;
    const s = new Sprite(kind);
    s.anchor.set(0.5);
    const size = layer === 'far' ? rand(3, 6) : layer === 'mid' ? rand(7, 13) : rand(16, 32);
    s.scale.set(size / kind.width);
    s.alpha = layer === 'far' ? rand(0.35, 0.65) : layer === 'mid' ? rand(0.6, 0.95) : rand(0.2, 0.42);
    s.position.set(rand(0, width), rand(0, height));
    const f = {
      s,
      depth: layer === 'far' ? 0.35 : layer === 'mid' ? 0.7 : 1,
      vy: layer === 'far' ? rand(14, 28) : layer === 'mid' ? rand(28, 55) : rand(55, 100),
      sway: rand(0, Math.PI * 2),
      swaySpeed: rand(0.6, 1.4),
      amp: layer === 'far' ? 6 : layer === 'mid' ? 14 : 22,
      spin: layer === 'mid' ? rand(-1, 1) : 0,
    };
    (layer === 'far' ? farLayer : layer === 'mid' ? midLayer : nearLayer).addChild(s);
    return f;
  }

  function rebuildSnow() {
    for (const f of flakes) f.s.destroy();
    flakes.length = 0;
    const q = QUALITY[quality];
    const k = stress ? 4 : 1;
    for (const layer of ['far', 'mid', 'near']) for (let n = 0; n < q[layer] * k; n++) flakes.push(makeFlake(layer));
  }

  function renderSky() {
    const w = Math.max(2, Math.ceil(width / 2));
    const h = Math.max(2, Math.ceil(height / 2));
    if (!skyTexture || skyTexture.width !== w || skyTexture.height !== h) {
      skyTexture?.destroy(true);
      skyTexture = RenderTexture.create({ width: w, height: h, resolution: 1 });
      sky.texture = skyTexture;
    }
    skySource.width = w;
    skySource.height = h;
    const u = skyFilter.resources.skyUniforms.uniforms;
    u.uTime = time / 1000;
    u.uSplit = Math.min(0.9, Math.max(0.1, (rect.y + rect.size / 2) / height));
    u.uScreen = [w, h];
    app.renderer.render({ container: skySource, target: skyTexture, clear: true });
    sky.width = width;
    sky.height = height;
    skyDirty = false;
  }

  function buildDressing() {
    pile.removeChildren().forEach((c) => c.destroy());
    canes.removeChildren().forEach((c) => c.destroy());
    bulbs.removeChildren().forEach((c) => c.destroy());
    glows.removeChildren().forEach((c) => c.destroy());
    lights.length = 0;
    const { size, cell } = rect;
    const out = cell * 0.24; // the string hangs just outside the rim
    const step = cell * 0.72;
    const points = [];
    const edge = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.round(len / step));
      for (let k = 0; k < n; k++) points.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    };
    edge(-out, -out, size + out, -out);
    edge(size + out, -out, size + out, size + out);
    edge(size + out, size + out, -out, size + out);
    edge(-out, size + out, -out, -out);
    points.forEach(([x, y], k) => {
      const color = BULB_COLORS[k % BULB_COLORS.length];
      const glow = new Sprite(glyph.bokeh);
      glow.anchor.set(0.5);
      glow.position.set(x, y);
      glow.width = glow.height = cell * 0.9;
      glow.tint = color;
      glow.blendMode = 'add';
      glows.addChild(glow);
      const bulb = new Sprite(glyph.bulb);
      bulb.anchor.set(0.5);
      bulb.position.set(x, y);
      bulb.width = bulb.height = cell * 0.34;
      bulb.tint = color;
      bulbs.addChild(bulb);
      lights.push({ glow, bulb, k });
    });
    // The snow pile on the top edge: one mound per cell, grown by setProgress.
    for (let k = 0; k < 10; k++) {
      const mound = new Sprite(glyph.drift);
      mound.anchor.set(0.5, 1);
      mound.position.set(-cell * 0.1 + (k * (size + cell * 0.2)) / 9, -cell * 0.08);
      mound.width = cell * 1.25;
      pile.addChild(mound);
    }
    for (const side of [0, 1]) {
      const cane = new Sprite(glyph.cane);
      cane.anchor.set(0.5, 1);
      cane.position.set(side ? size + cell * 0.25 : -cell * 0.25, size + cell * 0.35);
      cane.width = cane.height = cell * 1.3;
      cane.scale.x *= side ? -1 : 1;
      canes.addChild(cane);
    }
    setProgress(progress);
  }

  function setProgress(k) {
    progress = Math.max(0, Math.min(1, k));
    pile.children.forEach((mound, n) => {
      mound.height = rect.cell * (0.25 + 0.55 * progress) * (0.8 + 0.4 * Math.abs(Math.sin(n * 1.7)));
    });
  }

  return {
    back,
    front,
    dressing,
    get fps() { return stress ? 60 : QUALITY[quality].fps; },
    get flakeCount() { return flakes.length; },
    get quality() { return quality; },
    get stress() { return stress; },

    /** Screen size, and the board's rectangle (its cells, without the rim) in screen pixels. */
    resize(w, h, board) {
      width = w;
      height = h;
      rect = board;
      hills.texture?.destroy(true);
      const hillH = Math.round(h * 0.24);
      hills.texture = drawHills(w, hillH, Math.min(window.devicePixelRatio || 1, 2));
      hills.position.set(0, h - hillH);
      hills.width = w;
      hills.height = hillH;
      rebuildSnow();
      buildDressing();
      skyDirty = true;
      renderSky();
    },

    setQuality(q) { quality = q; rebuildSnow(); skyDirty = true; },
    setStress(on) { stress = on; rebuildSnow(); },
    setProgress,

    step(dt) {
      time += dt;
      const sec = dt / 1000;
      // Wind: a slow swell, plus a gust now and then.
      nextGust -= dt;
      if (nextGust <= 0) {
        gust = rand(50, 110) * (Math.random() < 0.5 ? -1 : 1);
        nextGust = rand(6000, 12000);
      }
      gust *= Math.pow(0.55, sec);
      wind = 14 * Math.sin(time / 3300) + gust;
      for (const f of flakes) {
        f.sway += f.swaySpeed * sec;
        f.s.y += f.vy * sec;
        f.s.x += (wind * f.depth + Math.sin(f.sway) * f.amp) * sec;
        if (f.spin) f.s.rotation += f.spin * sec;
        if (f.s.y > height + 20) { f.s.y = -20; f.s.x = rand(0, width); }
        if (f.s.x < -30) f.s.x += width + 60;
        else if (f.s.x > width + 30) f.s.x -= width + 60;
      }
      // The lights: a chase pattern that changes ten times a second, with a little flicker.
      const phase = Math.floor(time / 100);
      for (const light of lights) {
        const on = (light.k + phase) % 3 === 0 ? 1 : 0.45 + 0.1 * Math.random();
        light.glow.alpha = 0.25 + 0.55 * on;
        light.bulb.alpha = 0.55 + 0.45 * on;
      }
      if (QUALITY[quality].skyLive || stress || skyDirty) renderSky();
    },

    destroy() {
      skyTexture?.destroy(true);
      hills.texture?.destroy(true);
      back.destroy({ children: true });
      front.destroy({ children: true });
      dressing.destroy({ children: true });
      skySource.destroy();
    },
  };
}
