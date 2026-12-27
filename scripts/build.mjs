import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const web = join(root, 'web');
const out = join(root, 'dist', 'public');
const {version, repository} = JSON.parse(await readFile(join(web, 'package.json'), 'utf8'));
const assets = new Map();
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

async function add(file, name = basename(file)) {
  assets.set(name, await readFile(join(web, file)));
}

for (const file of ['index.html', 'style.css', 'engine.js', 'art.js', 'landscape.js', 'sound.js', 'profile.js', 'updates.js', 'app.js']) {
  await add(file);
}
for (const file of (await readdir(join(web, 'assets'))).sort()) {
  await add(join('assets', file), 'assets/' + file);
}
assets.set('build-info.js', Buffer.from('globalThis.ZL_BUILD = ' + JSON.stringify({version, repository}) + ';\n'));

{
  const hash = createHash('sha256');
  const worker = await readFile(join(root, 'scripts/service-worker.js'), 'utf8');
  hash.update(worker);
  for (const [name, contents] of assets) hash.update(name).update(contents);
  const revision = hash.digest('hex').slice(0, 16);
  const cacheName = 'zombie-lab-' + revision;
  const browserScripts = ['engine', 'art', 'landscape', 'sound', 'profile', 'build-info', 'updates', 'app']
    .map(name => '<script defer src="' + name + '.js"></script>').join('\n  ');
  const html = assets.get('index.html').toString('utf8')
    .replace('<script type="module" src="./native.js"></script>', browserScripts).replace(
    /\b(src|href)="([^"]+\.(?:js|css))"/g,
    (match, attribute, name) => assets.has(name) ? attribute + '="' + name + '?build=' + revision + '"' : match
  );
  assets.set('index.html', Buffer.from(html));
  assets.set('sw.js', Buffer.from('const CACHE = ' + JSON.stringify(cacheName) + ';\n' +
    'const FILES = ' + JSON.stringify([...assets.keys()]) + ';\n' + worker));
}

await rm(out, {recursive: true, force: true});
for (const [name, contents] of assets) {
  const destination = join(out, name);
  await mkdir(dirname(destination), {recursive: true});
  await writeFile(destination, contents);
}

{
  const server = join(root, 'dist', 'server');
  await mkdir(server, {recursive: true});
  const encoded = Object.fromEntries([...assets].map(([name, contents]) =>
    ['/' + name, [mime[extname(name)] ?? 'application/octet-stream', contents.toString('base64')]]));
  const worker = await readFile(join(root, 'worker/api.mjs'), 'utf8');
  await writeFile(join(server, 'index.js'), 'const assets = ' + JSON.stringify(encoded) + ';\n' + worker);

  const hosting = join(root, '.openai', 'hosting.json');
  const hostingOut = join(root, 'dist', '.openai', 'hosting.json');
  try {
    await mkdir(dirname(hostingOut), {recursive: true});
    await cp(hosting, hostingOut);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
