import type { Config } from 'tailwindcss';

export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
    '../packages/platform-shared/src/**/*.{ts,tsx}',
    '../../packages/platform-shared/src/**/*.{ts,tsx}',
  ],
  theme: { extend: {} },
} satisfies Config;
