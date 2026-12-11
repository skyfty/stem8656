import { cpSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const appRoot = path.dirname(fileURLToPath(import.meta.url));

function configureScratchRuntime(base: string) {
  return {
    apply: 'build' as const,
    enforce: 'pre' as const,
    closeBundle() {
      const source = path.resolve(
        appRoot,
        'node_modules/@scratch/scratch-gui/dist/chunks',
      );
      const targets = [
        path.resolve(appRoot, 'dist/assets/chunks'),
        path.resolve(appRoot, 'dist/chunks'),
      ];
      for (const target of targets) {
        cpSync(source, target, {
          filter: (file) => !file.endsWith('.map'),
          recursive: true,
        });
      }
    },
    name: 'copy-scratch-runtime-chunks',
    renderChunk(code: string) {
      const workerBase = `${base.replace(/\/+$/, '')}/`;
      const next = code.replace(
        /([A-Za-z_$][\w$]*)\.p\s*=\s*["']\/["']/g,
        `$1.p=${JSON.stringify(workerBase)}`,
      );
      return next === code ? null : { code: next, map: null };
    },
    transform(code: string, id: string) {
      if (
        !id.includes('/@scratch/scratch-vm/dist/web/scratch-vm.js') ||
        !code.includes('__webpack_require__.p=')
      ) {
        return null;
      }
      const workerBase = `${base.replace(/\/+$/, '')}/`;
      const next = code.replace(
        /__webpack_require__\.p\s*=\s*["']\/["']/g,
        `__webpack_require__.p=${JSON.stringify(workerBase)}`,
      );
      return next === code ? null : { code: next, map: null };
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const base = env.VITE_BASE || '/';

  return {
    base,
    plugins: [react(), configureScratchRuntime(base)],
    server: {
      port: 5181,
      proxy: { '/api': 'http://127.0.0.1:3000' },
    },
  };
});
