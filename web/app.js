(() => {
  'use strict';
  const { Game, Art, PADS, BENCH_SIZE, TURRETS, ZOMBIE, WORLD, GATE, VICTORY_MS, PREPARATION_MS, WAVE_COUNT,
    REROLL_COST, MAX_TURRET_LEVEL, turretStats } = ZL;
  const byId = id => document.getElementById(id);
  const menu = byId('menu');
  const scene = byId('game');
  const lift = byId('lift');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const board = byId('board');
  const boardArea = byId('board-area');
  boardArea.style.setProperty('--world-width', WORLD.w);
  boardArea.style.setProperty('--world-height', WORLD.h);
  const pads = byId('pads');
  const shop = byId('shop');
  const hud = scene.querySelector('.hud');
  const prep = byId('prepare-panel');
  const inspector = byId('inspect-panel');
  const inspectActions = byId('inspect-actions');
  const combat = byId('battle-panel');
  const toast = byId('toast');
  const result = byId('result');
  const reroll = byId('reroll');
  const icon = id => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"></use></svg>`;

  class Audio {
    constructor() {
      try { this.muted = localStorage.getItem('zombie-labaratory-muted') === 'true'; }
      catch { this.muted = false; }
      this.lastShot = new Map();
      this.shotMix = new Map();
    }

    async unlock() {
      if (this.muted) return;
      try {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!this.ctx && Context) {
          this.ctx = new Context();
          this.output = this.ctx.createGain();
          this.output.gain.value = .56;
          const limiter = this.ctx.createDynamicsCompressor();
          limiter.threshold.value = -18;
          limiter.knee.value = 14;
          limiter.ratio.value = 5;
          limiter.attack.value = .005;
          limiter.release.value = .14;
          this.output.connect(limiter).connect(this.ctx.destination);
          const frames = Math.round(this.ctx.sampleRate * .60);
          this.noise = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
          const data = this.noise.getChannelData(0);
          for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
        }
        if (this.ctx?.state === 'suspended') await this.ctx.resume();
      } catch { /* Playable on browsers without an audio context. */ }
    }

    toggle() {
      this.muted = !this.muted;
      try { localStorage.setItem('zombie-labaratory-muted', String(this.muted)); }
      catch { /* This session keeps its setting. */ }
      if (this.muted) this.ctx?.suspend().catch(() => {});
      else this.unlock().then(() => this.cue('bought'));
    }

    get ready() { return !this.muted && this.ctx?.state === 'running'; }

    voice(from, to, length, volume, shape = 'sine', offset = 0, output = this.output) {
      if (!this.ready) return;
      const t = this.ctx.currentTime + offset;
      const oscillator = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(from, t);
      oscillator.frequency.exponentialRampToValueAtTime(to, t + length);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      oscillator.connect(gain).connect(output);
      oscillator.start(t);
      oscillator.stop(t + length + .02);
    }

    burst(freq, length, volume, pitch = 1, offset = 0, output = this.output, mode = 'lowpass') {
      if (!this.ready) return;
      const t = this.ctx.currentTime + offset;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.playbackRate.value = pitch;
      const filter = this.ctx.createBiquadFilter();
      filter.type = mode;
      filter.frequency.value = freq;
      filter.Q.value = .65;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + .002);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      source.connect(filter).connect(gain).connect(output);
      source.start(t);
      source.stop(t + length);
    }

    shot(type, x) {
      if (!this.ready) return;
      const time = this.ctx.currentTime;
      if (time - (this.lastShot.get(x) ?? -Infinity) < .035) return;
      this.lastShot.set(x, time);
      if (!this.shotMix.has(x)) {
        const mix = this.ctx.createStereoPanner?.();
        if (mix) {
          mix.pan.value = (x / WORLD.w - .5) * 1.25;
          mix.connect(this.output);
        }
        this.shotMix.set(x, mix ?? this.output);
      }
      const mix = this.shotMix.get(x);
      const pitch = .92 + Math.random() * .16;
      const strength = .86 + Math.random() * .22;
      const noise = (freq, length, gain, offset = 0, shape = 'lowpass') =>
        this.burst(freq, length, gain * strength, pitch, offset, mix, shape);
      const tone = (from, to, length, gain, shape = 'triangle', offset = 0) =>
        this.voice(from * pitch, to * pitch, length, gain * strength, shape, offset, mix);

      switch (type) {
        case 0:
          // Snap, short punch, and a small mechanical return.
          noise(3350, .039, .28, 0, 'bandpass');
          tone(260, 88, .10, .26);
          noise(1820, .087, .18);
          tone(1180, 790, .027, .048, 'triangle', .068);
          break;
        case 1:
          // The widest attack and a soft low tail.
          noise(3100, .059, .31, 0, 'highpass');
          noise(1400, .19, .38);
          tone(145, 46, .22, .31, 'sine');
          noise(1240, .093, .09, .098, 'bandpass');
          tone(620, 285, .046, .07, 'triangle', .135);
          break;
        case 2:
          // A sharp crack followed by distant reflections.
          noise(4900, .049, .44, 0, 'highpass');
          tone(502, 120, .11, .23);
          tone(180, 56, .21, .24, 'sine', .008);
          noise(1790, .12, .13, .066, 'bandpass');
          noise(940, .15, .075, .151);
          tone(810, 420, .075, .058, 'sine', .12);
          break;
        case 3:
          for (const [offset, volume] of [[0, 1], [.046, .77]]) {
            noise(3190, .04, .26 * volume, offset, 'bandpass');
            tone(offset ? 275 : 355, 91, .065, .23 * volume, 'triangle', offset);
            noise(1700, .056, .13 * volume, offset + .008);
          }
          break;
      }
    }

    cue(kind) {
      if (kind === 'gate-hit') { this.burst(770,.13,.13,.76); return; }
      if (kind === 'lift') {
        this.voice(90, 43, 1.45, .075, 'triangle');
        this.burst(520, .24, .12, .68, 1.54);
        this.voice(660, 655, .30, .055, 'sine', 1.70);
        return;
      }
      const notes = {
        bought: [310, 448], merged: [392, 523, 659, 784], unlocked: [261, 392, 523],
        rerolled: [424, 270], sold: [489, 375],
        battle: [174, 233], cleared: [330, 440, 587],
        victory: [392, 494, 587, 784, 988], defeat: [249, 196, 130]
      }[kind];
      if (!notes) return;
      for (const [i, hz] of notes.entries()) {
        this.voice(hz, hz * .98, kind === 'victory' ? .38 : .16,
          .11, 'triangle', i * .09);
      }
    }
  }

  const audio = new Audio();
  const art = new Art(byId('field'), true);
  const titleArt = new Art(byId('title-field'));
  const game = new Game();
  const preview = new Game((kind, data) => {
    if (kind !== 'phase') titleArt.add(kind, data);
  });
  const ui = { cell: null, enemy: null, from: null, drop: null, drag: false };
  const dragIcon = document.createElement('div');
  dragIcon.className = 'drag-icon';
  dragIcon.hidden = true;
  document.body.append(dragIcon);

  const format = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2}).format;
  let gesture = null;
  let suppressClick = false;
  let phaseTimer = 0;
  let toastTimer = 0;
  let transitionNote = '';
  let lastGateSound = -Infinity;

  const artworks = TURRETS.map((_, type) => {
    const canvas = document.createElement('canvas');
    canvas.width = 152;
    canvas.height = 96;
    Art.icon(canvas, type);
    return canvas.toDataURL();
  });

  function setText(id, value) {
    const node = byId(id);
    if (node.textContent !== String(value)) node.textContent = value;
  }

  function showToast(message, warning = false) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.toggle('warn', warning);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
  }

  function audioButtons() {
    for (const button of document.querySelectorAll('.audio-toggle')) {
      button.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
      button.setAttribute('aria-pressed', String(audio.muted));
      button.querySelector('use').setAttribute('href', audio.muted ? '#i-muted' : '#i-audio');
    }
  }

  function makeCell(index, pad) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = pad ? 'pad' : 'bench-cell';
    button.dataset.cell = index;
    if (pad) {
      button.style.left = pad.x / WORLD.w * 100 + '%';
      button.style.top = pad.y / WORLD.h * 100 + '%';
    }
    button.addEventListener('click', event => {
      if (suppressClick && event.detail > 0) { suppressClick = false; return; }
      suppressClick = false;
      if (pad && game.phase === 'battle' && event.detail > 0) {
        const enemy = enemyAt(event);
        if (enemy && enemy.y >= pad.y) { inspectEnemy(enemy); return; }
      }
      useCell(index);
    });
    button.addEventListener('pointerdown', event => beginGesture(index, button, event));
    (pad ? pads : byId('bench')).append(button);
    return button;
  }

  const cells = [
    ...PADS.map((pad, i) => makeCell(i, pad)),
    ...Array.from({length: BENCH_SIZE}, (_, i) => makeCell(PADS.length + i))
  ];
  const shopCards = Array.from({ length: 3 }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shop-card';
    button.addEventListener('click', () => {
      if (!ready()) return;
      if (!game.buy(index)) showToast(game.bench.every(cell => cell.turret) ? 'Скамейка заполнена' : 'Недостаточно монет', true);
    });
    shop.append(button);
    return button;
  });

  function ready() {
    game.advanceClock(performance.now());
    return game.phase === 'prepare';
  }

  function status() {
    setText('health', Math.ceil(game.hp));
    setText('max-health', '/' + GATE.hp);
    setText('wave', game.wave);
    setText('wave-limit', '/' + WAVE_COUNT);
    setText('coins', format(game.coins));
    setText('wave-progress', game.resolved + ' / ' + game.waveSize);
    setText('remaining', game.waveSize - game.resolved);
    const group = game.groupEnd === game.waveSize ? 2 : 1;
    setText('battle-state', game.wave === 1 ? 'Волна идёт' : 'Группа ' + group + '/2');
    const track = byId('wave-track');
    track.setAttribute('aria-valuemax', game.waveSize);
    track.setAttribute('aria-valuenow', game.resolved);
    byId('wave-fill').style.width = (100 * game.resolved / game.waveSize) + '%';
    hud.classList.toggle('critical', game.hp / GATE.hp < .3);
  }

  function refresh() {
    status();
    const preparing = game.phase === 'prepare';
    cells.forEach((button, i) => {
      const cell = game.cells[i];
      const t = cell.turret;
      const reserve = i >= PADS.length;
      const label = reserve ? 'Скамейка ' + (i - PADS.length + 1) : cell.name;
      button.setAttribute('aria-label', t ? label + ', ' + TURRETS[t.type].full + ', уровень ' + t.level :
        cell.open ? label + ', свободно' : label + ', открыть за ' + cell.fee + ' монет');
      button.dataset.occupied = Boolean(t);
      button.disabled = !preparing && !t;
      if (reserve) {
        button.innerHTML = t ? `<img draggable="false" src="${artworks[t.type]}" alt=""><b>Ур. ${t.level}</b>` : '<span>+</span>';
        button.style.setProperty('--accent', t ? TURRETS[t.type].color : '#546d64');
      }
    });
    shopCards.forEach((button, i) => {
      const type = game.offers[i];
      const model = TURRETS[type];
      button.disabled = !preparing || !model;
      button.setAttribute('aria-disabled', String(!model || game.coins < model.price));
      button.setAttribute('aria-label', model ? model.full + ', уровень 1, ' + model.price + ' монет' : 'Куплено');
      button.style.setProperty('--accent', model?.color ?? '#51655f');
      button.innerHTML = model ? `<img draggable="false" src="${artworks[type]}" alt=""><span>${model.name}</span>
        <b>${icon('coin')}${model.price}</b>` : '<span>Куплено</span>';
    });
    reroll.disabled = !preparing || game.coins < REROLL_COST;
    updateOutlines();
  }

  function updateOutlines() {
    cells.forEach((button, i) => {
      button.classList.toggle('cell-selected', i === ui.cell || i === ui.from);
      button.classList.toggle('cell-pair', ui.from !== null && game.canMerge(ui.from, i));
      button.classList.toggle('cell-drop', i === ui.drop && Boolean(game.cells[i].open));
    });
  }

  function closeInspector() {
    ui.cell = ui.enemy = null;
    if (!ui.drag) ui.from = null;
    inspector.hidden = true;
    updateOutlines();
  }

  function action(label, callback, style = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'object-action ' + style;
    button.textContent = label;
    button.addEventListener('click', callback);
    inspectActions.append(button);
    return button;
  }

  function stat(label, value, id = '') {
    return `<div class="inspect-stat"><small>${label}</small><strong${id ? ' id="' + id + '"' : ''}>${value}</strong></div>`;
  }

  function inspectCell(index) {
    const cell = game.cells[index];
    const turret = cell.turret;
    if (!turret && cell.open) { closeInspector(); return; }
    ui.cell = index;
    ui.enemy = null;
    inspector.hidden = false;
    inspector.classList.toggle('bench-inspection', index >= PADS.length);
    inspector.classList.toggle('turret-inspection', Boolean(turret));
    inspectActions.replaceChildren();
    if (!cell.open) {
      inspector.style.setProperty('--accent', '#ffdc9a');
      setText('inspect-category', cell.rooftop ? 'Внутренняя территория' : 'Возвышенность');
      setText('inspect-name', cell.name);
      byId('inspect-stats').replaceChildren();
      setText('inspect-detail', cell.watchtower ? 'Постройте вышку для установки турели.' : 'Откройте площадку для установки башни.');
      if (game.phase === 'prepare') {
        const label = cell.watchtower ? 'Построить' : 'Открыть';
        action(label + ' · ' + cell.fee + ' ◈', () => {
          if (!ready()) return;
          if (!game.unlock(index)) { showToast('Недостаточно монет', true); return; }
          closeInspector();
          showToast(cell.watchtower ? 'Дозорная вышка построена' : 'Площадка открыта');
        }, 'accent');
      }
    } else {
      const model = TURRETS[turret.type];
      const stats = turretStats(turret);
      inspector.style.setProperty('--accent', model.color);
      const level = 'Турель · уровень ' + turret.level;
      setText('inspect-category', turret.level === MAX_TURRET_LEVEL ? level + ' (макс.)' : level);
      setText('inspect-name', model.full);
      byId('inspect-stats').innerHTML = stat('Урон', format(stats.damage) + (stats.count > 1 ? ' × ' + stats.count : '')) +
        stat('Атак/с', format(stats.rate)) + stat('Дальность', format(stats.range)) + stat('DPS', format(stats.dps));
      const special = turret.type === 1 ? stats.count + ' дробины за залп. DPS при попадании всех дробин.' :
        turret.type === 3 ? stats.count + ' пули за залп. DPS при попадании обеих пуль.' : model.description;
      setText('inspect-detail', special);
      if (game.phase === 'prepare') {
        action('Переместить', () => {
          if (!ready()) return;
          closeInspector();
          ui.from = index;
          updateOutlines();
          showToast('Выберите ячейку назначения');
        }, 'accent');
        action('Продать · ' + format(game.saleValue(turret)) + ' ◈', () => {
          if (!ready()) return;
          const refund = game.sell(index);
          if (refund) {
            closeInspector();
            showToast('Продано · +' + format(refund) + ' ◈');
          }
        });
      }
    }
    updateOutlines();
  }

  function useCell(index) {
    game.advanceClock(performance.now());
    if (game.phase !== 'prepare' && game.phase !== 'battle') return;
    if (ui.from !== null && game.phase === 'prepare') {
      const source = ui.from;
      ui.from = null;
      if (source !== index) finishMove(source, index);
      else updateOutlines();
      return;
    }
    if (ui.cell === index && !inspector.hidden) closeInspector();
    else inspectCell(index);
  }

  function finishMove(from, to) {
    if (!game.cells[to].open) {
      showToast('Сначала откройте площадку', true);
      updateOutlines();
      return;
    }
    game.move(from, to);
    updateOutlines();
  }

  function beginGesture(index, button, event) {
    if (event.button !== 0 || gesture) return;
    suppressClick = false;
    if (!ready() || !game.cells[index].turret) return;
    gesture = { id: event.pointerId, index, x: event.clientX, y: event.clientY };
    button.setPointerCapture(event.pointerId);
  }

  function cellAt(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-cell]');
    return target ? Number(target.dataset.cell) : null;
  }

  function movePointer(event) {
    if (!gesture || gesture.id !== event.pointerId || !ready()) return;
    if (!ui.drag && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 7) return;
    if (!ui.drag) {
      const t = game.cells[gesture.index].turret;
      closeInspector();
      ui.from = gesture.index;
      ui.drag = true;
      dragIcon.style.backgroundImage = 'url(' + artworks[t.type] + ')';
      dragIcon.hidden = false;
    }
    dragIcon.style.left = event.clientX + 'px';
    dragIcon.style.top = event.clientY + 'px';
    ui.drop = cellAt(event);
    updateOutlines();
  }

  function cancelDrag() {
    if (ui.drag) suppressClick = true;
    gesture = null;
    ui.from = ui.drop = null;
    ui.drag = false;
    dragIcon.hidden = true;
    if (game.cells) updateOutlines();
  }

  function endGesture(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!ui.drag) { gesture = null; return; }
    const source = gesture.index;
    const target = cellAt(event);
    cancelDrag();
    if (target !== null && source !== target && ready()) finishMove(source, target);
  }

  function inspectEnemy(enemy) {
    if (!enemy) { closeInspector(); return; }
    ui.cell = null;
    ui.enemy = enemy;
    inspector.hidden = false;
    inspector.classList.remove('bench-inspection', 'turret-inspection');
    inspector.style.setProperty('--accent', '#f8bf91');
    setText('inspect-category', enemy.attacking ? 'Атакует ворота' : 'Наступает');
    setText('inspect-name', ZOMBIE.name);
    byId('inspect-stats').innerHTML = stat('Здоровье', '', 'enemy-hp') +
      stat('Урон воротам', format(enemy.damage)) + stat('Скорость', format(enemy.speed));
    setText('inspect-detail', 'Скорость атаки · ' + format(ZOMBIE.rate) + ' уд./с');
    inspectActions.replaceChildren();
    updateEnemy();
    updateOutlines();
  }

  function updateEnemy() {
    const e = ui.enemy;
    if (!e) return;
    if (e.hp <= 0) { closeInspector(); return; }
    setText('enemy-hp', format(e.hp) + ' / ' + format(e.maxHp));
    setText('inspect-category', e.attacking ? 'Атакует ворота' : 'Наступает');
  }

  function enemyAt(event) {
    const rect = board.getBoundingClientRect();
    const x = (event.clientX-rect.left)*WORLD.w/rect.width;
    const y = (event.clientY-rect.top)*WORLD.h/rect.height;
    let nearest = null;
    let best = 24 ** 2;
    for (const e of game.enemies) {
      const distance = (e.x - x) ** 2 + (e.y - y - 11) ** 2;
      if (e.y > 0 && distance < best) { best = distance; nearest = e; }
    }
    return nearest;
  }

  board.addEventListener('click', event => {
    if (event.target.closest('button,#inspect-panel')) return;
    inspectEnemy(game.phase === 'battle' ? enemyAt(event) : null);
  });

  document.addEventListener('pointermove', movePointer);
  document.addEventListener('pointerup', endGesture);
  document.addEventListener('pointercancel', event => {
    if (gesture?.id === event.pointerId) cancelDrag();
  });
  document.addEventListener('lostpointercapture', event => {
    if (gesture?.id === event.pointerId) cancelDrag();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && game.phase !== 'menu') {
      cancelDrag();
      closeInspector();
    }
  });

  function updateTimer(now) {
    const seconds = Math.max(0, Math.min(PREPARATION_MS / 1000, Math.ceil((game.deadline-now)/1000)));
    setText('timer', '00:' + String(seconds).padStart(2, '0'));
    byId('timer').classList.toggle('urgent', seconds <= 5);
  }

  function resetPreview() {
    titleArt.clear();
    preview.reset(0);
    preview.wave = 5;
    preview.prepare(0);
    preview.field.forEach((pad, i) => {
      pad.open = true;
      pad.turret = {type: [0,3,2,1,0][i], level: 1, angle: -Math.PI/2, cooldown: 0, flash: 0};
    });
    preview.start();
    for (let i = 0; i < Math.min(12, preview.groupEnd); i++) {
      preview.spawn();
      const e = preview.enemies.at(-1);
      const t = .24 + Math.random() * .56;
      e.x += (e.gateX-e.x)*t;
      e.y += (e.endY-e.y)*t;
    }
  }

  let lastOutcome;
  function savePreparation() {
    ZLProfile.save(game)?.catch(() => showToast('Не удалось сохранить партию', true));
  }

  function phaseChanged(phase) {
    clearTimeout(phaseTimer);
    clearTimeout(toastTimer);
    toast.hidden = true;
    cancelDrag();
    if (game.cells) closeInspector();
    menu.hidden = phase !== 'menu';
    scene.hidden = !menu.hidden;
    if (phase === 'menu') {
      resetPreview();
      titleArt.resize();
      byId('play').focus({ preventScroll: true });
      return;
    }
    const preparing = phase === 'prepare';
    scene.classList.toggle('battling', phase === 'battle');
    const won = phase === 'victory';
    const over = won || phase === 'defeat';
    prep.hidden = prep.inert = !preparing;
    combat.hidden = phase !== 'battle';
    result.hidden = !over;
    hud.inert = board.inert = byId('console').inert = over;
    if (preparing || won) {
      phaseTimer = setTimeout(() => game.advanceClock(performance.now()), Math.ceil(game.deadline-performance.now()));
    }
    if (preparing) {
      savePreparation();
      updateTimer(performance.now());
      if (transitionNote) showToast(transitionNote);
      transitionNote = '';
    }
    if (over) {
      result.classList.toggle('defeat', !won);
      result.style.setProperty('--victory-duration', VICTORY_MS + 'ms');
      setText('result-title', won ? 'Победа!' : 'Поражение');
      const summary = won ? 'Лаборатория спасена' : 'Ворота разрушены';
      setText('result-copy', summary);
      const outcome = performance.now();
      lastOutcome = outcome;
      ZLProfile.finish(won).catch(() => {
        if (game.phase === phase && lastOutcome === outcome) setText('result-copy', summary + ' · не удалось сохранить результат');
      });
      setText('result-waves', (won ? game.wave : game.wave-1) + ' / ' + WAVE_COUNT);
      setText('result-kills', game.kills);
      byId('result-icon').setAttribute('href', won ? '#i-check' : '#i-alert');
      byId('victory-actions').hidden = !won;
      byId('defeat-actions').hidden = won;
      byId('result-title').focus({ preventScroll: true });
    }
    audio.cue(phase);
    art.resize();
    refresh();
  }

  game.emit = (kind, data) => {
    if (kind === 'phase') { phaseChanged(data); return; }
    art.add(kind, data);
    if (kind === 'shot') audio.shot(data.type, data.x);
    if (kind === 'gate-hit' && performance.now() - lastGateSound > 170) {
      audio.cue(kind);
      lastGateSound = performance.now();
    }
    if (kind === 'killed' || kind === 'gate-hit' || kind === 'next-group') status();
    if (kind === 'cleared') {
      transitionNote = 'Волна пройдена · +' + data.bonus + ' ◈';
    }
    if (['bought','sold','merged','unlocked','rerolled','moved'].includes(kind)) {
      savePreparation();
      refresh();
      audio.cue(kind);
      if (kind === 'merged') showToast('Турель объединена · уровень ' + data.level);
    }
  };

  const campaign = byId('campaign');
  const startMessage = byId('start-message');
  let starting = false;

  async function rideLift() {
    if (reducedMotion.matches) return;
    menu.inert = scene.inert = true;
    lift.hidden = false;
    lift.focus({ preventScroll: true });
    try {
      audio.cue('lift');
      await lift.getAnimations?.()[0]?.finished.catch(() => {});
    } finally {
      lift.hidden = true;
      menu.inert = scene.inert = false;
    }
  }

  async function start(resume = false) {
    if (starting) return;
    starting = true;
    audio.unlock();
    const buttons = [...campaign.querySelectorAll('button'), byId('retry'), byId('home')];
    buttons.forEach(button => { button.disabled = true; });
    startMessage.hidden = true;
    try {
      const saved = await ZLProfile.begin(resume);
      art.clear();
      transitionNote = '';
      if (campaign.open) campaign.close();
      await rideLift();
      game.restore(saved, performance.now());
      scene.focus({ preventScroll: true });
    } catch (error) {
      if (campaign.open) {
        startMessage.hidden = false;
        setText('start-message', error.message);
      } else setText('result-copy', error.message);
    } finally {
      starting = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  byId('play').addEventListener('click', () => {
    startMessage.hidden = true;
    campaign.showModal();
  });
  byId('new-run').addEventListener('click', () => start());
  byId('resume-run').addEventListener('click', () => start(true));
  campaign.addEventListener('cancel', event => {
    if (starting) event.preventDefault();
  });
  byId('retry').addEventListener('click', () => start());
  byId('home').addEventListener('click', () => game.toMenu());
  byId('start-wave').addEventListener('click', () => {
    if (ready()) game.start();
  });
  byId('close-inspect').addEventListener('click', closeInspector);
  reroll.addEventListener('click', () => {
    if (!ready()) return;
    if (game.reroll()) closeInspector();
  });
  for (const button of document.querySelectorAll('.audio-toggle')) {
    button.addEventListener('click', () => { audio.toggle(); audioButtons(); });
  }
  setText('reroll-price', REROLL_COST + ' ◈');
  audioButtons();
  resetPreview();
  const resize = new ResizeObserver(() => {
    if (menu.hidden) art.resize(); else titleArt.resize();
  });
  resize.observe(byId('field'));
  resize.observe(byId('shell'));

  let last = performance.now();
  let accumulator = 0;
  const step = 1/60;
  function frame(now) {
    const elapsed = Math.min(.09, Math.max(0,(now-last)/1000));
    last = now;
    if (!lift.hidden) {
      accumulator = 0;
      requestAnimationFrame(frame);
      return;
    }
    game.advanceClock(now);
    const atMenu = game.phase === 'menu';
    if (atMenu && preview.phase !== 'battle') resetPreview();
    const current = atMenu ? preview : game;
    if (current.phase === 'battle') {
      accumulator += elapsed;
      while (accumulator >= step && current.phase === 'battle') {
        current.step(step, now);
        accumulator -= step;
      }
    } else accumulator = 0;
    if (game.phase === 'prepare') updateTimer(now);
    updateEnemy();
    if (atMenu) titleArt.draw(preview, now/1000, elapsed, {});
    else art.draw(game, now/1000, elapsed, ui);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
