// Tiles and boards, painted with the 2D canvas at the size they are shown, so they stay sharp at any resolution and
// need no images. A theme picks the tile style and the board colors (docs/look.md).

/** The rim around a board's cells, in cells. */
export const BOARD_RIM = 0.1;

/** The classic board: navy rim and bed, blue sectors. A board cosmetic replaces the colors. */
export const CLASSIC_BOARD = { rim: '#1b2754', bed: '#26366f', light: '#3a4f99', dark: '#2d407f' };

/** `hex` lightened (amount > 0) or darkened (amount < 0), as an rgb() string. */
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount)));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

/** One bevelled tile filling a px-sized square at (x, y): dark edge, light top-left and dark bottom-right bevels, face. */
function paintBevelTile(g, x, y, px, color) {
  const e = Math.max(1, px * 0.04); // outline
  const b = Math.max(2, px * 0.13); // bevel
  const r = px * 0.12;
  g.fillStyle = shade(color, -0.55);
  g.beginPath(); g.roundRect(x, y, px, px, r); g.fill();
  const ix = x + e, iy = y + e, iw = px - e * 2;
  // Bevels: the lit top-left half, then the shaded bottom-right half over it.
  g.fillStyle = shade(color, 0.38);
  g.beginPath(); g.roundRect(ix, iy, iw, iw, r * 0.8); g.fill();
  g.fillStyle = shade(color, -0.3);
  g.beginPath(); g.moveTo(ix + iw, iy); g.lineTo(ix + iw, iy + iw); g.lineTo(ix, iy + iw); g.closePath(); g.fill();
  // Face with a gentle vertical gradient.
  const fx = ix + b, fy = iy + b, fw = iw - b * 2;
  const grad = g.createLinearGradient(0, fy, 0, fy + fw);
  grad.addColorStop(0, shade(color, 0.12));
  grad.addColorStop(1, shade(color, -0.08));
  g.fillStyle = grad;
  g.fillRect(fx, fy, fw, fw);
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.fillRect(fx, fy, fw, Math.max(1, fw * 0.12));
}

/** A neon tile: a dark face and a bright rim in the tile's color. */
function paintGlowTile(g, x, y, px, color) {
  const r = px * 0.16;
  const e = Math.max(2, px * 0.09);
  g.fillStyle = shade(color, -0.78);
  g.beginPath(); g.roundRect(x + 1, y + 1, px - 2, px - 2, r); g.fill();
  g.lineWidth = e;
  g.strokeStyle = color;
  g.beginPath(); g.roundRect(x + e, y + e, px - e * 2, px - e * 2, r * 0.8); g.stroke();
  g.lineWidth = Math.max(1, e * 0.35);
  g.strokeStyle = shade(color, 0.6);
  g.beginPath(); g.roundRect(x + e, y + e, px - e * 2, px - e * 2, r * 0.8); g.stroke();
  const c = x + px / 2;
  const m = y + px / 2;
  const glow = g.createRadialGradient(c, m, 0, c, m, px * 0.4);
  glow.addColorStop(0, shade(color, -0.2).replace('rgb', 'rgba').replace(')', ',0.55)'));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(x, y, px, px);
}

/** A cut stone: four facets around a bright table. */
function paintGemTile(g, x, y, px, color) {
  const e = Math.max(1, px * 0.04);
  const t = px * 0.28;
  const x0 = x + e, y0 = y + e, x1 = x + px - e, y1 = y + px - e;
  const facet = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
  g.fillStyle = shade(color, -0.6);
  g.beginPath(); g.roundRect(x, y, px, px, px * 0.08); g.fill();
  facet([[x0, y0], [x1, y0], [x1 - t, y0 + t], [x0 + t, y0 + t]], shade(color, 0.45));
  facet([[x1, y0], [x1, y1], [x1 - t, y1 - t], [x1 - t, y0 + t]], shade(color, -0.15));
  facet([[x1, y1], [x0, y1], [x0 + t, y1 - t], [x1 - t, y1 - t]], shade(color, -0.4));
  facet([[x0, y1], [x0, y0], [x0 + t, y0 + t], [x0 + t, y1 - t]], shade(color, 0.15));
  facet([[x0 + t, y0 + t], [x1 - t, y0 + t], [x1 - t, y1 - t], [x0 + t, y1 - t]], shade(color, 0.05));
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.moveTo(x0 + t, y0 + t); g.lineTo(x0 + t + px * 0.16, y0 + t); g.lineTo(x0 + t, y0 + t + px * 0.16); g.closePath(); g.fill();
}

/** A flat, pixel-art tile: one color with a hard light edge and a hard dark edge. */
function paintFlatTile(g, x, y, px, color) {
  const b = Math.max(1, Math.round(px * 0.1));
  g.fillStyle = shade(color, -0.5);
  g.fillRect(x, y, px, px);
  g.fillStyle = color;
  g.fillRect(x + b, y + b, px - b * 2, px - b * 2);
  g.fillStyle = shade(color, 0.4);
  g.fillRect(x + b, y + b, px - b * 2, b);
  g.fillRect(x + b, y + b, b, px - b * 2);
}

/** The tile painters by style name: 'bevel' (the game's own tile), 'glow', 'gem' and 'flat'. */
export const TILE_PAINTERS = { bevel: paintBevelTile, glow: paintGlowTile, gem: paintGemTile, flat: paintFlatTile };
export const TILE_STYLES = Object.keys(TILE_PAINTERS);

/** Paints one tile of `color` (#rrggbb) in a px-sized square at (x, y), in `style` (bevel when unknown). */
export function paintTile(g, x, y, px, color, style = 'bevel') {
  (TILE_PAINTERS[style] ?? paintBevelTile)(g, x, y, px, color);
}

/** The board's size in pixels for cells of `cellPx`: the cells plus the rim on each side. */
export function boardSize(cellPx, { cols = 9, rows = cols, rim = BOARD_RIM } = {}) {
  const r = Math.round(cellPx * rim);
  return { width: cellPx * cols + r * 2, height: cellPx * rows + r * 2, rim: r };
}

/**
 * A board at `cellPx` per cell, from (0, 0): rounded rim, the bed, and the cells in square sectors of `sector` cells
 * in alternating shades (3 for a 9x9 board of 3x3 sections). `paint` is { rim, bed, light, dark }.
 */
export function paintBoard(g, cellPx, { cols = 9, rows = cols, sector = 3, rim = BOARD_RIM, paint = CLASSIC_BOARD } = {}) {
  const size = boardSize(cellPx, { cols, rows, rim });
  g.fillStyle = paint.rim;
  g.beginPath(); g.roundRect(0, 0, size.width, size.height, size.rim * 2); g.fill();
  g.fillStyle = paint.bed;
  g.fillRect(size.rim, size.rim, cellPx * cols, cellPx * rows);
  const gap = Math.max(1, Math.round(cellPx * 0.04));
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const light = (Math.floor(x / sector) + Math.floor(y / sector)) % 2 === 1;
      g.fillStyle = light ? paint.light : paint.dark;
      g.fillRect(size.rim + x * cellPx + gap / 2, size.rim + y * cellPx + gap / 2, cellPx - gap, cellPx - gap);
    }
  }
  return size;
}
