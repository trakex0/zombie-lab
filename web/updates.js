(() => {
  'use strict';
  const {version, repository} = globalThis.ZL_BUILD;
  const native = globalThis.Capacitor?.isNativePlatform();
  const versionDialog = document.getElementById('version-dialog');
  const status = document.getElementById('update-status');
  const check = document.getElementById('check-update');
  const apk = document.getElementById('download-apk');
  const ota = document.getElementById('install-ota');
  const updater = globalThis.ZL_UPDATER;
  let candidate;
  let downloaded;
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

  function trustedAsset(asset) {
    try {
      const url = new URL(asset.browser_download_url);
      return url.origin === 'https://github.com' &&
        url.pathname.toLowerCase().startsWith(repositoryPath.toLowerCase() + '/releases/download/');
    } catch {
      return false;
    }
  }

  async function installUpdate() {
    if (!candidate || check.disabled) return;
    const {assets, version} = candidate;
    const asset = assets.find(item => item.name === 'bundle.zip');
    if (!asset) {
      status.textContent = 'В этом релизе пока нет bundle.zip. Проверьте обновления позже.';
      return;
    }
    check.disabled = ota.disabled = true;
    let listener;
    try {
      if (downloaded?.version !== version) {
        status.textContent = 'Загрузка обновления: 0%';
        listener = await updater.addListener('download', ({percent, bundle}) => {
          if (bundle.version === version) status.textContent = 'Загрузка обновления: ' + percent + '%';
        });
        downloaded = await updater.download({ url: asset.browser_download_url, version });
      }
      status.textContent = 'Применяем обновление…';
      await updater.set(downloaded);
    } catch (error) {
      status.textContent = 'Не удалось установить обновление. Попробуйте ещё раз.';
      console.error('OTA', error);
    } finally {
      check.disabled = ota.disabled = false;
      if (listener) await listener.remove();
    }
  }

  ota.addEventListener('click', installUpdate);

  async function checkForUpdate() {
    if (check.disabled) return;
    candidate = null;
    ota.hidden = apk.hidden = true;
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
      const assets = (release.assets ?? []).filter(trustedAsset);
      const apks = assets.filter(asset => /\.apk$/i.test(asset.name));
      const asset = apks.find(asset => /universal/i.test(asset.name)) ?? apks[0];
      if (updater) {
        candidate = { assets, version: versionParts(release.tag_name).join('.') };
        ota.hidden = false;
      }
      if (asset) {
        apk.href = asset.browser_download_url;
        apk.hidden = false;
      }
      status.textContent = 'Доступна версия ' + release.tag_name + '.' +
        (!updater && !asset ? ' APK пока не опубликован.' : '');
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
