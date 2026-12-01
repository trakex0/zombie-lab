import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

const dist = new URL('./dist/', import.meta.url);
const files = {};
for (const name of await readdir(dist, { recursive: true })) {
  const path = name.replaceAll('\\', '/');
  const file = new URL(path, dist);
  if ((await stat(file)).isFile()) files[path] = await readFile(file);
}
if (!files['index.html']) throw new Error('Missing dist/index.html');
await writeFile(new URL('../bundle.zip', import.meta.url), zipSync(files, { level: 9 }));
console.log('Created bundle.zip in the repository root');
