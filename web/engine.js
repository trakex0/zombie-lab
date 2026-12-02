(() => {
  'use strict';

  const WORLD = { w: 420, h: 450 };
  const GATE = { y: 354, left: 128, right: 292, hp: 100 };
  const PREPARATION_MS = 30_000;
  const VICTORY_MS = 3800;
  const START_COINS = 40;
  const WAVE_REWARD = 50;
  const REROLL_COST = 25;
  const BENCH_SIZE = 3;
  const MAX_TURRET_LEVEL = 5;
  const CHECKPOINT_VERSION = 1;
  const HP_EPSILON = 1e-8;
  const PADS = [
    { x: 147, y: 306, fee: 0, name: 'Левая позиция у ворот' },
    { x: 273, y: 306, fee: 0, name: 'Правая позиция у ворот' },
    { x: 119, y: 227, fee: 50, watchtower: true, name: 'Левая дозорная вышка' },
    { x: 301, y: 227, fee: 50, watchtower: true, name: 'Правая дозорная вышка' },
    { x: 210, y: 402, fee: 75, rooftop: true, name: 'Крыша лаборатории' }
  ];
  const TURRETS = [
    {
      name: 'Обычная', full: 'Обычная турель', description: 'Один снаряд за выстрел',
      price: 40, damage: 25, rate: 1.20, range: 130,
      growth: { damage: .30, rate: .30, range: .30 },
      color: '#b7eb77', light: '#f0ffbd', rays: [0]
    },
    {
      name: 'Дробовик', full: 'Турель с дробью', description: 'Залп по ближней группе',
      price: 65, damage: 25, rate: .50, range: 100,
      growth: { damage: .60, rate: .15, range: .15 },
      color: '#ffb777', light: '#ffe8b3', rays: [-.18,-.06,.06,.18]
    },
    {
      name: 'Снайпер', full: 'Снайперская турель', description: 'Один снаряд за выстрел',
      price: 80, damage: 110, rate: .45, range: 200,
      growth: { damage: .60, rate: .15, range: .30 },
      color: '#8de0f4', light: '#e4fbff', rays: [0]
    },
    {
      name: 'Двойная', full: 'Двойная турель', description: 'Парный залп',
      price: 100, damage: 25, rate: 1.50, range: 120,
      growth: { damage: .15, rate: .60, range: .15 },
      color: '#cbb4ff', light: '#f7e9ff', rays: [0,0]
    }
  ];
  const ZOMBIE = {
    name: 'Зомби', hp: 100, speed: 40, damage: 2, reward: 1, reach: 12, rate: 2, size: 10
  };
  const WAVES = [5, 8, 13, 20, 29, 40, 53, 67, 83, 100];
  const WAVE_COUNT = WAVES.length;
  const FIRST_GROUP_SHARE = .40;
  const WAVE_SPAWN_DELAY = .55;

  const isCurrentCheckpoint = saved => saved?.version === CHECKPOINT_VERSION &&
    Number.isInteger(saved.wave) && saved.wave >= 1 && saved.wave <= WAVE_COUNT;

  function seededRandom(seed) {
    function next() {
      next.state = (Math.imul(next.state, 1664525) + 1013904223) >>> 0;
      return next.state / 4294967296;
    }
    next.state = seed >>> 0;
    return next;
  }

  function turretStats(turret) {
    const model = TURRETS[turret.type];
    const steps = turret.level - 1;
    const damage = model.damage * (1 + model.growth.damage * steps);
    const rate = model.rate * (1 + model.growth.rate * steps);
    const range = model.range * (1 + model.growth.range * steps);
    const count = model.rays.length;
    return { damage, rate, range, count, dps: damage * count * rate };
  }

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

    reset(now) {
      this.coins = START_COINS;
      this.hp = GATE.hp;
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
        version: CHECKPOINT_VERSION, wave: this.wave, hp: this.hp, coins: this.coins, kills: this.kills,
        slots: this.cells.map(({open, turret}) => ({open, turret: turret ? {...turret} : null})),
        offers: [...this.offers], seed: this.random.state
      };
    }

    restore(saved, now) {
      if (!isCurrentCheckpoint(saved)) throw new Error('Сохранение создано для прежних правил игры.');
      // Rebuild transient wave state without displaying a partially restored game.
      const emit = this.emit;
      this.emit = () => {};
      this.random = seededRandom(saved.seed);
      this.reset(now);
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
      this.spawnTimer = WAVE_SPAWN_DELAY;
      this.waveSize = WAVES[this.wave - 1];
      this.groupEnd = this.wave === 1 ? this.waveSize : Math.round(this.waveSize * FIRST_GROUP_SHARE);
      this.phase = 'prepare';
      this.deadline = now + PREPARATION_MS;
      this.roll();
      // Ensure an affordable offer while the starting defense is being built.
      if (this.wave <= 2 && this.coins >= TURRETS[0].price &&
          !this.offers.some(type => TURRETS[type].price <= this.coins)) {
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
      this.emit('bought');
      return true;
    }

    reroll() {
      if (this.phase !== 'prepare' || this.coins < REROLL_COST) return false;
      this.coins -= REROLL_COST;
      this.roll();
      this.emit('rerolled');
      return true;
    }

    unlock(index) {
      const cell = this.field?.[index];
      if (this.phase !== 'prepare' || !Number.isInteger(index) || !cell || cell.open || this.coins < cell.fee) return false;
      this.coins -= cell.fee;
      cell.open = true;
      this.emit('unlocked', { x: cell.x, y: cell.y });
      return true;
    }

    canMerge(from, to) {
      if (this.phase !== 'prepare' || from === to) return false;
      const source = this.cells[from]?.turret;
      const target = this.cells[to]?.turret;
      return Boolean(source && target && source.type === target.type &&
        source.level === target.level && source.level < MAX_TURRET_LEVEL);
    }

    move(from, to) {
      if (this.phase !== 'prepare' || !Number.isInteger(from) || !Number.isInteger(to) || from === to) return false;
      const source = this.cells[from];
      const target = this.cells[to];
      if (!source?.turret || !target?.open) return false;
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
      this.emit('sold', { refund });
      return refund;
    }

    spawn() {
      this.spawned++;
      const x = 15 + this.random() * (WORLD.w - 30);
      const y = -8 - this.random() * 19;
      const center = (GATE.left + GATE.right) / 2;
      const gateX = center + (x - WORLD.w / 2) * .18 + (this.random() - .5) * 12;
      const endY = GATE.y - ZOMBIE.reach - 7;
      const steps = this.wave - 1;
      const maxHp = ZOMBIE.hp * (1 + .15 * steps);
      const damage = ZOMBIE.damage * (1 + .10 * steps);
      this.enemies.push({
        x, y, gateX, endY, maxHp, hp: maxHp, damage, speed: ZOMBIE.speed, size: ZOMBIE.size,
        angle: Math.atan2(endY - y, gateX - x), attacking: false, attackIn: 1 / ZOMBIE.rate, incoming: 0,
        strike: 0, stride: this.random() * 7, hurt: 0
      });
    }

    updateEnemy(e, dt) {
      e.hurt = Math.max(0, e.hurt - dt);
      e.strike = Math.max(0, e.strike - dt);
      if (e.attacking) {
        e.attackIn -= dt;
        if (e.attackIn > 0) return;
        e.attackIn += 1 / ZOMBIE.rate;
        e.strike = .23;
        this.hp = Math.max(0, this.hp - e.damage);
        this.emit('gate-hit', { x: e.x, damage: e.damage, hp: this.hp });
        return;
      }
      // The crowd spreads across the field, then piles up behind zombies at the gate.
      if (e.y >= e.endY - 55 && this.enemies.some(other => other.hp > 0 &&
          other.y > e.y && other.y - e.y < 17 && Math.abs(other.x - e.x) < 15)) return;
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
        const guidedTarget = type === 1 ? null : target;
        if (guidedTarget) guidedTarget.incoming += stats.damage;
        this.shots.push({ x, y, angle: aim, speed: [510,450,1300,625][type], type,
          target: guidedTarget, damage: stats.damage, travel: 0, limit: stats.range + 25 });
      }
      turret.cooldown += 1 / stats.rate;
      turret.flash = .11;
      this.emit('shot', { type, x: pad.x, y: pad.y, angle });
    }

    updateTurret(pad, dt) {
      const turret = pad.turret;
      if (!turret) return;
      const stats = turretStats(turret);
      turret.cooldown = Math.max(-dt, turret.cooldown - dt);
      turret.flash = Math.max(0, turret.flash - dt);
      let target = null;
      let best = Infinity;
      for (const e of this.enemies) {
        if (e.hp <= 0 || (turret.type !== 1 && e.hp <= e.incoming + HP_EPSILON)) continue;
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
      if (turret.cooldown <= 0 && Math.abs(diff) < .12) this.fire(pad, target, stats);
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
          if (shot.target) shot.target.incoming -= shot.damage;
          const remainingHp = victim.hp - shot.damage;
          victim.hp = remainingHp <= HP_EPSILON ? 0 : remainingHp;
          victim.hurt = .13;
          this.emit('hit', { x: victim.x, y: victim.y, type: shot.type, angle: shot.angle });
          if (victim.hp <= 0) {
            this.kills++;
            this.resolved++;
            const reward = ZOMBIE.reward;
            this.coins += reward;
            this.emit('killed', { enemy: victim, amount: reward });
          }
        } else {
          shot.x += vx * step;
          shot.y += vy * step;
          shot.travel += step;
          if (shot.travel < shot.limit) kept.push(shot);
          else if (shot.target) shot.target.incoming -= shot.damage;
        }
      }
      this.shots = kept;
      this.enemies = this.enemies.filter(enemy => enemy.hp > 0);
    }

    step(dt, now) {
      this.advanceClock(now);
      if (this.phase !== 'battle') return;
      if (this.spawned < this.groupEnd) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawn();
          this.spawnTimer += 2.1 - .06 * (this.wave - 1);
        }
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
      if (this.spawned === this.groupEnd && this.enemies.length === 0) {
        if (this.groupEnd === this.waveSize) {
          this.finishWave(now);
        } else {
          this.groupEnd = this.waveSize;
          this.spawnTimer = 0;
          this.emit('next-group');
        }
      }
    }

    finishWave(now) {
      this.coins += WAVE_REWARD;
      this.shots = [];
      this.emit('cleared', { wave: this.wave, bonus: WAVE_REWARD });
      if (this.wave === WAVE_COUNT) {
        this.phase = 'victory';
        this.deadline = now + VICTORY_MS;
        this.emit('phase', this.phase);
        return;
      }
      this.wave++;
      this.prepare(now);
    }
  }

  globalThis.ZL = { seededRandom, Game, WORLD, GATE, PADS, BENCH_SIZE, TURRETS, ZOMBIE, WAVES, WAVE_COUNT,
    turretStats, isCurrentCheckpoint, MAX_TURRET_LEVEL, PREPARATION_MS, VICTORY_MS, START_COINS, REROLL_COST, WAVE_REWARD };
})();
