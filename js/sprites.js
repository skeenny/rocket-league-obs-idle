/*
 * Neon Runner — procedural sprites.
 *
 * Nothing here loads an image.  Every sprite is plotted pixel by pixel into a
 * small colour grid (SpriteBuf), gets an automatic dark outline, and is then
 * scaled up to screen size once at start-up.
 */
(function (NR) {
  'use strict';

  const U = NR.Utils;
  const P = NR.CONFIG.PX;

  /* ---------- tiny colour-grid canvas ---------- */

  class SpriteBuf {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.cells = new Array(w * h).fill(null);
    }
    get(x, y) {
      return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.cells[y * this.w + x] : null;
    }
    set(x, y, color) {
      x = Math.round(x);
      y = Math.round(y);
      if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = color;
    }
    rect(x, y, w, h, color) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
    }
    /** horizontal run from x0 to x1, both inclusive */
    span(y, x0, x1, color) {
      for (let x = x0; x <= x1; x++) this.set(x, y, color);
    }
    /** Dark 1-pixel outline around everything drawn so far. */
    outline(color) {
      const edge = [];
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.get(x, y)) continue;
          if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) edge.push(y * this.w + x);
        }
      }
      for (const i of edge) this.cells[i] = color;
    }
    toCanvas() {
      const { canvas, ctx } = U.makeCanvas(this.w, this.h);
      const img = ctx.createImageData(this.w, this.h);
      for (let i = 0; i < this.cells.length; i++) {
        const c = this.cells[i];
        if (!c) continue;
        const [r, g, b] = U.hexToRgb(c);
        img.data[i * 4] = r;
        img.data[i * 4 + 1] = g;
        img.data[i * 4 + 2] = b;
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return canvas;
    }
  }

  const OUTLINE = '#07030f';

  /* ---------- the rocket car ---------- */

  const CAR_W = 68;
  const CAR_H = 37;
  const CAR_OX = 1; // margin for the outline
  const CAR_OY = 1;
  const WHEELS = [15, 51]; // wheel centre x
  const WHEEL_Y = 27;

  // Body silhouette: [row, firstX, lastX]
  const CAR_ROWS = [
    [4, 24, 36], [5, 22, 39], [6, 21, 41], [7, 20, 43], [8, 19, 45], [9, 18, 47], [10, 17, 49],
    [11, 8, 53], [12, 6, 57], [13, 5, 60], [14, 5, 62], [15, 5, 63], [16, 5, 64], [17, 5, 64],
    [18, 6, 64], [19, 6, 63], [20, 7, 62], [21, 8, 61], [22, 20, 46],
  ];

  const CAR_COLORS = {
    shine: '#ecd9ff',
    light: '#b98aff',
    main: '#8a3ff2',
    dark: '#6124c9',
    deep: '#3c1491',
    glass: '#0e1638',
    glassFront: '#152a5c',
    glint: '#3de0ff',
    stripe: '#29e7ff',
    stripeDark: '#1596b8',
    tail: '#ff2e97',
    steel: '#565a7a',
    steelLight: '#9aa0c0',
    steelDark: '#2a2c40',
    arch: '#0b0719',
  };

  /**
   * Purple Octane-style variant; keeps the original carFrame available.
   * @param wheelFrame 0-5, rotation step of the spokes
   * @param drop       how far the body sits on its suspension (2 = normal, 1 = bump, 0 = airborne)
   */
  function carFrameOctane(wheelFrame, drop) {
    const b = new SpriteBuf(CAR_W, CAR_H);

    // Палітра фіолетового Octane зі скріншота
    const P = {
      line: '#140a24',      // темний внутрішній контур і шви
      bodyLight: '#ce35f2', // яскравий бузковий блік (дах, крила, спойлер)
      bodyMid: '#921bdb',   // середній фіолетовий
      bodyMain: '#6810b7',  // основний насичений фіолетовий
      bodyDark: '#491084',  // глибока тінь кузова знизу
      glass: '#1e1533',     // темне бокове вікно
      glassMid: '#2d204a',  // блік бокового вікна
      windLight: '#87c9f5', // блік лобового скла
      windMid: '#3168b6',   // лобове скло
      windDark: '#20264e',  // тінь лобового скла
      redLight: '#e63963',  // яскраво-червоний (мотор, гак, стоп)
      redDark: '#8f1d38',   // темно-бордовий блок двигуна
      steelLight: '#a3aab8',// світлий метал (повітрозабірник, кенгурятник, обід)
      steel: '#6c7285',     // базовий сірий метал
      steelDark: '#323542', // темний метал / шасі / стійки
      cyan: '#74f2ff',      // фари та сопло
      white: '#ffffff',
    };

    const px = (x, y, c) => b.set(x + CAR_OX, y + CAR_OY + drop, c);
    const run = (y, x0, x1, c) => {
      for (let x = x0; x <= x1; x++) px(x, y, c);
    };

    // 1. Дальні (задні) колеса в тіні для 3D-об'єму (не рухаються з підвіскою)
    const [rearW, frontW] = WHEELS;
    for (const [wx, wy, rad] of [[rearW + 5, WHEEL_Y - 1, 7.6], [frontW + 4, WHEEL_Y, 6.6]]) {
      for (let dy = -8; dy <= 8; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          const d = Math.hypot(dx, dy);
          if (d > rad) continue;
          const c = d > rad - 1.2 ? '#171520' : d > rad - 2.4 ? '#32313c' : '#22212b';
          b.set(wx + dx + CAR_OX, wy + dy + CAR_OY, c);
        }
      }
    }

    // 2. Спойлер (крило + дві нахилені стійки)
    run(0, 1, 3, P.bodyMid);
    run(0, 10, 12, P.bodyDark);
    run(1, 1, 5, P.bodyLight);
    run(1, 10, 14, P.bodyMid);
    run(2, 2, 16, P.line);
    run(2, 4, 8, P.bodyMid);
    run(2, 11, 14, P.bodyLight);
    run(3, 3, 17, P.bodyDark);
    run(3, 6, 10, P.bodyMid);
    run(4, 3, 4, P.bodyMid);
    for (let i = 0; i < 6; i++) {
      // Ліва та права стійки спойлера
      run(4 + i, 7 + i, 9 + i, P.line);
      px(8 + i, 4 + i, i < 3 ? P.steelDark : P.steel);
      run(4 + i, 11 + i, 12 + i, P.steelDark);
    }

    // 3. Повітрозабірник на даху та червоний двигун позаду кабіни
    run(1, 23, 29, P.line);
    run(2, 22, 29, P.steelLight);
    run(3, 22, 29, P.steelDark);
    run(2, 24, 27, P.steel);
    px(28, 2, P.line);
    run(4, 24, 28, P.line);
    run(5, 19, 28, P.steelDark);
    for (let y = 5; y <= 9; y++) {
      run(y, 15 + (9 - y), 28, y === 6 ? P.redLight : P.redDark);
    }
    run(7, 20, 25, P.line);
    px(21, 8, P.redLight);
    px(24, 8, P.redLight);
    px(26, 6, P.line);
    run(10, 16, 27, P.line);
    run(3, 31, 33, P.steelDark);
    px(32, 3, P.steel);

    // Шасі й амортизатор видно між соплом, кузовом та задньою шиною.
    for (let y = 14; y <= 20; y++) run(y, 7, 23, P.steelDark);
    run(15, 7, 12, P.steel);
    run(17, 8, 12, P.line);
    px(10, 16, P.steelLight);
    run(21, 24, 47, P.line);
    run(22, 27, 45, P.steelDark);

    // 4. Основний кузов та кабіна (іде зверху вниз)
    const BODY_SHAPE = [
      [4, 30, 35, P.bodyLight],
      [5, 28, 39, P.bodyLight],
      [6, 27, 42, P.bodyMid],
      [7, 25, 44, P.bodyMid],
      [8, 24, 46, P.bodyMid],
      [9, 23, 48, P.bodyMid],
      [10, 12, 50, P.bodyLight],
      [11, 6, 53, P.bodyMid],
      [12, 6, 57, P.bodyMid],
      [13, 7, 59, P.bodyMain],
      [14, 10, 61, P.bodyMain],
      [15, 14, 62, P.bodyMain],
      [16, 17, 62, P.bodyMain],
      [17, 19, 61, P.bodyMain],
      [18, 21, 58, P.bodyMain],
      [19, 22, 49, P.bodyMain],
      [20, 23, 47, P.bodyMain],
      [21, 24, 44, P.bodyMain],
      [22, 25, 42, P.bodyMain],
      [23, 26, 40, P.bodyMain],
      [24, 27, 37, P.bodyMain],
      [25, 28, 35, P.bodyDark],
      [26, 28, 32, P.steelDark],
    ];
    for (const [y, x0, x1, col] of BODY_SHAPE) {
      run(y, x0, x1, col);
    }

    // Світлі фіолетові акценти на капоті
    run(12, 49, 55, P.bodyLight);
    run(13, 53, 58, P.bodyLight);
    run(14, 57, 60, P.bodyMid);
    run(11, 50, 52, P.line);
    run(12, 54, 56, P.line);

    // 5. Лобове скло (блакитне) та бокове вікно (темне з рамкою)
    for (let y = 7; y <= 12; y++) {
      const x = 41 + Math.floor((y - 7) * 1.5);
      run(y, x, x + 2, P.line);
      if (y < 12) px(x + 1, y, y < 9 ? P.windLight : P.windMid);
      if (y > 8) px(x + 2, y, P.windDark);
    }
    const WINDOW_ROWS = [[6, 30, 36], [7, 29, 39], [8, 28, 40], [9, 29, 41], [10, 30, 42], [11, 32, 43], [12, 35, 42]];
    for (const [y, x0, x1] of WINDOW_ROWS) {
      run(y, x0, x1, P.line);
      if (y > 6 && y < 12) run(y, x0 + 1, x1 - 1, y === 7 ? P.glassMid : P.glass);
    }
    run(13, 36, 42, P.bodyLight);
    px(33, 12, P.bodyDark);
    // Бічне дзеркало / деталь рамки
    run(10, 27, 29, P.line);
    run(11, 27, 30, P.bodyDark);

    // Діагональний повітрозабірник на дверях і темне шасі знизу
    for (let i = 0; i < 4; i++) {
      run(15 + i, 24 + i * 3, 26 + i * 3, P.bodyDark);
    }
    for (let i = 0; i < 5; i++) {
      px(36 + i, 19 + i, P.line);
      px(35 + i, 19 + i, P.bodyDark);
    }
    run(24, 28, 35, P.bodyLight);
    run(25, 28, 33, P.bodyDark);

    // Темний просвіт навколо шин; центри коліс не залежать від drop.
    for (const [wx, wy, radius] of [[rearW, WHEEL_Y - 1, 9.1], [frontW, WHEEL_Y, 8.2]]) {
      for (let dy = -10; dy <= 10; dy++) {
        for (let dx = -10; dx <= 10; dx++) {
          const x = wx + dx + CAR_OX;
          const y = wy + dy + CAR_OY;
          if (Math.hypot(dx, dy) <= radius && b.get(x, y)) b.set(x, y, P.line);
        }
      }
    }

    // 6. Рельєфні колісні арки (крила поверх кузова)
    // Заднє крило
    run(10, 6, 13, P.bodyLight);
    run(11, 5, 16, P.bodyLight);
    run(12, 5, 19, P.bodyMid);
    run(12, 7, 12, P.bodyLight);
    run(13, 8, 21, P.bodyMid);
    run(13, 8, 14, P.line);
    run(14, 15, 22, P.bodyMid);
    run(15, 19, 23, P.bodyDark);
    run(16, 20, 23, P.line);
    // Переднє крило
    run(14, 47, 53, P.bodyLight);
    run(15, 44, 56, P.bodyMid);
    run(15, 48, 52, P.windLight);
    run(16, 42, 58, P.bodyDark);
    run(16, 45, 54, P.bodyLight);
    run(17, 41, 45, P.bodyMid);
    run(17, 46, 55, P.line);
    run(17, 56, 59, P.bodyMid);
    run(18, 40, 43, P.bodyDark);
    run(18, 58, 60, P.bodyDark);
    px(51, 18, P.redDark);

    // 7. Задній ліхтар та ракетне сопло
    for (let y = 10; y <= 12; y++) run(y, 4, 5, y === 11 ? P.redLight : P.redDark);
    for (let y = 13; y <= 17; y++) {
      const c = y === 13 ? P.steelLight : y === 17 ? P.steelDark : P.steel;
      run(y, 0, 5, c);
    }
    for (let y = 14; y <= 16; y++) px(0, y, P.cyan);
    px(1, 15, P.white);

    // 8. Передній бампер (кенгурятник) і фари
    for (let y = 18; y <= 24; y++) run(y, 61, 65, P.line);
    for (let y = 18; y <= 23; y++) {
      px(62, y, P.steelLight);
      px(64, y, P.steel);
    }
    run(18, 62, 64, P.steelLight);
    run(24, 61, 65, P.steelDark);
    run(23, 62, 64, P.steel);
    run(19, 60, 61, P.steel);
    px(60, 19, P.redLight);
    px(61, 20, P.windLight);
    px(65, 19, P.cyan);
    px(65, 20, P.white);
    px(65, 23, P.cyan);

    // 9. Передні колеса: заднє трохи більше (радіус 8.2), переднє менше (7.2)
    const phase = (wheelFrame * Math.PI) / 15;
    const wheelConfigs = [
      { wx: rearW, wy: WHEEL_Y - 1, rOuter: 8.2, rTread: 6.8, rRim: 5.0, rIn: 4.0 },
      { wx: frontW, wy: WHEEL_Y, rOuter: 7.2, rTread: 5.9, rRim: 4.3, rIn: 3.4 },
    ];

    for (const { wx, wy, rOuter, rTread, rRim, rIn } of wheelConfigs) {
      for (let dy = -9; dy <= 9; dy++) {
        for (let dx = -9; dx <= 9; dx++) {
          const d = Math.hypot(dx, dy);
          if (d > rOuter) continue;
          const a = Math.atan2(dy, dx);
          const knob = Math.cos((a - phase) * 10) > 0.25;

          let c = '#24232e'; // базова темна шина
          // Світлий пунктир протектора, як на скріншоті
          if (d > rTread && knob) {
            c = (dy < 2 && dx < 3) ? '#777481' : '#42404e';
          } else if (d > rRim && d <= rTread && dy < 0 && dx < 2) {
            c = '#41404b'; // блік боковини шини
          } else if (d <= rRim && d > rIn) {
            c = d > rRim - 0.65 ? P.steelLight : P.bodyDark; // сріблястий обід диска
          } else if (d <= rIn) {
            c = '#141124'; // темна середина диска
            // П'ять спиць: шість кадрів замикають анімацію без стрибка фази.
            if (Math.cos((a - phase) * 5) > 0.75) {
              c = d > 2.1 ? P.bodyMid : P.steelDark;
            }
            if (d < 1.1) c = P.bodyDark; // центральна гайка
            if (d < 0.5) c = P.steelLight;
          }
          b.set(wx + dx + CAR_OX, wy + dy + CAR_OY, c);
        }
      }
    }

    b.outline(OUTLINE);
    return b;
  }

  /* ---------- booster flame ---------- */

  function flameFrame(maxLen, frame, rng) {
    const w = maxLen + 2;
    const h = 13;
    const b = new SpriteBuf(w, h);
    for (let j = 0; j < h; j++) {
      const k = (j - 6) / 6.6;
      const side = Math.abs(j - 6);
      let len = maxLen * Math.pow(1 - k * k, 0.8) * rng.float(0.68, 1);
      if (side >= 5) len *= 0.55;
      for (let d = 0; d < len; d++) {
        const t = d / len;
        let c;
        if (t < 0.26 && side <= 1) c = '#ffffff';
        else if (t < 0.5 && side <= 3) c = '#8ff0ff';
        else if (t < 0.6 && side <= 1) c = '#3ec8ff';
        else if (t < 0.78) c = '#ff5ce1';
        else if (t < 0.92) c = '#d726ff';
        else c = (d + j + frame) & 1 ? '#7b2cff' : null;
        if (c) b.set(w - 1 - d, j, c);
      }
    }
    return b;
  }

  /* ---------- obstacle 1: "connection lost" warning triangle ---------- */

  const TRI_W = 33;
  const TRI_H = 30;

  function triangleFrame(bright) {
    const b = new SpriteBuf(TRI_W, TRI_H);
    const cx = 16;
    const rim = bright ? '#ff5c77' : '#ff2a4d';
    const rimLight = bright ? '#ffb3c0' : '#ff7a8f';
    const rimDark = bright ? '#d11f43' : '#a80f2e';
    const fill = bright ? '#4a0a1c' : '#23040e';
    for (let y = 1; y <= 27; y++) {
      const half = Math.round(((y - 1) * 15) / 26);
      for (let x = cx - half; x <= cx + half; x++) {
        const fromLeft = x - (cx - half);
        const fromRight = cx + half - x;
        let c = (x + y) % 4 === 0 ? U.shade(fill, 1.5) : fill;
        if (y >= 25) c = y === 27 ? rimDark : rim;
        else if (fromLeft < 4) c = fromLeft === 0 ? rimLight : rim;
        else if (fromRight < 4) c = fromRight === 0 ? rimDark : rim;
        b.set(x, y, c);
      }
    }
    // exclamation mark
    for (let y = 10; y <= 17; y++) b.span(y, 15, 17, '#ffffff');
    b.set(16, 18, '#ffffff');
    b.rect(15, 21, 3, 2, '#ffffff');
    b.set(17, 22, '#ffb3c0');
    b.outline('#14020a');
    return b;
  }

  /* ---------- obstacle 2: metal spike trap ---------- */

  const SPIKE_W = 35;
  const SPIKE_H = 20;

  function spikeTrap() {
    const b = new SpriteBuf(SPIKE_W, SPIKE_H);
    // four steel spikes, lit from the left
    for (let i = 0; i < 4; i++) {
      const c = 5 + i * 8;
      for (let y = 1; y <= 14; y++) {
        const half = ((y - 1) / 13) * 3.4;
        for (let x = Math.round(c - half); x <= Math.round(c + half); x++) {
          let col;
          if (x < c) col = y > 11 ? '#aeb4d4' : '#e8ecff';
          else if (x === c) col = y < 5 ? '#ffffff' : '#d5daf3';
          else col = y > 11 ? '#4d5275' : '#7d84a6';
          b.set(x, y, col);
        }
      }
    }
    // base plate with a hazard strip
    b.span(15, 1, 33, '#b9bfdc');
    b.span(16, 1, 33, '#7f86a8');
    for (let x = 1; x <= 33; x++) b.set(x, 17, (x >> 1) & 1 ? '#ff2e97' : '#1a1b2e');
    b.span(18, 1, 33, '#3a3d59');
    for (const x of [2, 17, 32]) b.set(x, 16, '#2a2c40'); // bolts
    b.outline(OUTLINE);
    return b;
  }

  /* ---------- basement fan ---------- */

  const FAN_SIZE = 27;

  function fanFrame(frame) {
    const b = new SpriteBuf(FAN_SIZE, FAN_SIZE);
    const c0 = 13;
    const quarter = Math.PI / 2;
    const phase = (frame * quarter) / 6;
    for (let y = 0; y < FAN_SIZE; y++) {
      for (let x = 0; x < FAN_SIZE; x++) {
        const dx = x - c0;
        const dy = y - c0;
        const d = Math.hypot(dx, dy);
        if (d > 12.4) continue;
        let c = d < 5 ? '#11566e' : d < 9 ? '#0b3a4d' : '#082635'; // glow behind the blades
        const m = (((Math.atan2(dy, dx) - phase) % quarter) + quarter) % quarter;
        if (d > 2.4 && d < 11.6 && m < 0.8) c = m < 0.2 ? '#b3b9d9' : d > 9.4 ? '#4c5173' : '#6a7093';
        if (d <= 2.4) c = '#cfd4ee';
        if (d < 0.8) c = '#2a2c40';
        b.set(x, y, c);
      }
    }
    return b;
  }

  /* ---------- public: build everything once ---------- */

  function build() {
    const up = (buf) => U.upscale(buf.toCanvas(), P);
    const rng = new U.Rng(0xf1a3e);
    const frames = (n, fn) => Array.from({ length: n }, (_, i) => up(fn(i)));

    return {
      car: {
        drive: frames(6, (i) => carFrameOctane(i, 2)),
        bump: frames(6, (i) => carFrameOctane(i, 1)),
        air: frames(6, (i) => carFrameOctane(i, 0)),
        w: CAR_W * P,
        h: CAR_H * P,
        baseline: (WHEEL_Y + 8 + CAR_OY) * P, // sprite row that sits on the ground
        nozzleY: (15.5 + CAR_OY) * P, // centre of the booster nozzle (add the suspension drop)
        nozzleX: CAR_OX * P,
      },
      flame: {
        small: frames(6, (i) => flameFrame(24, i, rng)),
        big: frames(6, (i) => flameFrame(36, i, rng)),
      },
      triangle: {
        frames: [up(triangleFrame(false)), up(triangleFrame(true))],
        w: TRI_W * P,
        h: TRI_H * P,
        // collision box inside the sprite
        hit: { x: 1 * P, w: 31 * P, h: 27 * P, baseline: 28 * P },
      },
      spike: {
        frames: [up(spikeTrap())],
        w: SPIKE_W * P,
        h: SPIKE_H * P,
        hit: { x: 1 * P, w: 33 * P, h: 18 * P, baseline: 19 * P },
      },
      fan: { frames: frames(6, fanFrame), size: FAN_SIZE * P },
    };
  }

  NR.Sprites = { build };
})(window.NeonRunner);
