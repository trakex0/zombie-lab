(() => {
  'use strict';

  const WORLD = { w: 420, h: 450 };
  const GATE = { y: 354, left: 128, right: 292, hp: 100 };
  const PREPARATION_MS = 30_000;
  const VICTORY_MS = 3800;
  const START_COINS = 60;
  const REROLL_COST = 25;
  const BENCH_SIZE = 3;
  const PADS = [
    { x: 143, y: 288, fee: 0, name: 'Левая позиция у ворот' },
    { x: 277, y: 288, fee: 0, name: 'Правая позиция у ворот' },
    { x: 86, y: 164, fee: 50, name: 'Левая дозорная вышка' },
    { x: 334, y: 164, fee: 50, name: 'Правая дозорная вышка' },
    { x: 210, y: 400, fee: 75, name: 'Площадка за воротами' }
  ];
  const TURRETS = [
    { name: 'Обычная', full: 'Обычная турель', description: 'Точный одиночный огонь', price: 40, range: 129, damage: 22, delay: .57, color: '#b7eb77', light: '#f0ffbd', rays: [0] },
    { name: 'Дробовик', full: 'Турель с дробью', description: 'Залп по ближней группе', price: 94, range: 104, damage: 15, delay: .79, color: '#ffb777', light: '#ffe8b3', rays: [-.34,-.17,0,.17,.34] },
    { name: 'Снайпер', full: 'Снайперская турель', description: 'Дальний тяжёлый выстрел', price: 80, range: 185, damage: 99, delay: 1.48, color: '#8de0f4', light: '#e4fbff', rays: [0] },
    { name: 'Двойная', full: 'Двойная турель', description: 'Парный скоростной залп', price: 124, range: 125, damage: 15, delay: .33, color: '#cbb4ff', light: '#f7e9ff', rays: [0,0] }
  ];
  const ENEMIES = {
    basic: { name: 'Зомби', hp: 54, speed: 41, damage: 1, reward: 2, reach: 12, period: 1.48, size: 10,
      description: 'Подходит к воротам и бьёт их, пока его не остановят.' }
  };
  const DIFFICULTIES = [
    { name: 'Лёгкий', hp: 44, victoryCredits: 75 },
    { name: 'Средний', hp: ENEMIES.basic.hp, victoryCredits: 100 },
    { name: 'Сложный', hp: 66, victoryCredits: 150 }
  ];
  // Waves are rosters, so another type can be added here without changing the combat loop.
  const WAVES = [4, 6, 10, 16, 23, 28, 34, 41, 49, 60].map(count => ({ basic: count }));
  const DEFAULT_WAVE_LIMIT = WAVES.length;
  const VICTORY_BONUS = { [DEFAULT_WAVE_LIMIT]: 0, 15: 10, 20: 20, 25: 30, 30: 40 };
  const WAVE_LIMITS = [...Object.keys(VICTORY_BONUS).map(Number), 0];
  const ENDLESS_WAVE_PERCENT = 1;
  const LANES = [30, 75, 120, 165, 210, 255, 300, 345, 390];

  function upgradePrice(level) {
    let price = 100;
    for (let i = 0; i < level; i++) {
      price += Math.round(price / 10);
      if (!Number.isSafeInteger(price)) return Infinity;
    }
    return price;
  }

  function seededRandom(seed) {
    function next() {
      next.state = (Math.imul(next.state, 1664525) + 1013904223) >>> 0;
      return next.state / 4294967296;
    }
    next.state = seed >>> 0;
    return next;
  }

  function turretStats(turret, upgrades = {}) {
    const model = TURRETS[turret.type];
    const steps = turret.level - 1;
    return {
      damage: (Math.round(model.damage * 2 ** steps * 10) / 10) * (1 + (upgrades.damage || 0) / 10),
      range: Math.round(model.range * 1.10 ** steps) * (1 + (upgrades.reach || 0) / 10),
      rate: (1.31 ** steps / model.delay) * (1 + (upgrades.rate || 0) / 10),
      count: model.rays.length
    };
  }

  const gateDamage = (kind, wave, waveLimit = DEFAULT_WAVE_LIMIT) =>
    kind.damage + (waveLimit ? Math.floor((wave - 1) / 3) : 0);

  const distance2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

  class Game {
    constructor(onEvent = () => {}, random = Math.random) {
      this.emit = onEvent;
      this.random = random;
      this.toMenu();
    }

    toMenu() {
      this.phase = 'menu';
      this.deadline = 0;
      this.emit('phase', this.phase);
    }

    reset(now, difficulty = this.difficulty ?? DIFFICULTIES[1], upgrades = {}, waveLimit = DEFAULT_WAVE_LIMIT) {
      this.difficulty = difficulty;
      this.waveLimit = waveLimit;
      this.coins = START_COINS;
      this.upgrades = { ...upgrades };
      this.maxHp = GATE.hp + 50 * (upgrades.health || 0);
      this.hp = this.maxHp;
      this.wave = 1;
      this.kills = 0;
      this.field = PADS.map(pad => ({ ...pad, open: pad.fee === 0, turret: null }));
      this.bench = Array.from({ length: BENCH_SIZE }, () => ({ open: true, turret: null }));
      this.cells = [...this.field, ...this.bench];
      this.enemies = [];
      this.shots = [];
      this.prepare(now);
    }

    checkpoint() {
      return {
        wave: this.wave, waveLimit: this.waveLimit, hp: this.hp, coins: this.coins, kills: this.kills,
        difficulty: DIFFICULTIES.indexOf(this.difficulty), upgrades: this.upgrades,
        slots: this.cells.map(({open, turret}) => ({open, turret})),
        offers: [...this.offers], seed: this.random.state
      };
    }

    restore(saved, now) {
      // Rebuild transient wave state without displaying a partially restored game.
      const emit = this.emit;
      this.emit = () => {};
      this.random = seededRandom(saved.seed);
      this.reset(now, DIFFICULTIES[saved.difficulty], saved.upgrades, saved.waveLimit);
      this.wave = saved.wave;
      this.hp = saved.hp;
      this.coins = saved.coins;
      this.kills = saved.kills;
      this.prepare(now);
      this.offers = [...saved.offers];
      saved.slots.forEach((slot, i) => Object.assign(this.cells[i], {
        open: slot.open, turret: slot.turret ? {...slot.turret} : null
      }));
      this.random.state = saved.seed;
      this.emit = emit;
      this.emit('phase', this.phase);
    }

    prepare(now) {
      this.resolved = 0;
      this.spawned = 0;
      this.spawnTimer = .55;
      const counts = this.waveLimit
        ? WAVES[this.wave - 1] ?? { basic: WAVES.at(-1).basic + 11 * (this.wave - DEFAULT_WAVE_LIMIT) }
        : { basic: this.wave };
      this.roster = Object.entries(counts);
      this.rosterIndex = 0;
      this.waveSize = this.roster.reduce((total, [, count]) => total + count, 0);
      this.lanes = LANES.slice();
      this.phase = 'prepare';
      this.deadline = now + PREPARATION_MS;
      this.roll();
      // Guarantee an affordable offer while the starting defense is being built.
      if (this.wave <= 2 && !this.offers.some(type => TURRETS[type].price <= this.coins)) {
        this.offers[Math.floor(this.random() * this.offers.length)] = 0;
      }
      this.emit('phase', this.phase);
    }

    roll() {
      this.offers = Array.from({ length: 3 }, () => Math.floor(this.random() * TURRETS.length));
    }

    advanceClock(now) {
      if (this.phase === 'prepare' && now >= this.deadline) this.start();
      if (this.phase === 'victory' && now >= this.deadline) this.toMenu();
    }

    start() {
      if (this.phase !== 'prepare') return false;
      this.phase = 'battle';
      this.deadline = 0;
      this.emit('phase', this.phase);
      return true;
    }

    buy(index) {
      const model = TURRETS[this.offers?.[index]];
      const free = this.bench?.find(cell => !cell.turret);
      if (this.phase !== 'prepare' || !Number.isInteger(index) || !model || !free || this.coins < model.price) return false;
      const type = this.offers[index];
      this.coins -= model.price;
      this.offers[index] = null;
      free.turret = { type, level: 1, spent: model.price, angle: -Math.PI / 2, cooldown: 0, flash: 0 };
      this.record?.(['buy', index]);
      this.emit('bought');
      return true;
    }

    reroll() {
      if (this.phase !== 'prepare' || this.coins < REROLL_COST) return false;
      this.coins -= REROLL_COST;
      this.roll();
      this.record?.(['reroll']);
      this.emit('rerolled');
      return true;
    }

    unlock(index) {
      const cell = this.field?.[index];
      if (this.phase !== 'prepare' || !Number.isInteger(index) || !cell || cell.open || this.coins < cell.fee) return false;
      this.coins -= cell.fee;
      cell.open = true;
      this.record?.(['unlock', index]);
      this.emit('unlocked', { x: cell.x, y: cell.y });
      return true;
    }

    canMerge(from, to) {
      if (this.phase !== 'prepare' || from === to) return false;
      const source = this.cells[from]?.turret;
      const target = this.cells[to]?.turret;
      return Boolean(source && target && source.type === target.type && source.level === target.level);
    }

    move(from, to) {
      if (this.phase !== 'prepare' || !Number.isInteger(from) || !Number.isInteger(to) || from === to) return false;
      const source = this.cells[from];
      const target = this.cells[to];
      if (!source?.turret || !target?.open) return false;
      this.record?.(['move', from, to]);
      if (this.canMerge(from, to)) {
        target.turret.spent += source.turret.spent;
        target.turret.level++;
        source.turret = null;
        this.emit('merged', { index: to, x: target.x, y: target.y, ...target.turret });
      } else {
        [source.turret, target.turret] = [target.turret, source.turret];
        this.emit('moved', { x: target.x, y: target.y, type: target.turret.type });
      }
      return true;
    }

    saleValue(turret) { return turret.spent / 2; }

    sell(index) {
      if (this.phase !== 'prepare' || !Number.isInteger(index)) return 0;
      const cell = this.cells[index];
      if (!cell?.turret) return 0;
      const refund = this.saleValue(cell.turret);
      cell.turret = null;
      this.coins += refund;
      this.record?.(['sell', index]);
      this.emit('sold', { refund });
      return refund;
    }

    spawn() {
      const entry = this.roster[this.rosterIndex];
      const [type] = entry;
      entry[1] -= 1;
      if (!entry[1]) this.rosterIndex++;
      this.spawned++;
      const kind = ENEMIES[type];
      if (!this.lanes.length) this.lanes = LANES.slice();
      const lane = this.lanes.splice(Math.floor(this.random() * this.lanes.length), 1)[0];
      const gateMargin = 36;
      const gateX = GATE.left + gateMargin + (lane - LANES[0]) / (LANES.at(-1) - LANES[0]) * (GATE.right - GATE.left - gateMargin * 2);
      const x = lane + (this.random() - .5) * 14;
      const y = -15;
      const endY = GATE.y - kind.reach - 7;
      const baseHp = type === 'basic' ? this.difficulty.hp : kind.hp;
      const hpScale = this.waveLimit
        ? 1 + .085 * (this.wave - 1) + .095 * Math.max(0, this.wave - 5)
        : 1.05 ** Math.floor((this.wave - 1) / 2);
      const maxHp = Math.round(baseHp * hpScale);
      const speed = kind.speed * (this.waveLimit ? 1 + (this.wave - 1) * .025 : 1);
      this.enemies.push({ type, serial: this.spawned, lane, x, y, gateX, endY, maxHp, hp: maxHp, speed, size: kind.size,
        angle: Math.atan2(endY - y, gateX - x), attacking: false, attackIn: .46, strike: 0, stride: this.random() * 7, hurt: 0 });
    }

    updateEnemy(e, dt) {
      const kind = ENEMIES[e.type];
      e.hurt = Math.max(0, e.hurt - dt);
      e.strike = Math.max(0, e.strike - dt);
      if (e.attacking) {
        e.attackIn -= dt;
        if (e.attackIn > 0) return;
        e.attackIn += kind.period;
        e.strike = .23;
        const damage = gateDamage(kind, this.wave, this.waveLimit);
        this.hp = Math.max(0, this.hp - damage);
        this.emit('gate-hit', { x: e.x, damage, hp: this.hp });
        return;
      }
      const ahead = this.enemies.some(other => other !== e && other.lane === e.lane &&
        other.hp > 0 && (other.y > e.y || (other.y === e.y && other.serial < e.serial)) && other.y - e.y < 14);
      if (ahead) return;
      const dx = e.gateX - e.x;
      const dy = e.endY - e.y;
      const distance = Math.hypot(dx, dy);
      const progress = distance ? Math.min(1, e.speed * dt / distance) : 1;
      e.x += dx * progress;
      e.y += dy * progress;
      e.stride += e.speed * dt * .16;
      e.attacking = progress === 1;
    }

    fire(pad, target, stats) {
      const turret = pad.turret;
      const { type, angle } = turret;
      const rays = TURRETS[type].rays;
      for (const [i, offset] of rays.entries()) {
        const aim = angle + offset;
        const barrel = type === 3 ? (i ? 5 : -5) : 0;
        // Launch close to the pivot so short-range shots still hit a zombie next to the gun.
        const muzzle = Math.min(17, Math.hypot(target.x - pad.x, target.y - pad.y) * .55);
        const x = pad.x + Math.cos(aim) * muzzle - Math.sin(angle) * barrel;
        const y = pad.y + Math.sin(aim) * muzzle + Math.cos(angle) * barrel;
        this.shots.push({ x, y, angle: aim, speed: [510,450,1300,625][type], type,
          target: type === 1 ? null : target, damage: stats.damage, travel: 0, limit: stats.range + 25 });
      }
      turret.cooldown = 1 / stats.rate;
      turret.flash = .11;
      this.emit('shot', { type, x: pad.x, y: pad.y, angle });
    }

    updateTurret(pad, dt) {
      const turret = pad.turret;
      if (!turret) return;
      const stats = turretStats(turret, this.upgrades);
      turret.cooldown = Math.max(0, turret.cooldown - dt);
      turret.flash = Math.max(0, turret.flash - dt);
      let target = null;
      let best = Infinity;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const d2 = distance2(e.x, e.y, pad.x, pad.y);
        const priority = turret.type === 3 ? d2 : -e.y;
        if (d2 > stats.range ** 2 || priority >= best) continue;
        best = priority;
        target = e;
      }
      if (!target) return;
      const desired = Math.atan2(target.y - pad.y, target.x - pad.x);
      const diff = Math.atan2(Math.sin(desired - turret.angle), Math.cos(desired - turret.angle));
      turret.angle += Math.sign(diff) * Math.min(Math.abs(diff), dt * 15);
      if (turret.cooldown === 0 && Math.abs(diff) < .24) this.fire(pad, target, stats);
    }

    updateShots(dt) {
      const kept = [];
      for (const shot of this.shots) {
        if (shot.target?.hp > 0) shot.angle = Math.atan2(shot.target.y - shot.y, shot.target.x - shot.x);
        const step = Math.min(shot.speed * dt, shot.limit - shot.travel);
        const vx = Math.cos(shot.angle);
        const vy = Math.sin(shot.angle);
        let victim = null;
        let earliest = Infinity;
        for (const e of shot.type === 1 ? this.enemies : [shot.target]) {
          if (!e || e.hp <= 0) continue;
          const ex = e.x - shot.x;
          const ey = e.y - shot.y;
          const contact = Math.max(0, Math.min(step, ex * vx + ey * vy));
          if (contact < earliest && distance2(ex, ey, vx * contact, vy * contact) <= e.size ** 2) {
            earliest = contact;
            victim = e;
          }
        }
        if (victim) {
          victim.hp -= shot.damage;
          victim.hurt = .13;
          this.emit('hit', { x: victim.x, y: victim.y, type: shot.type, angle: shot.angle });
          if (victim.hp <= 0) {
            this.kills++;
            this.resolved++;
            const reward = ENEMIES[victim.type].reward;
            this.coins += reward;
            this.emit('killed', { enemy: victim, amount: reward });
          }
        } else {
          shot.x += vx * step;
          shot.y += vy * step;
          shot.travel += step;
          if (shot.travel < shot.limit) kept.push(shot);
        }
      }
      this.shots = kept;
      this.enemies = this.enemies.filter(enemy => enemy.hp > 0);
    }

    step(dt, now) {
      this.advanceClock(now);
      if (this.phase !== 'battle') return;
      this.spawnTimer -= dt;
      if (this.spawned < this.waveSize && this.spawnTimer <= 0) {
        this.spawn();
        this.spawnTimer += this.spawned % (2 + Math.min(3, Math.floor(this.wave / 3))) === 0 ? .68 : .115;
      }
      for (const enemy of this.enemies) {
        this.updateEnemy(enemy, dt);
        if (this.hp === 0) {
          this.phase = 'defeat';
          this.emit('phase', this.phase);
          return;
        }
      }
      this.field.forEach(pad => this.updateTurret(pad, dt));
      this.updateShots(dt);
      if (this.spawned === this.waveSize && this.enemies.length === 0) this.finishWave(now);
    }

    finishWave(now) {
      const bonus = 26 + 5 * this.wave + 3 * Math.max(0, this.wave - 2);
      this.coins += bonus;
      this.shots = [];
      this.emit('cleared', { wave: this.wave, bonus });
      if (this.wave === this.waveLimit) {
        this.phase = 'victory';
        this.deadline = now + VICTORY_MS;
        this.emit('phase', this.phase);
        return;
      }
      this.wave++;
      this.prepare(now);
    }
  }

  globalThis.ZL = { upgradePrice, seededRandom, Game, WORLD, GATE, PADS, BENCH_SIZE, TURRETS, ENEMIES, WAVES, DIFFICULTIES,
    turretStats, gateDamage, PREPARATION_MS, VICTORY_MS, START_COINS, REROLL_COST, DEFAULT_WAVE_LIMIT, WAVE_LIMITS,
    VICTORY_BONUS, ENDLESS_WAVE_PERCENT };
})();
