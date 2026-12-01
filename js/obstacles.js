/*
 * Neon Runner — obstacles.
 *
 * Obstacles come in small groups ("clusters").  Every cluster is planned the
 * moment it is created: the planner picks the jump that clears it, which fixes
 * where the car will take off and land, and the next cluster is only allowed
 * to appear far enough behind that landing.  Spacing is random, but a layout
 * the car cannot clear is never generated.
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;
  const U = NR.Utils;
  const P = CFG.PX;

  // gap = [min, max] px between the items of one cluster
  const PATTERNS = [
    { weight: 3.0, items: ['triangle'] },
    { weight: 3.0, items: ['spike'] },
    { weight: 1.4, items: ['spike', 'spike'], gap: [0, 0] },
    { weight: 1.2, items: ['triangle', 'spike'], gap: [28, 48], shuffle: true },
    { weight: 0.8, items: ['triangle', 'triangle'], gap: [12, 28] },
  ];
  const TOTAL_WEIGHT = PATTERNS.reduce((sum, p) => sum + p.weight, 0);

  class ObstacleField {
    constructor(sprites, planner, seed) {
      this.sprites = sprites;
      this.planner = planner;
      this.rng = new U.Rng(seed === undefined ? Math.floor(Math.random() * 0xffffffff) : seed);
      this.clusters = [];
      this.lastLanding = null; // scroll position where the car lands after the newest cluster
      this.glow = U.glow(110, '255,40,70', 0.6);
    }

    _pickPattern() {
      let r = this.rng.float(0, TOTAL_WEIGHT);
      for (const p of PATTERNS) {
        r -= p.weight;
        if (r <= 0) return p;
      }
      return PATTERNS[0];
    }

    _spawn(scroll) {
      const pattern = this._pickPattern();
      const types = pattern.items.slice();
      if (pattern.shuffle && this.rng.chance(0.5)) types.reverse();

      const items = [];
      let cursor = 0;
      let height = 0;
      types.forEach((type, i) => {
        const hit = this.sprites[type].hit;
        if (i > 0) cursor += this.rng.float(pattern.gap[0], pattern.gap[1]);
        items.push({ type, dx: Math.round(cursor), w: hit.w, h: hit.h, seed: this.rng.float(0, 100) });
        cursor = Math.round(cursor) + hit.w;
        height = Math.max(height, hit.h);
      });
      const width = cursor;

      const choice = this.planner.choose(width, height);
      if (!choice) return; // cannot happen with the shipped patterns; never place an unjumpable group

      // earliest point the car may take off again, then the matching world position
      const earliest = this.lastLanding === null ? scroll : this.lastLanding + CFG.SPAWN.rest;
      const extra = this.rng.float(CFG.SPAWN.extraMin, CFG.SPAWN.extraMax);
      let x = earliest + extra - width / 2 + this.planner.carCenter + choice.mid;
      const offscreen = scroll + (this.lastLanding === null ? CFG.SPAWN.first : CFG.WIDTH + 140);
      x = Math.round(Math.max(x, offscreen));

      const takeoff = this.planner.takeoffAt(x, width, choice.mid);
      this.lastLanding = takeoff + choice.plan.total;
      this.clusters.push({ x, width, height, items, plan: choice.plan, takeoff, jumped: false, cleared: false });
    }

    update(scroll) {
      const last = this.clusters[this.clusters.length - 1];
      if (!last || last.x - scroll < CFG.WIDTH + 100) this._spawn(scroll);
      while (this.clusters.length && this.clusters[0].x + this.clusters[0].width - scroll < -300) this.clusters.shift();
    }

    /** The next group the car still has to jump. */
    nextTarget() {
      for (const c of this.clusters) if (!c.jumped) return c;
      return null;
    }

    draw(ctx, scroll, time) {
      const ground = CFG.GROUND_Y;
      for (const c of this.clusters) {
        const cx = c.x - Math.floor(scroll);
        if (cx > CFG.WIDTH + 200) continue;
        for (const it of c.items) {
          const sprite = this.sprites[it.type];
          const x = cx + it.dx - sprite.hit.x;
          const y = ground - sprite.hit.baseline;

          // contact shadow
          ctx.fillStyle = 'rgba(3,10,14,0.45)';
          ctx.fillRect(x + P, ground - P, sprite.w - 2 * P, 2 * P);
          ctx.fillRect(x + 3 * P, ground + P, sprite.w - 6 * P, P);

          if (it.type === 'triangle') {
            const pulse = 0.6 + 0.4 * Math.sin(time * 6 + it.seed);
            const glitch = Math.sin(time * 11 + it.seed * 3) > 0.94;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = pulse;
            ctx.drawImage(this.glow, x + sprite.w / 2 - 110, y + sprite.h / 2 - 100);
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
            const frame = sprite.frames[pulse > 0.82 || glitch ? 1 : 0];
            if (glitch) {
              // signal tearing: the top and bottom halves slip sideways for a moment
              const cut = 14 * P;
              ctx.drawImage(frame, 0, 0, sprite.w, cut, x - 2 * P, y, sprite.w, cut);
              ctx.drawImage(frame, 0, cut, sprite.w, sprite.h - cut, x + P, y + cut, sprite.w, sprite.h - cut);
            } else {
              ctx.drawImage(frame, x, y);
            }
          } else {
            ctx.drawImage(sprite.frames[0], x, y);
            // sharp glint running over the tips
            const g = Math.floor(time * 5 + it.seed) % 9;
            if (g < 4) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(x + (5 + g * 8) * P, y + P, P, 2 * P);
              ctx.fillRect(x + (4 + g * 8) * P, y + 2 * P, 3 * P, P);
            }
          }
        }
      }
    }
  }

  NR.ObstacleField = ObstacleField;
})(window.NeonRunner);
