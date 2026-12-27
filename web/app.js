(() => {
  'use strict';
  const {
    Game,
    Art,
    PADS,
    BENCH_SIZE,
    TURRETS,
    CREATURES,
    GATE,
    PREPARATION_MS,
    WAVE_COUNT,
    REROLL_COST,
    MAX_TURRET_LEVEL,
    turretStats
  } = ZL;
  const byId = (id) => document.getElementById(id);
  const menu = byId('menu');
  const scene = byId('game');
  const lift = byId('lift');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const board = byId('board');
  const shell = byId('shell');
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
  const undo = byId('undo');
  const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"></use></svg>`;

  const audio = new ZL.Sound();
  const art = new Art(byId('field'));
  const landscape = new ZL.Landscape(byId('title-field'));
  const game = new Game();
  const paused = byId('paused');
  const preferences = byId('preferences');
  const guide = byId('guide-dialog');
  const pulseButton = byId('pulse');
  const speedButton = byId('speed');
  const titan = byId('titan');
  const preview = byId('drop-preview');
  const repair = byId('repair');
  const ui = { preview: null, cell: null, enemy: null, from: null, drop: null, drag: false, reduced: false, placing: false };
  let speed = 1;
  let isPaused = false;
  let timeLeft = 0;
  let last = performance.now();
  let accumulator = 0;
  let lastPreview = 0;
  let clock = 0;
  let bannerTimer;
  let previousSecond;
  let firstGrowl = true;
  let justBought = false;

  const dragIcon = document.createElement('div');
  dragIcon.className = 'drag-icon';
  dragIcon.hidden = true;
  document.body.append(dragIcon);

  const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format;
  let gesture = null;
  let draggedPointer = null;
  let toastTimer = 0;
  let transitionNote = '';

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
    if (warning) audio.cue('error');
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.toggle('warn', warning);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }

  function showBanner(text) {
    if (ui.reduced) return;
    clearTimeout(bannerTimer);
    const banner = byId('phase-banner');
    banner.hidden = false;
    banner.textContent = text;
    bannerTimer = setTimeout(() => {
      banner.hidden = true;
    }, 1350);
  }

  function audioButtons() {
    for (const button of document.querySelectorAll('.audio-toggle')) {
      const label = audio.muted ? 'Включить звук' : 'Выключить звук';
      button.setAttribute('aria-label', label);
      const text = button.querySelector('span');
      if (text) text.textContent = label;
      button.setAttribute('aria-pressed', String(audio.muted));
      button.querySelector('use').setAttribute('href', audio.muted ? '#i-muted' : '#i-audio');
    }
  }

  function makeCell(index, pad) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = pad ? 'pad' : 'bench-cell';
    button.dataset.cell = index;
    button.addEventListener('click', (event) => {
      if (event.detail > 0 && draggedPointer !== null) return;
      if (pad && game.phase === 'battle' && event.detail > 0) {
        const enemy = enemyAt(event);
        if (enemy && (enemy.y >= pad.y || !game.cells[index].turret)) {
          inspectEnemy(enemy);
          return;
        }
      }
      useCell(index);
    });
    button.addEventListener('pointerdown', (event) => beginGesture(index, button, event));
    (pad ? pads : byId('bench')).append(button);
    return button;
  }

  const cells = [
    ...PADS.map((pad, i) => makeCell(i, pad)),
    ...Array.from({ length: BENCH_SIZE }, (_, i) => makeCell(PADS.length + i))
  ];
  const shopCards = Array.from({ length: 3 }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shop-card';
    button.addEventListener('click', () => {
      if (!ready()) return;
      const offer = TURRETS[game.offers[index]];
      if (offer && !game.buy(index)) {
        const warning = game.bench.every((cell) => cell.turret)
          ? 'Резерв заполнен'
          : 'Не хватает ' + format(offer.price - game.coins) + ' ◈';
        showToast(warning, true);
      }
    });
    shop.append(button);
    return button;
  });

  function ready() {
    if (isPaused) return false;
    game.advanceClock(performance.now());
    return game.phase === 'prepare';
  }

  function status() {
    setText('health', Math.ceil(game.hp - 1e-8));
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
    byId('wave-fill').style.width = (100 * game.resolved) / game.waveSize + '%';
    hud.classList.toggle('critical', game.hp / GATE.hp < 0.3);
  }

  function refresh() {
    status();
    const preparing = game.phase === 'prepare';
    const empty = !game.field.some((p) => p.turret);
    ui.placing = preparing && empty && game.bench.some((c) => c.turret);
    repair.hidden = game.hp >= GATE.hp;
    repair.disabled = game.coins < ZL.REPAIR_COST;
    const gain = Math.min(ZL.REPAIR_HP, GATE.hp - game.hp);
    repair.title = 'Восстановить ' + format(gain) + ' HP за ' + ZL.REPAIR_COST + ' монет';
    repair.setAttribute('aria-label', repair.title);
    cells.forEach((button, i) => {
      const cell = game.cells[i];
      const t = cell.turret;
      const reserve = i >= PADS.length;
      const label = reserve ? 'Резерв ' + (i - PADS.length + 1) : cell.name;
      button.setAttribute(
        'aria-label',
        t
          ? label + ', ' + TURRETS[t.type].full + ', уровень ' + t.level
          : cell.open
            ? label + ', свободно'
            : label + ', открыть за ' + cell.fee + ' монет'
      );
      button.dataset.occupied = Boolean(t);
      button.classList.toggle('highlight', reserve && ui.placing && Boolean(t));
      button.disabled = !preparing && !t;
      if (reserve) {
        button.innerHTML = t ? `<img draggable="false" src="${artworks[t.type]}" alt=""><b>Ур. ${t.level}</b>` : icon('box');
        button.style.setProperty('--accent', t ? TURRETS[t.type].color : '#546d64');
      }
    });
    shopCards.forEach((button, i) => {
      const type = game.offers[i];
      const model = TURRETS[type];
      button.disabled = !preparing || !model;
      const affordable = model && game.coins >= model.price;
      button.dataset.affordable = Boolean(affordable);
      button.classList.toggle('highlight', empty && affordable && !ui.placing);
      button.title = model?.description ?? '';
      button.setAttribute('aria-label', model ? model.full + ', уровень 1, ' + model.price + ' монет' : 'Куплено');
      button.style.setProperty('--accent', model?.color ?? '#51655f');
      button.innerHTML = model
        ? `<img draggable="false" src="${artworks[type]}" alt=""><span>${model.name}</span>
        <b>${icon('coin')}${model.price}</b>`
        : icon('check') + '<span>Куплено</span>';
    });
    reroll.disabled = !game.canReroll();
    undo.disabled = !game.canUndo();
    updateOutlines();
  }

  function placementTip() {
    const source = game.cells[ui.from]?.turret;
    const reserve = game.bench.some((c) => c.turret);
    const open = game.field.some((p) => p.open && !p.turret);
    if (source) {
      const pair = game.cells.some((_, i) => game.canMerge(ui.from, i));
      if (pair) return 'Жёлтая рамка — объединить';
      if (ui.drag || !justBought) return 'Выберите место для турели';
      return open ? 'Коснитесь «+» на поле' : 'Перетащите для обмена';
    }
    if (!game.field.some((p) => p.turret)) {
      if (!reserve) return game.canUndo() ? 'Купите турель или отмените продажу' : 'Купите первую турель';
      return game.bench.filter((c) => c.turret).length === 1 ? 'Коснитесь «+» на поле' : 'Перетащите турель на поле';
    }
    if (reserve) return 'Перетащите на поле или на пару';
    if (game.wave === 2 && open) return 'Попробуйте защитить оба фланга';
    return 'Здесь появятся купленные турели';
  }

  function updatePreview() {
    const source = game.cells[ui.from]?.turret;
    const target = game.cells[ui.drop];
    ui.preview = null;
    preview.hidden = true;
    if (!source || !target || ui.from === ui.drop || !ui.drag) return;
    if (!target.open) {
      preview.textContent = 'Сначала откройте площадку за ' + target.fee + ' ◈';
      preview.dataset.merge = 'false';
    } else {
      const merge = game.canMerge(ui.from, ui.drop);
      const level = source.level + Number(merge);
      const stats = turretStats({ type: source.type, level }, target);
      ui.preview = stats;
      const title = merge ? '↑ Ур. ' + level : target.turret ? 'Обмен' : 'Ур. ' + level;
      const damage = format(stats.damage) + (stats.count > 1 ? ' × ' + stats.count : '');
      preview.dataset.merge = String(merge);
      preview.textContent = title + '  ·  Урон ' + damage + '  ·  Дальность ' + format(stats.range);
    }
    preview.hidden = false;
  }

  function updateOutlines() {
    if (game.phase === 'prepare') setText('tip', placementTip());
    updatePreview();
    cells.forEach((button, i) => {
      button.classList.toggle('cell-selected', i === ui.cell || i === ui.from);
      button.classList.toggle('cell-pair', ui.from !== null && game.canMerge(ui.from, i));
      button.classList.toggle('cell-drop', i === ui.drop && Boolean(game.cells[i].open));
    });
  }

  function closeInspector() {
    ui.cell = ui.enemy = null;
    justBought = false;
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
    toast.hidden = true;
    const turret = cell.turret;
    if (!turret && cell.open) {
      closeInspector();
      return;
    }
    ui.cell = index;
    ui.enemy = null;
    inspector.hidden = false;
    inspector.classList.remove('bench-inspection');
    inspector.classList.toggle('turret-inspection', Boolean(turret));
    inspectActions.replaceChildren();
    const bonus = cell.watchtower ? '+20% к скорости атаки' : cell.rooftop ? '+25% к урону' : '';
    if (!cell.open) {
      inspector.style.setProperty('--accent', '#ffdc9a');
      setText('inspect-category', cell.rooftop ? 'Внутренняя территория' : 'Возвышенность');
      setText('inspect-name', cell.name);
      byId('inspect-stats').replaceChildren();
      setText('inspect-detail', 'Бонус площадки · ' + bonus);
      if (game.phase === 'prepare') {
        const label = cell.watchtower ? 'Построить' : 'Открыть';
        action(
          label + ' · ' + cell.fee + ' ◈',
          () => {
            if (!ready()) return;
            if (!game.unlock(index)) {
              showToast('Не хватает ' + format(cell.fee - game.coins) + ' ◈', true);
              return;
            }
            closeInspector();
            showToast(cell.watchtower ? 'Дозорная вышка построена' : 'Площадка открыта');
          },
          'accent'
        );
      }
    } else {
      const model = TURRETS[turret.type];
      const stats = turretStats(turret, cell);
      inspector.style.setProperty('--accent', model.color);
      const level = 'Турель · уровень ' + turret.level;
      setText('inspect-category', turret.level === MAX_TURRET_LEVEL ? level + ' (макс.)' : level);
      setText('inspect-name', model.full);
      byId('inspect-stats').innerHTML =
        stat('Урон', format(stats.damage) + (stats.count > 1 ? ' × ' + stats.count : '')) +
        stat('Атак/с', format(stats.rate)) +
        stat('Дальность', format(stats.range)) +
        stat('DPS', format(stats.dps));
      setText('inspect-detail', model.description + (bonus ? ' Бонус · ' + bonus : ''));
      if (game.phase === 'prepare') {
        action(
          'Переместить',
          () => {
            if (!ready()) return;
            closeInspector();
            ui.from = index;
            updateOutlines();
            showToast('Выберите ячейку назначения');
          },
          'accent'
        );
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
    if (isPaused) return;
    game.advanceClock(performance.now());
    if (game.phase !== 'prepare' && game.phase !== 'battle') return;
    if (ui.from !== null && game.phase === 'prepare') {
      const source = ui.from;
      ui.from = null;
      // A purchase highlights empty pads and valid pairs. Swapping unrelated
      // units requires a drag or explicitly selecting the Move action.
      const inspect =
        source === index ||
        !game.cells[index].open ||
        (justBought && game.cells[index].turret && !game.canMerge(source, index));
      justBought = false;
      if (inspect) inspectCell(index);
      else finishMove(source, index);
      return;
    }
    if (game.phase === 'prepare' && !game.cells[index].turret && game.cells[index].open && index < PADS.length) {
      const owned = game.bench.filter((c) => c.turret);
      const selected = ui.cell !== null && game.cells[ui.cell].turret ? game.cells[ui.cell] : null;
      const source = selected || (owned.length === 1 ? owned[0] : null);
      closeInspector();
      if (source) game.move(game.cells.indexOf(source), index);
      else showToast(owned.length > 1 ? 'Перетащите сюда турель из резерва' : 'Сначала купите турель в магазине');
      return;
    }
    if (ui.cell === index && !inspector.hidden) closeInspector();
    else inspectCell(index);
  }

  function finishMove(from, to) {
    if (!game.cells[to].open) {
      inspectCell(to);
      return;
    }
    game.move(from, to);
    updateOutlines();
  }

  function beginGesture(index, button, event) {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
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
      if (!t) {
        cancelDrag();
        return;
      }
      toast.hidden = true;
      closeInspector();
      ui.from = gesture.index;
      ui.drag = true;
      dragIcon.style.backgroundImage = 'url(' + artworks[t.type] + ')';
      dragIcon.hidden = false;
    }
    dragIcon.style.left = event.clientX + 'px';
    dragIcon.style.top = event.clientY + 'px';
    const target = cellAt(event);
    if (target !== ui.drop || !gesture.highlighted) {
      ui.drop = target;
      gesture.highlighted = true;
      updateOutlines();
    }
  }

  function cancelDrag() {
    if (ui.drag) draggedPointer = gesture?.id;
    gesture = null;
    ui.from = ui.drop = null;
    ui.drag = false;
    dragIcon.hidden = true;
    if (game.cells) updateOutlines();
  }

  function endGesture(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!ui.drag) {
      gesture = null;
      return;
    }
    const source = gesture.index;
    const target = cellAt(event);
    cancelDrag();
    if (target !== null && source !== target && ready()) finishMove(source, target);
  }

  function inspectEnemy(enemy) {
    if (!enemy) {
      closeInspector();
      return;
    }
    ui.cell = null;
    ui.enemy = enemy;
    inspector.hidden = false;
    inspector.classList.remove('bench-inspection', 'turret-inspection');
    inspector.style.setProperty('--accent', '#f8bf91');
    setText('inspect-category', enemy.attacking ? 'Атакует ворота' : 'Наступает');
    setText('inspect-name', CREATURES[enemy.kind].name);
    byId('inspect-stats').innerHTML =
      stat('Здоровье', '', 'enemy-hp') + stat('Урон воротам', format(enemy.damage)) + stat('Скорость', format(enemy.speed));
    setText('inspect-detail', CREATURES[enemy.kind].detail + ' ' + format(enemy.rate) + ' уд./с');
    inspector.classList.toggle('bench-inspection', enemy.y < 240);
    inspectActions.replaceChildren();
    action(
      game.priority === enemy ? 'Снять метку' : 'Сосредоточить огонь',
      () => {
        if (!isPaused && game.mark(enemy)) closeInspector();
      },
      'accent'
    );
    updateEnemy();
    updateOutlines();
  }

  function updateEnemy() {
    const e = ui.enemy;
    if (!e) return;
    if (e.hp <= 0) {
      closeInspector();
      return;
    }
    setText('enemy-hp', format(Math.max(0.01, e.hp)) + ' / ' + format(e.maxHp));
    const state = game.freeze > 0 ? 'Заморожен' : e.attacking ? 'Атакует ворота' : 'Наступает';
    setText('inspect-category', (game.priority === e ? 'Цель · ' : '') + state);
  }

  function enemyAt(event) {
    const { x, y } = art.point(event.clientX, event.clientY);
    if (art.coveredByForest(x, y)) return null;
    let nearest = null;
    const pxPerUnit = (art.view.scale * art.canvas.clientWidth) / art.view.width;
    let best = Math.max(24, 18 / pxPerUnit) ** 2;
    for (const e of game.enemies) {
      const distance = (e.x - x) ** 2 + (e.y - y - e.size * 1.15) ** 2;
      if (e.y >= ZL.FOREST_EDGE && distance < best) {
        best = distance;
        nearest = e;
      }
    }
    return nearest;
  }

  board.addEventListener('click', (event) => {
    if (event.target.closest('button,#inspect-panel')) return;
    inspectEnemy(game.phase === 'battle' ? enemyAt(event) : null);
  });

  // Some touch browsers suppress the click immediately after a drag. Only
  // recover that one tap when it ends inside the same button without moving.
  let followUpTap;
  scene.addEventListener(
    'pointerdown',
    (event) => {
      followUpTap = null;
      const target = event.target.closest('button');
      if (draggedPointer != null && event.pointerType === 'touch' && event.isPrimary && target) {
        followUpTap = { target, id: event.pointerId, x: event.clientX, y: event.clientY };
      }
      draggedPointer = null;
    },
    true
  );
  scene.addEventListener('pointerup', (event) => {
    const tap = followUpTap;
    if (
      !tap ||
      tap.id !== event.pointerId ||
      ui.drag ||
      tap.target.disabled ||
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) >= 7 ||
      !tap.target.contains(document.elementFromPoint(event.clientX, event.clientY))
    )
      return;
    setTimeout(() => {
      if (followUpTap !== tap || paused.open || tap.target.disabled || !tap.target.getClientRects().length) return;
      tap.recovered = true;
      tap.target.click();
    }, 120);
  });
  scene.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || !followUpTap?.target.contains(event.target)) return;
      if (followUpTap.recovered && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      followUpTap = null;
    },
    true
  );
  document.addEventListener('pointermove', movePointer);
  document.addEventListener('pointerup', endGesture);
  document.addEventListener('pointercancel', (event) => {
    followUpTap = null;
    if (gesture?.id === event.pointerId) cancelDrag();
  });
  document.addEventListener('lostpointercapture', (event) => {
    if (gesture?.id === event.pointerId) cancelDrag();
  });
  document.addEventListener('keydown', (event) => {
    if ((game.phase !== 'prepare' && game.phase !== 'battle') || document.querySelector('dialog[open]')) return;
    if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey) && game.phase === 'prepare') {
      event.preventDefault();
      if (!event.repeat) undo.click();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (gesture || !inspector.hidden || ui.from !== null) {
        cancelDrag();
        closeInspector();
      } else pause();
    }
  });

  function updateTimer(now) {
    const seconds = Math.max(0, Math.min(PREPARATION_MS / 1000, Math.ceil((game.deadline - now) / 1000)));
    if (previousSecond === seconds) return;
    previousSecond = seconds;
    if (seconds <= 5 && seconds > 0) audio.play('tap', { pitch: 1.15, gain: 0.6 });
    if (seconds === 10 && !game.field.some((c) => c.turret)) {
      showToast('Поставьте турель перед воротами', true);
    }
    setText('timer', '00:' + String(seconds).padStart(2, '0'));
    byId('timer').classList.toggle('urgent', seconds <= 5);
  }

  const portraits = Object.fromEntries(Object.keys(CREATURES).map((key) => [key, Art.portrait(key)]));
  const renderGuide = (src, title, detail) =>
    `<div><img alt="" src="${src}"><p><strong>${title}</strong>${detail}</p></div>`;
  byId('bestiary').innerHTML = Object.entries(CREATURES)
    .map(([kind, enemy]) => renderGuide(portraits[kind], enemy.name, enemy.detail))
    .join('');
  byId('armory').innerHTML = TURRETS.map((t, i) => renderGuide(artworks[i], t.name + ' · ' + t.price, t.description)).join(
    ''
  );

  function showForecast() {
    setText('forecast-wave', game.wave);
    byId('roster').innerHTML = Object.entries(CREATURES)
      .map(([kind, enemy]) => {
        const n = game.plan.types.filter((t) => t === kind).length;
        return n ? `<span title="${enemy.name}"><img src="${portraits[kind]}" alt="${enemy.name}">${n}</span>` : '';
      })
      .join('');
  }

  byId('titan-icon').src = portraits.titan;
  function updateBattle() {
    const boss = game.enemies.find((e) => e.kind === 'titan' && e.hp > 0 && e.y >= ZL.FOREST_EDGE);
    if (boss) {
      if (titan.hidden) titan.hidden = false;
      setText('titan-hp', Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxHp));
      byId('titan-fill').style.transform = 'scaleX(' + boss.hp / boss.maxHp + ')';
    } else if (!titan.hidden) titan.hidden = true;
    if (firstGrowl && game.enemies.some((e) => e.y >= 70)) {
      audio.play('monster', { pitch: game.enemies[0].kind === 'titan' ? 0.68 : 1, gain: 0.72 });
      firstGrowl = false;
    }
    const active = game.freeze > 0;
    const waiting = game.pulseIn > 0;
    const available = game.canPulse();
    const disabled = !available;
    if (pulseButton.disabled !== disabled) pulseButton.disabled = disabled;
    pulseButton.classList.toggle('active', active);
    const charge = 100 * (1 - game.pulseIn / ZL.PULSE_COOLDOWN);
    pulseButton.style.setProperty('--charge', Math.floor(charge) + '%');
    setText(
      'pulse-label',
      active
        ? 'Лёд · ' + format(Math.ceil(game.freeze * 10) / 10) + ' с'
        : waiting
          ? 'Ещё ' + Math.ceil(game.pulseIn) + ' с'
          : 'Заморозить'
    );
  }

  function setSpeed(value) {
    speed = value;
    speedButton.querySelector('b').textContent = speed + '×';
    speedButton.setAttribute('aria-pressed', String(speed !== 1));
    speedButton.setAttribute('aria-label', speed === 1 ? 'Ускорить бой' : 'Вернуть обычную скорость');
  }

  function pause() {
    if (isPaused || !['prepare', 'battle'].includes(game.phase)) return;
    timeLeft = Math.max(0, game.deadline - performance.now());
    cancelDrag();
    closeInspector();
    setText(
      'pause-hint',
      ZL.DIFFICULTIES[game.difficulty].name +
        ' · волна ' +
        game.wave +
        ' из ' +
        WAVE_COUNT +
        (game.phase === 'prepare' ? '. Расстановка сохранена.' : '. После выхода в меню бой начнётся с начала этой волны.')
    );
    isPaused = true;
    audio.paused = true;
    audio.mix();
    paused.showModal();
  }
  paused.addEventListener('close', () => {
    last = performance.now();
    if (game.phase === 'prepare') game.deadline = last + timeLeft;
    isPaused = false;
    audio.paused = false;
    audio.mix();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.quiet();
      pause();
    } else audio.unlock();
  });

  let lastOutcome;
  function savePreparation() {
    ZLProfile.save(game)?.catch(() => showToast('Не удалось сохранить партию', true));
  }

  function phaseChanged(phase) {
    clearTimeout(bannerTimer);
    byId('phase-banner').hidden = true;
    audio.mode = phase;
    audio.mix();
    clearTimeout(toastTimer);
    toast.hidden = true;
    cancelDrag();
    if (game.cells) closeInspector();
    menu.hidden = phase !== 'menu';
    scene.hidden = !menu.hidden;
    if (phase === 'menu') {
      landscape.resize();
      byId('play').focus({ preventScroll: true });
      return;
    }
    const preparing = phase === 'prepare';
    scene.classList.toggle('battling', !preparing);
    byId('forecast').hidden = !preparing;
    titan.hidden = true;
    if (phase === 'battle') {
      firstGrowl = true;
      updateBattle();
      showBanner('Волна ' + game.wave);
    }
    const won = phase === 'victory';
    const over = won || phase === 'defeat';
    prep.hidden = prep.inert = !preparing;
    combat.hidden = phase !== 'battle';
    result.hidden = !over;
    hud.inert = board.inert = byId('console').inert = over;
    if (preparing) {
      showForecast();
      previousSecond = null;
      savePreparation();
      updateTimer(performance.now());
      if (transitionNote) showToast(transitionNote);
      transitionNote = '';
    }
    if (over) {
      result.classList.toggle('defeat', !won);
      setText('retry', won ? 'Новая игра' : 'Попробовать снова');
      setText('result-title', won ? 'Победа!' : 'Поражение');
      const summary = ZL.DIFFICULTIES[game.difficulty].name + ' · ' + (won ? 'Лаборатория спасена' : 'Ворота разрушены');
      setText('result-copy', summary);
      const outcome = performance.now();
      lastOutcome = outcome;
      ZLProfile.finish(won).catch(() => {
        if (game.phase === phase && lastOutcome === outcome)
          setText('result-copy', summary + ' · не удалось сохранить результат');
      });
      setText('result-waves', (won ? game.wave : game.wave - 1) + ' / ' + WAVE_COUNT);
      setText('result-kills', game.kills);
      byId('result-icon').setAttribute('href', won ? '#i-star' : '#i-alert');
      byId('result-title').focus({ preventScroll: true });
    }
    audio.cue(phase);
    art.resize(preparing);
    refresh();
    if (over) art.draw(game, ui.reduced ? 0 : clock, 0, ui);
  }

  game.emit = (kind, data) => {
    if (kind === 'phase') {
      phaseChanged(data);
      return;
    }
    art.add(kind, data);
    if (kind !== 'cleared' || data.wave !== WAVE_COUNT) audio.cue(kind, data);
    if (kind === 'next-group') {
      firstGrowl = true;
      showBanner(game.plan.types[game.spawned] === 'titan' ? 'Титан наступает' : 'Вторая группа');
    }
    if (kind === 'gate-hit' && !ui.reduced) {
      hud.classList.remove('damaged');
      requestAnimationFrame(() => hud.classList.add('damaged'));
    }
    if (kind === 'killed' || kind === 'gate-hit' || kind === 'next-group') status();
    if (kind === 'cleared') {
      transitionNote = 'Волна пройдена · +' + data.bonus + ' ◈';
    }
    if (['bought', 'sold', 'merged', 'unlocked', 'rerolled', 'moved', 'repaired', 'undone'].includes(kind)) {
      savePreparation();
      closeInspector();
      refresh();
      if (kind === 'bought') {
        justBought = true;
        ui.from = data.index;
        updateOutlines();
      }
      if (kind === 'undone') {
        art.clear();
        showToast('Действие отменено');
      }
      if (kind === 'repaired') showToast('Ворота · +' + format(data.amount) + ' HP');
      if (kind === 'merged') showToast('Турель объединена · уровень ' + data.level);
    }
  };

  const campaign = byId('campaign');
  const startMessage = byId('start-message');
  const chosenMode = () => campaign.querySelector('input[name=difficulty]:checked').value;
  const difficultyHint = byId('difficulty-hint').textContent;
  campaign.addEventListener('change', () => {
    setText(
      'difficulty-hint',
      chosenMode() === 'veteran'
        ? 'С третьей волны зомби выходят чаще и получают больше здоровья. Берегите криоимпульс для орды.'
        : difficultyHint
    );
    audio.play('tap');
  });
  let starting = false;

  byId('skip-ride').addEventListener('click', () => {
    audio.stopLift();
    for (const animation of lift.getAnimations()) animation.finish();
  });

  async function rideLift() {
    if (ui.reduced) return;
    menu.inert = scene.inert = true;
    lift.hidden = false;
    byId('skip-ride').focus({ preventScroll: true });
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
    buttons.forEach((button) => {
      button.disabled = true;
    });
    startMessage.hidden = true;
    try {
      const saved = await ZLProfile.begin(resume, campaign.open ? chosenMode() : game.difficulty);
      art.clear();
      setSpeed(1);
      transitionNote = '';
      if (campaign.open) campaign.close();
      await rideLift();
      game.restore(saved, performance.now());
      scene.focus({ preventScroll: true });
      if (document.hidden) pause();
    } catch (error) {
      if (campaign.open) {
        startMessage.hidden = false;
        setText('start-message', error.message);
      } else setText('result-copy', error.message);
    } finally {
      starting = false;
      buttons.forEach((button) => {
        button.disabled = false;
      });
    }
  }

  byId('pause').addEventListener('click', pause);
  byId('leave').addEventListener('click', () => {
    paused.close();
    game.toMenu();
  });
  speedButton.addEventListener('click', () => setSpeed(speed === 1 ? 2 : 1));
  pulseButton.addEventListener('click', () => {
    if (!isPaused && game.pulse()) {
      updateBattle();
      updateEnemy();
    }
  });
  repair.addEventListener('click', () => {
    if (ready()) game.repair();
  });
  byId('play').addEventListener('click', () => {
    startMessage.hidden = true;
    campaign.showModal();
  });
  byId('new-run').addEventListener('click', () => start());
  byId('resume-run').addEventListener('click', () => start(true));
  campaign.addEventListener('cancel', (event) => {
    if (starting) event.preventDefault();
  });
  byId('retry').addEventListener('click', () => start());
  byId('home').addEventListener('click', () => game.toMenu());
  byId('start-wave').addEventListener('click', () => {
    if (!ready()) return;
    if (!game.field.some((p) => p.turret)) {
      showToast(game.bench.some((c) => c.turret) ? 'Поставьте турель на площадку с плюсом' : 'Сначала купите турель', true);
      return;
    }
    game.start();
  });
  byId('close-inspect').addEventListener('click', closeInspector);
  undo.addEventListener('click', () => {
    if (ready() && !gesture) game.undo();
  });
  reroll.addEventListener('click', () => {
    if (!ready()) return;
    if (game.reroll()) closeInspector();
  });
  for (const button of document.querySelectorAll('.audio-toggle')) {
    button.addEventListener('click', () => {
      audio.toggle();
      audioButtons();
    });
  }
  for (const button of document.querySelectorAll('.guide')) button.onclick = () => guide.showModal();
  for (const button of document.querySelectorAll('.settings')) button.onclick = () => preferences.showModal();
  for (const channel of ['effects', 'music']) {
    const control = byId(channel);
    control.value = audio[channel];
    setText(channel + '-value', control.value + '%');
    control.oninput = () => {
      if (audio.muted) {
        audio.toggle();
        audioButtons();
      }
      audio.setVolume(channel, Number(control.value));
      setText(channel + '-value', control.value + '%');
    };
    if (channel === 'effects') control.onchange = () => audio.cue('moved');
  }

  function motion() {
    let saved;
    try {
      saved = localStorage.getItem('zl-reduced-motion');
    } catch {
      /* OS default */
    }
    ui.reduced = saved == null ? reducedMotion.matches : saved === 'true';
    byId('motion').checked = ui.reduced;
    shell.classList.toggle('reduced', ui.reduced);
  }
  byId('motion').onchange = (event) => {
    ui.reduced = event.target.checked;
    shell.classList.toggle('reduced', ui.reduced);
    try {
      localStorage.setItem('zl-reduced-motion', String(ui.reduced));
    } catch {
      /* Session-only */
    }
  };
  motion();
  reducedMotion.addEventListener?.('change', motion);
  document.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  document.addEventListener('keydown', () => audio.unlock());
  document.addEventListener('click', (event) => {
    if (
      event.target.closest(
        'button:not(.shop-card,.pad,.bench-cell,#start-wave,#repair,#pulse,#reroll,.audio-toggle,.object-action)'
      )
    ) {
      audio.play('tap', { gap: 0.08 });
    }
  });
  setText('reroll-price', REROLL_COST);
  audioButtons();
  const resize = new ResizeObserver(() => {
    if (!menu.hidden) {
      landscape.resize();
      return;
    }
    // Changing the backing size clears the canvas, including while paused.
    art.resize(game.phase === 'prepare');
    art.draw(game, ui.reduced ? 0 : clock, 0, ui);
  });
  resize.observe(board);
  resize.observe(shell);

  const step = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.12, Math.max(0, (now - last) / 1000));
    last = now;
    if (!lift.hidden || isPaused || document.hidden || game.phase === 'victory' || game.phase === 'defeat') return;
    if (game.phase === 'menu') {
      if (ui.reduced || now - lastPreview < 1000 / 30 || document.querySelector('dialog[open]')) return;
      landscape.draw(now / 1000, Math.min(0.08, (now - lastPreview) / 1000));
      lastPreview = now;
      return;
    }
    game.advanceClock(now);
    let delta = elapsed;
    if (game.phase === 'battle') {
      delta *= speed;
      accumulator += delta;
      while (accumulator >= step && game.phase === 'battle') {
        game.step(step, now);
        accumulator -= step;
      }
      if (game.phase === 'battle') updateBattle();
    } else accumulator = 0;
    if (game.phase === 'prepare') updateTimer(now);
    updateEnemy();
    clock += delta;
    art.draw(game, ui.reduced ? 0 : clock, delta, ui);
  }
  requestAnimationFrame(frame);
})();
