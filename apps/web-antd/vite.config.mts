import path from 'node:path';
import { fileURLToPath } from 'node:url';

import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import { defineConfig, loadEnv } from 'vite';

const appRoot = path.dirname(fileURLToPath(import.meta.url));
const bemStyles = path
  .resolve(appRoot, '../../packages/@core/base/design/src/scss-bem/bem.scss')
  .replaceAll('\\', '/');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, appRoot, '');

  return {
    base: env.VITE_BASE || '/',
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          assetFileNames: '[ext]/[name]-[hash].[ext]',
          chunkFileNames: 'js/[name]-[hash].js',
          entryFileNames: 'jse/index-[name]-[hash].js',
        },
      },
      sourcemap: false,
      target: 'es2015',
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `@use "${bemStyles}" as *;\n`,
          api: 'modern',
        },
      },
    },
    esbuild: {
      drop: ['debugger'],
      legalComments: 'none',
    },
    plugins: [vue({ script: { defineModel: true } }), vueJsx()],
    resolve: {
      alias: [
        { find: '#', replacement: path.resolve(appRoot, 'src') },
        {
          find: 'vue-i18n',
          replacement: 'vue-i18n/dist/vue-i18n.runtime.esm-bundler.js',
        },
      ],
      dedupe: ['vue'],
    },
    server: {
      host: true,
      port: Number(env.VITE_PORT || 5175),
      proxy: {
        '/api': {
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api/, ''),
          target: 'http://localhost:3000/api',
          ws: true,
        },
      },
    },
  };
});
