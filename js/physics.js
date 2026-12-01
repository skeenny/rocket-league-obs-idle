/*
 * Neon Runner — jump physics and the planner behind the self-driving car.
 *
 * A jump is described in space: how high it goes and how much track passes
 * underneath it.  Because the track moves at a constant speed, that is the
 * same thing as constant gravity plus a take-off impulse:
 *
 *     gravity      = k  × speed²        (k  = 8 × height / length²)
 *     take-off     = s1 × speed         (s1 = 4 × height / length)
 *
 * Working with distance instead of time makes every arc exact and
 * frame-rate independent: the car's height is a closed-form function of how
 * far the world has scrolled since take-off, so a dropped frame in OBS can
 * never make it clip an obstacle.
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;

  class JumpPlan {
    constructor({ name, height, length, boost }) {
      this.name = name;
      this.H = height;
      this.L = length;
      this.boost = boost || 0;
      this.k = (8 * height) / (length * length); // gravity, per px² of travel
      this.s1 = (4 * height) / length; // climb rate at take-off
      this.half = length / 2; // distance to the top of the first arc
      this.peak = height + this.boost;
      if (this.boost > 0) {
        // second impulse fired exactly at the top of the first arc
        this.s2 = Math.sqrt(2 * this.k * this.boost);
        this.total = this.half + this._fallFrom(0);
        this.flipEnd = this.half + this._fallFrom(height * 0.72);
      } else {
        this.s2 = 0;
        this.total = length;
        this.flipEnd = 0;
      }
    }

    /** Distance after the second impulse at which the car is back down at height h. */
    _fallFrom(h) {
      return (this.s2 + Math.sqrt(this.s2 * this.s2 + 2 * this.k * (this.H - h))) / this.k;
    }

    /** Height above the ground after d px of travel. */
    height(d) {
      if (d <= 0 || d >= this.total) return 0;
      if (!this.boost || d <= this.half) return this.s1 * d - (this.k * d * d) / 2;
      const u = d - this.half;
      return this.H + this.s2 * u - (this.k * u * u) / 2;
    }

    /** Climb rate (px up per px forward) — used for the nose-up / nose-down tilt. */
    slope(d) {
      if (d <= 0 || d >= this.total) return 0;
      if (!this.boost || d <= this.half) return this.s1 - this.k * d;
      return this.s2 - this.k * (d - this.half);
    }

    /** Progress 0–1 of the front flip that goes with the second jump. */
    flip(d) {
      if (!this.boost || d <= this.half) return 0;
      return Math.min(1, (d - this.half) / (this.flipEnd - this.half));
    }

    /** [from, to]: the stretch of travel during which the car is higher than h. */
    window(h) {
      if (h >= this.H) return null;
      const root = Math.sqrt(this.s1 * this.s1 - 2 * this.k * h);
      const from = (this.s1 - root) / this.k;
      const to = this.boost ? this.half + this._fallFrom(h) : (this.s1 + root) / this.k;
      return [from, to];
    }
  }

  class Planner {
    constructor() {
      this.plans = CFG.JUMPS.map((j) => new JumpPlan(j));
      this.carLeft = CFG.CAR.x + CFG.CAR.hitLeft;
      this.carRight = CFG.CAR.x + CFG.CAR.hitRight;
      this.carWidth = this.carRight - this.carLeft;
      this.carCenter = (this.carLeft + this.carRight) / 2;
    }

    /**
     * Smallest jump that carries the whole car over an obstacle group of the
     * given size with the configured safety margins.
     * Returns the plan and "mid": the travel distance at which the group must
     * be centred under the car.
     */
    choose(width, height) {
      const need = this.carWidth + width + CFG.SAFETY.slack;
      const over = height + CFG.SAFETY.clearance;
      for (const plan of this.plans) {
        const win = plan.window(over);
        if (win && win[1] - win[0] >= need) return { plan, mid: (win[0] + win[1]) / 2 };
      }
      return null;
    }

    /**
     * World scroll position at which the car has to take off so that a group
     * starting at world x passes exactly under the middle of the safe window.
     */
    takeoffAt(x, width, mid) {
      return x + width / 2 - this.carCenter - mid;
    }
  }

  NR.JumpPlan = JumpPlan;
  NR.Planner = Planner;
})(window.NeonRunner);
