(() => {
  'use strict';
  const { WORLD, GATE, TURRETS, turretStats, seededRandom } = ZL;
  const TAU = Math.PI * 2;
  const W = WORLD.w;
  const H = WORLD.h;

  function ellipse(c, x, y, rx, ry, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  }

  function poly(c, points, fill, stroke, width = 1) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }

  function line(c, x, y, tx, ty, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(tx, ty);
    c.stroke();
  }

  function round(c, x, y, w, h, radius, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fill();
  }

  function turret(c, x, y, type, angle, level = 1, flash = 0, scale = 1) {
    const { color, light } = TURRETS[type];
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    ellipse(c, 1, 6, 16, 12, '#091b18b2');
    poly(c, [[-14, -8], [-9, -13], [10, -12], [15, -6], [15, 7], [9, 12], [-10, 12], [-15, 6]],
      '#273a35', '#101f1d', 1.7);
    poly(c, [[-13, -8], [-9, -13], [10, -12], [13, -9], [10, -5], [-10, -4]], '#799084');
    round(c, -11, 6, 22, 3, 1, '#516962');
    for (const sign of [-1, 1]) round(c, sign * 10 - 2, 4, 4, 4, 1, color);
    c.rotate(angle);
    c.translate(-Math.min(1, flash / .11) * 4, 0);
    const barrel = (from, len, at, width) => {
      round(c, from, at - width / 2 - 1, len, width + 2, 1.5, '#152522');
      round(c, from + 1, at - width / 2, len - 2, width, 1, '#6e877e');
      round(c, from + 2, at - width / 2, len - 4, 1.5, .5, '#a7bdb0');
      round(c, from + len - 6, at - width / 2 - .6, 5, width + 1.2, 1, color);
      round(c, from + len - 1, at - width / 2 + .6, 1.5, width - 1.2, .5, '#182823');
    };
    if (type === 3) {
      barrel(5, 20, -5.5, 4.5);
      barrel(5, 20, 5.5, 4.5);
      poly(c, [[-13, -8], [-8, -13], [7, -11], [13, -6], [10, 8], [5, 11], [-13, 8]],
        '#655678', '#1d2430', 1.7);
      round(c, -8, -7, 16, 5, 1.5, '#8c77a1');
      round(c, -6, 4, 13, 2.4, 1, color);
    } else if (type === 2) {
      barrel(3, 32, 0, 4.7);
      poly(c, [[-15, -6], [-7, -10], [11, -5], [13, 2], [7, 7], [-12, 8], [-16, 3]],
        '#3e6670', '#13292c', 1.6);
      round(c, -9, -6, 12, 4, 1.6, '#83adad');
      round(c, -4, -6, 7, 3, 1, light);
      round(c, -13, 3, 12, 2.5, 1, color);
    } else if (type === 1) {
      barrel(3, 17, 0, 11.5);
      poly(c, [[-12, -11], [4, -12], [12, -7], [12, 7], [3, 11], [-11, 9], [-15, 0]],
        '#805d41', '#312b23', 1.7);
      poly(c, [[-12, -10], [3, -11], [9, -7], [-8, -3], [-12, 3]], '#c48f5c');
      round(c, -10, 3, 15, 4, 1.2, color);
      line(c, 16, -4, 16, 4, '#ffcc83', 1);
    } else {
      barrel(5, 19, 0, 6);
      poly(c, [[-12, -8], [-4, -12], [8, -9], [12, -4], [12, 5], [4, 9], [-10, 7]],
        '#59755d', '#1e3329', 1.7);
      poly(c, [[-11, -7], [-3, -11], [7, -8], [7, -5], [-7, -3]], '#9caf87');
      round(c, -8, 2, 14, 3, 1, color);
    }
    if (flash > 0) {
      c.globalAlpha = Math.min(1, flash * 15);
      const n = [25, 21, 35, 25][type];
      for (const yy of type === 3 ? [-5.5, 5.5] : [0]) {
        poly(c, [[n - 2, yy], [n + 4, yy - 5], [n + 13, yy], [n + 4, yy + 5]], color);
        poly(c, [[n - 1, yy], [n + 5, yy - 2], [n + 10, yy], [n + 5, yy + 2]], light);
      }
      c.globalAlpha = 1;
    }
    c.restore();
    if (level === null) return;
    c.save();
    c.translate(x, y);
    round(c, -8.5, -25, 17, 13, 3.5, '#10251f');
    c.strokeStyle = color;
    c.lineWidth = .8;
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 9px sans-serif';
    c.fillStyle = light;
    c.fillText(level, 0, -18.3);
    c.restore();
  }

  function drawGrass(c, random) {
    const ground = c.createLinearGradient(0, 0, W, H);
    ground.addColorStop(0, '#385640');
    ground.addColorStop(.52, '#425d3e');
    ground.addColorStop(1, '#344e39');
    c.fillStyle = ground;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#122f2952';
    c.fillRect(0, GATE.y, W, H - GATE.y);

    const grassColors = ['#68845143', '#9b9c5e26', '#213f3242', '#758b5130'];
    for (let i = 0; i < 110; i++) {
      ellipse(c, random() * W, random() * H, 5 + random() * 22, 2 + random() * 10,
        grassColors[i % grassColors.length]);
    }
    for (let i = 0; i < 520; i++) {
      const x = random() * W;
      const y = random() * H;
      const height = 1.8 + random() * 3;
      const color = i % 3 ? '#a4b77956' : '#203e3282';
      line(c, x, y, x - 1.5, y - height * .65, color, .75);
      line(c, x, y, x + .9, y - height, color, .75);
    }
  }

  function drawForest(c, random) {
    const shade = c.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, '#102f2a');
    shade.addColorStop(.22, '#102f2a00');
    shade.addColorStop(.78, '#102f2a00');
    shade.addColorStop(1, '#102f2a');
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);

    const trees = [];
    for (const edge of [0, W]) {
      for (let row = 0; row < 3; row++) {
        const spacing = 26 + row * 11;
        for (let y = -8 + random() * spacing; y < H + 27; y += spacing) {
          const inset = 4 + row * 22 + random() * 13;
          trees.push({x: edge === 0 ? inset : W - inset, y: y + random() * 12,
            size: 12 + random() * 9, light: random() > .5});
        }
      }
    }
    trees.sort((a, b) => a.y - b.y);
    for (const {x, y, size, light} of trees) {
      ellipse(c, x + 3, y + 3, size, size * .39, '#102b2390');
      line(c, x, y - 10, x, y + 2, '#4d4934', 3);
      poly(c, [[x, y - size * 1.85], [x + size, y - 5], [x + size * .37, y + 1],
        [x - size * .55, y], [x - size, y - 5]], light ? '#2c5942' : '#204838', '#15392e', 1);
      poly(c, [[x, y - size * 2.25], [x + size * .72, y - size * .49],
        [x, y - size * .27], [x - size * .72, y - size * .55]], light ? '#457450' : '#336048');
      poly(c, [[x, y - size * 2.25], [x, y - size * .32], [x - size * .72, y - size * .55]],
        '#acc3891e');
    }
  }

  function drawTerrain() {
    const canvas = document.createElement('canvas');
    canvas.width = W * 2;
    canvas.height = H * 2;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    const random = seededRandom(69173);
    drawGrass(c, random);
    drawForest(c, random);

    round(c, W / 2 - 93, 8, 186, 27, 8, '#172e27d4');
    for (const x of [133, W - 133]) {
      line(c, x, 14, x, 28, '#a9bbae', 1.6);
      line(c, x - 4, 24, x, 28, '#a9bbae', 1.6);
      line(c, x, 28, x + 4, 24, '#a9bbae', 1.6);
    }

    c.textAlign = 'center';
    c.font = '700 10px sans-serif';
    c.fillStyle = '#a9bbae';
    c.fillText('СЕВЕРНЫЙ ФРОНТ', W / 2, 25);

    for (const [left, right] of [[0, GATE.left], [GATE.right, W]]) {
      c.fillStyle = '#526b5f';
      c.fillRect(left, GATE.y - 5, right - left, 12);
      line(c, left, GATE.y - 5, right, GATE.y - 5, '#829a89');
    }
    c.fillStyle = '#a9bbae';
    c.fillText('ЛАБОРАТОРИЯ', W / 2, H - 13);
    return canvas;
  }

  function drawGate(c, hp, hit) {
    const { left, right, y, hp: maxHp } = GATE;
    const width = right - left;
    round(c, left-5, y-10, width+10, 28, 3, '#142928');
    round(c, left, y-7, width, 8, 2, '#304942');
    if (hp > 0) {
      const leaves = 10;
      for (let i = 0; i < leaves; i++) {
        const x = left + 5 + (width - 10) / leaves * i;
        const damaged = hp / maxHp < (i * 7 % leaves + .2) / leaves;
        round(c, x, y - (damaged ? 4 : 10), 14, damaged ? 14 : 21, 1.5, damaged ? '#68746b' : '#a1a68b');
        line(c, x, y + 5, x + 12, y - 2, damaged ? '#5b564a' : '#6d765f', 2);
      }
    } else {
      for (let i = 0; i < 7; i++) {
        poly(c, [[left+15+i*21,y+7],[left+7+i*21,y+13],[left+23+i*21,y+17]], '#788276');
      }
    }
    for (const x of [left-4, right-2]) {
      round(c, x, y - 14, 7, 27, 2, '#223937');
      round(c, x+1.5, y-11, 4, 4, 1, hp / maxHp >= .3 ? '#c3ec95' : '#ffa58a');
    }
    if (hit > 0) {
      c.fillStyle = '#ed8e65' + Math.round(hit * 100).toString(16).padStart(2, '0');
      c.fillRect(left+3, y-9, width-6, 19);
    }
    round(c, left+9, y+16, width-18, 4, 2, '#0c2525');
    if (hp) round(c, left+10, y+17, (width-20)*hp/maxHp, 2, 1, hp / maxHp >= .3 ? '#c7ee89' : '#ffa283');
  }

  function watchtower(c, x, y) {
    ellipse(c, x + 3, y + 38, 35, 10, '#172e28a8');
    for (const side of [-1, 1]) {
      const foot = x + side * 27;
      round(c, foot - 6, y + 36, 12, 8, 2, '#4d5e51');
      line(c, x + side * 20, y + 11, foot, y + 40, '#282b24', 8);
      line(c, x + side * 20, y + 11, foot, y + 38, '#947354', 4);
      line(c, x + side * 19, y + 15, x - side * 25, y + 36, '#493c2d', 4);
    }

    round(c, x - 28, y - 16, 56, 38, 5, '#533f2c');
    round(c, x - 28, y - 20, 56, 37, 5, '#987c56');
    round(c, x - 22, y - 16, 44, 29, 3, '#4c4a36');
    line(c, x - 25, y - 21, x + 25, y - 21, '#ddbc7c', 3);
    for (const side of [-1, 1]) {
      const rail = x + side * 25;
      line(c, rail, y - 23, rail, y + 12, '#5f4933', 4);
      round(c, rail - 2, y - 25, 4, 5, 1, '#e2c285');
      round(c, rail - 2, y + 10, 4, 5, 1, '#d6ad70');
    }

    for (const side of [-1, 1]) {
      line(c, x + side * 5, y + 17, x + side * 8, y + 42, '#c5a06e', 2);
    }
    for (let rung = 22; rung < 42; rung += 5) line(c, x - 6, y + rung, x + 6, y + rung, '#ab875c', 2);
  }

  function platform(c, pad, mode, time) {
    const {x,y,fee} = pad;
    const accent = mode === 'merge' ? '#d9fc92' : mode === 'valid' ? '#a9dfc8' : mode === 'selected' ? '#c8e89e' : '#87a99a';
    if (pad.watchtower && pad.open) {
      watchtower(c, x, y);
    } else {
      round(c, x-28, y-20, 56, 45, 10, '#162c2b');
      round(c, x-26, y-23, 52, 43, 9, '#46665b');
      round(c, x-21, y-18, 42, 33, 6, '#253e37');
    }
    if (!pad.open) {
      c.strokeStyle = '#ead29a';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(x-12, y-3, 3.4, Math.PI, 0);
      c.stroke();
      round(c,x-17,y-3,10,8,2,'#ead29a');
      c.font = '700 13px sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.fillStyle = '#f9e5af';
      c.fillText(fee, x+7, y+1);
    } else if (!pad.turret) {
      line(c,x-6,y-1,x+6,y-1,accent,1.6);
      line(c,x,y-7,x,y+5,accent,1.6);
    }
    if (mode) {
      c.save();
      c.lineWidth = 2;
      c.strokeStyle = accent;
      c.globalAlpha = .72 + Math.sin(time * 6) * .24;
      c.beginPath();
      c.roundRect(x-27,y-24,54,45,9);
      c.stroke();
      c.restore();
    }
  }

  function zombie(c, enemy) {
    const {x,y,stride,hurt,strike,angle} = enemy;
    const sway = Math.sin(stride);
    const reach = strike ? Math.sin(strike / .23 * Math.PI) * 6 : 0;
    c.save();
    c.translate(x, y);
    ellipse(c, 1, 3, 10, 4.8, '#0b241998');
    c.rotate((angle - Math.PI / 2) * .3);
    c.lineCap = 'round';
    line(c, -3, -3, -4+sway*3, 3, '#314039', 4.5);
    line(c, 3, -3, 4-sway*3, 3, '#485141', 4.5);
    c.translate(0, reach * .4 - Math.abs(sway) * 1.8);
    line(c,-5,-12,-9,-5+reach,'#accc78',4);
    line(c,5,-11,9,-6+reach,'#accc78',4);
    poly(c,[[-7,-14],[-3,-17],[4,-17],[7,-12],[6,-5],[-6,-5]], hurt > .055 ? '#ffca86' : '#bc825e','#263d31',1.4);
    poly(c,[[-6,-22],[-3,-25],[5,-24],[7,-21],[7,-15],[3,-11],[-3,-11],[-6,-15]],
      hurt > .055 ? '#fff4c8' : '#afd285','#253b2d',1.4);
    round(c, -4,-19,3,2.4,.5,'#f1f3be');
    round(c, 1,-19,3,2.4,.5,'#f1f3be');
    line(c,0,-14,4,-14,'#4b643a',1.2);
    c.restore();
  }

  class Art {
    constructor(canvas, landscape) {
      this.canvas = canvas;
      this.c = canvas.getContext('2d', { alpha: false });
      this.map = landscape ?? drawTerrain();
      this.clear();
    }

    clear() {
      this.effects = [];
      this.gateFlash = 0;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const density = Math.min(2.25, devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * density));
      const height = Math.max(1, Math.round(rect.height * density));
      if (width !== this.canvas.width) this.canvas.width = width;
      if (height !== this.canvas.height) this.canvas.height = height;
    }

    add(kind, data) {
      if (kind === 'gate-hit') {
        this.gateFlash = .7;
        this.effects.push({ kind, ...data, y: GATE.y-5, age: 0, life: .35 });
      } else if ((kind === 'merged' || kind === 'unlocked' || kind === 'moved') && data.x != null) {
        this.effects.push({ kind, ...data, age: 0, life: .46 });
      } else if (kind === 'hit' || kind === 'killed') {
        const position = data.enemy ?? data;
        this.effects.push({ kind, ...data, x: position.x, y: position.y, age: 0, life: kind === 'hit' ? .16 : .48 });
      }
    }

    draw(game, time, dt, ui) {
      const c = this.c;
      const {width, height} = this.canvas;
      const scale = Math.min(width / W, height / H);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#142820';
      c.fillRect(0, 0, width, height);
      c.setTransform(scale, 0, 0, scale, (width - W * scale) / 2, (height - H * scale) / 2);
      c.drawImage(this.map, 0, 0, W, H);
      const selected = game.field[ui.cell];
      if (selected?.turret) {
        const color = TURRETS[selected.turret.type].color;
        c.strokeStyle = color + '88';
        c.fillStyle = color + '12';
        c.beginPath();
        c.arc(selected.x, selected.y, turretStats(selected.turret).range, 0, TAU);
        c.fill();
        c.setLineDash([4,5]); c.lineWidth = 1; c.stroke(); c.setLineDash([]);
      }
      game.field.forEach((pad, i) => {
        const mode = ui.from != null && game.canMerge(ui.from,i) ? 'merge' :
          ui.drop === i && pad.open ? 'valid' : ui.cell === i || ui.from === i ? 'selected' : null;
        platform(c,pad,mode,time);
      });
      for (const shot of game.shots) {
        const {color,light} = TURRETS[shot.type];
        const length = [14,7,42,12][shot.type];
        const x = shot.x - Math.cos(shot.angle) * length;
        const y = shot.y - Math.sin(shot.angle) * length;
        line(c,x,y,shot.x,shot.y,color+'80',4);
        line(c,x,y,shot.x,shot.y,light,1.5);
      }
      const sprites = game.enemies.filter(e=>e.y>0&&e.hp>0).map(enemy=>({enemy,y:enemy.y}));
      game.field.forEach((pad,i)=>{if(pad.turret) sprites.push({pad,i,y:pad.y});});
      sprites.sort((a,b)=>a.y-b.y);
      for (const sprite of sprites) {
        if (sprite.enemy) {
          const e = sprite.enemy;
          zombie(c,e);
          if (e.hp < e.maxHp || ui.enemy === e) {
            round(c,e.x-9,e.y-31,18,3,1,'#142832');
            round(c,e.x-8,e.y-30,16*e.hp/e.maxHp,1.4,.7,'#f2a583');
          }
        } else {
          const {pad,i} = sprite;
          const t = pad.turret;
          c.globalAlpha = ui.drag && ui.from === i ? .35 : 1;
          turret(c,pad.x,pad.y,t.type,t.angle,t.level,t.flash);
          c.globalAlpha = 1;
        }
      }
      this.gateFlash = Math.max(0,this.gateFlash-dt*2.4);
      drawGate(c,game.hp,this.gateFlash);
      this.effects = this.effects.filter(e => (e.age += dt) < e.life);
      for (const e of this.effects) {
        const t = e.age/e.life;
        c.globalAlpha = 1-t;
        const color = TURRETS[e.type]?.light ?? (e.kind === 'gate-hit' ? '#ffd49a' : '#e9f7a1');
        if (e.kind === 'killed' || e.kind === 'merged') {
          c.fillStyle = color;
          c.font = '700 12px sans-serif';
          c.textAlign = 'center';
          c.fillText(e.kind === 'killed' ? '+'+e.amount : 'Ур. '+e.level,e.x,e.y-17-t*22);
        }
        for (let i=0;i<6;i++) {
          const a = 2.4*i + e.x;
          ellipse(c,e.x+Math.cos(a)*t*23,e.y-4+Math.sin(a)*t*15,1.8-t,1.25,color);
        }
        c.globalAlpha = 1;
      }
    }

    static icon(canvas,type) {
      const c = canvas.getContext('2d');
      c.scale(2,2);
      const glow = c.createRadialGradient(38,25,0,38,25,35);
      glow.addColorStop(0,TURRETS[type].color+'42');
      glow.addColorStop(1,TURRETS[type].color+'00');
      ellipse(c,38,25,36,22,glow);
      turret(c,34,27,type,-.44,null,0,1.17);
    }
  }

  ZL.Art = Art;
})();
