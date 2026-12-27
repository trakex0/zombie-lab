import test from 'node:test';
import assert from 'node:assert/strict';
import '../web/engine.js';

const {
  Game,
  seededRandom,
  TURRETS,
  turretStats,
  CREATURES,
  PADS,
  GATE,
  WAVES,
  wavePlan,
  PREPARATION_MS,
  PULSE_SECONDS,
  PULSE_DAMAGE,
  PULSE_COOLDOWN
} = globalThis.ZL;

function fresh(seed = 6, emit) {
  const g = new Game(emit, seededRandom(seed));
  g.reset(0);
  return g;
}

function put(g, index, type, level = 1) {
  g.cells[index].open = true;
  return (g.cells[index].turret = {
    type,
    level,
    angle: -Math.PI / 2,
    flash: 0,
    cooldown: 0,
    spent: TURRETS[type].price * 2 ** (level - 1)
  });
}

function runWave(g, pulse = false) {
  assert.ok(g.start());
  for (let frame = 1; frame < 60 * 190; frame++) {
    g.step(1 / 60, (frame * 1000) / 60);
    if (g.phase !== 'battle') return;
    if (pulse && g.enemies.some((e) => e.y > 400)) g.pulse();
    assert.ok(g.enemies.every((e) => e.hp > 0 && e.incoming > -1e-8));
  }
  assert.fail('Wave did not end');
}

test('first wave has four walkers and a viable offer on both starting pads', () => {
  for (let i = 0; i < 100; i++) {
    const g = fresh(i * 1683);
    assert.deepEqual(g.plan.types, Array(4).fill('walker'));
    assert.equal(g.coins, 40);
    assert.equal(g.hp, 100);
    assert.equal(g.bench.length, 3);
    assert.equal(g.offers.length, 3);
    assert.equal(g.canReroll(), false);
    assert.ok(g.buy(g.offers.indexOf(0)));
    assert.ok(g.move(5, i % 2));
    runWave(g);
    assert.equal(g.phase, 'prepare');
    assert.equal(g.wave, 2);
    assert.equal(g.kills, 4);
    assert.equal(g.coins, 54);
    assert.ok(g.hp >= 96);
    assert.ok(g.offers.includes(0));
  }
});

test('both automatic and manual starts lock all build, sale and repair actions', () => {
  for (const manual of [true, false]) {
    const g = fresh();
    g.coins = 500;
    g.hp = 60;
    put(g, 0, 0);
    put(g, 5, 0);
    g.advanceClock(PREPARATION_MS - 1);
    assert.equal(g.phase, 'prepare');
    if (manual) g.start();
    else g.advanceClock(PREPARATION_MS);
    assert.equal(g.phase, 'battle');
    const before = g.checkpoint();
    assert.ok(!g.sell(5) && !g.move(0, 5) && !g.canMerge(0, 5) && !g.repair());
    assert.ok(!g.buy(0) && !g.unlock(2) && !g.reroll() && !g.start());
    assert.deepEqual(g.checkpoint(), before);
  }
});

test('bench, merge, swap and refund respect total investment and level cap', () => {
  const g = fresh();
  g.coins = 200;
  g.offers = [1, 1, 0];
  assert.ok(g.buy(0) && g.buy(1) && g.buy(2));
  assert.equal(g.coins, 30);
  assert.ok(g.move(5, 6));
  assert.equal(g.cells[6].turret.level, 2);
  assert.ok(g.move(6, 0) && g.move(7, 0));
  assert.equal(g.cells[0].turret.type, 0);
  assert.equal(g.sell(7), 65);
  assert.equal(g.coins, 95);
  assert.ok(g.reroll());
  assert.equal(g.coins, 70);
  assert.equal(g.offers.length, 3);
  assert.ok(g.offers.every((t) => Number.isInteger(t) && TURRETS[t]));
  put(g, 0, 1, 5);
  put(g, 5, 1, 5);
  assert.ok(!g.canMerge(5, 0));
  assert.ok(g.move(5, 0));
  assert.equal(g.cells[0].turret.level, 5);
  assert.equal(g.sell(0), 520);
  assert.equal(g.sell(5), 520);
});

test('wave plan, fixed speeds, additive damage, expenses and pad bonuses', () => {
  assert.deepEqual(WAVES, [4, 8, 13, 20, 29, 40, 53, 67, 83, 100]);
  assert.deepEqual(
    PADS.map((p) => p.fee),
    [0, 0, 50, 50, 75]
  );
  assert.ok(PADS[4].y > GATE.y && PADS.slice(0, 4).every((p) => p.y < GATE.y));
  const g = fresh();
  for (let wave = 1; wave <= 10; wave++) {
    const plan = wavePlan(wave);
    const n = WAVES[wave - 1];
    assert.equal(plan.types.length, n);
    assert.equal(plan.split, wave === 1 ? n : Math.round(0.4 * n));
    assert.equal(plan.types.includes('titan'), wave === 5 || wave === 10);
    if (wave === 5 || wave === 10) assert.equal(plan.types[plan.split], 'titan');
    g.wave = wave;
    g.prepare(0);
    for (let i = 0; i < n; i++) {
      g.spawn();
      const last = g.enemies.at(-1),
        model = CREATURES[last.kind];
      assert.equal(last.speed, model.speed);
      assert.equal(last.rate, model.rate);
      assert.equal(last.damage, model.damage * (1 + 0.1 * (wave - 1)));
      if (last.kind === 'walker') assert.ok(Math.abs(last.maxHp - (100 + 15 * (wave - 1))) < 1e-8);
    }
    g.enemies = [];
  }
  assert.deepEqual(
    TURRETS.map((t) => t.price),
    [40, 65, 80, 100]
  );
  const t = { type: 0, level: 4 };
  const b = turretStats(t);
  assert.equal(b.damage, 47.5);
  assert.equal(b.range, 247);
  assert.equal(turretStats(t, PADS[2]).rate, b.rate * 1.2);
  assert.equal(turretStats(t, PADS[4]).damage, b.damage * 1.25);
  g.coins = 175;
  assert.ok(g.unlock(2) && g.unlock(3) && g.unlock(4));
  assert.equal(g.coins, 0);
  assert.ok(!g.unlock(2));
});

test('checkpoint preserves player choices, offers, and the next deterministic group', () => {
  const g = fresh();
  g.wave = 8;
  g.coins = 200;
  g.hp = 47;
  g.prepare(0);
  g.unlock(2);
  put(g, 2, 1, 3);
  put(g, 6, 3, 2);
  const saved = structuredClone(g.checkpoint());
  const copy = fresh(7);
  copy.restore(saved, 231);
  assert.deepEqual(copy.checkpoint(), saved);
  assert.equal(copy.deadline, 231 + PREPARATION_MS);
  g.spawn();
  copy.spawn();
  assert.deepEqual(copy.enemies, g.enemies);
  copy.move(2, 1);
  assert.ok(saved.slots[2].turret);
});

test('cryo pulse pauses movement, spawning and gate attacks, then recharges', () => {
  const g = fresh();
  assert.ok(!g.pulse());
  g.start();
  assert.ok(!g.pulse());
  g.spawn();
  const a = g.enemies[0];
  a.y = 145;
  g.spawn();
  g.enemies[1].attacking = true;
  g.enemies[1].y = g.enemies[1].endY;
  assert.ok(g.pulse());
  assert.equal(a.hp, a.maxHp * (1 - PULSE_DAMAGE));
  assert.ok(!g.pulse());
  assert.equal(g.pulseIn, PULSE_COOLDOWN);
  for (let i = 0; i < 60 * PULSE_SECONDS - 1; i++) g.step(1 / 60, i);
  assert.equal(g.hp, 100);
  assert.equal(g.spawned, 2);
  assert.equal(a.y, 145);
  for (let i = 0; i < 64; i++) g.step(1 / 60, i);
  assert.equal(g.hp, 96);
  assert.equal(g.spawned, 3);
  assert.ok(a.y > 145);
  assert.ok(!g.pulse());
});

test('a repair cannot overfill the gate or double charge', () => {
  const g = fresh();
  assert.ok(!g.repair());
  g.hp = 77.5;
  assert.ok(g.repair());
  assert.equal(g.hp, 97.5);
  assert.equal(g.coins, 25);
  assert.ok(g.repair());
  assert.equal(g.hp, 100);
  assert.ok(!g.repair());
  assert.equal(g.coins, 10);
});

test('overkill bounces to one neighbour and pellets pierce only one more enemy', () => {
  const g = fresh();
  g.start();
  for (let i = 0; i < 3; i++) {
    g.spawn();
    Object.assign(g.enemies[i], { x: 200, y: 200 - i * 30, hp: 100 });
  }
  const [a, b, c] = g.enemies;
  g.damageEnemy(a, { type: 2, angle: 0 }, 225);
  assert.deepEqual([a.hp, b.hp, c.hp], [0, 0, 100]);
  assert.equal(g.kills, 2);
  for (let i = 0; i < 2; i++) Object.assign(g.enemies[i], { hp: 100 });
  g.shots = [{ type: 1, x: 200, y: 220, angle: -Math.PI / 2, travel: 0, limit: 140, damage: 25, speed: 450 }];
  for (let i = 0; i < 20; i++) g.updateShots(1 / 60);
  assert.deepEqual([a.hp, b.hp, c.hp], [75, 87.5, 100]);
});

test('waves 8–10 resolve fractional hit points with ordinary and twin rounds', () => {
  for (const wave of [8, 9, 10])
    for (const type of [0, 3]) {
      const g = fresh();
      g.wave = wave;
      g.prepare(0);
      g.start();
      const pad = g.field[0];
      const turret = put(g, 0, type);
      g.spawn();
      const e = g.enemies[0];
      Object.assign(e, { x: pad.x, y: pad.y - 45, hp: turretStats(turret).damage + 1e-12 });
      for (let i = 0; i < 12; i++) g.step(1 / 60, i);
      assert.equal(e.hp, 0);
      assert.equal(g.kills, 1);
      assert.equal(g.coins, 41);
      assert.equal(g.enemies.length, 0);
    }
});

test('ten waves pay a single bonus after both groups and end in victory', () => {
  const events = [];
  const g = fresh(821, (name, data) => events.push([name, data]));
  for (let i = 0; i < 5; i++) put(g, i, i % 4, 5);
  let kills = 0;
  g.emit = (name, data) => {
    if (name === 'next-group') {
      assert.equal(g.enemies.length, 0);
      assert.equal(g.spawned, g.plan.split);
      assert.equal(g.coins, 40 + g.kills + (g.wave - 1) * 50);
      assert.equal(g.resolved, g.plan.split);
    }
    if (['cleared', 'next-group', 'phase'].includes(name)) events.push([name, data]);
  };
  for (const [i, n] of WAVES.entries()) {
    assert.equal(g.wave, i + 1);
    runWave(g);
    kills += n;
    assert.equal(g.kills, kills);
    assert.equal(g.coins, 40 + kills + (i + 1) * 50);
  }
  assert.equal(g.phase, 'victory');
  assert.equal(events.filter(([name]) => name === 'cleared').length, 10);
  assert.equal(events.filter(([name]) => name === 'next-group').length, 9);
});

test('difficulty is saved per run and old checkpoints restore with the original rules', () => {
  const ordinary = fresh();
  const hard = fresh();
  hard.reset(0, 'veteran');
  for (let wave = 1; wave <= 10; wave++) {
    ordinary.wave = hard.wave = wave;
    ordinary.prepare(0);
    hard.prepare(0);
    assert.deepEqual(hard.plan, ordinary.plan);
    if (wave <= 2) {
      assert.equal(hard.interval, ordinary.interval);
      assert.equal(hard.healthScale, 1);
    } else {
      assert.ok(hard.interval < ordinary.interval);
      assert.ok(hard.healthScale > 1);
    }
  }
  const checkpoint = hard.checkpoint();
  const copy = fresh();
  copy.restore(checkpoint, 90);
  assert.equal(copy.difficulty, 'veteran');
  assert.equal(copy.interval, hard.interval);
  assert.equal(copy.healthScale, hard.healthScale);
  delete checkpoint.difficulty;
  copy.restore(checkpoint, 90);
  assert.equal(copy.difficulty, 'standard');
  assert.equal(copy.interval, ordinary.interval);
  assert.equal(copy.healthScale, 1);
});

test('both campaigns are winnable from the starting budget with real offers and one purchase per wave', () => {
  for (const mode of ['standard', 'veteran']) {
    const g = new Game(undefined, seededRandom(1));
    g.reset(0, mode);
    const plan = [
      [0, 0],
      [0, 1],
      [0, 0],
      [0, 2],
      [0, 1],
      [0, 3],
      [0, 2],
      [3, 4],
      [3, 4],
      [0, 3]
    ];
    for (const [type, pad] of plan) {
      if (!g.field[pad].open) assert.ok(g.unlock(pad));
      assert.ok(g.buy(g.offers.indexOf(type)), 'wave ' + g.wave + ' purchase');
      assert.ok(g.move(PADS.length, pad));
      assert.ok(g.coins >= 0);
      runWave(g, true);
      assert.notEqual(g.phase, 'defeat', 'wave ' + g.wave + ' in ' + mode);
    }
    assert.equal(g.phase, 'victory');
    assert.equal(g.kills, 417);
    assert.equal(g.coins, 262);
  }
});

test('a destroyed gate stops the battle without a reward or further shots', () => {
  const g = fresh();
  runWave(g);
  assert.equal(g.phase, 'defeat');
  assert.equal(g.hp, 0);
  assert.equal(g.kills, 0);
  assert.equal(g.coins, 40);
  assert.ok(!g.start() && !g.pulse() && !g.repair());
  g.step(1, 120000);
  assert.equal(g.phase, 'defeat');
});

test('undo restores the exact loadout after a chain of actions and keeps the original timer', () => {
  const g = fresh();
  g.coins = 400;
  g.hp = 60.5;
  g.offers = [1, 1, 2];
  const before = [];
  const act = (fn) => {
    before.push(structuredClone(g.checkpoint()));
    assert.ok(fn());
  };
  assert.ok(!g.canUndo() && !g.undo());
  act(() => g.repair());
  act(() => g.unlock(2));
  act(() => g.buy(0));
  act(() => g.move(5, 2));
  act(() => g.buy(1));
  act(() => g.move(5, 2));
  act(() => g.buy(2));
  act(() => g.move(5, 2));
  act(() => g.sell(5));
  assert.equal(g.cells[2].turret.type, 2);
  assert.equal(g.coins, 190);
  g.advanceClock(PREPARATION_MS - 1);
  while (before.length) {
    assert.ok(g.canUndo() && g.undo());
    assert.deepEqual(g.checkpoint(), before.pop());
    assert.equal(g.deadline, PREPARATION_MS);
  }
  assert.ok(!g.undo());
  g.advanceClock(PREPARATION_MS);
  assert.equal(g.phase, 'battle');
});

test('reroll costs 25 and seals earlier changes, and undo is locked throughout battle', () => {
  const g = fresh();
  g.coins = 200;
  assert.ok(g.buy(0));
  const balance = g.coins;
  assert.ok(g.reroll());
  assert.equal(g.coins, balance - 25);
  const old = g.checkpoint();
  assert.ok(!g.undo());
  assert.deepEqual(g.checkpoint(), old);
  assert.ok(g.move(5, 0));
  const resume = g.checkpoint();
  assert.ok(g.canUndo());
  assert.ok(g.start() && !g.canUndo() && !g.undo());
  g.restore(resume, 500);
  assert.ok(!g.canUndo() && !g.undo());
  assert.deepEqual(g.checkpoint(), resume);
});

test('invalid saved data cannot replace the game or break its event handler', () => {
  let events = 0;
  const g = fresh(86, () => {
    events++;
  });
  const initial = g.checkpoint();
  const originalCount = events;
  for (const corrupt of [
    (s) => s.slots.pop(),
    (s) => (s.slots[2].turret = { type: 3, level: 2, spent: 200 }),
    (s) => (s.wave = 11),
    (s) => (s.offers[1] = 5),
    (s) => (s.slots[1] = null),
    (s) => (s.coins = NaN),
    (s) => (s.slots[0].turret = { type: 0, level: 6, spent: 1280 }),
    (s) => (s.hp = 0),
    (s) => (s.seed = -1)
  ]) {
    const save = structuredClone(initial);
    corrupt(save);
    assert.ok(!ZL.isCurrentCheckpoint(save));
    assert.throws(() => g.restore(save, 0));
    assert.deepEqual(g.checkpoint(), initial);
  }
  assert.equal(events, originalCount);
  g.restore(initial, 0);
  assert.equal(events, originalCount + 1);
});

test('focus fire respects range, hidden enemies and shots already on the way', () => {
  const g = fresh();
  const turret = put(g, 0, 0);
  const pad = g.field[0];
  const stats = turretStats(turret, pad);
  assert.ok(!g.mark({}));
  g.start();
  g.spawn();
  g.spawn();
  const [close, far] = g.enemies;
  assert.ok(!g.mark(far));
  Object.assign(close, { x: pad.x, y: pad.y - 25, attacking: true });
  Object.assign(far, { x: pad.x, y: pad.y - 155 });
  assert.ok(g.mark(far));
  assert.equal(g.targetFor(pad, stats), close);
  far.y += 35;
  assert.equal(g.targetFor(pad, stats), far);
  far.incoming = far.hp;
  assert.equal(g.targetFor(pad, stats), close);
  far.incoming = 0;
  assert.ok(g.mark(far));
  assert.equal(g.priority, null);
  assert.equal(g.targetFor(pad, stats), close);
  g.mark(far);
  far.hp = 5;
  assert.ok(g.pulse());
  assert.equal(g.priority, null);
  assert.equal(g.targetFor(pad, stats), close);
  assert.ok(!g.mark(far));
  assert.equal(g.kills, 1);
});
