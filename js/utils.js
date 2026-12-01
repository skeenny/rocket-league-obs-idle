/*
 * Neon Runner — small shared helpers: seeded randomness, canvas factories and
 * the "Pix" pixel-art drawing wrapper used by every procedural asset.
 */
(function (NR) {
  'use strict';

  /* ---------- seeded random numbers (same art on every load) ---------- */

  class Rng {
    constructor(seed) {
      this.state = seed >>> 0;
    }
    /** float in [0, 1) — mulberry32 */
    next() {
      this.state = (this.state + 0x6d2b79f5) >>> 0;
      let t = this.state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    float(a, b) {
      return a + (b - a) * this.next();
    }
    /** integer in [a, b], both inclusive */
    int(a, b) {
      return Math.floor(a + (b - a + 1) * this.next());
    }
    chance(p) {
      return this.next() < p;
    }
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    }
  }

  /* ---------- maths ---------- */

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => t * t * (3 - 2 * t);

  /* ---------- colours ---------- */

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /** Multiply a #rrggbb colour's brightness by f. */
  function shade(hex, f) {
    const c = hexToRgb(hex).map((v) => clamp(Math.round(v * f), 0, 255));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  /* ---------- canvases ---------- */

  function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }

  /** Nearest-neighbour upscale: every art pixel becomes an s × s block. */
  function upscale(src, s) {
    const { canvas, ctx } = makeCanvas(src.width * s, src.height * s);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  /** Copy of a canvas where every opaque pixel is recoloured. */
  function tint(src, color) {
    const { canvas, ctx } = makeCanvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
  }

  /** Soft round light, drawn later with the "lighter" blend mode. */
  function glow(radius, rgb, strength) {
    const { canvas, ctx } = makeCanvas(radius * 2, radius * 2);
    const g = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
    g.addColorStop(0, `rgba(${rgb},${strength})`);
    g.addColorStop(0.35, `rgba(${rgb},${strength * 0.45})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, radius * 2, radius * 2);
    return canvas;
  }

  /**
   * Calls cb(screenX, tileIndex) for every copy of a repeating tile that is
   * visible after the layer has scrolled "scroll" pixels to the left.
   */
  function forTiles(scroll, tileW, viewW, cb) {
    const s = Math.floor(scroll);
    let index = Math.floor(s / tileW);
    for (let x = -(s - index * tileW); x < viewW; x += tileW, index++) cb(x, index);
  }

  /* ---------- pixel-art drawing on a low-resolution context ---------- */

  // 4×4 ordered-dither thresholds
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

  class Pix {
    constructor(ctx) {
      this.ctx = ctx;
    }
    rect(x, y, w, h, color) {
      if (w <= 0 || h <= 0) return;
      this.ctx.fillStyle = color;
      this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }
    dot(x, y, color) {
      this.rect(x, y, 1, 1, color);
    }
    hline(x, y, w, color) {
      this.rect(x, y, w, 1, color);
    }
    vline(x, y, h, color) {
      this.rect(x, y, 1, h, color);
    }
    /** Bresenham line */
    line(x0, y0, x1, y1, color) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0);
      const dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        this.dot(x0, y0, color);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y0 += sy;
        }
      }
    }
    disc(cx, cy, r, color) {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) this.dot(x, y, color);
        }
      }
    }
    ring(cx, cy, r, color) {
      for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
        for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > r - 0.6 && d <= r + 0.4) this.dot(x, y, color);
        }
      }
    }
    /** Ordered-dither fill: density 0 = nothing, 1 = solid. */
    dither(x, y, w, h, color, density) {
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          if (density > BAYER[((y + j) & 3) * 4 + ((x + i) & 3)]) this.dot(x + i, y + j, color);
        }
      }
    }
  }

  NR.Utils = { Rng, clamp, lerp, easeInOut, hexToRgb, shade, makeCanvas, upscale, tint, glow, forTiles, BAYER, Pix };
})(window.NeonRunner);
