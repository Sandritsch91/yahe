// Fails when a build output grows past its budget (gzipped size). Run after `npm run build`.
// Raise a budget on purpose, in the same commit as the feature that needs it.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const budgets = {
  // The minified build: what a page loads. The ESM build is left unminified for bundlers.
  'dist/yahe.umd.js': 40_000,
  'dist/yahe.css': 3_500,
  'dist/yahe-i18n.umd.js': 12_500,
};

let failed = false;
for (const [file, budget] of Object.entries(budgets)) {
  const size = gzipSync(readFileSync(file), { level: 9 }).length;
  const over = size > budget;
  failed ||= over;
  const kb = (n) => `${(n / 1000).toFixed(1)} kB`;
  console.log(
    `${over ? '✗' : '✓'} ${file}: ${kb(size)} gzipped (budget ${kb(budget)}, ${Math.round((size / budget) * 100)}%)`,
  );
}
if (failed) {
  console.error('\nA build output is over its budget (scripts/check-size.mjs).');
  process.exit(1);
}
