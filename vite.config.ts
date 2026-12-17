import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PUBLIC_PRECACHE = [
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

/**
 * Genera dist/sw.js a partir de pwa/sw.js con la lista exacta de archivos
 * del build (nombres con hash) para que la PWA funcione offline.
 */
function serviceWorkerPlugin(): Plugin {
  let template = '';
  return {
    name: 'contador-service-worker',
    apply: 'build',
    buildStart() {
      template = readFileSync(
        fileURLToPath(new URL('./pwa/sw.js', import.meta.url)),
        'utf8'
      );
    },
    writeBundle(options, bundle) {
      const outDir = options.dir ?? fileURLToPath(new URL('./dist', import.meta.url));
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map'));
      const precache = Array.from(
        new Set([
          './',
          './index.html',
          ...built.map((file) => `./${file}`),
          ...PUBLIC_PRECACHE,
        ])
      );
      const buildId = Date.now().toString(36);
      const sw = template
        .replaceAll('__BUILD_ID__', buildId)
        .replaceAll('__PRECACHE__', JSON.stringify(precache));
      writeFileSync(resolve(outDir, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorkerPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
