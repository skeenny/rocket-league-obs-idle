/*
 * Neon Runner — the neon headline.
 *
 * The text is laid out with the built-in bitmap font, sized to fit, and
 * rendered once into two off-screen layers (soft glow + crisp letters).
 * Per frame it only costs a couple of drawImage calls: a slow breathing
 * glow, an occasional flicker and a rare signal-glitch.
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;
  const U = NR.Utils;
  const Font = NR.Font;

  // face colour per glyph row: icy top, white middle, hot pink bottom
  const FACE = ['#a8f6ff', '#d9fcff', '#ffffff', '#ffffff', '#ffd6f4', '#ff9fe3', '#ff6ad5'];

  const stripBars = (s) => s.replace(/^[\s|]+|[\s|]+$/g, '');

  /** Break a long headline into up to three balanced lines. */
  function wrap(text) {
    const hard = text.split(/\r?\n|\\n/).map((s) => s.trim()).filter(Boolean);
    if (hard.length > 1) return hard.slice(0, 3);
    text = hard[0] || text;

    const words = text.split(/\s+/).filter(Boolean);
    if (Font.measure(text) <= 123 || words.length < 2) return [text];

    const join = (from, to) => stripBars(words.slice(from, to).join(' '));
    const score = (lines) => (lines.some((l) => !l) ? Infinity : Math.max(...lines.map(Font.measure)));

    let best2 = null;
    for (let i = 1; i < words.length; i++) {
      const lines = [join(0, i), join(i)];
      if (!best2 || score(lines) < score(best2)) best2 = lines;
    }
    if (score(best2) <= 185 || words.length < 3) return best2;

    let best3 = best2;
    for (let i = 1; i < words.length - 1; i++) {
      for (let j = i + 1; j < words.length; j++) {
        const lines = [join(0, i), join(i, j), join(j)];
        if (score(lines) < score(best3)) best3 = lines;
      }
    }
    return best3;
  }

  class NeonTitle {
    constructor(text, sub) {
      const T = CFG.TITLE;
      this.lines = wrap(text);
      const widths = this.lines.map(Font.measure);
      const cells = Math.max(1, ...widths);

      const cap = [16, 12, 10][this.lines.length - 1];
      let cell = Math.min(cap, Math.floor(T.maxWidth / cells));
      cell = Math.max(4, cell - (cell % 2));
      const o = Math.max(2, Math.round(cell / 8) * 2); // outline / extrusion step

      const lineH = Font.ROWS * cell;
      const gap = 2 * cell;
      const textW = cells * cell;
      const textH = this.lines.length * lineH + (this.lines.length - 1) * gap;
      const pad = 140;
      const W = textW + pad * 2;
      const H = textH + pad * 2;

      const place = (fn) =>
        this.lines.forEach((line, i) => fn(line, pad + Math.round(((cells - widths[i]) * cell) / 2), pad + i * (lineH + gap)));

      // flat mask of the letters, recoloured for every layer below
      const mask = U.makeCanvas(W, H);
      place((line, x, y) => Font.draw(mask.ctx, line, x, y, cell, '#fff'));

      // --- crisp layer: outline, 3D drop, rim light, shaded face ---
      const base = U.makeCanvas(W, H);
      const b = base.ctx;
      const dark = U.tint(mask.canvas, '#0d0221');
      for (let k = 2; k >= 0; k--) {
        for (let dy = -o; dy <= o; dy += o) for (let dx = -o; dx <= o; dx += o) b.drawImage(dark, k * o + dx, k * o + dy);
      }
      b.drawImage(U.tint(mask.canvas, '#5b0fa8'), 2 * o, 2 * o);
      b.drawImage(U.tint(mask.canvas, '#b01ccf'), o, o);
      b.drawImage(U.tint(mask.canvas, '#29e7ff'), -o / 2, -o / 2);
      place((line, x, y) => {
        Font.forEachCell(line, (cx, cy) => {
          b.fillStyle = FACE[cy];
          b.fillRect(x + cx * cell, y + cy * cell, cell, cell);
          if (cell >= 8) {
            b.fillStyle = 'rgba(90,0,120,0.22)'; // LED-block bevel
            b.fillRect(x + cx * cell, y + (cy + 1) * cell - 2, cell, 2);
          }
        });
      });

      // --- soft layer: pink and violet halo ---
      const glow = U.makeCanvas(W, H);
      const g = glow.ctx;
      const pink = U.tint(mask.canvas, '#ff2e97');
      g.shadowColor = 'rgba(255,46,151,0.95)';
      g.shadowBlur = 36;
      g.drawImage(pink, 0, 0);
      g.drawImage(pink, 0, 0);
      g.shadowColor = 'rgba(140,60,255,0.9)';
      g.shadowBlur = 90;
      g.drawImage(pink, 0, 0);

      this.base = base.canvas;
      this.glow = glow.canvas;
      this.x = Math.round((CFG.WIDTH - W) / 2);
      this.y = Math.round(T.centerY - H / 2);
      this.textW = textW;
      this.textTop = this.y + pad;
      this.textH = textH;
      this.cell = cell;
      this.barY = this.textTop + textH + 2 * o + Math.max(12, cell);

      this.sub = sub ? this._buildSub(sub) : null;

      this.rng = new U.Rng(0x7171);
      this.nextFlicker = 3;
      this.nextGlitch = 6;
      this.slices = [];
    }

    _buildSub(text) {
      const cells = Font.measure(text);
      let cell = Math.min(6, Math.floor(CFG.TITLE.maxWidth / Math.max(1, cells)));
      cell = Math.max(2, cell - (cell % 2));
      const pad = 40;
      const w = cells * cell + pad * 2;
      const h = Font.ROWS * cell + pad * 2;
      const mask = U.makeCanvas(w, h);
      Font.draw(mask.ctx, text, pad, pad, cell, '#fff');
      const out = U.makeCanvas(w, h);
      const c = out.ctx;
      c.shadowColor = 'rgba(41,231,255,0.9)';
      c.shadowBlur = 18;
      c.drawImage(U.tint(mask.canvas, '#29e7ff'), 0, 0);
      c.shadowBlur = 0;
      const dark = U.tint(mask.canvas, '#0d0221');
      for (let dy = -2; dy <= 2; dy += 2) for (let dx = -2; dx <= 2; dx += 2) c.drawImage(dark, dx, dy + 2);
      c.drawImage(U.tint(mask.canvas, '#c9fbff'), 0, 0);
      return { canvas: out.canvas, x: Math.round((CFG.WIDTH - w) / 2), y: this.barY + 22 - pad };
    }

    draw(ctx, time) {
      // breathing glow with an occasional neon-tube flicker
      let glowAlpha = 0.8 + 0.2 * Math.sin(time * 1.9);
      if (time > this.nextFlicker) {
        const t = time - this.nextFlicker;
        if (t < 0.22) glowAlpha *= Math.floor(t * 28) % 2 ? 0.45 : 0.9;
        else this.nextFlicker = time + this.rng.float(4, 11);
      }

      // rare glitch: a few horizontal strips of the letters slip sideways
      if (time > this.nextGlitch) {
        const t = time - this.nextGlitch;
        if (t < 0.16) {
          if (!this.slices.length) {
            for (let i = 0; i < 3; i++) {
              this.slices.push({ y: this.rng.int(0, Math.max(1, this.textH - 24)), h: this.rng.int(2, 6) * 4, dx: this.rng.int(-6, 6) * 4 });
            }
          }
        } else {
          this.slices.length = 0;
          this.nextGlitch = time + this.rng.float(7, 15);
        }
      }

      ctx.globalAlpha = glowAlpha;
      ctx.drawImage(this.glow, this.x, this.y);
      ctx.globalAlpha = 1;
      ctx.drawImage(this.base, this.x, this.y);

      for (const s of this.slices) {
        const sy = this.textTop - this.y + s.y;
        ctx.drawImage(this.base, 0, sy, this.base.width, s.h, this.x + s.dx, this.y + sy, this.base.width, s.h);
      }

      // underline with a running highlight
      const x0 = Math.round((CFG.WIDTH - this.textW) / 2);
      ctx.fillStyle = '#0d0221';
      ctx.fillRect(x0 - 16, this.barY - 4, this.textW + 32, 12);
      ctx.fillStyle = '#ff2e97';
      ctx.fillRect(x0, this.barY, this.textW, 4);
      const run = Math.floor(((time * 380) % (this.textW + 160)) / 4) * 4 - 80;
      const hx = U.clamp(x0 + run, x0, x0 + this.textW);
      const hw = U.clamp(x0 + run + 80, x0, x0 + this.textW) - hx;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(hx, this.barY, hw, 4);
      ctx.fillStyle = '#29e7ff';
      ctx.fillRect(x0 - 12, this.barY - 2, 8, 8);
      ctx.fillRect(x0 + this.textW + 4, this.barY - 2, 8, 8);

      if (this.sub) ctx.drawImage(this.sub.canvas, this.sub.x, this.sub.y);
    }
  }

  NR.NeonTitle = NeonTitle;
})(window.NeonRunner);
