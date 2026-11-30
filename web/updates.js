(() => {
  'use strict';
  const {version, repository} = globalThis.ZL_BUILD;
  const native = globalThis.Capacitor?.isNativePlatform();
  const versionDialog = document.getElementById('version-dialog');
  const status = document.getElementById('update-status');
  const check = document.getElementById('check-update');
  const apk = document.getElementById('download-apk');
  const repositoryPath = new URL(repository).pathname;
  const latestRelease = 'https://api.github.com/repos' + repositoryPath + '/releases/latest';

  document.getElementById('version-title').textContent = 'ZL ' + version;
  if (!native) {
    apk.target = '_blank';
    apk.rel = 'noopener noreferrer';
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  function versionParts(tag) {
    const match = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:\+[\w.-]+)?$/i.exec(tag);
    return match && [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  }

  function isNewer(release) {
    const candidate = versionParts(release);
    const installed = versionParts(version);
    if (!candidate || !installed || !candidate.every(Number.isSafeInteger)) {
      throw new Error('Не удалось сравнить версии игры и релиза.');
    }
    for (const [index, part] of candidate.entries()) {
      if (part !== installed[index]) return part > installed[index];
    }
    return false;
  }

  function releaseApk(assets) {
    const path = repositoryPath.toLowerCase() + '/releases/download/';
    const candidates = assets.filter(asset => {
      if (!/\.apk$/i.test(asset.name)) return false;
      try {
        const url = new URL(asset.browser_download_url);
        return url.origin === 'https://github.com' && url.pathname.toLowerCase().startsWith(path);
      } catch {
        return false;
      }
    });
    return candidates.find(asset => /universal/i.test(asset.name)) ?? candidates[0];
  }

  async function checkForUpdate() {
    if (check.disabled) return;
    apk.hidden = true;
    if (!navigator.onLine) {
      status.textContent = 'Подключитесь к интернету, чтобы проверить обновления.';
      return;
    }
    check.disabled = true;
    status.textContent = 'Проверяем обновления…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(latestRelease, {
        cache: 'no-cache',
        headers: {Accept: 'application/vnd.github+json'},
        signal: controller.signal
      });
      if (response.status === 404) {
        status.textContent = 'На GitHub пока нет опубликованных релизов.';
        return;
      }
      if (!response.ok) throw new Error('GitHub временно недоступен. Попробуйте ещё раз.');
      const release = await response.json();
      if (!isNewer(release.tag_name)) {
        status.textContent = 'У вас актуальная версия игры.';
        return;
      }
      const asset = releaseApk(release.assets ?? []);
      if (!asset) {
        status.textContent = 'Вышла версия ' + release.tag_name + '. APK пока не опубликован.';
        return;
      }
      status.textContent = 'Доступна версия ' + release.tag_name + '.';
      apk.href = asset.browser_download_url;
      apk.hidden = false;
    } catch (error) {
      status.textContent = error instanceof TypeError || error.name === 'AbortError'
        ? 'Не удалось связаться с GitHub. Повторите проверку позже.' : error.message;
    } finally {
      clearTimeout(timeout);
      check.disabled = false;
    }
  }

  check.addEventListener('click', checkForUpdate);
  document.getElementById('open-version').addEventListener('click', () => {
    versionDialog.showModal();
    void checkForUpdate();
  });
})();
