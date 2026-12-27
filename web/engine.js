(() => {
  'use strict';

  const WORLD = { w: 420, h: 665 };
  const GATE = { y: 469, left: 128, right: 292, hp: 100 };
  const PREPARATION_MS = 30_000;
  const START_COINS = 40;
  const WAVE_REWARD = 50;
  const REROLL_COST = 25;
  const REPAIR_COST = 15;
  const REPAIR_HP = 20;
  const PULSE_COOLDOWN = 30;
  const PULSE_SECONDS = 2.5;
  const PULSE_DAMAGE = 0.2;
  const BENCH_SIZE = 3;
  const MAX_TURRET_LEVEL = 5;
  const CHECKPOINT_VERSION = 1;
  const HP_EPSILON = 1e-8;
  const FOREST_EDGE = 38;
  const PADS = [
    { x: 147, y: GATE.y - 48, fee: 0, name: 'Левая позиция у ворот' },
    { x: 273, y: GATE.y - 48, fee: 0, name: 'Правая позиция у ворот' },
    { x: 119, y: GATE.y - 127, fee: 50, watchtower: true, name: 'Левая дозорная вышка' },
    { x: 301, y: GATE.y - 127, fee: 50, watchtower: true, name: 'Правая дозорная вышка' },
    { x: 210, y: GATE.y + 48, fee: 75, rooftop: true, name: 'Крыша лаборатории' }
  ];
  const TURRETS = [
    {
      name: 'Обычная',
      full: 'Обычная турель',
      description: 'Бьёт по ближайшему к воротам врагу.',
      price: 40,
      damage: 25,
      rate: 1.2,
      range: 130,
      growth: { damage: 0.3, rate: 0.3, range: 0.3 },
      color: '#baff5a',
      light: '#f0ffbd',
      rays: [0]
    },
    {
      name: 'Дробовик',
      full: 'Турель с дробью',
      description: '4 дробины за залп. Дробь пробивает ещё одного врага с половиной урона.',
      price: 65,
      damage: 25,
      rate: 0.5,
      range: 100,
      growth: { damage: 0.6, rate: 0.15, range: 0.15 },
      color: '#ff9c46',
      light: '#ffe8b3',
      rays: [-0.18, -0.06, 0.06, 0.18]
    },
    {
      name: 'Снайпер',
      full: 'Снайперская турель',
      description: 'Выбирает крепкую цель. Остаток урона переходит на соседнего врага.',
      price: 80,
      damage: 110,
      rate: 0.45,
      range: 200,
      growth: { damage: 0.6, rate: 0.15, range: 0.3 },
      color: '#5eeaff',
      light: '#e4fbff',
      rays: [0]
    },
    {
      name: 'Двойная',
      full: 'Двойная турель',
      description: '2 пули за залп. Вторая пуля может поразить другую цель.',
      price: 100,
      damage: 25,
      rate: 1.5,
      range: 120,
      growth: { damage: 0.15, rate: 0.6, range: 0.15 },
      color: '#cd99ff',
      light: '#f7e9ff',
      rays: [0, 0]
    }
  ];
  const ZOMBIE = {
    name: 'Зомби',
    hp: 100,
    speed: 40,
    damage: 2,
    reward: 1,
    reach: 12,
    rate: 2,
    size: 10,
    detail: 'Наступает прямо к воротам.'
  };
  const CREATURES = {
    walker: ZOMBIE,
    runner: {
      ...ZOMBIE,
      name: 'Бегун',
      hp: 65,
      speed: 62,
      size: 9,
      detail: 'Быстро прорывается к воротам. Уязвим под огнём двойной турели.'
    },
    brute: {
      ...ZOMBIE,
      name: 'Громила',
      hp: 185,
      speed: 33,
      size: 14,
      damage: 3,
      detail: 'Медленный и живучий. Отличная цель для снайпера.'
    },
    titan: {
      ...ZOMBIE,
      name: 'Титан',
      hp: 700,
      speed: 30,
      size: 19,
      damage: 6,
      rate: 1,
      detail: 'Вожак орды. Наносит тяжёлые удары по воротам.'
    }
  };
  const WAVES = [4, 8, 13, 20, 29, 40, 53, 67, 83, 100];
  const SPAWN_INTERVALS = [3.75, 2.1, 1.88, 1.8, 1.78, 1.55, 1.3, 1.1, 0.93, 0.77];

  // Interleave threats instead of letting random rolls produce unwinnable packs.
  function wavePlan(wave) {
    const total = WAVES[wave - 1];
    const split = wave === 1 ? total : Math.round(total * FIRST_GROUP_SHARE);
    const types = Array.from({ length: total }, (_, index) => {
      if ((wave === 5 || wave === 10) && index === split) return 'titan';
      if (wave >= 4 && (index + 2) % (wave < 7 ? 9 : 7) === 0) return 'brute';
      if (wave >= 3 && (index + 1) % (wave < 6 ? 6 : 5) === 0) return 'runner';
      return 'walker';
    });
    return { total, split, types };
  }

  const WAVE_COUNT = WAVES.length;
  const FIRST_GROUP_SHARE = 0.4;
  const WAVE_SPAWN_DELAY = 0.55;
  const DIFFICULTIES = {
    standard: { name: 'Обычный', interval: 1, health: 1 },
    veteran: { name: 'Ветеран', interval: 0.84, health: 1.07 }
  };

  const validType = (type) => Number.isInteger(type) && type >= 0 && type < TURRETS.length;

  // Validate persisted gameplay data before replacing the running game. Missing
  // difficulty is valid for saves made before the two campaign modes existed.
  function isCurrentCheckpoint(saved) {
    if (
      saved?.version !== CHECKPOINT_VERSION ||
      !Number.isInteger(saved.wave) ||
      saved.wave < 1 ||
      saved.wave > WAVE_COUNT ||
      !Number.isFinite(saved.hp) ||
      saved.hp <= 0 ||
      saved.hp > GATE.hp ||
      !Number.isFinite(saved.coins) ||
      saved.coins < 0 ||
      !Number.isInteger(saved.kills) ||
      saved.kills < 0
    )
      return false;
    if (saved.seed !== undefined && (!Number.isInteger(saved.seed) || saved.seed < 0 || saved.seed > 0xffffffff))
      return false;
    if (
      !Array.isArray(saved.offers) ||
      saved.offers.length !== 3 ||
      !saved.offers.every((type) => type === null || validType(type))
    )
      return false;
    if (!Array.isArray(saved.slots) || saved.slots.length !== PADS.length + BENCH_SIZE) return false;
    return saved.slots.every((slot, index) => {
      if (typeof slot?.open !== 'boolean' || (!PADS[index]?.fee && !slot.open)) return false;
      const turret = slot.turret;
      return (
        turret === null ||
        (slot.open &&
          validType(turret?.type) &&
          Number.isInteger(turret.level) &&
          turret.level >= 1 &&
          turret.level <= MAX_TURRET_LEVEL &&
          Number.isFinite(turret.spent) &&
          turret.spent > 0)
      );
    });
  }

  function seededRandom(seed) {
    function next() {
      next.state = (Math.imul(next.state, 1664525) + 1013904223) >>> 0;
      return next.state / 4294967296;
    }
    next.state = seed >>> 0;
    return next;
  }

  function turretStats(turret, pad) {
    const model = TURRETS[turret.type];
    const steps = turret.level - 1;
    const damage = model.damage * (1 + model.growth.damage * steps) * (pad?.rooftop ? 1.25 : 1);
    const rate = model.rate * (1 + model.growth.rate * steps) * (pad?.watchtower ? 1.2 : 1);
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

    reset(now, difficulty = 'standard') {
      this.initialize(difficulty);
      this.prepare(now);
    }

    initialize(difficulty) {
      this.difficulty = difficulty === 'veteran' ? 'veteran' : 'standard';
      this.coins = START_COINS;
      this.hp = GATE.hp;
      this.wave = 1;
      this.kills = 0;
      this.field = PADS.map((pad) => ({ ...pad, open: pad.fee === 0, turret: null }));
      this.bench = Array.from({ length: BENCH_SIZE }, () => ({ open: true, turret: null }));
      this.cells = [...this.field, ...this.bench];
      this.enemies = [];
      this.shots = [];
    }

    loadout() {
      return {
        hp: this.hp,
        coins: this.coins,
        offers: [...this.offers],
        slots: this.cells.map(({ open, turret }) => ({ open, turret: turret ? { ...turret } : null }))
      };
    }

    applyLoadout(saved) {
      this.hp = saved.hp;
      this.coins = saved.coins;
      this.offers = [...saved.offers];
      saved.slots.forEach((slot, i) =>
        Object.assign(this.cells[i], {
          open: slot.open,
          turret: slot.turret ? { ...slot.turret } : null
        })
      );
    }

    checkpoint() {
      return {
        version: CHECKPOINT_VERSION,
        difficulty: this.difficulty,
        wave: this.wave,
        kills: this.kills,
        seed: this.random.state,
        ...this.loadout()
      };
    }

    // Only track reversible actions during this preparation phase. Never roll
    // back the clock or RNG, or allow shopping around for a free reroll.
    remember() {
      if (this.history.length === 16) this.history.shift();
      this.history.push(this.loadout());
    }

    canUndo() {
      return this.phase === 'prepare' && this.history.length > 0;
    }

    undo() {
      if (!this.canUndo()) return false;
      this.applyLoadout(this.history.pop());
      this.emit('undone');
      return true;
    }

    restore(saved, now) {
      if (!isCurrentCheckpoint(saved)) throw new Error('Не удалось прочитать сохранение этой партии.');
      this.random = seededRandom(saved.seed);
      this.initialize(saved.difficulty);
      this.wave = saved.wave;
      this.kills = saved.kills;
      this.applyLoadout(saved);
      // A resumed wave uses its saved shop and RNG without rerolling anything.
      this.prepare(now, true);
    }

    prepare(now, resume = false) {
      this.priority = null;
      this.history = [];
      this.resolved = 0;
      this.spawned = 0;
      this.pulseIn = this.freeze = 0;
      this.spawnTimer = WAVE_SPAWN_DELAY;
      this.plan = wavePlan(this.wave);
      const mode = DIFFICULTIES[this.difficulty];
      // Both campaigns start with the same two learning waves.
      const pressure = Math.min(1, Math.max(0, (this.wave - 2) / 5));
      this.healthScale = 1 + (mode.health - 1) * pressure;
      this.interval = SPAWN_INTERVALS[this.wave - 1] * (1 + (mode.interval - 1) * pressure);
      this.waveSize = this.plan.total;
      this.groupEnd = this.plan.split;
      // Preserve the loadout, never inherit an empty magazine from the last wave.
      for (const cell of this.cells) {
        if (cell.turret) Object.assign(cell.turret, { cooldown: 0, flash: 0, angle: -Math.PI / 2 });
      }
      this.phase = 'prepare';
      this.deadline = now + PREPARATION_MS;
      if (!resume) this.roll();
      this.emit('phase', this.phase);
    }

    roll() {
      this.offers = Array.from({ length: 3 }, () => Math.floor(this.random() * TURRETS.length));
      // Leave two slots completely random. The third offers a useful purchase
      // when the random assortment would otherwise be too expensive or a dead end.
      const canBuy = (type) => TURRETS[type].price <= this.coins;
      const pairs = this.cells.filter((c) => c.turret?.level === 1 && canBuy(c.turret.type)).map((c) => c.turret.type);
      if (pairs.length && !this.offers.some((type) => pairs.includes(type))) {
        this.offers[Math.floor(this.random() * 3)] = pairs[Math.floor(this.random() * pairs.length)];
      } else if (canBuy(0) && !this.offers.some(canBuy)) {
        this.offers[Math.floor(this.random() * 3)] = 0;
      }
    }

    advanceClock(now) {
      if (this.phase === 'prepare' && now >= this.deadline) this.start();
    }

    start() {
      if (this.phase !== 'prepare') return false;
      this.history.length = 0;
      this.phase = 'battle';
      this.deadline = 0;
      this.emit('phase', this.phase);
      return true;
    }

    buy(index) {
      const model = TURRETS[this.offers?.[index]];
      const free = this.bench?.find((cell) => !cell.turret);
      if (this.phase !== 'prepare' || !Number.isInteger(index) || !model || !free || this.coins < model.price) return false;
      const type = this.offers[index];
      this.remember();
      this.coins -= model.price;
      this.offers[index] = null;
      free.turret = { type, level: 1, spent: model.price, angle: -Math.PI / 2, cooldown: 0, flash: 0 };
      this.emit('bought', { index: this.cells.indexOf(free), type });
      return true;
    }

    canPulse() {
      return this.phase === 'battle' && this.pulseIn <= 0 && this.enemies.some((e) => e.y >= FOREST_EDGE);
    }

    pulse() {
      if (!this.canPulse()) return false;
      this.pulseIn = PULSE_COOLDOWN;
      this.freeze = PULSE_SECONDS;
      this.emit('pulse', {});
      for (const e of this.enemies) {
        if (e.y < FOREST_EDGE) continue;
        this.damageEnemy(e, { type: 2, secondary: true }, e.maxHp * PULSE_DAMAGE);
      }
      this.enemies = this.enemies.filter((e) => e.hp > 0);
      return true;
    }

    canReroll() {
      const reserve = this.cells.some((cell) => cell.turret) ? 0 : TURRETS[0].price;
      return this.phase === 'prepare' && this.coins >= REROLL_COST + reserve;
    }

    repair() {
      if (this.phase !== 'prepare' || this.hp >= GATE.hp || this.coins < REPAIR_COST) return false;
      const amount = Math.min(GATE.hp - this.hp, REPAIR_HP);
      this.remember();
      this.coins -= REPAIR_COST;
      this.hp = Math.min(GATE.hp, this.hp + amount);
      this.emit('repaired', { x: WORLD.w / 2, y: GATE.y, amount });
      return true;
    }

    reroll() {
      if (!this.canReroll()) return false;
      this.history.length = 0;
      this.coins -= REROLL_COST;
      this.roll();
      this.emit('rerolled');
      return true;
    }

    unlock(index) {
      const cell = this.field?.[index];
      if (this.phase !== 'prepare' || !Number.isInteger(index) || !cell || cell.open || this.coins < cell.fee) return false;
      this.remember();
      this.coins -= cell.fee;
      cell.open = true;
      this.emit('unlocked', { x: cell.x, y: cell.y });
      return true;
    }

    canMerge(from, to) {
      if (this.phase !== 'prepare' || from === to) return false;
      const source = this.cells[from]?.turret;
      const target = this.cells[to]?.turret;
      return Boolean(
        source && target && source.type === target.type && source.level === target.level && source.level < MAX_TURRET_LEVEL
      );
    }

    move(from, to) {
      if (this.phase !== 'prepare' || !Number.isInteger(from) || !Number.isInteger(to) || from === to) return false;
      const source = this.cells[from];
      const target = this.cells[to];
      if (!source?.turret || !target?.open) return false;
      this.remember();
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

    saleValue(turret) {
      return turret.spent / 2;
    }

    sell(index) {
      if (this.phase !== 'prepare' || !Number.isInteger(index)) return 0;
      const cell = this.cells[index];
      if (!cell?.turret) return 0;
      this.remember();
      const refund = this.saleValue(cell.turret);
      cell.turret = null;
      this.coins += refund;
      this.emit('sold', { refund });
      return refund;
    }

    spawn() {
      const kind = this.plan.types[this.spawned++];
      const model = CREATURES[kind];
      const x = 26 + this.random() * (WORLD.w - 52);
      const y = -8 - this.random() * 12;
      const center = (GATE.left + GATE.right) / 2;
      const gateX = center + (x - WORLD.w / 2) * (this.wave === 1 ? 0.07 : 0.24) + (this.random() - 0.5) * 10;
      const endY = GATE.y - model.reach - 7;
      const steps = this.wave - 1;
      const vitality = model.hp * this.healthScale * (1 + 0.15 * steps);
      const maxHp = Math.round(vitality * (kind === 'titan' && this.wave === 5 ? 0.46 : 1) * 100) / 100;
      const damage = model.damage * (1 + 0.1 * steps);
      this.enemies.push({
        kind,
        x,
        y,
        gateX,
        endY,
        maxHp,
        hp: maxHp,
        damage,
        speed: model.speed,
        size: model.size,
        rate: model.rate,
        angle: Math.atan2(endY - y, gateX - x),
        attacking: false,
        attackIn: 1 / model.rate,
        incoming: 0,
        strike: 0,
        stride: this.random() * 7,
        hurt: 0
      });
    }

    updateEnemy(e, dt) {
      e.hurt = Math.max(0, e.hurt - dt);
      e.strike = Math.max(0, e.strike - dt);
      if (e.attacking) {
        e.attackIn -= dt;
        if (e.attackIn > 0) return;
        e.attackIn += 1 / e.rate;
        e.strike = 0.23;
        this.hp = Math.round(Math.max(0, this.hp - e.damage) * 100) / 100;
        this.emit('gate-hit', { x: e.x, damage: e.damage, hp: this.hp });
        return;
      }
      // The crowd spreads across the field, then piles up behind zombies at the gate.
      if (
        e.y >= e.endY - 55 &&
        this.enemies.some((other) => other.hp > 0 && other.y > e.y && other.y - e.y < 17 && Math.abs(other.x - e.x) < 15)
      )
        return;
      const dx = e.gateX - e.x;
      const dy = e.endY - e.y;
      const distance = Math.hypot(dx, dy);
      const progress = distance ? Math.min(1, (e.speed * dt) / distance) : 1;
      e.x += dx * progress;
      e.y += dy * progress;
      e.stride += e.speed * dt * 0.16;
      e.attacking = progress === 1;
    }

    fire(pad, target, stats) {
      const turret = pad.turret;
      const { type, angle } = turret;
      const rays = TURRETS[type].rays;
      for (const [i, offset] of rays.entries()) {
        const aim = angle + offset * 0.72;
        const barrel = type === 3 ? (i ? 5 : -5) : 0;
        // Launch close to the pivot so short-range shots still hit a zombie next to the gun.
        const muzzle = Math.min(17, Math.hypot(target.x - pad.x, target.y - pad.y) * 0.55);
        const x = pad.x + Math.cos(aim) * muzzle - Math.sin(angle) * barrel;
        const y = pad.y + Math.sin(aim) * muzzle + Math.cos(angle) * barrel;
        let guidedTarget = type === 1 ? null : target;
        if (type === 3 && i === 1 && target.hp <= target.incoming + HP_EPSILON) {
          guidedTarget = this.targetFor(pad, stats);
          if (!guidedTarget) continue;
        }
        if (guidedTarget) guidedTarget.incoming += stats.damage;
        this.shots.push({
          x,
          y,
          angle: aim,
          speed: [510, 450, 1300, 625][type],
          type,
          target: guidedTarget,
          damage: stats.damage,
          travel: 0,
          limit: stats.range + 25
        });
      }
      turret.cooldown += 1 / stats.rate;
      turret.flash = 0.11;
      this.emit('shot', { type, x: pad.x, y: pad.y, angle, tx: target.x, ty: target.y });
    }

    mark(enemy) {
      if (this.phase !== 'battle' || !this.enemies.includes(enemy) || enemy.hp <= 0 || enemy.y < FOREST_EDGE) return false;
      this.priority = enemy === this.priority ? null : enemy;
      this.emit('marked', { x: enemy.x, active: Boolean(this.priority) });
      return true;
    }

    targetFor(pad, stats) {
      let target = null;
      let best = -Infinity;
      for (const e of this.enemies) {
        const effectiveHp = e.hp - e.incoming;
        if (effectiveHp <= HP_EPSILON || e.y < FOREST_EDGE) continue;
        if (distance2(e.x, e.y, pad.x, pad.y) > stats.range ** 2) continue;
        // A marked enemy only overrides normal targeting when in range
        // and not already covered by enough projectiles in flight.
        if (e === this.priority) return e;
        // Deal with breaches first. The sniper prefers a high-HP target,
        // the twin guns pick approaching runners before slower walkers.
        let priority = e.y + (e.attacking ? 1000 : 0);
        if (pad.turret.type === 2) priority += Math.min(effectiveHp, stats.damage) * 0.65;
        if (pad.turret.type === 3 && e.kind === 'runner') priority += 45;
        if (priority <= best) continue;
        best = priority;
        target = e;
      }
      return target;
    }

    updateTurret(pad, dt) {
      const turret = pad.turret;
      if (!turret) return;
      const stats = turretStats(turret, pad);
      turret.cooldown = Math.max(-dt, turret.cooldown - dt);
      turret.flash = Math.max(0, turret.flash - dt);
      const target = this.targetFor(pad, stats);
      if (!target) return;
      const desired = Math.atan2(target.y - pad.y, target.x - pad.x);
      const diff = Math.atan2(Math.sin(desired - turret.angle), Math.cos(desired - turret.angle));
      turret.angle += Math.sign(diff) * Math.min(Math.abs(diff), dt * 15);
      if (turret.cooldown <= 0 && Math.abs(diff) < 0.12) this.fire(pad, target, stats);
    }

    damageEnemy(victim, shot, amount) {
      const remainingHp = victim.hp - amount;
      victim.hp = remainingHp <= HP_EPSILON ? 0 : remainingHp;
      victim.hurt = 0.13;
      this.emit('hit', { x: victim.x, y: victim.y, type: shot.type, angle: shot.angle });
      if (victim.hp > 0) return;
      if (victim === this.priority) this.priority = null;
      this.kills++;
      this.resolved++;
      this.coins += ZOMBIE.reward;
      this.emit('killed', { enemy: victim, amount: ZOMBIE.reward });
      if (shot.type !== 2 || shot.secondary || remainingHp >= -HP_EPSILON) return;
      let next = null;
      let best = 85 ** 2;
      for (const e of this.enemies) {
        if (e.hp <= e.incoming + HP_EPSILON || e.y < FOREST_EDGE) continue;
        const d2 = distance2(e.x, e.y, victim.x, victim.y);
        if (d2 >= best) continue;
        next = e;
        best = d2;
      }
      if (next) {
        this.emit('arc', { x: victim.x, y: victim.y, tx: next.x, ty: next.y });
        this.damageEnemy(next, { ...shot, secondary: true }, -remainingHp);
      }
    }

    updateShots(dt) {
      const kept = [];
      for (const shot of this.shots) {
        if (shot.target && shot.target.hp <= 0) continue;
        if (shot.target?.hp > 0) shot.angle = Math.atan2(shot.target.y - shot.y, shot.target.x - shot.x);
        const step = Math.min(shot.speed * dt, shot.limit - shot.travel);
        const vx = Math.cos(shot.angle);
        const vy = Math.sin(shot.angle);
        let victim = null;
        let earliest = Infinity;
        for (const e of shot.type === 1 ? this.enemies : [shot.target]) {
          if (!e || e.hp <= 0 || e === shot.pierced || e.y < FOREST_EDGE) continue;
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
          this.damageEnemy(victim, shot, shot.damage);
          if (shot.type !== 1 || shot.pierced) continue;
          shot.pierced = victim;
          shot.damage *= 0.5;
        }
        shot.x += vx * step;
        shot.y += vy * step;
        shot.travel += step;
        if (shot.travel < shot.limit) kept.push(shot);
        else if (shot.target) shot.target.incoming -= shot.damage;
      }
      this.shots = kept;
      this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
    }

    step(dt, now) {
      this.advanceClock(now);
      if (this.phase !== 'battle') return;
      this.pulseIn = Math.max(0, this.pulseIn - dt);
      this.freeze = Math.max(0, this.freeze - dt);
      if (!this.freeze && this.spawned < this.groupEnd) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawn();
          // Later waves arrive in short clusters with a breather after each pack.
          const cadence = this.wave < 4 ? 1 : this.spawned % 4 === 0 ? 1.75 : 0.75;
          this.spawnTimer += this.interval * cadence;
        }
      }
      for (const enemy of this.enemies) {
        if (!this.freeze) this.updateEnemy(enemy, dt);
        else enemy.hurt = Math.max(0, enemy.hurt - dt);
        if (this.hp === 0) {
          this.phase = 'defeat';
          this.emit('phase', this.phase);
          return;
        }
      }
      this.field.forEach((pad) => this.updateTurret(pad, dt));
      this.updateShots(dt);
      if (this.spawned === this.groupEnd && this.enemies.length === 0) {
        if (this.groupEnd === this.waveSize) {
          this.finishWave(now);
        } else {
          this.groupEnd = this.waveSize;
          this.freeze = 0;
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
        this.deadline = 0;
        this.emit('phase', this.phase);
        return;
      }
      this.wave++;
      this.prepare(now);
    }
  }

  globalThis.ZL = {
    seededRandom,
    Game,
    wavePlan,
    FOREST_EDGE,
    CREATURES,
    DIFFICULTIES,
    REPAIR_HP,
    REPAIR_COST,
    PULSE_COOLDOWN,
    PULSE_SECONDS,
    PULSE_DAMAGE,
    WORLD,
    GATE,
    PADS,
    BENCH_SIZE,
    TURRETS,
    ZOMBIE,
    WAVES,
    WAVE_COUNT,
    turretStats,
    isCurrentCheckpoint,
    MAX_TURRET_LEVEL,
    PREPARATION_MS,
    START_COINS,
    REROLL_COST,
    WAVE_REWARD
  };
})();
