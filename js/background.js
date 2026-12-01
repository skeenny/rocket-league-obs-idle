/*
 * Neon Runner — the world: night sky, skyline, stadium, track and basement.
 *
 * Each layer is painted once into a repeating tile at art resolution, scaled
 * up, and then just blitted every frame at its own parallax speed.  Only the
 * small moving details (screens, fans, lamps, steam) are drawn per frame.
 */
(function (NR) {
  'use strict';

  const CFG = NR.CONFIG;
  const U = NR.Utils;
  const Font = NR.Font;
  const P = CFG.PX;
  const VIEW_W = CFG.WIDTH;

  /* ================= sky (static) ================= */

  function buildSky(rng) {
    const w = CFG.ART_W;
    const h = CFG.ROWS.track + 2;
    const { canvas, ctx } = U.makeCanvas(w, h);
    const stops = ['#06010f', '#0a0220', '#11052e', '#1a0940', '#260d55', '#36126b', '#4c177f', '#691c90', '#8c229b', '#b32a9c', '#d93594'].map(U.hexToRgb);
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const f = Math.pow(U.clamp(y / (h - 1), 0, 1), 1.45) * (stops.length - 1);
      const base = Math.floor(f);
      const mix = U.clamp((f - base - 0.25) / 0.5, 0, 1); // dither only in the middle of each band
      for (let x = 0; x < w; x++) {
        const idx = Math.min(stops.length - 1, base + (mix > U.BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0));
        const o = (y * w + x) * 4;
        img.data[o] = stops[idx][0];
        img.data[o + 1] = stops[idx][1];
        img.data[o + 2] = stops[idx][2];
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const p = new U.Pix(ctx);
    for (let i = 0; i < 150; i++) {
      const y = Math.floor(Math.pow(rng.next(), 1.7) * 118);
      p.dot(rng.int(0, w - 1), y, rng.pick(['#ffffff', '#bfe9ff', '#ffc9f1', '#8f7fd0', '#6a5ab0', '#6a5ab0']));
    }
    for (let i = 0; i < 8; i++) {
      const x = rng.int(6, w - 7);
      const y = rng.int(4, 60);
      const c = rng.pick(['#bfe9ff', '#ffc9f1']);
      p.hline(x - 1, y, 3, c);
      p.vline(x, y - 1, 3, c);
      p.dot(x, y, '#ffffff');
    }

    // small pink moon, tucked into the corner so it never sits behind the headline
    const mx = 449;
    const my = 24;
    for (let y = -10; y <= 10; y++) {
      for (let x = -10; x <= 10; x++) {
        const d = Math.hypot(x, y);
        if (d > 9.6) continue;
        let c = '#ffe3f7';
        if (x + y > 5 || (x + y > 1 && (x + y) & 1)) c = '#f5a9df';
        if (x + y > 10) c = '#d77fc8';
        p.dot(mx + x, my + y, c);
      }
    }
    p.disc(mx - 3, my - 3, 1.6, '#f5a9df');
    p.disc(mx + 2, my + 1, 1.1, '#e58fd2');
    p.dot(mx - 5, my + 3, '#f5a9df');

    const twinkles = [];
    for (let i = 0; i < 28; i++) {
      twinkles.push({
        x: rng.int(0, w - 1) * P,
        y: Math.floor(Math.pow(rng.next(), 1.5) * 105) * P,
        speed: rng.float(1.2, 3.6),
        phase: rng.float(0, 6.28),
        color: rng.pick(['#ffffff', '#bfe9ff', '#ffc9f1']),
      });
    }
    return { canvas: U.upscale(canvas, P), twinkles };
  }

  /* ================= far skyline ================= */

  function buildSkyline(rng) {
    const w = 480;
    const h = 50;
    const { canvas, ctx } = U.makeCanvas(w, h);
    const p = new U.Pix(ctx);
    const windows = ['#7a2a70', '#1e6f8a', '#4a3aa0', '#8a7030', '#7a2a70', '#ff5fae', '#29b8d8'];
    const beacons = [];
    let x = 0;
    while (x < w) {
      let bw = rng.int(9, 22);
      if (x + bw > w - 8) bw = w - x;
      const top = rng.int(7, 36);
      const col = rng.pick(['#0c0424', '#10062d', '#140836']);
      p.rect(x, top, bw, h - top, col);
      p.vline(x, top, h - top, U.shade(col, 1.5));
      if (bw > 10 && rng.chance(0.4)) {
        const sw = rng.int(3, bw - 6);
        p.rect(x + rng.int(2, bw - sw - 2), top - rng.int(2, 4), sw, 4, col);
      }
      if (rng.chance(0.3)) {
        const ax = x + rng.int(2, bw - 3);
        const ah = rng.int(4, 8);
        p.vline(ax, top - ah, ah, '#20104f');
        beacons.push({ x: ax, y: top - ah - 1, phase: rng.float(0, 6.28) });
      }
      for (let wy = top + 2; wy < h - 9; wy += 3) {
        for (let wx = x + 2; wx < x + bw - 1; wx += 2) if (rng.chance(0.1)) p.dot(wx, wy, rng.pick(windows));
      }
      x += bw + (rng.chance(0.2) ? rng.int(1, 3) : 0);
    }
    p.rect(0, h - 8, w, 8, '#0c0424');
    return { canvas: U.upscale(canvas, P), w: w * P, y: CFG.ROWS.skyline * P, factor: CFG.PARALLAX.skyline, beacons };
  }

  /* ================= stadium ================= */

  const AD_WORDS = ['%TTS', '!discord', '!RLUA', '!steam', '!sr', 'Тут', 'Може', 'Бути', 'Ваша', 'Реклама', ':)'];
  const AD_COLORS = ['#ff2e97', '#29e7ff', '#b026ff', '#ffd23f'];

  function buildStadium(rng) {
    const w = 720;
    const h = CFG.ROWS.track - CFG.ROWS.stadium; // 92
    const { canvas, ctx } = U.makeCanvas(w, h);
    const p = new U.Pix(ctx);
    const crowdBase = ['#3a2a80', '#463394', '#553fae', '#2d2068', '#4a2a8a', '#3b2f9a'];
    const crowdAccent = ['#ff2e97', '#29e7ff', '#ffd23f', '#ff8a1f', '#f4f0ff', '#b026ff'];

    p.rect(0, 8, w, h - 8, '#150a36');

    // roof truss with a pink light strip under it
    p.rect(0, 8, w, 6, '#1d1048');
    p.hline(0, 8, w, '#6d55c4');
    p.hline(0, 13, w, '#3d2a86');
    for (let x = 0; x < w; x += 12) {
      p.line(x, 12, x + 5, 9, '#4a35a0');
      p.line(x + 6, 9, x + 11, 12, '#4a35a0');
    }
    p.hline(0, 14, w, '#ff2e97');
    for (let x = 0; x < w; x += 6) p.dot(x, 14, '#ffd0ea');

    // floodlight banks on the roof edge
    const lamps = [];
    for (let x = 60; x < w; x += 120) {
      p.rect(x - 1, 4, 2, 4, '#3d2a86');
      p.rect(x - 8, 0, 16, 4, '#0b0520');
      for (let i = 0; i < 7; i++) p.rect(x - 7 + i * 2, 1, 1, 2, i % 2 ? '#ffffff' : '#bfe9ff');
      lamps.push({ x, y: 2 });
    }

    // crowd: one or two pixels of head, a darker pixel of body
    const crowd = (y0, y1, stepX, stepY, headW) => {
      for (let y = y0, row = 0; y + 1 < y1; y += stepY, row++) {
        for (let x = row % 2 ? Math.floor(stepX / 2) : 0; x < w; x += stepX) {
          if (!rng.chance(0.88)) continue;
          const head = rng.chance(0.13) ? rng.pick(crowdAccent) : rng.pick(crowdBase);
          p.rect(x, y, headW, 1, head);
          p.rect(x, y + 1, headW, 1, U.shade(head, 0.55));
        }
      }
    };
    p.rect(0, 15, w, 27, '#170b3a');
    p.rect(0, 15, w, 3, '#100730'); // roof shadow
    crowd(18, 42, 2, 2, 1);
    p.hline(0, 29, w, '#2c1c6a');

    // LED ribbon between the tiers
    p.rect(0, 42, w, 5, '#0b0520');
    for (let x = 0, i = 0; x < w; x += 24, i++) {
      const c = ['#ff2e97', '#29e7ff', '#b026ff'][i % 3];
      p.rect(x + 2, 43, 20, 3, c);
      for (let k = 0; k < 6; k++) p.dot(x + 3 + rng.int(0, 17), 44, '#0b0520');
    }

    p.rect(0, 47, w, 29, '#1a0d42');
    crowd(48, 76, 3, 3, 2);
    p.hline(0, 62, w, '#33217a');

    // stairs, tunnels and roof pillars
    for (let x = 0; x < w; x += 120) {
      for (let y = 15; y < 76; y++) {
        if (y >= 42 && y < 47) continue;
        p.rect(x + 28, y, 4, 1, y % 2 ? '#0f0728' : '#24155a');
      }
      p.rect(x + 24, 52, 12, 8, '#07030f');
      p.hline(x + 24, 52, 12, '#29e7ff');
      p.rect(x + 26, 54, 8, 6, '#0d1d3d');
      p.rect(x + 88, 14, 3, 62, '#24155a');
      p.vline(x + 88, 14, 62, '#4b36a3');
    }

    // advertising boards along the pitch wall
    p.hline(0, 76, w, '#7d68d0');
    p.rect(0, 77, w, 15, '#0e0726');
    for (let i = 0; i < AD_WORDS.length; i++) {
      const left = Math.floor((i * w) / AD_WORDS.length);
      const right = Math.floor(((i + 1) * w) / AD_WORDS.length);
      const x = left + 1;
      const boardW = right - left - 2;
      const c = AD_COLORS[i % AD_COLORS.length];
      p.rect(x, 78, boardW, 12, c);
      p.rect(x + 1, 79, boardW - 2, 10, '#0a0420');
      const word = AD_WORDS[i];
      Font.draw(ctx, word, x + Math.floor((boardW - Font.measure(word)) / 2), 81, 1, c);
    }
    p.hline(0, 91, w, '#05020d');

    // two big screens hanging from the roof (their picture is drawn live)
    const screens = [];
    for (const x of [140, 500]) {
      p.vline(x + 9, 13, 5, '#3d2a86');
      p.vline(x + 55, 13, 5, '#3d2a86');
      p.rect(x, 17, 64, 27, '#0a0518');
      p.hline(x, 17, 64, '#6d55c4');
      p.vline(x, 17, 27, '#3d2a86');
      p.rect(x + 2, 19, 60, 23, '#05020d');
      screens.push({ x: x + 2, y: 19, w: 60, h: 23 });
    }

    return {
      canvas: U.upscale(canvas, P),
      w: w * P,
      y: CFG.ROWS.stadium * P,
      factor: CFG.PARALLAX.stadium,
      lamps,
      screens,
    };
  }

  /* ================= track ================= */

  function buildTrack(rng) {
    const w = 480;
    const h = CFG.ROWS.basement - CFG.ROWS.track; // 36
    const { canvas, ctx } = U.makeCanvas(w, h);
    const p = new U.Pix(ctx);

    // far metal border
    p.hline(0, 0, w, '#9aa0c0');
    p.rect(0, 1, w, 2, '#5a5f80');
    p.hline(0, 3, w, '#33364f');
    p.hline(0, 4, w, '#141528');
    for (let x = 4; x < w; x += 16) {
      p.dot(x, 1, '#c5cae6');
      p.dot(x, 2, '#33364f');
    }
    for (let x = 14; x < w; x += 32) p.rect(x, 2, 8, 1, '#ff2e97');

    // cyber-grass: mown bands, grid seams, glowing lane lines
    for (let x = 0; x < w; x += 40) {
      const light = (x / 40) % 2 === 0;
      p.rect(x, 5, 40, 25, light ? '#0f4a44' : '#0b3b39');
      p.vline(x, 5, 25, '#15695b');
    }
    p.rect(0, 5, w, 1, '#072a2b');
    p.dither(0, 6, w, 2, '#072a2b', 0.5);
    for (let i = 0; i < 620; i++) {
      const x = rng.int(0, w - 1);
      const y = rng.int(6, 29);
      p.dot(x, y, rng.pick(['#1a6b5e', '#1a6b5e', '#08302e', '#23826f']));
      if (rng.chance(0.25)) p.dot(x, y - 1, '#2ea88c');
    }
    p.hline(0, 9, w, '#2ff3c9');
    for (let x = 0; x < w; x += 20) p.rect(x, 9, 4, 1, '#12564f');
    p.hline(0, 28, w, '#2ff3c9');
    p.hline(0, 29, w, '#178a78');

    // boost pads set into the grass
    const pads = [];
    for (const x of [120, 360]) {
      p.rect(x - 9, 15, 18, 5, '#0b1f24');
      p.rect(x - 7, 14, 14, 7, '#0b1f24');
      p.rect(x - 7, 15, 14, 5, '#ff8a1f');
      p.rect(x - 5, 16, 10, 3, '#ffd23f');
      p.rect(x - 2, 17, 4, 1, '#ffffff');
      pads.push({ x, y: 17 });
    }

    // near metal border with a hazard strip
    p.hline(0, 30, w, '#b0b6d6');
    p.hline(0, 31, w, '#6a6f90');
    for (let x = 0; x < w; x++) {
      for (let y = 32; y <= 33; y++) p.dot(x, y, (x + (y - 32)) % 8 < 4 ? '#ff2e97' : '#16172b');
    }
    p.hline(0, 34, w, '#3f4260');
    p.hline(0, 35, w, '#0c0c1a');
    for (let x = 8; x < w; x += 24) p.dot(x, 31, '#d9ddf2');

    return { canvas: U.upscale(canvas, P), w: w * P, y: CFG.ROWS.track * P, factor: CFG.PARALLAX.track, pads };
  }

  /* ================= basement ================= */

  function buildBasement(rng) {
    const w = 480;
    const h = CFG.ART_H - CFG.ROWS.basement; // 66
    const { canvas, ctx } = U.makeCanvas(w, h);
    const p = new U.Pix(ctx);

    // concrete wall, panel seams, grime
    p.rect(0, 0, w, h, '#1b1730');
    for (let i = 0; i < 900; i++) p.dot(rng.int(0, w - 1), rng.int(5, 57), rng.pick(['#171329', '#211c3a', '#15112a']));
    p.dither(0, 5, w, 5, '#0d0a1c', 0.5);
    p.dither(0, 50, w, 8, '#0f0c20', 0.4);
    for (let x = 0; x < w; x += 60) {
      p.vline(x, 5, 53, '#110e22');
      p.vline(x + 1, 5, 53, '#262042');
      for (const y of [8, 30, 54]) p.dot(x + 3, y, '#3d3760');
    }
    p.hline(0, 31, w, '#110e22');
    p.hline(0, 32, w, '#231d3d');

    // concrete lip under the track
    p.hline(0, 0, w, '#07060f');
    p.rect(0, 1, w, 3, '#4a4563');
    p.hline(0, 1, w, '#6a6485');
    p.hline(0, 4, w, '#0b0916');
    for (let i = 0; i < 40; i++) p.dot(rng.int(0, w - 1), rng.int(2, 3), '#353049');

    // stencilled wall markings
    const labels = [['SECTOR B2', 30, 44], ['VENT 04', 140, 46], ['KEEP CLEAR', 268, 46], ['B-07', 410, 44]];
    for (const [text, x, y] of labels) Font.draw(ctx, text, x, y, 1, '#3a3460');

    // sagging cables
    for (const [x0, x1, sag] of [[10, 110, 9], [180, 300, 12], [330, 470, 8]]) {
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / (x1 - x0);
        p.dot(x, 6 + Math.round(4 * sag * t * (1 - t)), '#090713');
      }
    }

    // main pipe with flanges and hangers
    const pipe = ['#2e2a4a', '#716c99', '#5a5583', '#474270', '#37325a', '#28244a', '#191631'];
    pipe.forEach((c, i) => p.hline(0, 10 + i, w, c));
    for (let x = 20; x < w; x += 80) {
      p.rect(x, 5, 2, 5, '#2b2746');
      p.rect(x - 2, 9, 6, 9, '#7d78a8');
      p.vline(x - 2, 9, 9, '#a6a1cc');
      p.vline(x + 3, 9, 9, '#4f4a78');
      p.dot(x, 10, '#2b2746');
      p.dot(x, 16, '#2b2746');
    }

    // thin coloured pipes
    p.hline(0, 21, w, '#ff7fc0');
    p.hline(0, 22, w, '#d81f7c');
    p.hline(0, 23, w, '#7d0f49');
    p.hline(0, 26, w, '#6ff3ff');
    p.hline(0, 27, w, '#178aa0');
    for (let x = 50; x < w; x += 110) p.rect(x, 20, 3, 5, '#ff9fd0');
    // a drop to the floor with a valve wheel
    p.rect(196, 23, 3, 35, '#d81f7c');
    p.vline(196, 23, 35, '#ff7fc0');
    p.rect(194, 36, 7, 3, '#3a3460');
    p.ring(197.5, 37, 4, '#29e7ff');
    p.rect(195, 37, 6, 1, '#29e7ff');

    // fan housings (the blades are animated sprites)
    const fans = [];
    for (const x of [96, 336]) {
      const y = 40;
      p.rect(x - 17, y - 17, 34, 34, '#0f0d1c');
      p.rect(x - 16, y - 16, 32, 32, '#2f2a4e');
      p.hline(x - 16, y - 16, 32, '#4c4675');
      p.vline(x - 16, y - 16, 32, '#3d3862');
      for (const [bx, by] of [[-14, -14], [13, -14], [-14, 13], [13, 13]]) p.rect(x + bx, y + by, 2, 2, '#8a85b5');
      p.disc(x, y, 14.2, '#0b0916');
      p.ring(x, y, 14, '#57527f');
      fans.push({ x: x - 13, y: y - 13, cx: x, cy: y });
    }

    // control box with status lights
    p.rect(250, 22, 20, 14, '#0f0d1c');
    p.rect(251, 23, 18, 12, '#35305a');
    p.hline(251, 23, 18, '#514b80');
    p.rect(253, 30, 14, 3, '#1b1730');
    const leds = [{ x: 254, y: 26 }, { x: 258, y: 26 }, { x: 262, y: 26 }];

    // warning beacon under the slab
    p.rect(148, 4, 6, 2, '#2b2746');
    p.rect(149, 6, 4, 3, '#4a0a1c');
    const beacons = [{ x: 149, y: 6 }];

    // steel I-beam in the foreground
    const bx = 222;
    p.rect(bx - 1, 0, 18, h, '#07060f');
    p.rect(bx, 0, 16, h, '#1d1933');
    p.rect(bx, 0, 3, h, '#4f4a78');
    p.vline(bx, 0, h, '#7a74a8');
    p.rect(bx + 13, 0, 3, h, '#37325a');
    for (let y = 2; y < h; y += 16) {
      p.line(bx + 4, y, bx + 11, y + 12, '#2b2746');
      p.line(bx + 11, y, bx + 4, y + 12, '#2b2746');
    }
    for (let y = 4; y < h; y += 8) {
      p.dot(bx + 1, y, '#a6a1cc');
      p.dot(bx + 14, y, '#151226');
    }
    for (let y = 40; y < 47; y++) {
      for (let x = 0; x < 16; x++) p.dot(bx + x, y, (x + y) % 6 < 3 ? '#ffd23f' : '#16172b');
    }

    // floor grate
    p.hline(0, 58, w, '#5a5580');
    p.rect(0, 59, w, 7, '#0d0b19');
    for (let x = 0; x < w; x += 3) p.vline(x, 59, 7, '#262142');
    p.hline(0, 62, w, '#332d55');
    const vents = [{ x: 430, y: 58 }];
    p.rect(425, 56, 11, 2, '#3a3460');
    p.hline(425, 56, 11, '#6a6485');

    return {
      canvas: U.upscale(canvas, P),
      w: w * P,
      y: CFG.ROWS.basement * P,
      factor: CFG.PARALLAX.basement,
      fans,
      leds,
      beacons,
      vents,
    };
  }

  /* ================= the assembled, animated world ================= */

  const CHEERS = ['NICE ONE', '...', 'WOW', 'GG', 'WHAT A SAVE', 'This is Rocket League!'];

  /** Fit a cheer on one or two lines, keeping bitmap cells whole when possible. */
  function fitCheer(text, w, h) {
    const words = text.trim().split(/\s+/);
    const candidates = [[words.join(' ')]];
    for (let i = 1; i < words.length; i++) {
      candidates.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    }

    let best = null;
    for (const lines of candidates) {
      const width = Math.max(1, ...lines.map(Font.measure));
      const rows = lines.length * Font.ROWS + (lines.length - 1) * 2;
      const fit = Math.min(P, w / width, h / rows);
      const cell = fit >= 1 ? Math.floor(fit) : fit;
      if (!best || cell > best.cell || (cell === best.cell && lines.length === best.lines.length && width < best.width)) {
        best = { lines, cell, width, height: rows * cell };
      }
    }
    return best;
  }

  class Background {
    constructor(sprites) {
      const rng = new U.Rng(0x5eed);
      this.sprites = sprites;
      this.sky = buildSky(rng);
      this.skyline = buildSkyline(rng);
      this.stadium = buildStadium(rng);
      this.track = buildTrack(rng);
      this.basement = buildBasement(rng);

      this.glowWhite = U.glow(70, '190,230,255', 0.55);
      this.glowPink = U.glow(70, '255,46,151', 0.5);
      this.glowCyan = U.glow(64, '41,231,255', 0.42);
      this.glowOrange = U.glow(56, '255,150,40', 0.5);
      this.glowRed = U.glow(60, '255,40,60', 0.7);

      // low-resolution buffer for the sweeping light beams (keeps them chunky)
      this.beams = U.makeCanvas(CFG.ART_W, CFG.ROWS.stadium + 6);

      this.fx = new U.Rng(0xc0ffee); // randomness for live details
      this.flashes = [];
      this.message = null;
    }

    /** The crowd reacts: screens flash a word, cameras go off. */
    cheer(time, word) {
      this.message = { text: word || this.fx.pick(CHEERS), until: time + 1.7 };
      for (let i = 0; i < 26; i++) this._flash(this.fx.float(0, 0.6));
    }

    _flash(delay) {
      const upper = this.fx.chance(0.45);
      this.flashes.push({
        x: this.fx.float(0, VIEW_W),
        y: this.stadium.y + (upper ? this.fx.int(18, 40) : this.fx.int(48, 74)) * P,
        age: -delay,
      });
    }

    update(dt) {
      if (this.fx.chance(dt * 5)) this._flash(0);
      for (const f of this.flashes) f.age += dt;
      this.flashes = this.flashes.filter((f) => f.age < 0.14);
    }

    /* ----- everything behind the track ----- */

    drawBack(ctx, scroll, time) {
      ctx.drawImage(this.sky.canvas, 0, 0);
      for (const s of this.sky.twinkles) {
        const a = 0.5 + 0.5 * Math.sin(time * s.speed + s.phase);
        if (a < 0.55) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x, s.y, P, P);
      }
      ctx.globalAlpha = 1;

      const sl = this.skyline;
      U.forTiles(scroll * sl.factor, sl.w, VIEW_W, (x) => {
        ctx.drawImage(sl.canvas, x, sl.y);
        ctx.fillStyle = '#ff3d5c';
        for (const b of sl.beacons) {
          if (Math.sin(time * 2.2 + b.phase) > 0.3) ctx.fillRect(x + b.x * P, sl.y + b.y * P, P, P);
        }
      });

      this._drawBeams(ctx, scroll, time);
      this._drawStadium(ctx, scroll, time);
    }

    _drawBeams(ctx, scroll, time) {
      const st = this.stadium;
      const b = this.beams;
      const bc = b.ctx;
      bc.clearRect(0, 0, b.canvas.width, b.canvas.height);
      U.forTiles(scroll * st.factor, st.w, VIEW_W, (x, tile) => {
        st.lamps.forEach((lamp, i) => {
          if (i % 2) return;
          const lx = (x + lamp.x * P) / P;
          const ly = CFG.ROWS.stadium + lamp.y;
          if (lx < -120 || lx > CFG.ART_W + 120) return;
          const id = tile * 3 + i;
          const angle = -Math.PI / 2 + 0.55 * Math.sin(time * 0.35 + id * 1.9);
          const len = 150;
          const spread = 0.085;
          const pink = id % 2 === 0;
          const g = bc.createLinearGradient(lx, ly, lx + Math.cos(angle) * len, ly + Math.sin(angle) * len);
          g.addColorStop(0, pink ? 'rgba(255,90,180,0.30)' : 'rgba(80,220,255,0.26)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          bc.fillStyle = g;
          bc.beginPath();
          bc.moveTo(lx, ly);
          bc.lineTo(lx + Math.cos(angle - spread) * len, ly + Math.sin(angle - spread) * len);
          bc.lineTo(lx + Math.cos(angle + spread) * len, ly + Math.sin(angle + spread) * len);
          bc.closePath();
          bc.fill();
        });
      });
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(b.canvas, 0, 0, b.canvas.width * P, b.canvas.height * P);
      ctx.globalCompositeOperation = 'source-over';
    }

    _drawStadium(ctx, scroll, time) {
      const st = this.stadium;
      U.forTiles(scroll * st.factor, st.w, VIEW_W, (x, tile) => {
        ctx.drawImage(st.canvas, x, st.y);
        st.screens.forEach((s, i) => this._drawScreen(ctx, x + s.x * P, st.y + s.y * P, s.w * P, s.h * P, time, tile * 2 + i));
        ctx.globalCompositeOperation = 'lighter';
        for (const lamp of st.lamps) {
          const lx = x + lamp.x * P;
          if (lx < -80 || lx > VIEW_W + 80) continue;
          ctx.drawImage(this.glowWhite, lx - 70, st.y + lamp.y * P - 70);
        }
        ctx.globalCompositeOperation = 'source-over';
      });

      // camera flashes in the stands
      ctx.fillStyle = '#ffffff';
      for (const f of this.flashes) {
        if (f.age < 0) continue;
        ctx.fillRect(Math.round(f.x / P) * P, f.y, P, P);
        if (f.age < 0.07) {
          ctx.fillRect(Math.round(f.x / P) * P - P, f.y, P * 3, P);
          ctx.fillRect(Math.round(f.x / P) * P, f.y - P, P, P * 3);
        }
      }
    }

    /** Live picture on one of the hanging screens. */
    _drawScreen(ctx, x, y, w, h, time, id) {
      if (x > VIEW_W || x + w < 0) return;
      const textY = y + Math.round((h - 7 * P) / 2 / P) * P;
      const msg = this.message && time < this.message.until ? this.message : null;
      if (msg) {
        const flip = Math.floor(time * 7) % 2 === 0;
        ctx.fillStyle = flip ? '#ff2e97' : '#29e7ff';
        ctx.fillRect(x, y, w, h);
        if (!msg.layout || msg.layout.w !== w || msg.layout.h !== h) {
          msg.layout = { ...fitCheer(msg.text, w - 2 * P, h - 4 * P), w, h };
        }
        const { lines, cell, height } = msg.layout;
        const top = y + Math.round((h - height) / 2);
        lines.forEach((line, i) => {
          Font.drawCentered(ctx, line, x + w / 2, top + i * (Font.ROWS + 2) * cell, cell, '#0d0221');
        });
      } else {
        ctx.fillStyle = '#0c0526';
        ctx.fillRect(x, y, w, h);
        const mode = (((Math.floor(time / 6) + id) % 3) + 3) % 3;
        if (mode === 0) {
          if (Math.floor(time * 2) % 2 === 0) {
            ctx.fillStyle = '#ff2a4d';
            ctx.fillRect(x + 6 * P, textY + 2 * P, 3 * P, 3 * P);
          }
          Font.draw(ctx, 'LIVE', x + 13 * P, textY, P, '#ffffff');
          ctx.fillStyle = '#ff2e97';
          ctx.fillRect(x + 13 * P, textY + 9 * P, 21 * P, P);
        } else if (mode === 1) {
          for (let i = 0; i < 13; i++) {
            const level = 0.2 + 0.8 * Math.abs(Math.sin(time * 2.6 + i * 1.7 + id) * Math.cos(time * 1.3 + i * 0.6));
            const cells = Math.max(1, Math.round(level * 9));
            for (let k = 0; k < cells; k++) {
              ctx.fillStyle = k > 6 ? '#ffffff' : k > 3 ? '#29e7ff' : '#ff2e97';
              ctx.fillRect(x + (4 + i * 4) * P, y + h - (3 + k * 2) * P, 3 * P, P);
            }
          }
        } else {
          Font.drawCentered(ctx, 'REPLAY', x + w / 2 + 4 * P, textY, P, '#29e7ff');
          if (Math.floor(time * 3) % 2 === 0) Font.draw(ctx, '▶', x + 5 * P, textY, P, '#ffd23f');
        }
      }
      ctx.fillStyle = 'rgba(5,2,13,0.22)';
      for (let ly = y + P; ly < y + h; ly += 2 * P) ctx.fillRect(x, ly, w, P);
    }

    /* ----- the track itself ----- */

    drawTrack(ctx, scroll, time) {
      const tr = this.track;
      const pulse = 0.55 + 0.45 * Math.sin(time * 4);
      U.forTiles(scroll * tr.factor, tr.w, VIEW_W, (x) => {
        ctx.drawImage(tr.canvas, x, tr.y);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pulse;
        for (const pad of tr.pads) {
          const px = x + pad.x * P;
          if (px < -70 || px > VIEW_W + 70) continue;
          ctx.drawImage(this.glowOrange, px - 56, tr.y + pad.y * P - 56 + 2, 112, 104);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      });
    }

    /* ----- the basement in front ----- */

    drawFront(ctx, scroll, time) {
      const bs = this.basement;
      const fan = this.sprites.fan;
      const fanFrame = fan.frames[Math.floor(time * 22) % fan.frames.length];
      U.forTiles(scroll * bs.factor, bs.w, VIEW_W, (x, tile) => {
        ctx.drawImage(bs.canvas, x, bs.y);

        for (const f of bs.fans) {
          const fx = x + f.x * P;
          if (fx > VIEW_W || fx + fan.size < 0) continue;
          ctx.drawImage(fanFrame, fx, bs.y + f.y * P);
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(this.glowCyan, x + f.cx * P - 64, bs.y + f.cy * P - 64);
          ctx.globalCompositeOperation = 'source-over';
        }

        bs.leds.forEach((led, i) => {
          const on = Math.floor(time * 3 + tile) % 3 === i;
          ctx.fillStyle = on ? ['#29e7ff', '#ffd23f', '#ff2e97'][i] : '#141126';
          ctx.fillRect(x + led.x * P, bs.y + led.y * P, 2 * P, 2 * P);
        });

        for (const b of bs.beacons) {
          const k = Math.sin(time * 5 + tile * 2);
          if (k < 0) continue;
          const bx = x + b.x * P;
          ctx.fillStyle = '#ff4d6a';
          ctx.fillRect(bx, bs.y + b.y * P, 4 * P, 3 * P);
          ctx.fillStyle = '#ffd0d8';
          ctx.fillRect(bx + P, bs.y + b.y * P, P, P);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = k;
          ctx.drawImage(this.glowRed, bx + 2 * P - 60, bs.y + b.y * P - 54);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }

        // steam drifting up from the floor vent
        for (const v of bs.vents) {
          for (let i = 0; i < 5; i++) {
            const t = (time * 0.45 + i / 5 + tile * 0.37) % 1;
            const size = Math.round(2 + t * 4) * P;
            const sx = x + (v.x + 5 + Math.sin(t * 6 + i * 2) * 3) * P;
            const sy = bs.y + (v.y - 2 - t * 26) * P;
            ctx.globalAlpha = (1 - t) * 0.3;
            ctx.fillStyle = '#cfc8ff';
            ctx.fillRect(Math.round(sx / P) * P - size / 2, Math.round(sy / P) * P - size / 2, size, size);
          }
          ctx.globalAlpha = 1;
        }
      });
    }
  }

  NR.Background = Background;
})(window.NeonRunner);
