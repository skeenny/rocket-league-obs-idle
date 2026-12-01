/*
 * Neon Runner — the self-driving rocket car.
 *
 * There is no input handling anywhere in this project.  Each frame the car
 * looks at the next obstacle group, and takes off at the exact scroll position
 * the planner worked out for it.  While airborne its height comes straight
 * from the jump's closed-form arc (see physics.js).
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;
  const U = NR.Utils;
  const P = CFG.PX;

  class Car {
    constructor(sprites, particles) {
      this.art = sprites.car;
      this.flames = sprites.flame;
      this.particles = particles;

      this.x = CFG.CAR.x;
      this.height = 0; // px above the ground line
      this.angle = 0; // radians, positive = nose down
      this.jump = null; // { plan, start, cluster } while airborne
      this.travel = 0; // px travelled since take-off
      this.landedFor = 1; // seconds since touchdown (drives the squash)
      this.sparkDebt = 0;
      this.gritDebt = 0;
      this.rng = new U.Rng(0xbeef);

      this.jumps = 0;
      this.onLand = null; // callbacks set by the scene
      this.onClear = null;

      this.glowFlame = U.glow(90, '235,90,255', 0.5);
      this.glowUnder = U.glow(120, '255,46,151', 0.32);
      this.glowHead = U.glow(80, '170,240,255', 0.5);
    }

    get airborne() {
      return this.jump !== null;
    }

    /**
     * The four corners of the collision box, following the car's tilt and flip.
     * x is in screen px, y is px above the ground line.
     */
    outline() {
      const a = this.art;
      const pivotX = this.x + a.w / 2;
      const pivotUp = a.baseline - a.h / 2; // pivot height above the wheels
      const left = CFG.CAR.hitLeft - a.w / 2;
      const right = CFG.CAR.hitRight - a.w / 2;
      const half = CFG.CAR.hitHeight / 2;
      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      return [[left, -half], [right, -half], [right, half], [left, half]].map(([lx, ly]) => ({
        x: pivotX + lx * cos - ly * sin,
        y: this.height + pivotUp - (lx * sin + ly * cos),
      }));
    }

    update(dt, scroll, speed, field) {
      // --- AI: take off exactly where the plan says ---
      if (!this.jump) {
        const target = field.nextTarget();
        if (target && scroll >= target.takeoff) {
          target.jumped = true;
          this.jump = { plan: target.plan, start: target.takeoff, cluster: target };
          this.jumps++;
        }
      }

      // --- physics: height is a pure function of distance travelled ---
      if (this.jump) {
        const plan = this.jump.plan;
        this.travel = scroll - this.jump.start;
        if (this.travel >= plan.total) {
          this.jump = null;
          this.travel = 0;
          this.height = 0;
          this.angle = 0;
          this.landedFor = 0;
          this._burstDust(12, speed);
          if (this.onLand) this.onLand();
        } else {
          this.height = plan.height(this.travel);
          // nose up while climbing, nose down while falling; the second jump adds a front flip
          const settle = U.clamp((plan.total - this.travel) / 110, 0, 1); // level out before touchdown
          const tilt = -Math.atan(plan.slope(this.travel)) * 0.4 * settle;
          const flip = plan.flip(this.travel);
          if (flip > 0 && flip < 1) this.angle = Math.PI * 2 * U.easeInOut(flip);
          else if (flip >= 1) this.angle = tilt * U.clamp((this.travel - plan.flipEnd) / 140, 0, 1);
          else this.angle = tilt;
        }
      } else {
        this.landedFor += dt;
      }

      // --- the group is behind us: let the crowd know ---
      for (const c of field.clusters) {
        if (!c.cleared && c.x + c.width - scroll < this.x + CFG.CAR.hitLeft) {
          c.cleared = true;
          if (this.onClear) this.onClear(c);
        }
      }

      // --- grit kicked up by the tyres while they are on the ground ---
      if (!this.jump) {
        this.gritDebt += dt * 26;
        while (this.gritDebt >= 1) {
          this.gritDebt -= 1;
          const r = this.rng;
          const wheel = r.chance(0.7) ? 12 : 48; // mostly the rear wheel
          this.particles.emit('grit', this.x + (wheel + r.float(-3, 2)) * P, CFG.GROUND_Y - P, -speed * r.float(0.35, 0.8), -r.float(30, 190), r.float(0.2, 0.45), r.chance(0.25) ? 2 * P : P, 620);
        }
      }

      // --- booster sparks ---
      this.sparkDebt += dt * (this.jump ? 70 : 42);
      while (this.sparkDebt >= 1) {
        this.sparkDebt -= 1;
        const n = this._nozzle();
        const r = this.rng;
        this.particles.emit('spark', n.x - r.float(40, 110), n.y + r.float(-14, 14), -r.float(180, 520), r.float(-70, 70), r.float(0.22, 0.5), r.chance(0.3) ? 2 * P : P, 60);
      }
    }

    /** Screen position of the booster nozzle, following the car's tilt. */
    _nozzle() {
      const a = this.art;
      const drop = this.jump ? 0 : 2 * P;
      const cx = this.x + a.w / 2;
      const cy = CFG.GROUND_Y - this.height - a.baseline + a.h / 2;
      const lx = a.nozzleX - a.w / 2;
      const ly = a.nozzleY + drop - a.h / 2;
      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      return { x: cx + lx * cos - ly * sin, y: cy + lx * sin + ly * cos };
    }

    _burstDust(count, speed) {
      const r = this.rng;
      const y = CFG.GROUND_Y - this.height - 2 * P;
      for (let i = 0; i < count; i++) {
        const x = this.x + r.float(40, this.art.w - 30);
        this.particles.emit('dust', x, y - P, -speed * r.float(0.3, 0.9), -r.float(40, 220), r.float(0.25, 0.55), r.chance(0.4) ? 2 * P : P, 520);
      }
    }

    draw(ctx, scroll, time) {
      const a = this.art;
      const ground = CFG.GROUND_Y;
      const cx = this.x + a.w / 2;
      const lift = U.clamp(this.height / 300, 0, 1);

      // shadow shrinks and fades as the car rises
      const sw = Math.round((a.w * (0.86 - 0.4 * lift)) / (2 * P)) * 2 * P;
      ctx.fillStyle = `rgba(3,10,14,${0.5 - 0.3 * lift})`;
      ctx.fillRect(cx - sw / 2, ground - P, sw, 2 * P);
      ctx.fillRect(cx - sw / 2 + 3 * P, ground + P, sw - 6 * P, P);

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - lift;
      ctx.drawImage(this.glowUnder, cx - 150, ground - 34, 300, 68);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // squash on touchdown, eased back out
      const k = U.clamp(1 - this.landedFor / 0.16, 0, 1);
      const sy = 1 - 0.12 * k * k;
      const sx = 1 + 0.06 * k * k;

      let frames = a.drive;
      let drop = 2 * P;
      if (this.jump) {
        frames = a.air;
        drop = 0;
      } else if (k === 0 && Math.floor(scroll / 52) % 6 === 0) {
        frames = a.bump;
        drop = P;
      }
      const sprite = frames[Math.floor(scroll / 13) % frames.length];
      const flameSet = this.jump ? this.flames.big : this.flames.small;
      const flame = flameSet[Math.floor(time * 20) % flameSet.length];

      ctx.save();
      ctx.translate(cx, ground - this.height);
      ctx.scale(sx, sy);
      ctx.translate(0, -(a.baseline - a.h / 2));
      ctx.rotate(this.angle);

      const nx = a.nozzleX - a.w / 2;
      const ny = a.nozzleY + drop - a.h / 2;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.glowFlame, nx - 60 - 90, ny - 90);
      ctx.drawImage(this.glowHead, a.w / 2 - 30 - 80, -a.h / 2 + 16 * P + drop - 80);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(flame, nx - flame.width + P, Math.round(ny - flame.height / 2));
      ctx.drawImage(sprite, -a.w / 2, -a.h / 2);
      ctx.restore();
    }
  }

  NR.Car = Car;
})(window.NeonRunner);
