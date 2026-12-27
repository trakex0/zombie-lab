(() => {
  'use strict';
  const { ellipse, poly, line, round, gradient, glow, metal, warning, beacon, pine, turret, zombie } = ZL.paint;
  const { seededRandom, Game, GATE } = ZL;
  const ink = '#071629';

  function fir(c, x, y, height, color, seed) {
    c.save();
    c.translate(x, y);
    c.scale(height / 100, height / 100);
    c.fillStyle = color;
    c.fillRect(-1.6, -71, 3.2, 72);
    const rand = seededRandom(seed);
    for (let i = 0; i < 8; i++) {
      const r = 5 + 1.85 * i + rand() * 2.4,
        offset = -100 + i * 9.5;
      for (const s of [-1, 1]) {
        const v = offset + 20 + rand() * 5;
        poly(
          c,
          [
            [0, offset],
            [s * r * 0.45, v - 12],
            [s * r * 0.81, v - 7],
            [s * r * 0.59, v - 7],
            [s * r, v - 1],
            [s * r * 0.52, v - 3],
            [s * r * 0.9, v + 2],
            [s * r * 0.3, v - 1],
            [s * r * 0.4, v + 2],
            [0, v]
          ],
          color
        );
      }
    }
    c.restore();
  }

  function spire(c, x, y, h) {
    c.save();
    c.translate(x, y);
    c.scale(h / 118, h / 118);
    c.lineCap = 'round';
    for (const sign of [-1, 1]) {
      line(c, 0, -103, sign * 12, 1, ink, 3);
      line(c, sign * 1, -86, sign * 64, 1, '#132443', 0.7);
      for (let i = 0; i < 6; i++) line(c, sign * (1 + i * 1.6), -90 + i * 15, -sign * (2 + i * 1.6), -75 + i * 15, ink, 1.3);
    }
    for (const a of [-83, -71, -53]) line(c, -10, a, 10, a, ink, 3);
    line(c, 0, -118, 0, -88, ink, 2);
    beacon(c, 0, -118, '#ff675d', 14);
    beacon(c, 6, -71, '#ff675d', 7);
    c.restore();
  }

  function sky(c, w, h, scale) {
    const rand = seededRandom(32178);
    const horizon = h * 0.55;
    c.fillStyle = gradient(c, 0, horizon, '#081629', '#102544', '#1d4472', '#427aae', '#62bcc4', '#c4f7ca');
    c.fillRect(0, 0, w, h);
    const moon = Math.min(h * 0.093, w * 0.137);
    const mx = w * 0.5 - Math.min(w * 0.33, h * 0.59),
      my = h * 0.317;
    glow(c, mx, my, moon * 3.1, '#8de1ff7f');
    for (let i = 0; i < (w * h) / 2400; i++) {
      const x = rand() * w,
        y = rand() * horizon;
      ellipse(c, x, y, rand() * 0.95 + 0.25, 0.82, '#d7f6ff8c');
      if (i % 11 === 0) {
        glow(c, x, y, 6, '#adfaff99');
        line(c, x, y - 2, x, y + 2, '#b9edff', 0.7);
        line(c, x - 1.6, y, x + 1.6, y, '#b9edff', 0.7);
      }
    }
    ellipse(c, mx, my, moon * 1.03, moon * 1.03, '#aefff273');
    ellipse(c, mx, my, moon, moon, gradient(c, my - moon, 2 * moon, '#f9ffdc', '#a8f4e3', '#7addeb'));
    for (let i = 0; i < 16; i++) {
      const x = mx + (rand() - 0.5) * moon * 1.42,
        y = my + (rand() - 0.5) * moon * 1.15,
        r = rand() ** 2 * 0.16 * moon;
      ellipse(c, x, y, r, r, '#65bec33f');
    }
    for (let i = 0; i < 19; i++) {
      const x = rand() * w,
        y = (0.065 + rand() * 0.35) * h;
      const r = rand() * w * 0.18 + 32;
      poly(
        c,
        [
          [x - r, y],
          [x - r * 0.55, y - r * 0.02],
          [x - r * 0.4, y - r * 0.06],
          [x + r * 0.1, y - r * 0.08],
          [x + r * 0.4, y - r * 0.045],
          [x + r, y - r * 0.04],
          [x + r * 0.65, y],
          [x + r * 0.41, y + r * 0.033],
          [x - r * 0.35, y + r * 0.023]
        ],
        i % 2 ? '#8fdefd17' : '#111f4e20'
      );
    }
    // Distant ridges with two-tone rock faces and cool highlights.
    for (let layer = 0; layer < 3; layer++) {
      const pal = [
        ['#4184a5', '#529ab2', '#81c9cc'],
        ['#295881', '#34688d', '#76a2b3'],
        ['#173b58', '#1f4a64', '#3e687e']
      ][layer];
      let x = -h * 0.32;
      while (x < w) {
        const y = h * (0.34 + layer * 0.046) + rand() * h * 0.065;
        const r = h * (0.18 + rand() * 0.14);
        poly(
          c,
          [
            [x - r, horizon],
            [x - r * 0.6, y + h * 0.09],
            [x - r * 0.42, y + h * 0.073],
            [x - r * 0.36, y + h * 0.045],
            [x - r * 0.22, y + h * 0.039],
            [x, y],
            [x + r * 0.23, y + h * 0.053],
            [x + r * 0.36, y + h * 0.05],
            [x + r, horizon + h * 0.08],
            [x - r, horizon + h * 0.08]
          ],
          pal[0]
        );
        poly(
          c,
          [
            [x, y],
            [x - r * 0.17, y + h * 0.06],
            [x - r * 0.27, y + h * 0.052],
            [x - r * 0.61, y + h * 0.128],
            [x - r * 0.32, y + h * 0.116],
            [x - r * 0.21, y + h * 0.136],
            [x + r * 0.08, y + h * 0.075]
          ],
          pal[1]
        );
        poly(
          c,
          [
            [x, y],
            [x - r * 0.22, y + h * 0.039],
            [x - r * 0.14, y + h * 0.032],
            [x - r * 0.18, y + h * 0.049]
          ],
          pal[2]
        );
        x += r * (0.58 + rand() * 0.63);
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      const tone = ['#20546b', '#153f57', '#103447'][layer];
      const b = h * (0.49 + layer * 0.04);
      for (let i = 0; i < w + 50; i += 5 + rand() * 9) {
        const height = (0.05 + rand() * 0.071 + 0.025 * Math.cos(i * 0.035 + layer * 7)) * h;
        fir(c, i, b + 5, height, tone, i * 168 + layer);
      }
      c.fillStyle = tone;
      c.fillRect(0, b, w, h - b);
      c.fillStyle = gradient(c, b - h * 0.07, h * 0.08, '#69ccce00', '#85dace3d');
      c.fillRect(0, b - h * 0.07, w, h * 0.08);
    }
    const half = w * 0.5;
    spire(c, half + Math.min(w * 0.28, scale * 212), h * 0.524, scale * 134);
    spire(c, half - Math.min(w * 0.26, scale * 184), h * 0.5, scale * 78);
    const base = h * 0.595;
    const ground = gradient(c, base - h * 0.063, h * 0.47, '#21525a', '#174246', '#0b2836', '#071424', '#060e1e');
    c.fillStyle = ground;
    c.fillRect(0, base - h * 0.063, w, h);
    glow(c, half, base, 240 * scale, '#60d6aa59', 94 * scale);
    for (let i = 0; i < 220; i++) {
      const x = rand() * w,
        y = base + rand() * (h - base);
      ellipse(c, x, y, rand() * 17 + 3, rand() * 2 + 0.7, i % 2 ? '#5cadaa1d' : '#081d3433');
    }
    for (const side of [-1, 1]) {
      const light = '#8cd2de';
      for (let i = 0; i < 2; i++) {
        const s = (i + 1) * 0.52;
        const start = half + side * (115 + 31 * i) * scale,
          end = half + side * (w * 0.5 + 110);
        const y = base - (8 - i * 38) * scale;
        c.lineWidth = 1.6;
        c.strokeStyle = ink;
        for (const sag of [0, 5]) {
          c.beginPath();
          c.moveTo(start, y - (71 + sag) * scale);
          c.quadraticCurveTo(start + side * 133 * scale, y - 14 * scale, end, y - (95 + sag) * scale);
          c.stroke();
        }
        line(c, start, y, start, y - 82 * scale, ink, 4 * scale);
        line(c, start - 12 * scale, y - 77 * scale, start + 12 * scale, y - 77 * scale, ink, 4 * scale);
        beacon(c, start, y - 81 * scale, light, 9 * s);
      }
    }
    for (let i = 0; i < 3; i++) {
      for (let x = -30; x < w + 80; x += 26 * scale + rand() * 27 * scale) {
        const d = Math.abs(x - half) / scale;
        if (d < 136 + i * 33) continue;
        const height = scale * (58 + i * 15 + rand() * 112 + Math.min(d - 120, 190) * 0.59);
        const y = base + i * 51 * scale + (rand() - 0.5) * 60 * scale;
        fir(c, x, y, height, ['#113448', '#0c283d', '#091e31'][i], x + y * 0.22);
      }
    }
    for (let x = -30; x < w + 30; x += 30 * scale) {
      if (Math.abs(x - half) < 133 * scale) continue;
      pine(c, x, base + (rand() * 0.16 + 0.03) * h, scale * (35 + rand() * 28), rand() > 0.5 ? 0 : 3);
    }
  }

  function dish(c, x, y) {
    c.save();
    c.translate(x, y);
    c.lineJoin = 'round';
    line(c, 0, 9, -2, -9, ink, 5);
    c.rotate(-0.53);
    c.fillStyle = '#748ba5';
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(3, -9, 14, 0, Math.PI);
    c.closePath();
    c.fill();
    c.stroke();
    line(c, -9, -9, 4, -21, ink, 1.5);
    line(c, 13, -9, 4, -21, ink, 1.5);
    line(c, -9, -10, 15, -10, '#b5e3eb', 2);
    beacon(c, 4, -21, '#ff7765', 7);
    c.restore();
  }

  function lab(c) {
    // Layered silhouettes, radio dishes, cooling stacks and the containment tank.
    ellipse(c, 0, 12, 168, 26, '#06182993');
    for (const side of [-1, 1]) {
      const px = side * 86;
      metal(c, px - 13, -85, 28, 69, 4, '#405f7e', ink, 2);
      metal(c, px - 15, -87, 32, 8, 2, '#567692', ink, 2);
      round(c, px - 9, -84, 17, 5, 1, '#92c4d5');
      for (let i = 0; i < 4; i++) round(c, px - 10, -76 + i * 6, 20, 3, 1, '#203c55');
      if (side === -1) dish(c, px, -92);
      else {
        for (const j of [0, 1]) {
          const tx = px - 6 + j * 13;
          line(c, tx, -88, tx, -116 + j * 11, ink, 3);
          beacon(c, tx, -116 + j * 11, '#ff514a', 10);
        }
      }
      const left = side < 0 ? -128 : 42;
      metal(c, left, -61, 86, 67, 6, '#18314f', ink, 3);
      metal(c, left - 2, -64, 90, 10, 3, '#628197', ink, 2);
      line(c, left + 4, -62, left + 81, -62, '#9bcbdb', 1.8);
      for (let i = 0; i < 7; i++) {
        const x = left + 5 + i * 11;
        round(c, x, -50, 8, 16, 0.7, gradient(c, -50, 16, '#a4fff7', '#48dee9', '#2266a3'), ink, 1.2);
      }
      glow(c, left + 41, -43, 58, '#36eafc55', 19);
      round(c, left + 4, -30, 78, 23, 1, '#243b58', ink, 1.5);
      for (let i = 0; i < 4; i++) round(c, left + 10, -26 + i * 5, 64, 2, 1, '#101f38');
      const dx = side * 122;
      metal(c, dx - 6, -72, 12, 78, 3, '#485c79', ink, 2);
      round(c, dx - 2, -62, 4, 36, 1, '#203249');
      beacon(c, dx, -70, '#ffc252', 12);
      line(c, side * 46, -66, side * 46, -103, ink, 7);
      line(c, side * 46, -66, side * 46, -103, '#536c8a', 3);
      beacon(c, side * 46, -103, '#ff5647', 11);
    }
    for (const side of [-1, 1]) {
      const dx = side * 28;
      line(c, dx, -46, dx, -107, ink, 5);
      poly(
        c,
        [
          [dx, -72],
          [dx + side * 14, -78],
          [dx + side * 14, -54],
          [dx, -47]
        ],
        '#ffac47',
        ink,
        1.5
      );
    }
    metal(c, -31, -113, 62, 70, 10, '#183b56', ink, 3);
    metal(c, -25, -110, 50, 59, 7, gradient(c, -110, 59, '#46ffe1', '#19788c', '#0a414f'), ink, 1.8);
    glow(c, 0, -91, 69, '#56fbc270', 58);
    for (const side of [-1, 1]) {
      round(c, side * 20 - 2, -104, 4, 44, 2, '#a1ffe99b');
      line(c, side * 14, -82, side * 14, -101, '#79ffed94', 2);
    }
    metal(c, -34, -118, 68, 13, 4, '#7192a5', ink, 2);
    metal(c, -25, -124, 50, 8, 3, '#3e5b70', ink, 2);
    line(c, -27, -116, 27, -116, '#c7e4dc', 2);
    beacon(c, 0, -125, '#ff6953', 14);
    for (const sx of [-1, 1]) {
      metal(c, sx * 51 - 8, -79, 16, 70, 3, '#577089', ink, 2);
      round(c, sx * 51 - 4, -75, 8, 32, 2, '#132942');
      round(c, sx * 51 - 2, -73, 4, 24, 1, '#c0fcd6');
      glow(c, sx * 51, -57, 10, '#bbffb666', 25);
    }
    metal(c, -46, -70, 92, 80, 5, '#2b4964', ink, 3);
    metal(c, -49, -73, 98, 12, 4, '#7697a7', ink, 2);
    line(c, -45, -70, 44, -70, '#a3d8d6', 2);
    metal(c, -36, -53, 72, 61, 6, '#101f36', ink, 2);
    metal(c, -29, -48, 58, 56, 4, '#354964', '#081d2c', 1.5);
    for (const side of [-1, 1]) {
      const px = side < 0 ? -27 : 1;
      round(c, px, -45, 26, 52, 1, gradient(c, -45, 52, '#678599', '#253953'));
      for (let i = 0; i < 4; i++) line(c, px + 1, -28 + i * 8, px + 25, -28 + i * 8, '#1c344b', 1.5);
      warning(c, px + 1, -6, 3, 5);
      round(c, px + 4, -40, 18, 6, 1, '#122b3e');
      round(c, px + 5, -39, 16, 3, 1, '#89fbe9');
      round(c, side * 39 - 2, -42, 4, 38, 1, '#71ffff');
      glow(c, side * 39, -24, 18, '#3be5ff60', 47);
    }
    // Original luminous flask insignia.
    metal(c, -18, -69, 36, 25, 5, ink, '#6b8c99', 1.5);
    poly(
      c,
      [
        [-3, -63],
        [3, -63],
        [3, -58],
        [8, -50],
        [-8, -50],
        [-3, -58]
      ],
      null,
      '#a2ff80',
      1.6
    );
    line(c, -5, -63, 5, -63, '#baff92', 1.7);
    poly(
      c,
      [
        [-3, -55],
        [4, -55],
        [6, -51],
        [-6, -51]
      ],
      '#b9ff65'
    );
    glow(c, 0, -57, 24, '#c6ff5966');
    line(c, -31, 9, 31, 9, '#7f9fa9', 3);
    for (let i = 0; i < 4; i++) line(c, -34 - i * 3, 11 + i * 3, 34 + i * 3, 11 + i * 3, i % 2 ? '#253f51' : '#567381', 3);
    for (const s of [-1, 1]) {
      const x = 110 * s;
      metal(c, x - 28, -17, 56, 53, 6, '#1b2f48', ink, 2);
      metal(c, x - 32, -20, 64, 16, 5, '#7891a1', ink, 2);
      round(c, x - 22, 2, 44, 26, 1, '#304d69');
      for (let i = 0; i < 4; i++) round(c, x - 17, 6 + i * 5, 34, 2, 1, '#11233c');
      warning(c, x - 19, -16, 5);
      beacon(c, x, -1, '#fff797', 10);
    }
  }

  class Landscape {
    constructor(canvas) {
      this.canvas = canvas;
      this.c = canvas.getContext('2d', { alpha: false });
      this.demo = new Game((kind, data) => {
        if (kind === 'killed') this.sparks.push({ x: data.enemy.x, y: data.enemy.y, life: 1 });
      }, seededRandom(81491));
      this.next();
      this.resize();
    }
    next() {
      const g = this.demo;
      this.sparks = [];
      g.reset(0);
      g.wave = 9;
      g.prepare(0);
      for (const [i, pad] of g.field.entries()) {
        pad.open = true;
        if (i > 1) continue;
        pad.x = i === 0 ? 100 : 320;
        pad.y = GATE.y - 49;
        pad.turret = { type: i ? 3 : 0, level: 3, angle: -Math.PI / 2 + (i ? -0.59 : 0.59), cooldown: 0, flash: 0 };
      }
      g.start();
      for (let i = 0; i < 11; i++) {
        g.spawn();
        const e = g.enemies.at(-1),
          t = 0.25 + g.random() * 0.55;
        e.x += (e.gateX - e.x) * t;
        e.y += (e.endY - e.y) * t;
      }
    }

    resize() {
      const { width: w, height: h } = this.canvas.getBoundingClientRect();
      if (!w || !h) return;
      if (this.w === w && this.h === h && this.density === devicePixelRatio) return;
      this.density = devicePixelRatio;
      const d = Math.min(2.5, devicePixelRatio || 1, Math.sqrt(4.5e6 / (w * h)));
      this.w = w;
      this.h = h;
      this.d = d;
      this.scale = Math.min(w / 373, h / 660);
      this.y = h * 0.557;
      for (const key of ['canvas', 'bg', 'front', 'building']) {
        const target = key === 'canvas' ? this.canvas : document.createElement('canvas');
        this[key] = target;
        target.width = Math.round(w * d);
        target.height = Math.round(h * d);
        const c = target.getContext('2d');
        c.scale(d, d);
        c.lineJoin = 'round';
        if (key === 'bg') sky(c, w, h, this.scale);
        if (key === 'building') {
          c.translate(w * 0.5, this.y);
          c.scale(this.scale, this.scale);
          lab(c);
        }
        if (key === 'front') {
          const rand = seededRandom(4627);
          for (const side of [-1, 1]) {
            for (let i = 0; i < 25; i++) {
              const x = w * 0.5 + side * (135 + (rand() ** 1.35 * w * 0.53) / this.scale) * this.scale;
              const y = this.y + (64 + rand() * 245) * this.scale;
              pine(c, x, y, (16 + ((y - this.y) / this.scale) * 0.12 + rand() * 24) * this.scale, rand() > 0.42 ? 0 : 3);
            }
          }
          c.fillStyle = gradient(c, h * 0.63, h * 0.37, '#050e2000', '#061126a6', '#060f20', '#060f20');
          c.fillRect(0, h * 0.63, w, h * 0.37);
        }
      }
      this.draw(0, 0);
    }

    draw(time, dt) {
      if (!this.w) return;
      const c = this.c,
        s = this.scale;
      const { w, h, d } = this;
      const game = this.demo;
      if (game.phase !== 'battle' || game.groupEnd === game.waveSize || game.enemies.length === 0) this.next();
      const elapsed = Math.min(dt, 0.09);
      for (let i = 0; i < 4; i++) game.step(elapsed * 0.34, 0);
      c.setTransform(d, 0, 0, d, 0, 0);
      c.drawImage(this.bg, 0, 0, w, h);
      c.save();
      c.translate(w / 2, this.y);
      c.scale(s, s);
      for (const sign of [-1, 1]) {
        c.save();
        c.translate(sign * 110, -46);
        c.rotate(sign * (0.38 + 0.34 * Math.sin(time * 0.49 + sign)));
        poly(
          c,
          [
            [-5, 0],
            [-45, -220],
            [51, -220],
            [5, 0]
          ],
          gradient(c, -220, 220, '#cffffb00', '#a1fff825', '#b4fff691')
        );
        c.restore();
      }
      c.restore();
      c.drawImage(this.building, 0, 0, w, h);
      c.save();
      c.translate(w / 2, this.y);
      c.scale(s, s);
      glow(c, 0, -125, 11 + Math.sin(time * 4) * 6, '#ff7463bd');
      for (let i = 0; i < 8; i++) {
        const a = (time * 12 + i * 13) % 31;
        ellipse(c, Math.sin(time + i * 4) * 10, -73 - a, 1.3, 1.5, '#b1ffedb5');
      }
      for (const pad of game.field.slice(0, 2)) {
        const t = pad.turret;
        turret(c, pad.x - 210, -19, t.type, -t.angle, null, t.flash, 1.48);
      }
      const project = (x, y) => [(x - 210) * (1.26 - y * 0.0006), 3 + (420 - y) * 0.51];
      for (const e of game.enemies) {
        const [x, y] = project(e.x, e.y);
        if (y > 225) continue;
        c.save();
        c.translate(x, y);
        const mag = 0.88 + y * 0.004;
        c.scale(mag, mag);
        zombie(c, { ...e, x: 0, y: 0, angle: Math.PI - e.angle });
        c.restore();
      }
      for (const shot of game.shots) {
        const [x, y] = project(shot.x, shot.y);
        const color = ZL.TURRETS[shot.type].color;
        line(c, x, y, x - Math.cos(shot.angle) * 13, y + Math.sin(shot.angle) * 10, color, 3);
        glow(c, x, y, 10, color + 'c4');
        ellipse(c, x, y, 2, 2, '#ffffbb');
      }
      for (const e of this.sparks) {
        const [x, y] = project(e.x, e.y);
        for (let i = 0; i < 8; i++) {
          const a = (i * 6.28) / 8;
          ellipse(
            c,
            x + Math.cos(a) * (1 - e.life) * 26,
            y - 10 + Math.sin(a) * (1 - e.life) * 26,
            e.life * 2,
            e.life * 3,
            '#e1ff80'
          );
        }
        e.life -= dt * 2.7;
      }
      this.sparks = this.sparks.filter((e) => e.life > 0);
      c.restore();
      c.drawImage(this.front, 0, 0, w, h);
      for (let i = 0; i < 45; i++) {
        const x = (i * 369.1 + Math.sin(time * 0.46 + i) * 18 + w) % w,
          y = ((i * 87.5) % (h * 0.47)) + h * 0.355 + Math.cos(time + i) * 8;
        c.globalAlpha = 0.38 + 0.34 * Math.sin(time * 2.1 + i);
        const color = i % 3 ? '#dbff6b' : '#6cfff5';
        glow(c, x, y, 5, color + '8f');
        ellipse(c, x, y, 1.4, 1.4, color);
      }
      c.globalAlpha = 1;
    }
  }

  ZL.Landscape = Landscape;
})();
