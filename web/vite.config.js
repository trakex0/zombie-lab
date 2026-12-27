import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  plugins: [{
    name: 'offline-resources',
    generateBundle() {
      for (const name of ['apache-2.0.txt', 'noto-license.txt', 'open-sans-notice.txt', 'russo-license.txt', 'sfx.mp3', 'forest.mp3', 'horde.mp3']) {
        const fileName = 'assets/' + name;
        this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(fileName, import.meta.url)) });
      }
    }
  }],
  define: {
    'globalThis.ZL_BUILD': JSON.stringify({ version: pkg.version, repository: pkg.repository })
  }
});
