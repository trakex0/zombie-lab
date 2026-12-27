(() => {
  'use strict';
  const { WORLD, GATE, PADS, TURRETS, turretStats, seededRandom } = ZL;
  const { w: W, h: H } = WORLD;
  const TAU = Math.PI * 2;
  const ink = '#091929';

  function ellipse(c, x, y, rx, ry, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  }

  function poly(c, points, fill, stroke, width = 1) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }

  function line(c, x, y, tx, ty, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(tx, ty);
    c.stroke();
  }

  function round(c, x, y, w, h, radius, color, edge, weight = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    if (color) {
      c.fillStyle = color;
      c.fill();
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = weight;
      c.stroke();
    }
  }

  function gradient(c, y, height, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + height);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }

  function glow(c, x, y, radius, color, ry = radius) {
    c.save();
    c.translate(x, y);
    c.scale(1, ry / radius);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(-radius, -radius, radius * 2, radius * 2);
    c.restore();
  }

  function label(c, text, x, y, size, color, outline = 0) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + size + 'px Field, sans-serif';
    if (outline) {
      c.lineWidth = outline;
      c.strokeStyle = ink;
      c.strokeText(text, x, y);
    }
    c.fillStyle = color;
    c.fillText(text, x, y);
  }

  function metal(c, x, y, w, h, cut, fill, edge, weight = 1) {
    const a = x + w,
      b = y + h,
      d = cut;
    poly(
      c,
      [
        [x + d, y],
        [a - d, y],
        [a, y + d],
        [a, b - d],
        [a - d, b],
        [x + d, b],
        [x, b - d],
        [x, y + d]
      ],
      fill,
      edge,
      weight
    );
  }

  const skins = [
    ['#385d33', '#699535', '#b8ed50', '#efffa6'],
    ['#74342c', '#b04f23', '#ff9236', '#ffe2a1'],
    ['#244484', '#1f7fc3', '#5ddfff', '#ceffff'],
    ['#49226c', '#7b45b2', '#c386ff', '#f9d5ff']
  ];

  function turret(c, x, y, type, angle, level = 1, flash = 0, scale = 1) {
    const [dark, mid, light, edge] = skins[type];
    const power = level ?? 1;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.lineJoin = 'round';
    ellipse(c, 1, 7, 18, 12, '#031622ab');
    metal(c, -16, -11, 32, 28, 6, '#22354c', ink, 2.1);
    metal(c, -16, -14, 32, 26, 6, '#688398', ink, 1.3);
    metal(c, -12, -12, 24, 22, 5, '#132b41');
    for (const sign of [-1, 1]) {
      round(c, sign * 11 - 2, 9, 4, 3, 0.8, light);
      round(c, sign * 11 - 2, -12, 4, 2, 0.8, '#b4d4d7');
    }
    ellipse(c, 0, 0, 12, 10, dark);
    c.rotate(angle);
    c.translate(-Math.min(1, flash / 0.11) * 4, 0);
    const barrel = (end, at, width) => {
      const t = at - width / 2;
      round(c, 4, t - 1.6, end - 3, width + 3.2, 1.5, ink);
      round(c, 5, t, end - 6, width, 1, '#47607e');
      round(c, 6, t, end - 7, width * 0.42, 0.4, '#aecbd7');
      round(c, end - 7, t - 1, 7, width + 2, 1, ink);
      round(c, end - 6.5, t - 0.4, 5.5, width + 0.8, 0.7, mid);
      round(c, end - 6.5, t - 0.6, 5.5, width * 0.47, 0.5, edge);
      round(c, end - 0.5, t + 0.3, 1.1, width - 0.6, 0.5, '#101d2a');
      if (power >= 3) round(c, end - 11, t - 1, 2.3, width + 2, 0.2, light);
    };

    const n = [25, 22, 34, 25][type];
    const axes = type === 3 ? [-6, 6] : [0];
    for (const axis of axes) barrel(n, axis, [6.7, 13, 4.7, 4.5][type]);
    if (type === 1) {
      for (const a of [-4, 0, 4]) round(c, n - 1, a - 1.2, 2, 2.4, 0.4, '#fff2ab');
    } else if (type === 2) {
      for (const side of [-1, 1]) round(c, 9, side * 3 - 1, 12, 2, 0.4, light, ink, 0.5);
    }
    const w = [24, 26, 29, 25][type],
      h = [20, 23, 16, 25][type];
    const a = -w / 2,
      b = -h / 2;
    metal(c, a + 1, b + 1, w, h, 4, dark, ink, 2.2);
    metal(c, a, b - 1, w, h - 2, 4, mid, ink, 1.5);
    metal(c, a + 1, b - 1, w - 2, h * 0.64, 3, light);
    line(c, a + 4, b, a + w - 4, b, edge, 1.6);
    metal(c, a - 3, b + 3, 7, h - 8, 2, dark, ink, 1.4);
    for (let i = 0; i < 3; i++) round(c, a - 1, b + 4 + (i * (h - 9)) / 3, 3, 1.5, 0.4, light);
    if (type === 0) {
      metal(c, -5, -6, 12, 10, 2, dark, ink, 1.2);
      round(c, -3, -4, 8, 4, 1, edge);
      round(c, 5, 4, 4, 2, 0.4, light);
    } else if (type === 1) {
      for (let i = -1; i <= 1; i++) {
        round(c, i * 5 - 1.8, -7, 4, 12, 1, ink);
        round(c, i * 5 - 1, -6, 2.5, 9, 1, light);
        round(c, i * 5 - 1, -6, 2.5, 3, 0.6, edge);
      }
    } else if (type === 2) {
      round(c, -6, -7, 15, 7, 2, dark, ink, 1.1);
      round(c, -5, -6, 10, 2, 1, light);
      round(c, 6, -6, 4, 5, 1, edge);
      round(c, 1, 3, 10, 1.5, 0.5, light);
    } else {
      for (const side of [-1, 1]) {
        metal(c, -7, side * 6 - 4, 17, 7, 2, dark, ink, 1.1);
        round(c, -5, side * 6 - 3, 11, 2, 1, edge);
      }
      metal(c, -7, -3, 11, 5, 1, light);
    }
    for (let i = 1; i < power; i++) {
      line(c, -7 + i * 2.7, b + h - 5, -5 + i * 2.7, b + h - 2, '#fffa8a', 1.25);
    }
    if (flash > 0) {
      c.globalAlpha *= Math.min(1, flash * 16);
      glow(c, n + 4, 0, 19, light + 'bb');
      for (const yy of axes) {
        poly(
          c,
          [
            [n - 1, yy],
            [n + 5, yy - 6],
            [n + 6, yy - 2],
            [n + 18, yy],
            [n + 7, yy + 2],
            [n + 4, yy + 7]
          ],
          light
        );
        poly(
          c,
          [
            [n - 1, yy],
            [n + 5, yy - 2],
            [n + 13, yy],
            [n + 5, yy + 2]
          ],
          '#fffcd5'
        );
      }
    }
    c.restore();
    if (level == null) return;
    round(c, x - 27, y + 4, 18, 16, 5, ink, light, 1.4);
    label(c, level, x - 18, y + 12, 11, edge);
  }

  // Each creature is built around the same foot position used by the simulation.
  function zombie(c, enemy, ice = false) {
    const { x, y, stride, hurt, strike, angle, kind } = enemy;
    const runner = kind === 'runner',
      big = kind === 'brute' || kind === 'titan',
      titan = kind === 'titan';
    const sway = Math.sin(stride);
    const reach = strike ? Math.sin((strike / 0.23) * Math.PI) * 7 : 0;
    const skin = hurt > 0.055 ? '#fff1bb' : ice ? '#aef8ff' : titan ? '#aa9cec' : runner ? '#73e6b5' : '#abe66d';
    const shade = ice ? '#4ac4f0' : titan ? '#625aaf' : runner ? '#359788' : '#5a9c49';
    const size = titan ? 1.58 : big ? 1.28 : runner ? 0.9 : 1;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    ellipse(c, 1, 3, big ? 15 : 11, 4.8, '#07172995');
    if (ice) {
      ellipse(c, 0, 1, 14, 6, '#65eaff77');
      for (const side of [-1, 1])
        poly(
          c,
          [
            [side * 5, 2],
            [side * 14, -12],
            [side * 12, 2]
          ],
          '#82faff',
          '#ecffff',
          0.6
        );
    }
    c.rotate((angle - Math.PI / 2) * 0.32);
    c.lineCap = c.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const step = side * sway * 2.6;
      line(c, side * 3, -4, side * 4 + step, 2 + step, ink, 5.8);
      line(c, side * 3, -5, side * 4 + step, step, '#3f4161', 3);
      round(c, side * 4 + step - 2.8, step, 6, 3, 1, '#223047', ink, 0.9);
    }
    c.translate(0, reach * 0.38 - Math.abs(sway) * 1.6);
    const arm = big ? 10 : 7.5;
    for (const side of [-1, 1]) {
      const hand = -7 + reach + side * sway * 2;
      line(c, side * arm, -15, side * (arm + 2), hand, ink, big ? 8 : 6.5);
      line(c, side * arm, -16, side * (arm + 2), hand, shade, big ? 5 : 3.5);
      ellipse(c, side * (arm + 2), hand, big ? 3.5 : 2.4, 2.8, skin);
    }
    metal(c, -arm, -17, arm * 2, 13, 3, runner ? '#c73c35' : big ? '#535c83' : '#855261', ink, 1.6);
    if (big) {
      round(c, -arm + 1, -9, arm * 2 - 2, 3, 0.4, '#242f4d');
      round(c, -2, -10, 5, 4, 1, titan ? '#ff8b38' : '#a7c7d7');
      for (const side of [-1, 1]) metal(c, side * 11 - 4, -18, 8, 7, 2, '#778ea0', ink, 1.2);
    } else {
      line(c, -4, -12, 3, -6, runner ? '#ffb25d' : '#cc816b', 2);
    }
    c.rotate(sway * 0.08);
    metal(c, -8, -27, 16, 16, 4, shade, ink, 1.7);
    metal(c, -7.5, -26.5, 15, 12, 3, skin);
    line(c, -4, -25, 2, -25, '#efffd688', 1.3);
    for (const side of [-1, 1]) {
      ellipse(c, side * 3.5, -18.5, 2.7, 2.9, '#172739');
      ellipse(c, side * 3.5 + 0.2, -18.6, 1.6, 1.5, titan ? '#ff6e69' : '#fff496');
    }
    round(c, -2.5, -14.5, 6, 2, 1, ink);
    round(c, -1.7, -14.6, 1.5, 1.5, 0.2, '#ffffce');
    if (runner) {
      poly(
        c,
        [
          [-7, -23],
          [-14, -28],
          [-8, -27],
          [-7, -32],
          [-3, -26]
        ],
        '#f6774e',
        ink,
        1.1
      );
      round(c, -8.5, -24, 17, 3.8, 1, '#fc5b3e', ink, 0.8);
    } else if (big) {
      metal(c, -9, -30, 18, 9, 3, titan ? '#98456a' : '#686f8d', ink, 1.5);
      line(c, -5, -28, 5, -28, titan ? '#ff8368' : '#b1b8c2', 1.5);
      if (titan) {
        for (const side of [-1, 1])
          poly(
            c,
            [
              [side * 7, -26],
              [side * 14, -33],
              [side * 11, -23],
              [side * 7, -21]
            ],
            '#ffbf57',
            ink,
            1.3
          );
        round(c, -9, -22, 18, 2, 1, '#fa7056');
      }
    } else {
      line(c, 3, -26, 1, -23, shade, 1.2);
      line(c, 1, -23, 4, -22, shade, 1);
    }
    c.restore();
  }

  function reticle(c, enemy, time) {
    const radius = enemy.size * 1.42 + 4 + Math.sin(time * 5) * 1.5;
    c.save();
    c.translate(enemy.x, enemy.y - enemy.size * 1.3);
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.moveTo(-radius, -radius + 7);
      c.lineTo(-radius, -radius);
      c.lineTo(-radius + 7, -radius);
    }
    c.lineWidth = 4;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = '#ffdf58';
    c.stroke();
    c.restore();
  }

  function pine(c, x, y, r, tint = 1) {
    const palette = [
      ['#081e2a', '#0d2b37', '#113745', '#1a4851'],
      ['#0a2931', '#103f43', '#186052', '#278266'],
      ['#112f37', '#145053', '#21795e', '#41a777'],
      ['#0c2434', '#163c52', '#235971', '#347984']
    ][tint];
    c.save();
    c.translate(x, y);
    c.scale(r / 20, r / 20);
    ellipse(c, 3, 4, 21, 8, '#08162c73');
    round(c, -2.5, -12, 5, 15, 0.8, '#553c32', '#0e252b', 1.2);
    for (let k = 0; k < 3; k++) {
      c.save();
      c.translate(0, -k * 12);
      c.scale(1 - k * 0.19, 1 - k * 0.07);
      poly(
        c,
        [
          [-20, -2],
          [-13, -11],
          [-16, -10],
          [0, -32],
          [16, -10],
          [13, -11],
          [20, -2],
          [11, -4],
          [13, 0],
          [4, -2],
          [0, 2],
          [-6, -2],
          [-12, 0],
          [-10, -4]
        ],
        palette[0],
        ink,
        0.85
      );
      poly(
        c,
        [
          [-19, -4],
          [-11, -14],
          [-14, -13],
          [0, -33],
          [15, -12],
          [12, -13],
          [18, -4],
          [8, -7],
          [9, -4],
          [2, -6],
          [0, -2],
          [-4, -6],
          [-12, -4],
          [-8, -9]
        ],
        palette[1]
      );
      poly(
        c,
        [
          [-18, -5],
          [-10, -15],
          [-13, -14],
          [0, -33],
          [5, -23],
          [0, -17],
          [3, -12],
          [-4, -15],
          [-2, -10],
          [-8, -12],
          [-7, -9],
          [-11, -8],
          [-9, -12]
        ],
        palette[2]
      );
      poly(
        c,
        [
          [-12, -14],
          [0, -33],
          [1, -28],
          [-4, -19],
          [-5, -22]
        ],
        palette[3]
      );
      line(c, -13, -10, -9, -15, palette[3], 1);
      c.restore();
    }
    c.restore();
  }

  function warning(c, x, y, count, size = 5) {
    for (let i = 0; i < count; i++) {
      const dx = x + size * i * 1.6;
      poly(
        c,
        [
          [dx, y + size],
          [dx + size * 0.7, y],
          [dx + size * 1.42, y],
          [dx + size * 0.72, y + size]
        ],
        '#ffbf4c'
      );
    }
  }

  function beacon(c, x, y, color, radius = 9) {
    glow(c, x, y, radius, color + '88');
    round(c, x - 2.5, y - 1.5, 5, 3, 1.2, color);
    round(c, x - 1.5, y - 1, 3, 1, 0.6, '#ffffdf');
  }

  function laboratory(c, x, y) {
    c.save();
    c.translate(x, y);
    c.lineJoin = 'round';
    // Dark concrete plinth, conduits, inset glasshouses.
    for (const side of [-1, 1]) {
      const left = side < 0 ? -104 : 40;
      round(c, left + 4, 44, 66, 92, 7, '#10232d75');
      metal(c, left, 33, 64, 92, 6, '#243649', ink, 2.5);
      metal(c, left, 33, 64, 84, 6, '#617c8f', ink, 1.5);
      metal(c, left + 5, 39, 54, 71, 4, '#192d47');
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 3; j++) {
          const px = left + 8 + j * 16.5,
            py = 52 + i * 13.5;
          round(c, px, py, 14, 11, 1, gradient(c, py, 11, '#369398', '#215770'));
          poly(
            c,
            [
              [px, py + 10],
              [px + 6, py],
              [px + 11, py],
              [px + 4, py + 10]
            ],
            '#8ae0e538'
          );
        }
      }
      beacon(c, left + 31, 115, '#50ecff', 12);
      line(c, side * 93, -22, side * 93, -49, ink, 3.8);
      line(c, side * 93, -22, side * 93, -48, '#879db2', 1.6);
      line(c, side * 89, -39, side * 97, -39, '#9cb6c5', 2);
      beacon(c, side * 93, -49, '#ff6c5a');
    }
    metal(c, -117, -14, 234, 80, 7, '#14283d', ink, 3);
    metal(c, -113, -13, 226, 73, 6, '#49647c');
    metal(c, -108, 16, 216, 40, 4, '#203c55');
    for (const side of [-1, 1]) {
      const left = side < 0 ? -102 : 48;
      for (let j = 0; j < 5; j++) {
        const px = left + j * 11;
        round(c, px, 31, 9, 14, 1, '#0e2032');
        round(c, px + 1, 32, 7, 11, 1, gradient(c, 32, 11, '#c4fff2', '#52dfeb', '#338dbb'));
      }
      glow(c, left + 26, 37, 48, '#43eaf74d', 20);
      metal(c, side * 108 - 5, 23, 10, 33, 2, '#688095', ink, 1);
      line(c, side * 108, 28, side * 108, 43, '#a0b7bd', 1.3);
      beacon(c, side * 108, 46, '#ffc752', 9);
    }
    metal(c, -25, 27, 50, 37, 3, '#101b30', ink, 1.2);
    for (const side of [-1, 1]) {
      const dx = side < 0 ? -19 : 1;
      round(c, dx, 38, 18, 22, 1, '#567282');
      round(c, dx + 2, 41, 14, 6, 1, '#253951');
      round(c, dx + 3, 42, 12, 3, 0.5, '#69dfd7');
    }
    metal(c, -121, -22, 242, 50, 5, '#2c495c', ink, 2.3);
    metal(c, -121, -28, 242, 50, 5, '#8ba4b5', ink, 1.5);
    metal(c, -115, -23, 230, 41, 4, gradient(c, -23, 41, '#658595', '#405a72'));
    line(c, -114, -26, 114, -26, '#d1e0e0', 1.4);
    for (const side of [-1, 1]) {
      const left = side < 0 ? -113 : 39;
      metal(c, left, -19, 74, 32, 3, '#30445b', '#97b1bf', 0.9);
      if (side < 0) {
        for (const cx of [left + 19, left + 53]) {
          ellipse(c, cx, -3, 13, 13, '#12253a');
          for (let j = 0; j < 6; j++) {
            c.save();
            c.translate(cx, -3);
            c.rotate((j * TAU) / 6);
            poly(
              c,
              [
                [0, 0],
                [0, -10],
                [6, -8],
                [6, -4]
              ],
              '#536d7e'
            );
            c.restore();
          }
          ellipse(c, cx, -3, 3, 3, '#9caec2');
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const sx = left + 5 + i * 16.5;
          round(c, sx, -15, 14, 24, 1, gradient(c, -14, 22, '#60d7e2', '#2b6f9c'), ink, 1);
          poly(
            c,
            [
              [sx, -5],
              [sx + 9, -15],
              [sx + 14, -15],
              [sx + 14, -12],
              [sx, 3]
            ],
            '#b6fff86a'
          );
        }
      }
    }
    metal(c, -50, 28, 100, 14, 3, '#102a41', '#7daab5', 1.2);
    label(c, 'ЛАБОРАТОРИЯ', 0, 35, 10, '#c4ffff');
    warning(c, -24, 62, 6);
    glow(c, 0, 43, 35, '#3de1fe44', 23);
    c.restore();
  }

  function fence(c, y) {
    for (const [left, right] of [
      [-16, GATE.left],
      [GATE.right, W + 16]
    ]) {
      const width = (right - left) / 4;
      for (let i = 0; i < 4; i++) {
        const x = left + i * width;
        round(c, x, y - 5, width, 21, 1, '#11273c');
        round(c, x, y - 10, width, 20, 1, '#3e5a70', ink, 1.6);
        round(c, x + 2, y - 6, width - 3, 11, 1, '#648094');
        round(c, x, y - 11, width, 4, 1, '#a5bac4');
        for (let j = 0; j < 2; j++) line(c, x + 7, y - 2 + j * 4, x + width - 4, y - 2 + j * 4, '#405c73', 1.4);
        metal(c, x - 3, y - 12, 7, 24, 1, '#304457', ink, 1.3);
        round(c, x - 2, y - 11, 5, 4, 0.6, '#c7d7cb');
        round(c, x - 1.5, y + 2, 4, 2, 0.5, '#6ddddf');
      }
    }
  }

  function gate(c, hp, hit) {
    const { left, right, y, hp: maxHp } = GATE;
    const width = right - left;
    round(c, left - 6, y - 9, width + 12, 29, 4, '#0c2032');
    if (hp > 0) {
      const size = (width - 8) / 8;
      for (let i = 0; i < 8; i++) {
        const x = left + 4 + size * i;
        const damaged = hp / maxHp < (((i * 3) % 8) + 0.3) / 8;
        const top = damaged ? y - 6 : y - 11;
        const w = size - 1;
        metal(c, x, top, w, y + 11 - top, 2, damaged ? '#51546a' : '#8297a4', ink, 1);
        round(c, x + 1, top + 1, w - 2, 3, 0.4, damaged ? '#827873' : '#c6d6d3');
        round(c, x + 1, y + 1, w - 2, 6, 0.5, '#26334a');
        if (!damaged) warning(c, x + 1, y + 1, 2, 5);
        else line(c, x + 5, top, x + 13, y + 8, '#242c42', 1.6);
      }
      metal(c, W / 2 - 9, y - 10, 18, 22, 3, '#192b42', ink, 1.3);
      for (const sign of [-1, 1]) line(c, W / 2 + sign * 5, y - 4, W / 2, y + 2, '#ffcd51', 2);
    }
    const indicator = hp < 30 ? '#ff6165' : '#83f899';
    for (const x of [left, right]) {
      metal(c, x - 6, y - 14, 12, 28, 2, '#2a445b', ink, 1.6);
      round(c, x - 4, y - 12, 8, 5, 1, '#879fb6');
      beacon(c, x, y - 9, indicator, 14);
    }
    round(c, left + 9, y + 13, width - 18, 6, 3, ink);
    if (hp) round(c, left + 11, y + 14.5, ((width - 22) * hp) / maxHp, 3, 1.5, indicator);
    if (hit > 0) {
      c.globalAlpha = hit;
      round(c, left, y - 11, width, 22, 3, '#ff635ccc');
      c.globalAlpha = 1;
    }
  }

  function terrain(c, bounds) {
    const { left, right, top, bottom } = bounds;
    const random = seededRandom(71613);
    c.fillStyle = gradient(c, 0, 590, '#123543', '#28574f', '#34694e', '#20564a', '#142f39');
    c.fillRect(left, top, right - left, bottom - top);
    glow(c, 208, 240, 186, '#85bf5a38', 265);
    for (let i = 0; i < 165; i++) {
      const x = random() * W,
        y = random() * 660,
        r = 4 + random() * 27;
      poly(
        c,
        [
          [x - r, y],
          [x - r * 0.5, y - r * 0.25],
          [x + 2, y - r * 0.38],
          [x + r, y - 4],
          [x + r * 0.7, y + r * 0.25],
          [x - 3, y + r * 0.35]
        ],
        ['#84c2800d', '#0d403d24', '#b1c67c0c', '#194d3b1a'][i % 4]
      );
    }
    for (let i = 0; i < 720; i++) {
      const x = random() * W,
        y = random() * H;
      const color = i % 3 ? '#97cf793d' : '#10393370';
      if (i % 5 === 0) {
        ellipse(c, x, y, 2, 1.3, '#062f3938');
        line(c, x - 1, y - 0.5, x + 1, y - 0.5, '#82b2a24d', 1);
      } else {
        const blade = 1 + random() * 3;
        line(c, x, y, x - 1.6, y - blade * 0.6, color, 0.85);
        line(c, x, y, x + 0.7, y - blade, color, 1);
        line(c, x + 0.8, y, x + 2.7, y - blade * 0.65, color, 0.85);
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 34; i++) {
        const x = 210 + side * (115 + random() * 35),
          y = random() * 660;
        if (i % 3) {
          const r = 3 + random() * 7;
          ellipse(c, x, y + 2, r + 2, r * 0.46, '#133a3980');
          poly(
            c,
            [
              [x - r, y],
              [x - r * 0.5, y - r * 0.7],
              [x + r * 0.25, y - r],
              [x + r, y - 1],
              [x + r * 0.4, y + 2],
              [x - r * 0.4, y + 2]
            ],
            '#305050'
          );
          poly(
            c,
            [
              [x - r, y],
              [x - r * 0.5, y - r * 0.7],
              [x + r * 0.25, y - r],
              [x + r * 0.45, y - r * 0.6],
              [x, y - 2]
            ],
            '#597968'
          );
        } else {
          for (let j = 0; j < 4; j++) ellipse(c, x + random() * 10, y + random() * 8, 1, 1, '#ffd978aa');
        }
      }
      glow(c, 210 + side * 196, 280, 105, '#06162cb3', 580);
    }
    // Approach road and ground markings inside the perimeter.
    round(c, 170, 545, 80, bottom, 1, '#0f2938');
    for (let y = 548; y < bottom; y += 24) {
      round(c, 174, y, 72, 23, 1, '#395262');
      for (const x of [180, 236]) round(c, x, y + 4, 3, 14, 0, '#ffb74766');
    }
    for (const side of [-1, 1]) {
      const px = W / 2 + side * 140;
      round(c, px - 8, 489, 16, 56, 2, '#203a4c', ink, 2);
      for (let i = 0; i < 5; i++) round(c, px - 6, 492 + i * 10, 12, 5, 1, '#486f77');
    }
    fence(c, GATE.y);
    laboratory(c, W / 2, PADS[4].y);
  }

  function canopy(c, bounds) {
    const { left, right, top, bottom } = bounds;
    const random = seededRandom(12583);
    const trees = [];
    c.fillStyle = '#0b2333';
    c.fillRect(left, top, right - left, 19 - top);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : W;
      c.fillRect(edge, top, side * (right - W + 1), bottom - top);
      for (let row = 0; row < Math.max(3, 3 + Math.ceil((right - W) / 25)); row++) {
        const rng = seededRandom(81404 + row * 713 + side * 831);
        for (let y = top; y < bottom + 78; y += 24 + rng() * 22) {
          const inset = 46 - row * 25 + rng() * 15 + Math.sin(y * 0.046 + side) * 6;
          trees.push({
            x: edge - inset * side,
            y: y + 8 * rng(),
            size: 17 + rng() * 13,
            tint: row > 3 ? 0 : row > 1 ? (rng() < 0.5 ? 0 : 3) : rng() < 0.2 ? 2 : 1,
            depth: row
          });
        }
      }
    }
    for (let y = top; y <= 36; y += 28) {
      for (let x = 45; x < W - 20; x += 17 + random() * 9) {
        trees.push({ x, y: Math.min(43, y + 23 + random() * 12), size: 18 + 13 * random(), tint: random() < 0.3 ? 2 : 1 });
      }
    }
    trees.sort((a, b) => a.y - b.y);
    for (const tree of trees) pine(c, tree.x, tree.y, tree.size, tree.tint);
    for (const side of [-1, 1]) {
      const fill = c.createLinearGradient(210 + side * 180, 0, 210 + side * 465, 0);
      fill.addColorStop(0, '#08172c00');
      fill.addColorStop(1, '#081629cb');
      c.fillStyle = fill;
      c.fillRect(210 + side * 180, top, side * (right - left) * 0.5, bottom - top);
    }
  }

  function watchtower(c, x, y) {
    ellipse(c, x + 2, y + 36, 36, 11, '#08192b99');
    for (const side of [-1, 1]) {
      const foot = x + side * 28;
      round(c, foot - 6, y + 34, 12, 7, 1, '#8894a0', ink, 1.5);
      line(c, x + side * 21, y + 8, foot, y + 36, ink, 10);
      line(c, x + side * 21, y + 8, foot, y + 36, '#aa6531', 6);
      line(c, x + side * 21 - 1, y + 8, foot - 1, y + 36, '#f8b457', 2);
      line(c, x + side * 23, y + 18, x - side * 24, y + 34, ink, 6);
      line(c, x + side * 23, y + 18, x - side * 24, y + 34, '#925531', 3);
      line(c, x + side * 5, y + 18, x + side * 8, y + 42, '#e4ad62', 2.2);
    }
    for (let i = 22; i < 42; i += 5) line(c, x - 6, y + i, x + 6, y + i, '#f9c778', 2);
    metal(c, x - 31, y - 20, 62, 43, 5, '#754124', ink, 2.2);
    metal(c, x - 30, y - 24, 60, 42, 5, '#f4af49', ink, 1.5);
    metal(c, x - 25, y - 19, 50, 33, 3, '#473730', ink, 1.3);
    for (const s of [-1, 1]) {
      round(c, x + s * 27 - 3, y - 27, 6, 47, 2, '#ae6530', ink, 1.4);
      round(c, x + s * 27 - 3, y - 27, 6, 6, 2, '#ffe093');
      beacon(c, x + s * 26, y + 16, '#ffe880', 8);
    }
  }

  function platform(c, pad, mode, time, preparing, affordable) {
    const { x, y, fee } = pad;
    const lit = mode === 'merge' || mode === 'valid' || mode === 'target';
    const accent = mode === 'merge' ? '#ffeb62' : lit ? '#a4ff6a' : mode ? '#85eeff' : '#8bbcc5';
    if (lit) glow(c, x, y, 51, accent + '65');
    if (pad.watchtower && pad.open) watchtower(c, x, y);
    else {
      const dark = pad.open ? '#172d44' : '#182d3e';
      metal(c, x - 30, y - 20, 60, 47, 8, '#0c2332', ink, 2);
      metal(c, x - 30, y - 24, 60, 46, 8, pad.open ? '#708e9d' : '#415a6b', ink, 1.8);
      metal(c, x - 25, y - 19, 50, 36, 5, dark, ink, 1.4);
      line(c, x - 20, y - 22, x + 20, y - 22, pad.open ? '#b8e3dd' : '#7d9ca1', 1.5);
      for (const side of [-1, 1]) {
        round(c, x + side * 27 - 1.4, y - 7, 2.8, 12, 0.5, pad.open ? '#92ffe4' : '#86a7a5');
        ellipse(c, x + side * 19, y + 19, 1.2, 1.2, ink);
      }
    }
    if (!pad.open) {
      const tone = preparing && affordable ? '#ffdb68' : '#dbc89b';
      if (preparing && affordable) glow(c, x, y, 25, '#ffc84430');
      c.lineWidth = 2;
      c.strokeStyle = tone;
      c.beginPath();
      c.arc(x - 13, y - 4, 4, Math.PI, 0);
      c.stroke();
      round(c, x - 19, y - 4, 12, 10, 2, tone);
      round(c, x - 14, y - 2, 2, 5, 1, ink);
      label(c, fee, x + 8, y, 14, tone);
    } else if (!pad.turret) {
      round(c, x - 9, y - 3, 18, 4, 1.5, accent);
      round(c, x - 2, y - 10, 4, 18, 1.5, accent);
    }
    if (mode) {
      c.save();
      c.globalAlpha = 0.78 + Math.sin(time * 5) * 0.2;
      metal(c, x - 32, y - 26, 64, 50, 8, null, accent, 2.7);
      c.restore();
      if (mode === 'merge') label(c, '↑', x, y - 36, 18, accent, 3);
    }
  }

  class Art {
    constructor(canvas) {
      this.canvas = canvas;
      this.c = canvas.getContext('2d');
      this.ground = document.createElement('canvas');
      this.trees = document.createElement('canvas');
      this.ground.setAttribute('aria-hidden', 'true');
      this.trees.setAttribute('aria-hidden', 'true');
      canvas.before(this.ground);
      canvas.after(this.trees);
      this.clear();
    }

    clear() {
      this.effects = [];
      this.gateFlash = 0;
    }

    resize(preparing = false) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const density = Math.min(2, devicePixelRatio || 1, Math.sqrt(2300000 / (rect.width * rect.height)));
      const width = Math.round(rect.width * density),
        height = Math.round(rect.height * density);
      // Crop only empty approach/road in the build phase. Scale both axes equally.
      const compact = !preparing && width > height * 1.1;
      const frameHeight = preparing ? 365 : compact ? 576 : H;
      const scale = Math.min(width / W, height / frameHeight);
      const dx = (width - scale * W) / 2;
      const dy = preparing ? Math.min(0, height - scale * 586) : Math.max(0, (height - H * scale) * 0.46);
      this.view = { scale, dx, dy, width, height };
      const canvas = this.canvas;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const btns = canvas.parentElement.querySelectorAll('.pad');
      btns.forEach((button, i) => {
        const { x, y } = PADS[i];
        button.style.left = ((x * scale + dx) * 100) / width + '%';
        button.style.top = ((y * scale + dy) * 100) / height + '%';
        button.style.width = Math.max(42, (64 * scale) / density) + 'px';
        button.style.height = Math.max(38, (53 * scale) / density) + 'px';
      });
      const side = Math.max(0, Math.ceil(dx / scale / 60) * 60);
      const extra = Math.max(0, Math.ceil((height / scale - H) / 60) * 60);
      // The forest stays in front of the units and the terrain behind them.
      // Move the static layers only when the view changes. Compositing them
      // here avoids resampling two large textures on every animation frame.
      for (const layer of [this.ground, this.trees]) {
        layer.style.left = ((dx - side * scale) * 100) / width + '%';
        layer.style.top = ((dy - extra * scale) * 100) / height + '%';
        layer.style.width = ((W + side * 2) * scale * 100) / width + '%';
        layer.style.height = ((H + extra * 2) * scale * 100) / height + '%';
      }
      if (this.side === side && this.extra === extra) return;
      this.side = side;
      this.extra = extra;
      const bounds = { left: -side, right: W + side, top: -extra, bottom: H + extra };
      const resolution = Math.max(0.5, Math.min(2, Math.sqrt(4e6 / ((W + 2 * side) * (H + 2 * extra)))));
      this.resolution = resolution;
      const layer = (target, draw) => {
        target.width = Math.ceil((W + 2 * side) * resolution);
        target.height = Math.ceil((H + 2 * extra) * resolution);
        const c = target.getContext('2d', { willReadFrequently: draw === canopy });
        c.scale(resolution, resolution);
        c.translate(side, extra);
        c.lineJoin = 'round';
        draw(c, bounds);
      };
      layer(this.ground, terrain);
      layer(this.trees, canopy);
    }

    point(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const { scale, dx, dy, width, height } = this.view;
      return {
        x: (((clientX - r.left) * width) / r.width - dx) / scale,
        y: (((clientY - r.top) * height) / r.height - dy) / scale
      };
    }

    coveredByForest(x, y) {
      const i = Math.floor((x + this.side) * this.resolution);
      const j = Math.floor((y + this.extra) * this.resolution);
      return this.trees.getContext('2d').getImageData(i, j, 1, 1).data[3] > 183;
    }

    add(kind, data) {
      const life = {
        'gate-hit': 0.33,
        merged: 0.7,
        moved: 0.42,
        unlocked: 0.6,
        repaired: 0.85,
        killed: 0.64,
        hit: 0.17,
        arc: 0.16,
        pulse: 0.78,
        shot: 0.085
      }[kind];
      if (!life) return;
      if (kind === 'gate-hit') this.gateFlash = 0.85;
      if (kind === 'shot' && data.type !== 2) return;
      const { x, y } = data.enemy ?? data;
      if (x == null && kind !== 'pulse') return;
      this.effects.push({ kind, ...data, x, y: kind === 'gate-hit' ? GATE.y : y, age: 0, life });
    }

    draw(game, time, dt, ui) {
      if (!this.view) return;
      const { scale, dx, dy, width, height } = this.view;
      const c = this.c;
      c.setTransform(scale, 0, 0, scale, dx, dy);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.clearRect(-dx / scale, -dy / scale, width / scale, height / scale);
      const preparing = game.phase === 'prepare';
      const selected = game.field[ui.drop ?? ui.cell ?? ui.from];
      const unit = game.cells[ui.from]?.turret ?? selected?.turret;
      if (selected?.open && unit) {
        const color = TURRETS[unit.type].color;
        c.strokeStyle = color + 'ce';
        c.fillStyle = color + '22';
        c.beginPath();
        c.arc(selected.x, selected.y, (ui.preview ?? turretStats(unit, selected)).range, 0, TAU);
        c.fill();
        c.setLineDash([5, 4]);
        c.lineWidth = 1.5;
        c.stroke();
        c.setLineDash([]);
      }
      if (game.freeze > 0) {
        c.fillStyle = '#56eaff24';
        c.fillRect(0, 0, W, GATE.y);
      }
      for (const sign of [-1, 1]) {
        const x = W / 2 + sign * 116,
          y = GATE.y + 21;
        glow(c, x, y, 35, '#ffc55425', 80);
        if (!ui.reduced) {
          c.save();
          c.translate(x, y);
          c.rotate(sign * (0.14 + 0.24 * Math.sin(time * 0.65)));
          poly(
            c,
            [
              [-3, 0],
              [-60, -305],
              [49, -305],
              [3, 0]
            ],
            gradient(c, -305, 305, '#ffffc000', '#eeffa510', '#fee9762a')
          );
          c.restore();
        }
      }
      if (preparing) {
        for (const x of [160, 210, 260]) {
          const y = Math.max(130, -dy / scale + 30);
          c.globalAlpha = 0.35 + Math.sin(time * 2) * 0.12;
          for (let t = 0; t < 2; t++) {
            line(c, x - 7, y + t * 10, x, y + 5 + t * 10, '#c1f0bd', 2);
            line(c, x, y + 5 + t * 10, x + 7, y + t * 10, '#c1f0bd', 2);
          }
          c.globalAlpha = 1;
        }
      }
      game.field.forEach((pad, i) => {
        const mode =
          ui.from != null && game.canMerge(ui.from, i)
            ? 'merge'
            : ui.drop === i && pad.open
              ? 'valid'
              : ui.cell === i || ui.from === i
                ? 'selected'
                : preparing && pad.open && !pad.turret && (ui.from != null || ui.placing)
                  ? 'target'
                  : null;
        platform(c, pad, mode, time, preparing, game.coins >= pad.fee);
      });

      const sprites = game.enemies.filter((e) => e.y > 0 && e.hp > 0).map((enemy) => ({ enemy, y: enemy.y }));
      game.field.forEach((pad, i) => {
        if (pad.turret) sprites.push({ pad, i, y: pad.y });
      });
      sprites.sort((a, b) => a.y - b.y);
      for (const sprite of sprites) {
        if (sprite.enemy) {
          const e = sprite.enemy;
          if (ui.enemy === e) {
            c.strokeStyle = '#ffde65';
            c.lineWidth = 1.5;
            c.beginPath();
            c.ellipse(e.x, e.y, e.size + 6, 7, 0, 0, TAU);
            c.stroke();
          }
          zombie(c, e, game.freeze > 0);
          if (e.hp < e.maxHp || ui.enemy === e || e.kind === 'titan') {
            const w = e.size * 2.35,
              y = e.y - (e.kind === 'titan' ? 59 : e.kind === 'brute' ? 45 : 34);
            round(c, e.x - w / 2, y, w, 4.5, 1.8, ink);
            round(c, e.x - w / 2 + 1, y + 1, Math.max(1, ((w - 2) * e.hp) / e.maxHp), 2.5, 1, '#ff746d');
          }
        } else {
          const { pad, i } = sprite;
          const t = pad.turret;
          c.globalAlpha = ui.drag && ui.from === i ? 0.38 : 1;
          turret(c, pad.x, pad.y, t.type, t.angle, t.level, t.flash);
          c.globalAlpha = 1;
        }
      }
      if (game.priority) reticle(c, game.priority, time);
      for (const shot of game.shots) {
        const { color, light } = TURRETS[shot.type];
        const length = [13, 7, 38, 12][shot.type];
        const x = shot.x - Math.cos(shot.angle) * length,
          y = shot.y - Math.sin(shot.angle) * length;
        line(c, x, y, shot.x, shot.y, color + '83', 4.4);
        line(c, x, y, shot.x, shot.y, light, 1.8);
      }
      this.gateFlash = Math.max(0, this.gateFlash - dt * 2.6);
      gate(c, game.hp, this.gateFlash);
      for (const sign of [-1, 1]) {
        const x = 210 + sign * 93,
          y = PADS[4].y - 49;
        if (!ui.reduced) glow(c, x, y, 11, '#ff62488a');
      }
      this.effects = this.effects.filter((e) => (e.age += dt) < e.life);
      for (const e of this.effects) {
        const t = e.age / e.life;
        c.globalAlpha = 1 - t;
        const color = TURRETS[e.type]?.light ?? (e.kind === 'gate-hit' ? '#ff8b67' : '#e9f7a1');
        if (e.kind === 'arc' || e.kind === 'shot') {
          if (e.tx != null) {
            line(c, e.x, e.y, e.tx, e.ty, '#4de9ff66', 7);
            line(c, e.x, e.y, e.tx, e.ty, '#e1ffff', 2.2);
          }
        } else if (e.kind === 'pulse') {
          const r = 620 * (1 - (1 - t) ** 2);
          c.beginPath();
          c.arc(W / 2, GATE.y, r, 0, TAU);
          c.fillStyle = '#afffff26';
          c.fill();
          c.strokeStyle = '#bdffff';
          c.lineWidth = 4;
          c.stroke();
        } else {
          const message =
            e.kind === 'killed'
              ? '+' + e.amount
              : e.kind === 'merged'
                ? 'Ур. ' + e.level
                : e.kind === 'repaired'
                  ? '+' + Math.round(e.amount) + ' HP'
                  : e.kind === 'gate-hit'
                    ? '−' + Number(e.damage.toFixed(1))
                    : '';
          if (message) label(c, message, e.x, e.y - 15 - t * 24, 14, e.kind === 'killed' ? '#ffda57' : color, 3);
          for (let i = 0; i < 6; i++) {
            const a = 2.4 * i + e.x;
            const size = e.kind === 'killed' ? 3 : 1.75;
            ellipse(c, e.x + Math.cos(a) * t * 25, e.y - 4 + Math.sin(a) * t * 17, size - t, size - t, color);
          }
        }
        c.globalAlpha = 1;
      }

      if (!ui.reduced) {
        for (let i = 0; i < 22; i++) {
          const x = (i % 2 ? 70 : W - 70) + Math.sin(i * 37 + time * 0.42) * 29;
          const y = ((i * 173) % H) + Math.cos(time * 0.5 + i) * 12;
          c.globalAlpha = 0.35 + 0.33 * Math.sin(time * 1.6 + i * 31);
          ellipse(c, x, y, 1.2, 1.3, '#ecff7c');
        }
        c.globalAlpha = 1;
      }
    }

    static icon(canvas, type) {
      const c = canvas.getContext('2d');
      c.scale(2, 2);
      glow(c, 38, 25, 36, TURRETS[type].color + '66', 24);
      turret(c, 33, 26, type, -0.49, null, 0, 1.19);
    }

    static portrait(kind) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const c = canvas.getContext('2d');
      const scale = kind === 'titan' ? 1.56 : kind === 'brute' ? 2.15 : 2.9;
      c.scale(scale, scale);
      zombie(c, { kind, x: 48 / scale, y: 93 / scale, angle: Math.PI / 2, stride: 0.1 });
      return canvas.toDataURL();
    }
  }

  ZL.Art = Art;
  ZL.paint = { ellipse, poly, line, round, gradient, glow, metal, warning, beacon, pine, turret, zombie };
})();
