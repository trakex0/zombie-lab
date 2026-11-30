import { readFile, writeFile, mkdir, cp, readdir } from 'node:fs/promises';
import path from 'node:path';
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.woff':'font/woff', '.txt':'text/plain' };
const assets = {};
async function collect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir,entry.name);
    if (entry.isDirectory()) await collect(file);
    else assets['/' + path.relative('web',file)] = [mime[path.extname(file)], (await readFile(file)).toString('base64')];
  }
}
await collect('web');
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
const engine = await readFile('web/engine.js','utf8');
const api = await readFile('worker/api.mjs','utf8');
await writeFile('dist/server/index.js',engine + '\nconst assets = ' + JSON.stringify(assets) + ';\n' + api);
await cp('.openai/hosting.json','dist/.openai/hosting.json');
