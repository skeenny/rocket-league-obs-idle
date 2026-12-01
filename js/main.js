/*
 * Neon Runner — scene assembly and the frame loop.
 *
 * Reads the URL parameters, builds every procedural asset once, then runs a
 * requestAnimationFrame loop.  There are deliberately no keyboard, mouse or
 * touch listeners: the scene plays itself.
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;
  const U = NR.Utils;
  const Font = NR.Font;

  /** ?text=…&sub=…&speed=…&debug=1 */
  function readOptions() {
    const q = new URLSearchParams(window.location.search);
    const clean = (v, max) => (v || '').replace(/\s*(\r?\n|\\n)\s*/g, '\n').replace(/[ \t]+/g, ' ').trim().slice(0, max);
    const speed = parseFloat(q.get('speed'));
    return {
      text: clean(q.get('text'), 90) || CFG.DEFAULT_TEXT,
      sub: clean(q.get('sub'), 120).replace(/\n/g, ' '),
      speed: Number.isFinite(speed) ? U.clamp(speed, 0.4, 2) : 1,
      debug: q.get('debug') === '1',
      seed: q.has('seed') ? parseInt(q.get('seed'), 10) >>> 0 : undefined,
    };
  }

  /** Faint scanlines and a corner vignette, painted once. */
  function buildOverlay() {
    const { canvas, ctx } = U.makeCanvas(CFG.WIDTH, CFG.HEIGHT);
    ctx.fillStyle = 'rgba(8,0,24,0.07)';
    for (let y = CFG.PX - 1; y < CFG.HEIGHT; y += CFG.PX) ctx.fillRect(0, y, CFG.WIDTH, 1);
    const g = ctx.createRadialGradient(CFG.WIDTH / 2, CFG.HEIGHT / 2, CFG.HEIGHT * 0.45, CFG.WIDTH / 2, CFG.HEIGHT / 2, CFG.WIDTH * 0.62);
    g.addColorStop(0, 'rgba(5,0,16,0)');
    g.addColorStop(1, 'rgba(5,0,16,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CFG.WIDTH, CFG.HEIGHT);
    return canvas;
  }

  /** Lowest point of a convex outline inside the vertical strip x0…x1 (Infinity if outside). */
  function lowestBetween(poly, x0, x1) {
    let low = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (a.x >= x0 && a.x <= x1) low = Math.min(low, a.y);
      for (const x of [x0, x1]) {
        if ((a.x - x) * (b.x - x) < 0) low = Math.min(low, a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
      }
    }
    return low;
  }

  class Scene {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false }); // opaque canvas
      this.ctx.imageSmoothingEnabled = false;
      this.options = options;
      this.speed = CFG.BASE_SPEED * options.speed;

      this.time = 0; // seconds
      this.scroll = 0; // px of track that have passed

      this.sprites = NR.Sprites.build();
      this.background = new NR.Background(this.sprites);
      this.planner = new NR.Planner();
      this.field = new NR.ObstacleField(this.sprites, this.planner, options.seed);
      this.particles = new NR.Particles();
      this.car = new NR.Car(this.sprites, this.particles);
      this.title = new NR.NeonTitle(options.text, options.sub);
      this.overlay = buildOverlay();

      this.stats = { cleared: 0, collisions: 0, tightest: Infinity };
      this.car.onClear = (cluster) => {
        this.stats.cleared++;
        this.background.cheer(this.time, cluster.plan.boost && this.stats.cleared % 2 ? 'FLIP!' : undefined);
      };

      this._frame = this._frame.bind(this);
      this._last = null;
    }

    update(dt) {
      this.time += dt;
      this.scroll += this.speed * dt;
      this.field.update(this.scroll);
      this.car.update(dt, this.scroll, this.speed, this.field);
      this.particles.update(dt);
      this.background.update(dt);
      this._audit();
    }

    /**
     * Bookkeeping only (shown with ?debug=1): measures the gap between the
     * car's tilted outline and every obstacle it passes over, and counts a
     * hit if that gap ever goes negative.  It never does.
     */
    _audit() {
      const poly = this.car.outline();
      for (const c of this.field.clusters) {
        for (const it of c.items) {
          const left = c.x + it.dx - this.scroll;
          const low = lowestBetween(poly, left, left + it.w);
          if (low === Infinity) continue; // not above this obstacle
          const air = low - it.h;
          this.stats.tightest = Math.min(this.stats.tightest, air);
          if (air < 0 && !it.hit) {
            it.hit = true;
            this.stats.collisions++;
          }
        }
      }
    }

    render() {
      const ctx = this.ctx;
      const scroll = this.scroll;
      const time = this.time;
      this.background.drawBack(ctx, scroll, time);
      this.background.drawTrack(ctx, scroll, time);
      this.field.draw(ctx, scroll, time);
      this.car.draw(ctx, scroll, time);
      this.particles.draw(ctx);
      this.background.drawFront(ctx, scroll, time);
      this.title.draw(ctx, time);
      ctx.drawImage(this.overlay, 0, 0);
      if (this.options.debug) this._drawDebug(ctx);
    }

    _drawDebug(ctx) {
      const ground = CFG.GROUND_Y;
      const poly = this.car.outline();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#00ff88';
      ctx.beginPath();
      poly.forEach((pt, i) => (i ? ctx.lineTo(pt.x, ground - pt.y) : ctx.moveTo(pt.x, ground - pt.y)));
      ctx.closePath();
      ctx.stroke();
      for (const c of this.field.clusters) {
        ctx.strokeStyle = '#ffee00';
        for (const it of c.items) ctx.strokeRect(c.x + it.dx - this.scroll, ground - it.h, it.w, it.h);
        ctx.fillStyle = '#ffee00';
        ctx.fillRect(c.takeoff - this.scroll + this.planner.carCenter - 1, ground - 10, 2, 20); // take-off mark
        Font.draw(ctx, c.plan.name, c.x - this.scroll, ground - c.height - 34, 2, '#ffee00');
      }
      const s = this.stats;
      const lines = [
        `CLEARED ${s.cleared}  HITS ${s.collisions}`,
        `TIGHTEST ${Number.isFinite(s.tightest) ? Math.round(s.tightest) : '-'} PX`,
        `SPEED ${Math.round(this.speed)} PX/S`,
      ];
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(20, 20, 420, 92);
      lines.forEach((line, i) => Font.draw(ctx, line, 32, 32 + i * 26, 2, '#00ff88'));
    }

    /** Advance the simulation without drawing (used for automated checks). */
    fastForward(seconds, step) {
      const dt = step || 1 / 60;
      for (let t = 0; t < seconds; t += dt) this.update(dt);
      return Object.assign({ jumps: this.car.jumps }, this.stats);
    }

    _frame(now) {
      if (this._last !== null) {
        // After a pause (hidden source, tab switch) just carry on: never try to catch up.
        const dt = Math.min((now - this._last) / 1000, 0.1);
        this.update(dt);
        this.render();
      }
      this._last = now;
      window.requestAnimationFrame(this._frame);
    }

    start() {
      this.render();
      window.requestAnimationFrame(this._frame);
    }
  }

  /** Crisp pixels at whole-number scales, smooth filtering otherwise. */
  function fitCanvas(canvas) {
    const scale = Math.min(window.innerWidth / CFG.WIDTH, window.innerHeight / CFG.HEIGHT);
    canvas.style.imageRendering = scale >= 1 && Math.abs(scale - Math.round(scale)) < 0.01 ? 'pixelated' : 'auto';
  }

  function boot() {
    const canvas = document.getElementById('scene');
    canvas.width = CFG.WIDTH;
    canvas.height = CFG.HEIGHT;
    fitCanvas(canvas);
    window.addEventListener('resize', () => fitCanvas(canvas));
    const scene = new Scene(canvas, readOptions());
    NR.scene = scene;
    scene.start();
  }

  NR.Scene = Scene;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.NeonRunner);
