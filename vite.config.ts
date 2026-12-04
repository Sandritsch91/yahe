import { readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { UserConfig } from 'vitest/config';

/** Every language module in src/i18n (plus the index), built as separate files so they can be imported one by one. */
const languageEntries = Object.fromEntries(
  readdirSync('src/i18n')
    .filter((file) => file.endsWith('.ts') && file !== 'umd.ts')
    .map((file) => [file.replace(/\.ts$/, ''), `src/i18n/${file}`]),
);

const builds: Record<string, UserConfig['build']> = {
  // npm run build: the library itself.
  // es → yahe.js (import), cjs → yahe.cjs (Node require), umd → yahe.umd.js (<script> tag, sets window.yahe).
  production: {
    lib: {
      entry: 'src/index.ts',
      name: 'yahe',
      formats: ['es', 'cjs', 'umd'],
      fileName: (format) => ({ es: 'yahe.js', cjs: 'yahe.cjs', umd: 'yahe.umd.js' })[format] ?? `yahe.${format}.js`,
      cssFileName: 'yahe',
    },
  },
  // vite build --mode i18n: dist/i18n/<language>.js / .cjs and dist/i18n/index.js / .cjs
  i18n: {
    outDir: 'dist/i18n',
    emptyOutDir: false,
    lib: {
      entry: languageEntries,
      formats: ['es', 'cjs'],
      fileName: (format, name) => `${name}.${format === 'es' ? 'js' : 'cjs'}`,
    },
  },
  // vite build --mode i18n-umd: dist/yahe-i18n.umd.js, registers all languages on window.yahe.Yahe.languages
  'i18n-umd': {
    emptyOutDir: false,
    lib: {
      entry: 'src/i18n/umd.ts',
      name: 'yaheI18n',
      formats: ['umd'],
      fileName: () => 'yahe-i18n.umd.js',
    },
  },
  // vite build --mode pages: the demo pages as a static site in site/ (GitHub Pages, see .github/workflows/pages.yml).
  pages: {
    outDir: 'site',
    rollupOptions: {
      input: { index: 'index.html', bootstrap5: 'demo/bootstrap5.html', playground: 'demo/playground.html' },
    },
  },
};

export default defineConfig(({ mode }) => ({
  // The demo site works under any path (https://<user>.github.io/yahe/).
  base: mode === 'pages' ? './' : '/',
  build: builds[mode] ?? builds.production,
  test: {
    environment: 'jsdom',
    globals: true,
    // e2e/ holds the Playwright specs (npm run test:e2e).
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/i18n/umd.ts'],
      reporter: ['text', 'html'],
      // CI fails if coverage drops below these.
      thresholds: {
        lines: 93,
        statements: 93,
        functions: 92,
        branches: 84,
      },
    },
  },
}));
