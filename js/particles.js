/*
 * Neon Runner — chunky square particles (boost sparks, jump jets, landing dust).
 * Positions are snapped to the art-pixel grid when drawn.
 */
(function (NR) {
  'use strict';

  const P = NR.CONFIG.PX;

  const RAMPS = {
    spark: ['#ffffff', '#8ff0ff', '#ff5ce1', '#d726ff', '#7b2cff', '#3c1491'],
    jet: ['#ffffff', '#bff6ff', '#29e7ff', '#1a8fb0', '#0f4f6e'],
    dust: ['#d9fff4', '#7fe0c2', '#2ea88c', '#17806f'],
    grit: ['#9fd9c6', '#4f9f8a', '#2a6f62', '#174f48'],
  };

  class Particles {
    constructor(limit) {
      this.limit = limit || 320;
      this.items = [];
    }

    emit(kind, x, y, vx, vy, life, size, gravity) {
      if (this.items.length >= this.limit) this.items.shift();
      this.items.push({ ramp: RAMPS[kind], x, y, vx, vy, life, age: 0, size: size || P, gravity: gravity || 0 });
    }

    update(dt) {
      let n = 0;
      for (const p of this.items) {
        p.age += dt;
        if (p.age >= p.life) continue;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        this.items[n++] = p;
      }
      this.items.length = n;
    }

    draw(ctx) {
      for (const p of this.items) {
        const t = p.age / p.life;
        ctx.fillStyle = p.ramp[Math.min(p.ramp.length - 1, Math.floor(t * p.ramp.length))];
        const s = t > 0.7 && p.size > P ? p.size - P : p.size;
        ctx.fillRect(Math.round(p.x / P) * P, Math.round(p.y / P) * P, s, s);
      }
    }
  }

  NR.Particles = Particles;
})(window.NeonRunner);
