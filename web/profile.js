(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const account = el('account-dialog');
  const form = el('credentials');
  const prefix = 'zl-local-profile:';
  const activeKey = prefix + 'active';
  const guestKey = prefix + 'guest';
  const fallback = new Map();
  const encoder = new TextEncoder();
  let storageWarning = '';
  let registering = false;
  let busy = false;
  let run = null;

  function read(key) {
    if (fallback.has(key)) return fallback.get(key);
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      storageWarning = 'Локальное сохранение недоступно. Проверьте настройки хранилища.';
      return null;
    }
  }

  function readProfile(key) {
    const value = read(key);
    if (!value) return null;
    if (typeof value.login !== 'string' || !Array.isArray(value.runs) || !Number.isInteger(value.wins)) {
      storageWarning = 'Не удалось прочитать локальный профиль.';
      return null;
    }
    return value;
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      fallback.delete(key);
      if (!fallback.size) storageWarning = '';
    } catch {
      fallback.set(key, value);
      storageWarning = 'Хранилище недоступно. Новые изменения сохраняются до закрытия игры.';
    }
  }

  // Serialize changes to a profile across tabs on Web Locks-capable browsers.
  function edit(key, change) {
    return navigator.locks ? navigator.locks.request(key, change) : Promise.resolve().then(change);
  }

  function newProfile(login = 'Гость') {
    return {login, wins: 0, runs: []};
  }

  function currentKey() {
    const key = read(activeKey);
    return typeof key === 'string' && key.startsWith(prefix + 'user:') && readProfile(key) ? key : guestKey;
  }
  const currentProfile = () => readProfile(currentKey()) || newProfile();
  const keyForLogin = login => prefix + 'user:' + login.toLowerCase();
  const isCurrentRun = candidate => ZL.isCurrentCheckpoint(candidate?.checkpoint);

  function render() {
    const signedIn = currentKey() !== guestKey;
    const player = currentProfile();
    el('account-label').textContent = signedIn ? player.login : 'Аккаунт';
    el('account-title').textContent = signedIn ? player.login : 'Аккаунт';
    el('account-summary').textContent = (signedIn ? '' : 'Гость · ') + 'Победы — ' + player.wins;
    form.hidden = signedIn;
    el('logout').hidden = !signedIn;
    el('auth-mode').textContent = registering ? 'Уже есть профиль? Войти' : 'Создать профиль';
    el('auth-submit').textContent = registering ? 'Создать профиль' : 'Войти';
    for (const button of [el('auth-mode'), el('auth-submit'), el('logout')]) button.disabled = busy;
    form.elements.password.autocomplete = registering ? 'new-password' : 'current-password';
    el('profile-storage-message').textContent = storageWarning;
    const saved = player.runs.find(isCurrentRun)?.checkpoint;
    el('resume-run').hidden = !saved;
    const mode = saved?.difficulty === 'veteran' ? 'Ветеран' : 'Обычный';
    el('resume-run').textContent = saved ? 'Продолжить · ' + mode + ' · ' + saved.wave + '/' + ZL.WAVE_COUNT : '';
    el('profile-hint').textContent = storageWarning || player.login + ' · локальное сохранение';
  }

  function openAccount() {
    registering = false;
    el('auth-message').textContent = '';
    render();
    account.showModal();
  }

  el('open-account').onclick = openAccount;
  account.addEventListener('close', () => { form.elements.password.value = ''; });
  el('auth-mode').onclick = () => {
    registering = !registering;
    el('auth-message').textContent = '';
    render();
  };

  async function passwordHash(password, salt) {
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const hash = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 100000, salt: encoder.encode(salt)
    }, key, 256);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const login = form.elements.login.value.trim().normalize('NFKC');
    if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(login)) {
      el('auth-message').textContent = 'Имя профиля должно содержать от 3 до 24 букв, цифр, дефисов или подчёркиваний.';
      return;
    }
    const password = form.elements.password.value;
    if (password.length < 8 || password.length > 128) {
      el('auth-message').textContent = 'Длина пароля должна составлять от 8 до 128 символов.';
      return;
    }
    const create = registering;
    const key = keyForLogin(login);
    busy = true;
    render();
    try {
      await edit(key, async () => {
        const player = readProfile(key);
        if (create) {
          if (player) throw new Error('На этом устройстве уже есть профиль с таким именем.');
          const salt = crypto.randomUUID();
          write(key, {...newProfile(login), salt, hash: await passwordHash(password, salt)});
        } else if (!player || await passwordHash(password, player.salt) !== player.hash) {
          throw new Error('Неверное имя профиля или пароль.');
        }
        write(activeKey, key);
      });
      form.reset();
      el('auth-message').textContent = 'Вы вошли в локальный профиль.';
    } catch (error) {
      el('auth-message').textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  };

  el('logout').onclick = () => {
    write(activeKey, null);
    registering = false;
    el('auth-message').textContent = 'Вы переключились на гостевой профиль.';
    render();
  };

  async function begin(resume, difficulty) {
    const key = currentKey();
    const id = crypto.randomUUID();
    const checkpoint = await edit(key, () => {
      const player = readProfile(key) || newProfile();
      let saved;
      if (resume) {
        const index = player.runs.findIndex(isCurrentRun);
        if (index < 0) throw new Error('Нет незавершённой партии для текущей версии игры.');
        saved = player.runs.splice(index, 1)[0].checkpoint;
      } else {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        const game = new ZL.Game(undefined, ZL.seededRandom(seed));
        game.reset(0, difficulty);
        saved = game.checkpoint();
      }
      player.runs.unshift({id, checkpoint: saved});
      write(key, player);
      return saved;
    });
    run = {key, id};
    render();
    return checkpoint;
  }

  function save(game) {
    if (!run) return;
    const {key, id} = run;
    const checkpoint = game.checkpoint();
    return edit(key, () => {
      const player = readProfile(key);
      const index = player?.runs.findIndex(candidate => candidate?.id === id) ?? -1;
      if (index < 0) return;
      player.runs.splice(index, 1);
      player.runs.unshift({id, checkpoint});
      write(key, player);
    }).then(render);
  }

  async function finish(won) {
    if (!run) return;
    const {key, id} = run;
    run = null;
    await edit(key, () => {
      const player = readProfile(key);
      const index = player?.runs.findIndex(candidate => candidate?.id === id) ?? -1;
      if (index < 0) return;
      player.runs.splice(index, 1);
      player.wins += Number(won);
      write(key, player);
    });
    render();
  }

  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith(prefix)) render();
  });
  render();
  globalThis.ZLProfile = {begin, save, finish};
})();
