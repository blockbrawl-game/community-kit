// look-pixi: the look for PixiJS views (`import { buildAtlas, createParticles } from '@blockbrawl/mode-sdk/look-pixi'`).
// Tiles and the board as textures drawn at display size, a glyph atlas for particles and effects, tweens, pooled
// particles, ambient snow and the winter scene. A vendor, like look and pixi, which it uses (docs/look.md).
import { Rectangle, Texture } from '@blockbrawl/mode-sdk/pixi';
import { BOARD_RIM, CLASSIC_BOARD, boardSize, paintBoard, paintTile } from '@blockbrawl/mode-sdk/look';

export { createAmbient, createParticles, createTweens, ease, rand } from './fx.js';
export { createWinterScene } from './winter.js';

/**
 * Tile and board textures for a cell of `px` device pixels, in the given palette, tile style and board colors.
 * Returns { tiles, board, destroy }.
 */
function drawCellArt(px, palette, look, layout) {
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = px * palette.length;
  tileCanvas.height = px;
  const tg = tileCanvas.getContext('2d');
  palette.forEach((color, i) => paintTile(tg, i * px, 0, px, color, look.tileStyle));
  const tileSource = Texture.from(tileCanvas).source;
  const tiles = palette.map((_, i) => new Texture({ source: tileSource, frame: new Rectangle(i * px, 0, px, px) }));

  const boardCanvas = document.createElement('canvas');
  const size = boardSize(px, layout);
  boardCanvas.width = size.width;
  boardCanvas.height = size.height;
  paintBoard(boardCanvas.getContext('2d'), px, { ...layout, paint: look.board ?? CLASSIC_BOARD });
  const board = Texture.from(boardCanvas);

  return { tiles, board, destroy() { tileSource.destroy(); board.destroy(true); } };
}

// ---- The drawn atlas ----

const G = 96; // one glyph cell, in texture pixels

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function softDisc(g, cx, cy, r, inner = 'rgba(255,255,255,1)') {
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
}

function coin(g, c, m, fill, edge, text, label) {
  g.beginPath(); g.arc(c, m, 32, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = edge; g.stroke();
  g.fillStyle = text; g.font = '30px MyBloque, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, c, m + 1);
}

/** Each glyph draws itself into one G x G cell; (c, m) is its centre, (x, y) its corner. */
const GLYPHS = {
  bonus(g, c, m) { coin(g, c, m, '#ffd23f', '#7a5200', '#5a3a00', '+10'); },
  mult(g, c, m) { coin(g, c, m, '#c77dff', '#4b1677', '#ffffff', 'x2'); },
  trapFrame(g, c, m, x, y) {
    g.strokeStyle = '#ff5d6c'; g.lineWidth = 6; g.setLineDash([10, 8]);
    roundRect(g, x + 8, y + 8, G - 16, G - 16, 12); g.stroke(); g.setLineDash([]);
  },
  dim(g, c, m, x, y) { g.fillStyle = 'rgba(8,12,30,0.5)'; roundRect(g, x + 3, y + 3, G - 6, G - 6, 10); g.fill(); },
  spark(g, c, m) { softDisc(g, c, m, 44); },
  square(g, c, m, x, y) { g.fillStyle = '#fff'; roundRect(g, x + 24, y + 24, G - 48, G - 48, 8); g.fill(); },
  ring(g, c, m) { g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(c, m, 38, 0, Math.PI * 2); g.stroke(); },
  flake(g, c, m) {
    // A six-armed crystal with side branches.
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 5;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      g.beginPath(); g.moveTo(c, m); g.lineTo(c + dx * 40, m + dy * 40); g.stroke();
      for (const at of [18, 29]) {
        for (const side of [-1, 1]) {
          const b = a + side * 0.7;
          g.beginPath(); g.moveTo(c + dx * at, m + dy * at); g.lineTo(c + dx * at + Math.cos(b) * 11, m + dy * at + Math.sin(b) * 11); g.stroke();
        }
      }
    }
  },

  // ---- Winter (Winter Brawl, and the winter theme) ----
  bokeh(g, c, m) { softDisc(g, c, m, 46, 'rgba(255,255,255,0.75)'); },
  dot(g, c, m) { softDisc(g, c, m, 20); },
  shard(g, c, m) {
    g.beginPath(); g.moveTo(c - 6, m - 36); g.lineTo(c + 14, m - 4); g.lineTo(c + 2, m + 36); g.lineTo(c - 14, m + 2); g.closePath();
    const grad = g.createLinearGradient(c - 14, m - 36, c + 14, m + 36);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)'); grad.addColorStop(1, 'rgba(190,230,255,0.7)');
    g.fillStyle = grad; g.fill();
  },
  confetti(g, c, m) { g.fillStyle = '#fff'; g.fillRect(c - 14, m - 7, 28, 14); },
  bubble(g, c, m) {
    // A soap bubble, light so that a tint colours it.
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 5;
    g.beginPath(); g.arc(c, m, 30, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(c - 11, m - 12, 8, 5, -0.7, 0, Math.PI * 2); g.fill();
  },
  drop(g, c, m) {
    g.fillStyle = 'rgba(200,235,255,0.95)';
    g.beginPath(); g.moveTo(c, m - 26); g.quadraticCurveTo(c + 18, m + 4, c, m + 20); g.quadraticCurveTo(c - 18, m + 4, c, m - 26); g.fill();
  },
  snowcap(g, c, m, x, y) {
    // Sits on the top edge of a tile: a white cap with a wavy lower edge.
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(x + 3, y + 22);
    g.quadraticCurveTo(x + 3, y + 3, x + 22, y + 4);
    g.lineTo(x + G - 22, y + 4);
    g.quadraticCurveTo(x + G - 3, y + 3, x + G - 3, y + 22);
    for (let k = 5; k >= 0; k--) {
      const px = x + 3 + ((G - 6) * k) / 5;
      g.quadraticCurveTo(px + 8, y + (k % 2 ? 33 : 25), px, y + 22);
    }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(170,210,255,0.6)'; g.fillRect(x + 10, y + 20, G - 20, 3);
  },
  ice(g, c, m, x, y) {
    // A glassy sheet of ice over a tile.
    const grad = g.createLinearGradient(x, y, x + G, y + G);
    grad.addColorStop(0, 'rgba(225,245,255,0.78)'); grad.addColorStop(1, 'rgba(120,190,255,0.55)');
    g.fillStyle = grad; roundRect(g, x + 4, y + 4, G - 8, G - 8, 12); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(x + 18, y + 30); g.lineTo(x + 34, y + 16); g.moveTo(x + 22, y + 46); g.lineTo(x + 50, y + 18); g.stroke();
  },
  iceCracked(g, c, m, x, y) {
    GLYPHS.ice(g, c, m, x, y);
    g.strokeStyle = 'rgba(30,70,120,0.9)'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(c - 4, m - 4); g.lineTo(x + 14, y + 20);
    g.moveTo(c - 4, m - 4); g.lineTo(x + G - 16, y + 26);
    g.moveTo(c - 4, m - 4); g.lineTo(c + 6, y + G - 12);
    g.moveTo(c - 4, m - 4); g.lineTo(x + 12, y + G - 30);
    g.stroke();
  },
  drift(g, c, m, x, y) {
    // A snow mound filling the cell.
    const grad = g.createLinearGradient(0, y + 10, 0, y + G);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#bcd8f2');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x + 2, y + G - 4);
    g.bezierCurveTo(x + 4, y + 34, x + 26, y + 14, x + 46, y + 22);
    g.bezierCurveTo(x + 62, y + 6, x + G - 4, y + 26, x + G - 2, y + G - 4);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(x + 36, y + 32, 14, 6, -0.4, 0, Math.PI * 2); g.fill();
  },
  gift(g, c, m, x, y) {
    g.fillStyle = '#e8364f'; roundRect(g, x + 16, y + 38, G - 32, G - 48, 6); g.fill();
    GLYPHS.giftLid(g, c, y + 34, x, y);
    g.fillStyle = '#ffd23f'; g.fillRect(c - 6, y + 38, 12, G - 48);
  },
  giftLid(g, c, m, x) {
    g.fillStyle = '#ff5468'; roundRect(g, x + 12, m - 8, G - 24, 16, 5); g.fill();
    g.fillStyle = '#ffd23f'; g.fillRect(c - 6, m - 8, 12, 16);
    g.beginPath(); g.ellipse(c - 13, m - 13, 13, 8, -0.5, 0, Math.PI * 2); g.ellipse(c + 13, m - 13, 13, 8, 0.5, 0, Math.PI * 2); g.fill();
  },
  orn(g, c, m) {
    // A glass bauble, drawn light so that a tint colours it.
    g.fillStyle = '#d0d0d0'; g.fillRect(c - 8, m - 36, 16, 10);
    const grad = g.createRadialGradient(c - 8, m - 4, 4, c, m + 4, 32);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#b9b9b9');
    g.fillStyle = grad; g.beginPath(); g.arc(c, m + 4, 32, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(c - 11, m - 6, 8, 5, -0.6, 0, Math.PI * 2); g.fill();
  },
  bulb(g, c, m) {
    g.fillStyle = '#333'; g.fillRect(c - 6, m - 24, 12, 10);
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(c, m + 2, 13, 19, 0, 0, Math.PI * 2); g.fill();
  },
  cane(g, c, m, x, y) {
    // A candy cane: a white hook with red stripes clipped to it.
    const hook = () => { g.beginPath(); g.moveTo(c + 6, y + G - 8); g.lineTo(c + 6, m - 8); g.arc(c - 8, m - 8, 14, 0, Math.PI, true); };
    g.lineCap = 'round'; g.lineWidth = 14; g.strokeStyle = '#ffffff'; hook(); g.stroke();
    g.globalCompositeOperation = 'source-atop';
    g.strokeStyle = '#e8364f'; g.lineWidth = 6;
    for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(x, y + k * 16); g.lineTo(x + G, y + k * 16 + 30); g.stroke(); }
  },
  star(g, c, m) {
    g.fillStyle = '#ffe27a';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 16 : 40;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      g.lineTo(c + Math.cos(a) * r, m + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  },
};

/** The glyph names buildAtlas draws: particles (spark, square, ring, flake, star, confetti, bubble, ...), the +10 and x2
 * coins, cell overlays (dim, trapFrame, ice) and the winter dressing. */
export const GLYPH_NAMES = Object.keys(GLYPHS);
/** One glyph cell, in texture pixels. */
export const GLYPH_SIZE = G;

/**
 * The textures for a view: `tiles` (one per palette color) and `board`, drawn for the current cell size
 * (setCellSize redraws them; until it is called they are drawn at 64 px), and `glyph` (by name) from the drawn atlas.
 * `look` is { tileStyle, board } from the theme: how tiles are painted and the board's colors. `layout` is the
 * board's { cols, rows, sector, rim } (a 9x9 board of 3x3 sections by default).
 */
export function buildAtlas(palette, look = {}, layout = {}) {
  const board = { cols: 9, sector: 3, rim: BOARD_RIM, ...layout };
  const columns = 8;
  const rows = Math.ceil(GLYPH_NAMES.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * G;
  canvas.height = rows * G;
  const g = canvas.getContext('2d');
  GLYPH_NAMES.forEach((name, i) => {
    const x = (i % columns) * G;
    const y = Math.floor(i / columns) * G;
    g.save();
    g.beginPath();
    g.rect(x, y, G, G);
    g.clip();
    GLYPHS[name](g, x + G / 2, y + G / 2, x, y);
    g.restore();
  });
  const source = Texture.from(canvas).source;
  const glyph = {};
  GLYPH_NAMES.forEach((name, i) => {
    glyph[name] = new Texture({ source, frame: new Rectangle((i % columns) * G, Math.floor(i / columns) * G, G, G) });
  });

  let cellArt = drawCellArt(64, palette, look, board);
  let cellPx = 64;
  const atlas = {
    tiles: cellArt.tiles,
    board: cellArt.board,
    glyph,
    size: G,
    /** Redraws tiles and board for cells of `px` device pixels. Returns true when the textures changed. */
    setCellSize(px) {
      px = Math.max(8, Math.round(px));
      if (px === cellPx) return false;
      // The old textures go a little later: an effect still on screen (a block flying to the board, a tile bursting)
      // holds one for its last frames, and the renderer throws on a destroyed texture. Give everything that stays
      // (board, hands) the new ones at once.
      const old = cellArt;
      setTimeout(() => old.destroy(), 3000);
      cellArt = drawCellArt(px, palette, look, board);
      cellPx = px;
      atlas.tiles = cellArt.tiles;
      atlas.board = cellArt.board;
      return true;
    },
    destroy() { source.destroy(); cellArt.destroy(); },
  };
  return atlas;
}

/** Decodes pack images (look.image) into textures, by name. */
export async function loadTextures(urls) {
  const entries = await Promise.all(Object.entries(urls).map(async ([key, url]) => {
    const element = new Image();
    element.src = url;
    await element.decode();
    return [key, Texture.from(element)];
  }));
  return Object.fromEntries(entries);
}
